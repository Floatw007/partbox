"""End-to-end API test suite for PartBox."""

import os
import shutil
import sys
import tempfile
from pathlib import Path


def run_all_tests() -> None:
    tmp_dir = tempfile.mkdtemp(prefix="partbox_ci_")
    os.environ["PARTBOX_DATA_DIR"] = tmp_dir

    backend_dir = Path(__file__).resolve().parent.parent
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    from fastapi.testclient import TestClient
    from app.main import app

    try:
        with TestClient(app) as client:
            # 1. Metadata & 9-category taxonomy
            meta_res = client.get("/api/meta")
            assert meta_res.status_code == 200
            assert len(meta_res.json()["categories"]) == 9

            # 2. Auth gate
            assert client.get("/api/components").status_code == 401
            login_res = client.post("/api/auth/login", json={"password": "admin123"})
            assert login_res.status_code == 200
            token = login_res.json()["token"]
            headers = {"Authorization": f"Bearer {token}"}

            # 3. Create component with free-tag location
            c_res = client.post(
                "/api/components",
                headers=headers,
                json={
                    "name": "STM32F103C8T6",
                    "category_l1": "集成电路 (IC)",
                    "category_l2": "主控芯片",
                    "package": "LQFP-48",
                    "specs": "Cortex-M3 72MHz 64KB",
                    "quantity": 5,
                    "min_stock": 3,
                    "location_name": "1号盒-A1",
                    "source": "立创商城",
                    "lcsc_code": "c8734",
                },
            )
            assert c_res.status_code == 200
            comp = c_res.json()
            assert comp["lcsc_code"] == "C8734"
            assert comp["location_name"] == "1号盒-A1"

            # 4. Rename location tag & verify sync
            loc_id = client.get("/api/locations", headers=headers).json()["items"][0]["id"]
            assert (
                client.put(
                    f"/api/locations/{loc_id}",
                    headers=headers,
                    json={"name": "MCU防静电盒", "note": "第一层抽屉"},
                ).status_code
                == 200
            )
            items = client.get("/api/components?q=STM32 LQFP", headers=headers).json()["items"]
            assert items[0]["location_name"] == "MCU防静电盒"

            # 5. Smart duplicate matching & batch merge import
            demo = client.get("/api/vision/demo-sample", headers=headers).json()["items"]
            stm_row = next(x for x in demo if x["lcsc_code"] == "C8734")
            assert stm_row["merge_target_id"] == comp["id"]
            assert stm_row["location_name"] == "MCU防静电盒"

            b_res = client.post(
                "/api/components/batch-import",
                headers=headers,
                json={
                    "items": [
                        {
                            "merge_target_id": stm_row["merge_target_id"],
                            "name": stm_row["name"],
                            "category_l1": stm_row["category_l1"],
                            "category_l2": stm_row["category_l2"],
                            "package": stm_row["package"],
                            "quantity": 10,
                            "location_name": stm_row["location_name"],
                            "lcsc_code": "C8734",
                        }
                    ]
                },
            )
            assert b_res.status_code == 200
            assert b_res.json()["merged_count"] == 1
            updated = client.get("/api/components?q=C8734", headers=headers).json()["items"][0]
            assert updated["quantity"] == 15

            # 6. Mobile QR pairing state machine
            pair = client.post("/api/vision/pair/create", headers=headers).json()
            pt = pair["token"]
            assert client.get(f"/api/vision/pair/{pt}/status", headers=headers).json()["status"] == "waiting"
            assert client.post(f"/api/vision/pair/{pt}/claim").json()["ok"] is True
            assert (
                client.get(f"/api/vision/pair/{pt}/status", headers=headers).json()["status"]
                == "phone_connected"
            )

            # 7. Export CSV
            csv_res = client.get("/api/components/export/csv", headers=headers)
            assert csv_res.status_code == 200
            assert "STM32F103C8T6" in csv_res.text

            print("ALL_TESTS_PASSED (7/7)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    run_all_tests()
