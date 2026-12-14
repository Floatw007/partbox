import hashlib
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = Path(os.getenv("PARTBOX_DATA_DIR", str(BASE_DIR / "data")))
DB_PATH = DATA_DIR / "partbox.db"


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    actual = hash_password(password, salt)
    return secrets.compare_digest(actual, f"{salt}${expected_hex}")


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def get_db():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS components (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                category_l1 TEXT NOT NULL,
                category_l2 TEXT NOT NULL DEFAULT '',
                package TEXT NOT NULL DEFAULT '',
                specs TEXT NOT NULL DEFAULT '',
                quantity INTEGER NOT NULL DEFAULT 0,
                min_stock INTEGER NOT NULL DEFAULT 0,
                location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
                source TEXT NOT NULL DEFAULT '立创商城',
                lcsc_code TEXT NOT NULL DEFAULT '',
                purchase_url TEXT NOT NULL DEFAULT '',
                last_price REAL,
                remark TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_components_cat ON components(category_l1, category_l2);
            CREATE INDEX IF NOT EXISTS idx_components_lcsc ON components(lcsc_code);
            CREATE INDEX IF NOT EXISTS idx_components_location ON components(location_id);

            CREATE TABLE IF NOT EXISTS stock_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                component_id INTEGER NOT NULL REFERENCES components(id) ON DELETE CASCADE,
                delta INTEGER NOT NULL,
                after_quantity INTEGER NOT NULL,
                reason TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )

        # Initialize JWT secret if missing
        cur = conn.execute("SELECT value FROM settings WHERE key = 'jwt_secret'")
        if not cur.fetchone():
            env_secret = os.getenv("JWT_SECRET") or secrets.token_hex(32)
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('jwt_secret', ?)",
                (env_secret,),
            )

        # Initialize admin password if missing
        cur = conn.execute("SELECT value FROM settings WHERE key = 'password_hash'")
        if not cur.fetchone():
            init_pwd = os.getenv("ADMIN_PASSWORD", "admin123")
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('password_hash', ?)",
                (hash_password(init_pwd),),
            )
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('is_default_password', ?)",
                ("1" if init_pwd == "admin123" else "0",),
            )

        # Initialize default LLM config keys if missing
        defaults = {
            "llm_base_url": os.getenv("LLM_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"),
            "llm_api_key": os.getenv("LLM_API_KEY", ""),
            "llm_model": os.getenv("LLM_MODEL", "qwen-vl-max"),
        }
        for k, v in defaults.items():
            conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))


def get_setting(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, value))
