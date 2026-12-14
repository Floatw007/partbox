import sqlite3
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..auth import require_auth
from ..database import get_db, now_iso

router = APIRouter(prefix="/api/locations", tags=["locations"])


class LocationCreate(BaseModel):
    name: str
    note: str = ""


class LocationUpdate(BaseModel):
    name: str
    note: str = ""


class LocationMerge(BaseModel):
    target_location_id: int


def resolve_or_create_location(conn: sqlite3.Connection, name: str | None) -> int | None:
    """自由标签式库位核心辅助函数：传入库位名称，存在则返回 ID，不存在则自动新建。空字符串返回 None。"""
    if not name or not name.strip():
        return None
    clean = name.strip()
    row = conn.execute(
        "SELECT id FROM locations WHERE name = ? COLLATE NOCASE", (clean,)
    ).fetchone()
    if row:
        return row["id"]
    cur = conn.execute(
        "INSERT INTO locations (name, note, created_at) VALUES (?, '', ?)",
        (clean, now_iso()),
    )
    return cur.lastrowid


@router.get("")
def list_locations(_user: str = Depends(require_auth)):
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
                l.id,
                l.name,
                l.note,
                l.created_at,
                COUNT(c.id) AS component_count,
                COALESCE(SUM(c.quantity), 0) AS total_quantity
            FROM locations l
            LEFT JOIN components c ON c.location_id = l.id
            GROUP BY l.id
            ORDER BY l.name COLLATE NOCASE ASC
            """
        ).fetchall()
        unassigned = conn.execute(
            """
            SELECT COUNT(id) AS component_count, COALESCE(SUM(quantity), 0) AS total_quantity
            FROM components WHERE location_id IS NULL
            """
        ).fetchone()
    return {
        "items": [dict(r) for r in rows],
        "unassigned": dict(unassigned) if unassigned else {"component_count": 0, "total_quantity": 0},
    }


@router.post("")
def create_location(req: LocationCreate, _user: str = Depends(require_auth)):
    clean = req.name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="库位名称不能为空")
    with get_db() as conn:
        existing = conn.execute(
            "SELECT id, name, note, created_at FROM locations WHERE name = ? COLLATE NOCASE",
            (clean,),
        ).fetchone()
        if existing:
            return dict(existing)
        ts = now_iso()
        cur = conn.execute(
            "INSERT INTO locations (name, note, created_at) VALUES (?, ?, ?)",
            (clean, req.note.strip(), ts),
        )
        return {
            "id": cur.lastrowid,
            "name": clean,
            "note": req.note.strip(),
            "created_at": ts,
            "component_count": 0,
            "total_quantity": 0,
        }


@router.put("/{location_id}")
def update_location(
    location_id: int, req: LocationUpdate, _user: str = Depends(require_auth)
):
    clean = req.name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="库位名称不能为空")
    with get_db() as conn:
        target = conn.execute(
            "SELECT id FROM locations WHERE id = ?", (location_id,)
        ).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="库位不存在")
        dup = conn.execute(
            "SELECT id FROM locations WHERE name = ? COLLATE NOCASE AND id != ?",
            (clean, location_id),
        ).fetchone()
        if dup:
            raise HTTPException(
                status_code=400,
                detail=f"已存在同名库位「{clean}」，如需合并请使用合并功能",
            )
        conn.execute(
            "UPDATE locations SET name = ?, note = ? WHERE id = ?",
            (clean, req.note.strip(), location_id),
        )
    return {"ok": True, "id": location_id, "name": clean, "note": req.note.strip()}


@router.post("/{location_id}/merge")
def merge_location(
    location_id: int, req: LocationMerge, _user: str = Depends(require_auth)
):
    if location_id == req.target_location_id:
        raise HTTPException(status_code=400, detail="不能合并到自身")
    with get_db() as conn:
        src = conn.execute(
            "SELECT id, name FROM locations WHERE id = ?", (location_id,)
        ).fetchone()
        dst = conn.execute(
            "SELECT id, name FROM locations WHERE id = ?", (req.target_location_id,)
        ).fetchone()
        if not src or not dst:
            raise HTTPException(status_code=404, detail="源库位或目标库位不存在")
        moved = conn.execute(
            "UPDATE components SET location_id = ?, updated_at = ? WHERE location_id = ?",
            (req.target_location_id, now_iso(), location_id),
        ).rowcount
        conn.execute("DELETE FROM locations WHERE id = ?", (location_id,))
    return {
        "ok": True,
        "moved_count": moved,
        "target_name": dst["name"],
    }


@router.delete("/{location_id}")
def delete_location(location_id: int, _user: str = Depends(require_auth)):
    with get_db() as conn:
        row = conn.execute(
            "SELECT id FROM locations WHERE id = ?", (location_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="库位不存在")
        conn.execute("DELETE FROM locations WHERE id = ?", (location_id,))
    return {"ok": True}
