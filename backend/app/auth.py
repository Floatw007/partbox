from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pydantic import BaseModel

from .database import get_db, get_setting, hash_password, set_setting, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)


class LoginRequest(BaseModel):
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


def _get_jwt_secret() -> str:
    with get_db() as conn:
        return get_setting(conn, "jwt_secret")


def create_access_token() -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=30)
    payload = {"sub": "admin", "exp": expire}
    return jwt.encode(payload, _get_jwt_secret(), algorithm="HS256")


def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> str:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="未登录或登录已过期",
        )
    try:
        payload = jwt.decode(
            credentials.credentials, _get_jwt_secret(), algorithms=["HS256"]
        )
        return payload.get("sub", "admin")
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="登录凭证无效或已过期，请重新登录",
        )


@router.post("/login")
def login(req: LoginRequest):
    with get_db() as conn:
        stored_hash = get_setting(conn, "password_hash")
        is_default = get_setting(conn, "is_default_password", "0") == "1"
    if not verify_password(req.password, stored_hash):
        raise HTTPException(status_code=400, detail="访问密码错误")
    return {
        "token": create_access_token(),
        "is_default_password": is_default,
    }


@router.get("/me")
def get_me(_user: str = Depends(require_auth)):
    with get_db() as conn:
        is_default = get_setting(conn, "is_default_password", "0") == "1"
    return {"authenticated": True, "is_default_password": is_default}


@router.post("/password")
def change_password(req: ChangePasswordRequest, _user: str = Depends(require_auth)):
    if len(req.new_password.strip()) < 6:
        raise HTTPException(status_code=400, detail="新密码长度不能少于 6 位")
    with get_db() as conn:
        stored_hash = get_setting(conn, "password_hash")
        if not verify_password(req.current_password, stored_hash):
            raise HTTPException(status_code=400, detail="当前密码不正确")
        set_setting(conn, "password_hash", hash_password(req.new_password.strip()))
        set_setting(conn, "is_default_password", "0")
    return {"ok": True, "message": "密码修改成功"}
