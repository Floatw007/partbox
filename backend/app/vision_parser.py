import base64
import json
import re
import sqlite3
import uuid
import httpx

from .categories import CATEGORIES
from .routers.components import normalize_lcsc

# 进程级稳定会话 ID（满足 OpenCode Go 官方要求的 x-opencode-session 路由缓存头）
OPENCODE_SESSION_ID = f"ses_{uuid.uuid4().hex}"

LLM_PRESETS = [
    {
        "id": "opencode_go",
        "name": "OpenCode Go 订阅（推荐 · 支持 deepseek-v4.1-flash / qwen3.8-max / kimi-k3）",
        "base_url": "https://opencode.ai/zen/go/v1",
        "model": "deepseek-v4.1-flash",
    },
    {
        "id": "deepseek_official",
        "name": "DeepSeek 官方开放平台（deepseek-flash）",
        "base_url": "https://api.deepseek.com",
        "model": "deepseek-flash",
    },
    {
        "id": "dashscope",
        "name": "通义千问 Qwen-VL（阿里云百炼）",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "model": "qwen-vl-max",
    },
    {
        "id": "siliconflow",
        "name": "硅基流动 SiliconFlow（Qwen2.5-VL）",
        "base_url": "https://api.siliconflow.cn/v1",
        "model": "Qwen/Qwen2.5-VL-72B-Instruct",
    },
    {
        "id": "gemini",
        "name": "Google Gemini（OpenAI 兼容接口）",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "model": "gemini-2.5-flash",
    },
]


def build_llm_headers(base_url: str, api_key: str) -> dict[str, str]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "User-Agent": "PartBox/1.0",
    }
    if "opencode.ai" in (base_url or "").lower():
        headers["x-opencode-session"] = OPENCODE_SESSION_ID
    return headers


def build_vision_prompt() -> str:
    cat_lines = []
    for l1, l2_list in CATEGORIES.items():
        cat_lines.append(f"- {l1}: {', '.join(l2_list)}")
    cat_text = "\n".join(cat_lines)

    return f"""你是一个资深嵌入式硬件工程师助手，专门解析电子元器件采购凭证图片。
用户上传的图片可能是以下任意一种（或多张混合）：
A. 【立创商城 / 淘宝 / 天猫】的手机或电脑订单截图；
B. 手机相机实拍的【纸质发货单 / 出货清单表格】；
C. 手机相机实拍的【立创商城防静电袋标签 / 淘宝元件袋贴纸】（注意：一张照片里可能平铺合拍了多个不同的元器件包装袋，请逐一识别每一个包装袋标签上的信息！）。

请仔细阅读图片中的所有元器件条目（忽略运费、优惠券、满减、二维码、收货人地址等无关文字），提取每一个元器件并输出严格的 JSON 对象。

【必须遵守的分类体系（category_l1 和 category_l2 必须从以下列表中精确选择）】：
{cat_text}

【硬件工程解析规则】：
1. **封装独立提取 (package)**：将 `0402`、`0603`、`0805`、`1206`、`SOT-23`、`SOT-23-5`、`SOP-8`、`LQFP-48`、`QFN-32`、`SMA`、`Type-C`、`插件`、`模块` 等封装规格单独填入 `package` 字段，不要混在分类里。
2. **型号与参数分离 (name vs specs)**：
   - 对于IC/二三极管：`name` 填核心型号（如 `STM32F103C8T6`、`AMS1117-3.3`、`CH340N`、`SS34`），`specs` 填关键电气参数（如 `3.3V 1A LDO`、`USB转串口`、`40V 3A 肖特基`）。
   - 对于阻容感：`name` 填清晰易搜的名称+阻容值（如 `10kΩ 贴片电阻`、`100nF (104) 贴片电容`、`4.7uH 功率电感`），`specs` 填精度/耐压/材质/厂家型号（如 `±1% 1/10W`、`50V X7R`）。
   - 对于淘宝模块/线材：去掉“全新原装、现货包邮、优信电子”等营销词，保留精炼名称（如 `ESP32-S3 核心开发板`、`M2.5 铜柱螺丝套装`）。
3. **数量换算 (quantity)**：
   - 立创商城截图/发货单/静电袋贴纸上的 `数量: 50个`、`实发: 10片`，直接取整数 `50`、`10`。
   - **淘宝整包换算**：如果商品规格写 `100只/包` 且购买数量为 `×2`，总实际元器件数量 `quantity` 必须算成 `200`！并在 `remark` 注明 `淘宝 100只×2包`。
4. **立创 C 编号 (lcsc_code)**：图片或包装袋贴纸上若出现 `C` 加数字的编号（如 `C8734`、`C25804`），务必提取填入 `lcsc_code`；无则填 `""`。
5. **来源识别 (source)**：立创订单/立创标签填 `"立创商城"`，淘宝订单/标签填 `"淘宝"`，无法判断填 `"立创商城"`。
6. **单价 (last_price)**：提取单个元器件参考单价（数字，实拍包装袋无单价则填 null）。

请**仅输出**如下 JSON 结构（不要添加任何额外解释文字）：
{{
  "items": [
    {{
      "name": "STM32F103C8T6",
      "category_l1": "集成电路 (IC)",
      "category_l2": "主控芯片",
      "package": "LQFP-48",
      "specs": "Cortex-M3 72MHz 64KB Flash",
      "quantity": 5,
      "source": "立创商城",
      "lcsc_code": "C8734",
      "last_price": 6.85,
      "remark": ""
    }}
  ]
}}"""


def normalize_category(l1: str, l2: str) -> tuple[str, str]:
    l1 = (l1 or "").strip()
    l2 = (l2 or "").strip()
    if l1 in CATEGORIES:
        valid_l2 = CATEGORIES[l1]
        if l2 in valid_l2:
            return l1, l2
        return l1, valid_l2[0] if valid_l2 else ""

    for valid_l1, valid_l2_list in CATEGORIES.items():
        if l1 and (l1 in valid_l1 or valid_l1 in l1):
            matched_l2 = l2 if l2 in valid_l2_list else (valid_l2_list[0] if valid_l2_list else "")
            return valid_l1, matched_l2
        if l2 in valid_l2_list:
            return valid_l1, l2

    return "阻容感（无源器件）", "电阻"


def attach_inventory_matches(conn: sqlite3.Connection, parsed_items: list[dict]) -> list[dict]:
    """比对现有库存：优先匹配立创 C 编号，其次匹配 (型号名称 + 封装)，为老器件自动带出原库位！"""
    enriched = []
    for raw in parsed_items:
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        l1, l2 = normalize_category(str(raw.get("category_l1") or ""), str(raw.get("category_l2") or ""))
        pkg = str(raw.get("package") or "").strip()
        lcsc = normalize_lcsc(str(raw.get("lcsc_code") or ""))
        try:
            qty = max(1, int(float(raw.get("quantity") or 1)))
        except (ValueError, TypeError):
            qty = 1

        price_raw = raw.get("last_price")
        try:
            last_price = round(float(price_raw), 4) if price_raw is not None and price_raw != "" else None
        except (ValueError, TypeError):
            last_price = None

        matched = None
        if lcsc:
            matched = conn.execute(
                """
                SELECT c.id, c.name, c.package, c.quantity, c.lcsc_code, COALESCE(l.name, '') AS location_name
                FROM components c
                LEFT JOIN locations l ON l.id = c.location_id
                WHERE c.lcsc_code = ? COLLATE NOCASE
                LIMIT 1
                """,
                (lcsc,),
            ).fetchone()

        if not matched:
            matched = conn.execute(
                """
                SELECT c.id, c.name, c.package, c.quantity, c.lcsc_code, COALESCE(l.name, '') AS location_name
                FROM components c
                LEFT JOIN locations l ON l.id = c.location_id
                WHERE c.name = ? COLLATE NOCASE AND c.package = ? COLLATE NOCASE
                LIMIT 1
                """,
                (name, pkg),
            ).fetchone()

        item_dict = {
            "name": name,
            "category_l1": l1,
            "category_l2": l2,
            "package": pkg,
            "specs": str(raw.get("specs") or "").strip(),
            "quantity": qty,
            "source": str(raw.get("source") or "立创商城").strip(),
            "lcsc_code": lcsc,
            "last_price": last_price,
            "remark": str(raw.get("remark") or "").strip(),
            "location_name": matched["location_name"] if matched else "",
            "merge_target_id": matched["id"] if matched else None,
            "matched_component": dict(matched) if matched else None,
        }
        enriched.append(item_dict)
    return enriched


def extract_json_from_text(text: str) -> dict:
    cleaned = re.sub(r"<think>.*?</think>", "", text or "", flags=re.DOTALL).strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    else:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
            cleaned = cleaned[brace_start : brace_end + 1]
    return json.loads(cleaned)


async def call_vision_llm(
    base_url: str,
    api_key: str,
    model: str,
    images: list[tuple[bytes, str]],
) -> list[dict]:
    url = base_url.rstrip("/") + "/chat/completions"
    content_blocks: list[dict] = [
        {"type": "text", "text": build_vision_prompt()}
    ]
    for img_bytes, mime_type in images:
        b64 = base64.b64encode(img_bytes).decode("ascii")
        content_blocks.append(
            {
                "type": "image_url",
                "image_url": {"url": f"data:{mime_type};base64,{b64}"},
            }
        )

    payload = {
        "model": model,
        "messages": [{"role": "user", "content": content_blocks}],
    }
    headers = build_llm_headers(base_url, api_key)

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            detail = resp.text[:450]
            raise ValueError(f"大模型接口返回错误 (HTTP {resp.status_code}): {detail}")
        data = resp.json()

    try:
        msg = data["choices"][0]["message"]
        raw_content = msg.get("content") or ""
        if isinstance(raw_content, list):
            raw_content = "".join(
                block.get("text", "") for block in raw_content if isinstance(block, dict)
            )
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError(f"无法读取模型输出内容: {data}") from exc

    parsed = extract_json_from_text(raw_content)
    items = parsed.get("items", [])
    if not isinstance(items, list):
        raise ValueError("模型返回的 items 字段格式不正确")
    return items
