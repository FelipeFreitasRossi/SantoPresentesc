import hashlib
import secrets
from datetime import timedelta

import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import current_user, db_dep
from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.core.utils import now, serialize
from app.schemas import ChangePasswordIn, CpfIn, PushSettingsIn, ForgotPasswordIn, LoginIn, ProfileUpdateIn, RegisterIn, ResetPasswordIn
from app.services import cpf as cpf_service
from app.services import email, loyalty

router = APIRouter(prefix="/auth", tags=["auth"])


def public_user(user: dict) -> dict:
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "phone": user.get("phone"),
        "role": user.get("role", "customer"),
        "cpf": cpf_service.mask(user.get("cpf")),
        "cpf_number": user.get("cpf"),  # só volta para o próprio dono da conta (preenche o CPF do titular no cartão)
        "has_cpf": bool(user.get("cpf")),
        "cpf_verified_by": user.get("cpf_verified_by"),
        "notify_orders": bool(user.get("notify_orders") and user.get("push_tokens")),
        "created_at": serialize(user.get("created_at")),
        "loyalty": loyalty.loyalty_summary(user),
    }


# Limite simples de tentativas de verificação de CPF (cada consulta à Receita é paga e evita "chutar" CPFs)
_cpf_attempts: dict[str, deque] = defaultdict(deque)


def _limit_cpf(key: str, limit: int = 6, window: int = 3600) -> None:
    q, t = _cpf_attempts[key], time.time()
    while q and q[0] < t - window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas tentativas de CPF. Tente de novo mais tarde.")
    q.append(t)


async def _ensure_cpf_free(db: AsyncDatabase, cpf: str, user_id=None) -> None:
    other = await db.users.find_one({"cpf": cpf, **({"_id": {"$ne": user_id}} if user_id else {})}, {"_id": 1})
    if other:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Este CPF já está cadastrado em outra conta. Entre nela ou recupere a senha.")


@router.post("/register", status_code=201)
async def register(data: RegisterIn, request: Request, db: AsyncDatabase = Depends(db_dep)):
    if await db.users.find_one({"email": data.email.lower()}, {"_id": 1}):
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com este e-mail")
    if not cpf_service.is_valid(data.cpf):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF inválido. Confira os números.")
    await _ensure_cpf_free(db, data.cpf)
    _limit_cpf(f"ip:{request.client.host if request.client else '?'}", limit=10)
    verified_by = await cpf_service.verify(data.cpf, data.birth_date, data.name)
    user = {
        "name": data.name.strip(),
        "email": data.email.lower(),
        "phone": data.phone,
        "cpf": data.cpf,
        "birth_date": data.birth_date.isoformat(),
        "cpf_verified_by": verified_by,
        "password_hash": hash_password(data.password),
        "role": "customer",
        "active": True,
        "loyalty": {"points": 0, "lifetime_points": 0},
        "created_at": now(),
    }
    try:
        res = await db.users.insert_one(user)
    except DuplicateKeyError as e:
        if "cpf" in str(e):
            raise HTTPException(status.HTTP_409_CONFLICT, "Este CPF já está cadastrado em outra conta.")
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


@router.put("/cpf")
async def set_cpf(data: CpfIn, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    """Cadastra o CPF de uma conta que ainda não tem. Depois de cadastrado, só o suporte pode alterar."""
    if user.get("cpf"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Sua conta já tem CPF cadastrado. Para alterar, fale com a loja.")
    if not cpf_service.is_valid(data.cpf):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF inválido. Confira os números.")
    await _ensure_cpf_free(db, data.cpf, user["_id"])
    _limit_cpf(f"user:{user['_id']}", limit=5, window=86400)
    name = (data.name or user["name"]).strip()
    verified_by = await cpf_service.verify(data.cpf, data.birth_date, name)
    changes = {"cpf": data.cpf, "birth_date": data.birth_date.isoformat(), "cpf_verified_by": verified_by}
    if data.name:
        changes["name"] = name
    try:
        res = await db.users.update_one({"_id": user["_id"], "cpf": {"$exists": False}}, {"$set": changes})
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este CPF já está cadastrado em outra conta.")
    if res.modified_count != 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sua conta já tem CPF cadastrado.")
    return public_user(await db.users.find_one({"_id": user["_id"]}))


@router.patch("/me")
async def update_me(data: ProfileUpdateIn, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    changes = data.model_dump(exclude_none=True)
    if changes:
        await db.users.update_one({"_id": user["_id"]}, {"$set": changes})
    return public_user(await db.users.find_one({"_id": user["_id"]}))


@router.put("/notifications")
async def push_settings(data: PushSettingsIn, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    """Liga: guarda o token deste celular. Desliga: remove o token deste celular (ou todos, sem token)."""
    if data.enabled:
        if not data.token:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Não foi possível identificar este celular para notificações")
        await db.users.update_one({"_id": user["_id"]}, {"$pull": {"push_tokens": {"token": data.token}}})
        await db.users.update_one({"_id": user["_id"]}, {
            "$set": {"notify_orders": True},
            "$push": {"push_tokens": {"$each": [{"token": data.token, "platform": data.platform, "at": now()}], "$slice": -10}},
        })
        # o mesmo celular não pode avisar duas contas (troca de conta no aparelho)
        await db.users.update_many({"_id": {"$ne": user["_id"]}}, {"$pull": {"push_tokens": {"token": data.token}}})
    elif data.token:
        await db.users.update_one({"_id": user["_id"]}, {"$pull": {"push_tokens": {"token": data.token}}})
        fresh = await db.users.find_one({"_id": user["_id"]}, {"push_tokens": 1})
        if not (fresh or {}).get("push_tokens"):
            await db.users.update_one({"_id": user["_id"]}, {"$set": {"notify_orders": False}})
    else:
        await db.users.update_one({"_id": user["_id"]}, {"$set": {"notify_orders": False, "push_tokens": []}})
    return public_user(await db.users.find_one({"_id": user["_id"]}))


@router.post("/change-password", status_code=204)
async def change_password(data: ChangePasswordIn, user: dict = Depends(current_user),
                          db: AsyncDatabase = Depends(db_dep)):
    if not verify_password(data.current_password, user["password_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Senha atual incorreta")
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(data.new_password)}})


# ---------- Recuperação de senha ----------
def _code_hash(code: str) -> str:
    return hashlib.sha256(f"{code}:{settings.jwt_secret}".encode()).hexdigest()


@router.post("/forgot-password")
async def forgot_password(data: ForgotPasswordIn, db: AsyncDatabase = Depends(db_dep)):
    """Envia um código de 6 dígitos por e-mail. Sempre responde igual, para não revelar quais e-mails existem."""
    generic = {"message": "Se o e-mail estiver cadastrado, você vai receber um código em instantes."}
    user = await db.users.find_one({"email": data.email.lower(), "active": {"$ne": False}})
    if not user:
        return generic
    recent = await db.password_resets.find_one({"user_id": user["_id"], "created_at": {"$gt": now() - timedelta(seconds=60)}})
    if recent:
        return generic
    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.password_resets.delete_many({"user_id": user["_id"]})
    await db.password_resets.insert_one({
        "user_id": user["_id"], "code_hash": _code_hash(code), "attempts": 0,
        "expires_at": now() + timedelta(minutes=15), "created_at": now(),
    })
    subject, text, html = email.reset_code_email(user["name"].split(" ")[0], code)
    await email.send(user["email"], subject, text, html)
    return generic


@router.post("/reset-password")
async def reset_password(data: ResetPasswordIn, db: AsyncDatabase = Depends(db_dep)):
    invalid = HTTPException(status.HTTP_400_BAD_REQUEST, "Código inválido ou expirado. Peça um novo código.")
    user = await db.users.find_one({"email": data.email.lower()})
    if not user:
        raise invalid
    reset = await db.password_resets.find_one({"user_id": user["_id"]})
    if not reset or reset["expires_at"] < now() or reset["attempts"] >= 5:
        raise invalid
    if reset["code_hash"] != _code_hash(data.code):
        await db.password_resets.update_one({"_id": reset["_id"]}, {"$inc": {"attempts": 1}})
        raise invalid
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(data.new_password)}})
    await db.password_resets.delete_many({"user_id": user["_id"]})
    user = await db.users.find_one({"_id": user["_id"]})
    return {"token": create_access_token(str(user["_id"]), user.get("role", "customer")), "user": public_user(user)}
