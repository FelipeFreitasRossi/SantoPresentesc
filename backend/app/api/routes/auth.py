from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import current_user, db_dep
from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.core.utils import now, serialize
from app.schemas import ChangePasswordIn, LoginIn, ProfileUpdateIn, RegisterIn
from app.services import loyalty

router = APIRouter(prefix="/auth", tags=["auth"])


def public_user(user: dict) -> dict:
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "phone": user.get("phone"),
        "role": user.get("role", "customer"),
        "created_at": serialize(user.get("created_at")),
        "loyalty": loyalty.loyalty_summary(user),
    }


@router.post("/register", status_code=201)
async def register(data: RegisterIn, db: AsyncDatabase = Depends(db_dep)):
    user = {
        "name": data.name.strip(),
        "email": data.email.lower(),
        "phone": data.phone,
        "password_hash": hash_password(data.password),
        "role": "customer",
        "active": True,
        "loyalty": {"points": 0, "lifetime_points": 0},
        "created_at": now(),
    }
    try:
        res = await db.users.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com este e-mail")
    user["_id"] = res.inserted_id
    await loyalty.grant(db, user["_id"], settings.loyalty_welcome_bonus, "bonus", "Bônus de boas-vindas")
    user = await db.users.find_one({"_id": user["_id"]})
    return {"token": create_access_token(str(user["_id"]), user["role"]), "user": public_user(user)}


@router.post("/login")
async def login(data: LoginIn, db: AsyncDatabase = Depends(db_dep)):
    user = await db.users.find_one({"email": data.email.lower()})
    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos")
    if not user.get("active", True):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Conta desativada")
    return {"token": create_access_token(str(user["_id"]), user.get("role", "customer")),
            "user": public_user(user)}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return public_user(user)


@router.patch("/me")
async def update_me(data: ProfileUpdateIn, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    changes = data.model_dump(exclude_none=True)
    if changes:
        await db.users.update_one({"_id": user["_id"]}, {"$set": changes})
    return public_user(await db.users.find_one({"_id": user["_id"]}))


@router.post("/change-password", status_code=204)
async def change_password(data: ChangePasswordIn, user: dict = Depends(current_user),
                          db: AsyncDatabase = Depends(db_dep)):
    if not verify_password(data.current_password, user["password_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Senha atual incorreta")
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(data.new_password)}})
