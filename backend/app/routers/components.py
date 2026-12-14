import csv
import io
import json
import re
import sqlite3
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..auth import require_auth
from ..database import get_db, now_iso
from .locations import resolve_or_create_location

router = APIRouter(prefix="/api/components", tags=["components"])


def normalize_lcsc(code: str | None) -> str:
    if not code:
        return ""
    clean = code.strip().upper()
    m = re.search(r"C\d{2,}", clean)
    return m.group(0) if m else clean


class ComponentPayload(BaseModel):
    name: str
    category_l1: str
    category_l2: str = ""
    package: str = ""
    specs: str = ""
    quantity: int = 0
    min_stock: int = 0
    location_name: str = ""
    source: str = "立创商城"
    lcsc_code: str = ""
    purchase_url: str = ""
    last_price: float | None = None
    remark: str = ""


class StockAdjustRequest(BaseModel):
    delta: int
    reason: str = "日常增减"


class QuickLocationRequest(BaseModel):
    location_name: str = ""


class BatchImportItem(BaseModel):
    merge_target_id: int | None = None
    name: str
    category_l1: str
    category_l2: str = ""
    package: str = ""
    specs: str = ""
    quantity: int = 1
    min_stock: int = 0
    location_name: str = ""
    source: str = "立创商城"
    lcsc_code: str = ""
    purchase_url: str = ""
    last_price: float | None = None
    remark: str = ""


class BatchImportRequest(BaseModel):
    items: list[BatchImportItem]


def fetch_component_dict(conn: sqlite3.Connection, comp_id: int) -> dict | None:
    row = conn.execute(
        """
        SELECT c.*, COALESCE(l.name, '') AS location_name
        FROM components c
        LEFT JOIN locations l ON l.id = c.location_id
        WHERE c.id = ?
        """,
        (comp_id,),
    ).fetchone()
    return dict(row) if row else None


@router.get("/export/csv")
def export_csv(_user: str = Depends(require_auth)):
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT c.*, COALESCE(l.name, '') AS location_name
            FROM components c
            LEFT JOIN locations l ON l.id = c.location_id
            ORDER BY c.category_l1, c.category_l2, c.name
            """
        ).fetchall()

    output = io.StringIO()
    output.write("\ufeff")  # UTF-8 BOM so Windows Excel opens Chinese directly
    writer = csv.writer(output)
    writer.writerow(
        [
            "ID",
            "型号/名称",
            "一级分类",
            "二级分类",
            "封装/规格",
            "核心参数",
            "当前库存",
            "预警阈值",
            "存放库位",
            "采购来源",
            "立创C编号",
            "最近单价(元)",
            "复购/手册链接",
            "备注",
            "更新时间",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["id"],
                r["name"],
                r["category_l1"],
                r["category_l2"],
                r["package"],
                r["specs"],
                r["quantity"],
                r["min_stock"],
                r["location_name"],
                r["source"],
                r["lcsc_code"],
                r["last_price"] if r["last_price"] is not None else "",
                r["purchase_url"],
                r["remark"],
                r["updated_at"],
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=partbox_inventory.csv"},
    )


@router.get("/export/json")
def export_json(_user: str = Depends(require_auth)):
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT c.*, COALESCE(l.name, '') AS location_name
            FROM components c
            LEFT JOIN locations l ON l.id = c.location_id
            ORDER BY c.id ASC
            """
        ).fetchall()
    payload = json.dumps([dict(r) for r in rows], ensure_ascii=False, indent=2)
    return StreamingResponse(
        iter([payload]),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=partbox_backup.json"},
    )


@router.get("")
def list_components(
    q: str = Query("", description="空格分隔多关键词搜索"),
    category_l1: str = Query(""),
    category_l2: str = Query(""),
    package: str = Query(""),
    location: str = Query("", description="库位ID，或 __unassigned__ 表示未分配库位"),
    source: str = Query(""),
    low_stock: bool = Query(False),
    sort_by: str = Query("updated_at"),
    _user: str = Depends(require_auth),
):
    where_clauses: list[str] = []
    params: list = []

    if q.strip():
        tokens = [t.strip() for t in q.strip().split() if t.strip()]
        for token in tokens:
            like_val = f"%{token}%"
            where_clauses.append(
                """(
                    c.name LIKE ? OR
                    c.specs LIKE ? OR
                    c.package LIKE ? OR
                    c.lcsc_code LIKE ? OR
                    c.remark LIKE ? OR
                    c.category_l1 LIKE ? OR
                    c.category_l2 LIKE ? OR
                    COALESCE(l.name, '') LIKE ?
                )"""
            )
            params.extend([like_val] * 8)

    if category_l1:
        where_clauses.append("c.category_l1 = ?")
        params.append(category_l1)
    if category_l2:
        where_clauses.append("c.category_l2 = ?")
        params.append(category_l2)
    if package:
        where_clauses.append("c.package = ? COLLATE NOCASE")
        params.append(package)
    if source:
        where_clauses.append("c.source = ?")
        params.append(source)
    if location == "__unassigned__":
        where_clauses.append("c.location_id IS NULL")
    elif location.isdigit():
        where_clauses.append("c.location_id = ?")
        params.append(int(location))
    if low_stock:
        where_clauses.append("(c.min_stock > 0 AND c.quantity <= c.min_stock)")

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    order_map = {
        "updated_at": "c.updated_at DESC, c.id DESC",
        "quantity_asc": "c.quantity ASC, c.id DESC",
        "quantity_desc": "c.quantity DESC, c.id DESC",
        "name": "c.name COLLATE NOCASE ASC",
    }
    order_sql = order_map.get(sort_by, order_map["updated_at"])

    with get_db() as conn:
        rows = conn.execute(
            f"""
            SELECT c.*, COALESCE(l.name, '') AS location_name
            FROM components c
            LEFT JOIN locations l ON l.id = c.location_id
            {where_sql}
            ORDER BY {order_sql}
            """,
            params,
        ).fetchall()

        stats = conn.execute(
            """
            SELECT
                COUNT(id) AS total_types,
                COALESCE(SUM(quantity), 0) AS total_pcs,
                SUM(CASE WHEN min_stock > 0 AND quantity <= min_stock THEN 1 ELSE 0 END) AS low_stock_count,
                SUM(CASE WHEN location_id IS NULL THEN 1 ELSE 0 END) AS unassigned_count
            FROM components
            """
        ).fetchone()

        cat_counts = conn.execute(
            """
            SELECT category_l1, COUNT(id) AS count
            FROM components
            GROUP BY category_l1
            """
        ).fetchall()

        loc_count = conn.execute("SELECT COUNT(id) AS c FROM locations").fetchone()["c"]

    return {
        "items": [dict(r) for r in rows],
        "stats": {
            "total_types": stats["total_types"] or 0,
            "total_pcs": stats["total_pcs"] or 0,
            "low_stock_count": stats["low_stock_count"] or 0,
            "unassigned_count": stats["unassigned_count"] or 0,
            "location_count": loc_count or 0,
        },
        "category_counts": {r["category_l1"]: r["count"] for r in cat_counts},
    }


@router.post("")
def create_component(req: ComponentPayload, _user: str = Depends(require_auth)):
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="元器件型号/名称不能为空")
    lcsc = normalize_lcsc(req.lcsc_code)
    purchase_url = req.purchase_url.strip()
    if lcsc and not purchase_url:
        purchase_url = f"https://item.szlcsc.com/{lcsc}.html"

    ts = now_iso()
    with get_db() as conn:
        loc_id = resolve_or_create_location(conn, req.location_name)
        cur = conn.execute(
            """
            INSERT INTO components (
                name, category_l1, category_l2, package, specs,
                quantity, min_stock, location_id, source, lcsc_code,
                purchase_url, last_price, remark, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                name,
                req.category_l1.strip(),
                req.category_l2.strip(),
                req.package.strip(),
                req.specs.strip(),
                max(0, req.quantity),
                max(0, req.min_stock),
                loc_id,
                req.source.strip() or "立创商城",
                lcsc,
                purchase_url,
                req.last_price,
                req.remark.strip(),
                ts,
                ts,
            ),
        )
        comp_id = cur.lastrowid
        if req.quantity > 0:
            conn.execute(
                """
                INSERT INTO stock_logs (component_id, delta, after_quantity, reason, created_at)
                VALUES (?, ?, ?, '手动新增入库', ?)
                """,
                (comp_id, req.quantity, req.quantity, ts),
            )
        return fetch_component_dict(conn, comp_id)


@router.put("/{comp_id}")
def update_component(
    comp_id: int, req: ComponentPayload, _user: str = Depends(require_auth)
):
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="元器件型号/名称不能为空")
    lcsc = normalize_lcsc(req.lcsc_code)
    purchase_url = req.purchase_url.strip()
    if lcsc and not purchase_url:
        purchase_url = f"https://item.szlcsc.com/{lcsc}.html"

    ts = now_iso()
    with get_db() as conn:
        old = conn.execute(
            "SELECT quantity FROM components WHERE id = ?", (comp_id,)
        ).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="元器件不存在")

        loc_id = resolve_or_create_location(conn, req.location_name)
        new_qty = max(0, req.quantity)
        conn.execute(
            """
            UPDATE components SET
                name = ?, category_l1 = ?, category_l2 = ?, package = ?, specs = ?,
                quantity = ?, min_stock = ?, location_id = ?, source = ?, lcsc_code = ?,
                purchase_url = ?, last_price = ?, remark = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                req.category_l1.strip(),
                req.category_l2.strip(),
                req.package.strip(),
                req.specs.strip(),
                new_qty,
                max(0, req.min_stock),
                loc_id,
                req.source.strip() or "立创商城",
                lcsc,
                purchase_url,
                req.last_price,
                req.remark.strip(),
                ts,
                comp_id,
            ),
        )
        delta = new_qty - old["quantity"]
        if delta != 0:
            conn.execute(
                """
                INSERT INTO stock_logs (component_id, delta, after_quantity, reason, created_at)
                VALUES (?, ?, ?, '编辑库存修正', ?)
                """,
                (comp_id, delta, new_qty, ts),
            )
        return fetch_component_dict(conn, comp_id)


@router.patch("/{comp_id}/stock")
def adjust_stock(
    comp_id: int, req: StockAdjustRequest, _user: str = Depends(require_auth)
):
    if req.delta == 0:
        raise HTTPException(status_code=400, detail="变动数量不能为 0")
    ts = now_iso()
    with get_db() as conn:
        row = conn.execute(
            "SELECT quantity FROM components WHERE id = ?", (comp_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="元器件不存在")
        new_qty = max(0, row["quantity"] + req.delta)
        actual_delta = new_qty - row["quantity"]
        conn.execute(
            "UPDATE components SET quantity = ?, updated_at = ? WHERE id = ?",
            (new_qty, ts, comp_id),
        )
        if actual_delta != 0:
            conn.execute(
                """
                INSERT INTO stock_logs (component_id, delta, after_quantity, reason, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (comp_id, actual_delta, new_qty, req.reason.strip() or "日常增减", ts),
            )
        return fetch_component_dict(conn, comp_id)


@router.patch("/{comp_id}/location")
def quick_update_location(
    comp_id: int, req: QuickLocationRequest, _user: str = Depends(require_auth)
):
    ts = now_iso()
    with get_db() as conn:
        row = conn.execute(
            "SELECT id FROM components WHERE id = ?", (comp_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="元器件不存在")
        loc_id = resolve_or_create_location(conn, req.location_name)
        conn.execute(
            "UPDATE components SET location_id = ?, updated_at = ? WHERE id = ?",
            (loc_id, ts, comp_id),
        )
        return fetch_component_dict(conn, comp_id)


@router.post("/batch-import")
def batch_import(req: BatchImportRequest, _user: str = Depends(require_auth)):
    if not req.items:
        raise HTTPException(status_code=400, detail="入库清单为空")

    ts = now_iso()
    created_count = 0
    merged_count = 0

    with get_db() as conn:
        for item in req.items:
            name = item.name.strip()
            if not name:
                continue
            qty = max(0, item.quantity)
            lcsc = normalize_lcsc(item.lcsc_code)

            if item.merge_target_id:
                existing = conn.execute(
                    "SELECT * FROM components WHERE id = ?", (item.merge_target_id,)
                ).fetchone()
                if existing:
                    new_qty = existing["quantity"] + qty
                    loc_id = (
                        resolve_or_create_location(conn, item.location_name)
                        if item.location_name.strip()
                        else existing["location_id"]
                    )
                    new_lcsc = lcsc or existing["lcsc_code"]
                    new_price = (
                        item.last_price
                        if item.last_price is not None
                        else existing["last_price"]
                    )
                    new_url = existing["purchase_url"]
                    if new_lcsc and not new_url:
                        new_url = f"https://item.szlcsc.com/{new_lcsc}.html"

                    conn.execute(
                        """
                        UPDATE components SET
                            quantity = ?,
                            location_id = ?,
                            lcsc_code = ?,
                            last_price = ?,
                            purchase_url = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            new_qty,
                            loc_id,
                            new_lcsc,
                            new_price,
                            new_url,
                            ts,
                            existing["id"],
                        ),
                    )
                    if qty > 0:
                        conn.execute(
                            """
                            INSERT INTO stock_logs (component_id, delta, after_quantity, reason, created_at)
                            VALUES (?, ?, ?, '订单截图合并入库', ?)
                            """,
                            (existing["id"], qty, new_qty, ts),
                        )
                    merged_count += 1
                    continue

            # Insert as new component
            loc_id = resolve_or_create_location(conn, item.location_name)
            purchase_url = item.purchase_url.strip()
            if lcsc and not purchase_url:
                purchase_url = f"https://item.szlcsc.com/{lcsc}.html"

            cur = conn.execute(
                """
                INSERT INTO components (
                    name, category_l1, category_l2, package, specs,
                    quantity, min_stock, location_id, source, lcsc_code,
                    purchase_url, last_price, remark, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name,
                    item.category_l1.strip() or "阻容感（无源器件）",
                    item.category_l2.strip(),
                    item.package.strip(),
                    item.specs.strip(),
                    qty,
                    max(0, item.min_stock),
                    loc_id,
                    item.source.strip() or "立创商城",
                    lcsc,
                    purchase_url,
                    item.last_price,
                    item.remark.strip(),
                    ts,
                    ts,
                ),
            )
            comp_id = cur.lastrowid
            if qty > 0:
                conn.execute(
                    """
                    INSERT INTO stock_logs (component_id, delta, after_quantity, reason, created_at)
                    VALUES (?, ?, ?, '订单截图新增入库', ?)
                    """,
                    (comp_id, qty, qty, ts),
                )
            created_count += 1

    return {
        "ok": True,
        "created_count": created_count,
        "merged_count": merged_count,
    }


@router.get("/{comp_id}/logs")
def get_component_logs(comp_id: int, _user: str = Depends(require_auth)):
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, delta, after_quantity, reason, created_at
            FROM stock_logs
            WHERE component_id = ?
            ORDER BY id DESC
            LIMIT 50
            """,
            (comp_id,),
        ).fetchall()
    return {"items": [dict(r) for r in rows]}


@router.delete("/{comp_id}")
def delete_component(comp_id: int, _user: str = Depends(require_auth)):
    with get_db() as conn:
        row = conn.execute(
            "SELECT id FROM components WHERE id = ?", (comp_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="元器件不存在")
        conn.execute("DELETE FROM components WHERE id = ?", (comp_id,))
    return {"ok": True}
