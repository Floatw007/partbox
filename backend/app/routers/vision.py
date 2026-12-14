import base64
import secrets
import time
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
import httpx
from pydantic import BaseModel

from ..auth import require_auth
from ..database import get_db, get_setting, set_setting
from ..vision_parser import (
    LLM_PRESETS,
    attach_inventory_matches,
    build_llm_headers,
    call_vision_llm,
)

router = APIRouter(prefix="/api", tags=["vision"])

# 手机扫码拍照配对会话存储（有效期 20 分钟）
PAIR_TTL_SECONDS = 20 * 60
PAIR_SESSIONS: dict[str, dict] = {}


def _cleanup_expired_pairs() -> None:
    now = time.time()
    expired = [
        k for k, v in PAIR_SESSIONS.items() if now - v["created_at"] > PAIR_TTL_SECONDS
    ]
    for k in expired:
        PAIR_SESSIONS.pop(k, None)


def _get_valid_pair(token: str) -> dict:
    _cleanup_expired_pairs()
    session = PAIR_SESSIONS.get(token)
    if not session:
        raise HTTPException(status_code=404, detail="配对二维码已过期或不存在，请在电脑端刷新二维码")
    return session


class LLMConfigUpdate(BaseModel):
    base_url: str
    api_key: str = ""
    model: str


def mask_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "****"
    return f"{key[:4]}****{key[-4:]}"


@router.get("/settings/llm")
def get_llm_settings(_user: str = Depends(require_auth)):
    with get_db() as conn:
        base_url = get_setting(conn, "llm_base_url")
        api_key = get_setting(conn, "llm_api_key")
        model = get_setting(conn, "llm_model")
    return {
        "base_url": base_url,
        "has_api_key": bool(api_key),
        "masked_api_key": mask_key(api_key),
        "model": model,
        "presets": LLM_PRESETS,
    }


@router.put("/settings/llm")
def update_llm_settings(req: LLMConfigUpdate, _user: str = Depends(require_auth)):
    base_url = req.base_url.strip().rstrip("/")
    model = req.model.strip()
    if not base_url or not model:
        raise HTTPException(status_code=400, detail="接口地址 (Base URL) 和模型名称不能为空")
    with get_db() as conn:
        set_setting(conn, "llm_base_url", base_url)
        set_setting(conn, "llm_model", model)
        if req.api_key.strip():
            set_setting(conn, "llm_api_key", req.api_key.strip())
        saved_key = get_setting(conn, "llm_api_key")
    return {
        "ok": True,
        "base_url": base_url,
        "model": model,
        "has_api_key": bool(saved_key),
        "masked_api_key": mask_key(saved_key),
    }


@router.post("/settings/llm/test")
async def test_llm_connection(_user: str = Depends(require_auth)):
    with get_db() as conn:
        base_url = get_setting(conn, "llm_base_url")
        api_key = get_setting(conn, "llm_api_key")
        model = get_setting(conn, "llm_model")
    if not api_key:
        raise HTTPException(status_code=400, detail="请先填入并保存 API Key")

    url = base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "请仅回复 OK 两个字母"}],
        "max_tokens": 128,
    }
    headers = build_llm_headers(base_url, api_key)
    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=400,
                    detail=f"连接失败 (HTTP {resp.status_code}): {resp.text[:350]}",
                )
            data = resp.json()
            msg = data.get("choices", [{}])[0].get("message", {})
            reply = (msg.get("content") or msg.get("reasoning_content") or "").strip()
            return {"ok": True, "reply": reply[:80] or "连接成功"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"网络请求异常: {exc}") from exc


async def _read_upload_images(files: list[UploadFile]) -> list[tuple[bytes, str]]:
    if not files:
        raise HTTPException(status_code=400, detail="请至少上传一张图片")
    if len(files) > 5:
        raise HTTPException(status_code=400, detail="单次最多同时解析 5 张照片")

    images: list[tuple[bytes, str]] = []
    for f in files:
        content = await f.read()
        if not content:
            continue
        if len(content) > 15 * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"照片 {f.filename} 超过 15MB 限制")
        mime = f.content_type or "image/jpeg"
        if not mime.startswith("image/"):
            mime = "image/jpeg"
        images.append((content, mime))

    if not images:
        raise HTTPException(status_code=400, detail="上传的照片内容为空")
    return images


@router.post("/vision/parse")
async def parse_order_images(
    files: list[UploadFile] = File(...),
    _user: str = Depends(require_auth),
):
    with get_db() as conn:
        base_url = get_setting(conn, "llm_base_url")
        api_key = get_setting(conn, "llm_api_key")
        model = get_setting(conn, "llm_model")

    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="尚未配置多模态大模型 API Key，请先前往「系统设置」配置，或点击「加载示例订单体验」测试核对入库流程。",
        )

    images = await _read_upload_images(files)

    try:
        raw_items = await call_vision_llm(base_url, api_key, model, images)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    with get_db() as conn:
        enriched = attach_inventory_matches(conn, raw_items)

    return {"items": enriched}


# ==================== 手机扫码拍照同步配对接口 ====================


@router.post("/vision/pair/create")
def create_pair_session(_user: str = Depends(require_auth)):
    """电脑端创建一个 20 分钟有效的手机拍照同步配对会话"""
    _cleanup_expired_pairs()
    token = secrets.token_urlsafe(9)
    PAIR_SESSIONS[token] = {
        "created_at": time.time(),
        "status": "waiting",  # waiting | phone_connected | parsing | done | error
        "batch_seq": 0,
        "image_previews": [],
        "items": [],
        "error": "",
    }
    return {"token": token, "expires_in": PAIR_TTL_SECONDS}


@router.post("/vision/pair/{token}/claim")
def claim_pair_session(token: str):
    """手机扫码打开页面时通知电脑端：手机已连接"""
    session = _get_valid_pair(token)
    if session["status"] == "waiting":
        session["status"] = "phone_connected"
    return {
        "ok": True,
        "status": session["status"],
        "expires_in": max(0, int(PAIR_TTL_SECONDS - (time.time() - session["created_at"]))),
    }


@router.get("/vision/pair/{token}/status")
def get_pair_status(token: str, _user: str = Depends(require_auth)):
    """电脑端轮询获取手机拍照上传与 AI 解析结果"""
    session = _get_valid_pair(token)
    return {
        "status": session["status"],
        "batch_seq": session["batch_seq"],
        "image_previews": session["image_previews"],
        "items": session["items"],
        "error": session["error"],
    }


@router.post("/vision/pair/{token}/upload")
async def upload_from_paired_phone(
    token: str,
    files: list[UploadFile] = File(...),
):
    """手机拍照确认后上传照片 -> 实时同步缩略图给电脑端并自动调用视觉大模型解析"""
    session = _get_valid_pair(token)

    with get_db() as conn:
        base_url = get_setting(conn, "llm_base_url")
        api_key = get_setting(conn, "llm_api_key")
        model = get_setting(conn, "llm_model")

    if not api_key:
        session["status"] = "error"
        session["error"] = "网站尚未配置视觉大模型 API Key，请先在电脑端「系统设置」配置"
        raise HTTPException(status_code=400, detail=session["error"])

    images = await _read_upload_images(files)

    # 先把手机拍的照片预览同步给电脑端并进入 parsing 状态，电脑屏幕立即有反馈！
    session["image_previews"] = [
        f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
        for raw, mime in images
    ]
    session["status"] = "parsing"
    session["error"] = ""

    try:
        raw_items = await call_vision_llm(base_url, api_key, model, images)
        with get_db() as conn:
            enriched = attach_inventory_matches(conn, raw_items)
        session["items"] = enriched
        session["batch_seq"] += 1
        session["status"] = "done"
        return {"ok": True, "item_count": len(enriched), "batch_seq": session["batch_seq"]}
    except Exception as exc:
        session["status"] = "error"
        session["error"] = str(exc)
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/vision/demo-sample")
def get_demo_vision_sample(_user: str = Depends(require_auth)):
    sample_raw = [
        {
            "name": "STM32F103C8T6",
            "category_l1": "集成电路 (IC)",
            "category_l2": "主控芯片",
            "package": "LQFP-48",
            "specs": "ARM Cortex-M3 72MHz 64KB Flash",
            "quantity": 10,
            "source": "立创商城",
            "lcsc_code": "C8734",
            "last_price": 6.80,
            "remark": "立创自营",
        },
        {
            "name": "10kΩ 贴片电阻",
            "category_l1": "阻容感（无源器件）",
            "category_l2": "电阻",
            "package": "0603",
            "specs": "±1% 1/10W 厚膜电阻",
            "quantity": 100,
            "source": "立创商城",
            "lcsc_code": "C25804",
            "last_price": 0.008,
            "remark": "",
        },
        {
            "name": "100nF (104) 贴片电容",
            "category_l1": "阻容感（无源器件）",
            "category_l2": "电容",
            "package": "0603",
            "specs": "50V X7R ±10% MLCC",
            "quantity": 200,
            "source": "立创商城",
            "lcsc_code": "C14663",
            "last_price": 0.015,
            "remark": "",
        },
        {
            "name": "AMS1117-3.3",
            "category_l1": "集成电路 (IC)",
            "category_l2": "电源管理",
            "package": "SOT-223",
            "specs": "3.3V 1A 线性稳压器(LDO)",
            "quantity": 20,
            "source": "立创商城",
            "lcsc_code": "C6186",
            "last_price": 0.35,
            "remark": "",
        },
        {
            "name": "ESP32-S3-WROOM-1 核心开发板",
            "category_l1": "模块与开发板",
            "category_l2": "核心板/开发板",
            "package": "模块",
            "specs": "N16R8 双Type-C口 Wi-Fi+BLE5.0",
            "quantity": 2,
            "source": "淘宝",
            "lcsc_code": "",
            "last_price": 24.50,
            "remark": "带排针未焊",
        },
        {
            "name": "0.96寸 OLED 显示屏模块",
            "category_l1": "光电与传感器",
            "category_l2": "显示屏/数码管",
            "package": "模块",
            "specs": "128x64 SSD1306 4针IIC接口 蓝白光",
            "quantity": 3,
            "source": "淘宝",
            "lcsc_code": "",
            "last_price": 7.80,
            "remark": "4Pin GND-VCC-SCL-SDA",
        },
    ]
    with get_db() as conn:
        enriched = attach_inventory_matches(conn, sample_raw)
    return {"items": enriched}
