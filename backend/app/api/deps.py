import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.asynchronous.database import AsyncDatabase

from app.core.database import get_db
from app.core.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


async def db_dep() -> AsyncDatabase:
    return get_db()


async def _user_from_token(creds: HTTPAuthorizationCredentials | None, db: AsyncDatabase) -> dict | None:
    if not creds:
        return None
    try:
        payload = decode_access_token(creds.credentials)
        user_id = ObjectId(payload["sub"])
    except (jwt.PyJWTError, InvalidId, KeyError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessão expirada. Entre novamente.")
    user = await db.users.find_one({"_id": user_id})
    if not user or not user.get("active", True):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessão inválida")
    return user


async def optional_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                        db: AsyncDatabase = Depends(db_dep)) -> dict | None:
    return await _user_from_token(creds, db)


async def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                       db: AsyncDatabase = Depends(db_dep)) -> dict:
    user = await _user_from_token(creds, db)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre na sua conta para continuar")
    return user


async def admin_user(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Acesso restrito")
    return user
