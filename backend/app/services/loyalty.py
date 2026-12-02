"""Santo Club — cartão de fidelidade único.

Todo cliente recebe o mesmo cartão Santo Club ao se cadastrar: não há níveis nem categorias.
Regras (configuráveis no .env):
- Bônus de boas-vindas ao criar a conta.
- A cada R$ 1,00 pago em peças (após descontos, sem frete) o cliente ganha
  LOYALTY_POINTS_PER_REAL ponto(s). Os pontos só entram quando o pagamento é aprovado.
- Resgate: cada ponto vale LOYALTY_POINT_VALUE_CENTS; mínimo LOYALTY_MIN_REDEEM pontos;
  no máximo LOYALTY_MAX_REDEEM_PERCENT% do subtotal com desconto.
"""
from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.utils import now


def card_number(user_id: ObjectId) -> str:
    """Número do cartão, fixo e único por cliente (derivado do id)."""
    digits = str(int(str(user_id), 16))[-12:].zfill(12)
    return " ".join(digits[i:i + 4] for i in range(0, 12, 4))


def loyalty_summary(user: dict) -> dict:
    loyalty = user.get("loyalty") or {}
    points = int(loyalty.get("points", 0))
    created = user.get("created_at")
    return {
        "points": points,
        "lifetime_points": int(loyalty.get("lifetime_points", 0)),
        "points_value_cents": points * settings.loyalty_point_value_cents,
        "card": {
            "number": card_number(user["_id"]),
            "holder": user.get("name", ""),
            "member_since": created.isoformat() if created else None,
        },
        "rules": {
            "point_value_cents": settings.loyalty_point_value_cents,
            "min_redeem": settings.loyalty_min_redeem,
            "max_redeem_percent": settings.loyalty_max_redeem_percent,
            "welcome_bonus": settings.loyalty_welcome_bonus,
            "points_per_real": settings.loyalty_points_per_real,
        },
    }


def points_for_purchase(amount_cents: int) -> int:
    return int((max(amount_cents, 0) // 100) * settings.loyalty_points_per_real)


async def _log(db: AsyncDatabase, user_id: ObjectId, kind: str, points: int, description: str,
               order_id: ObjectId | None = None) -> None:
    await db.loyalty_transactions.insert_one({
        "user_id": user_id, "type": kind, "points": points,
        "description": description, "order_id": order_id, "created_at": now(),
    })


async def grant(db: AsyncDatabase, user_id: ObjectId, points: int, kind: str, description: str,
                order_id: ObjectId | None = None) -> None:
    """Credita pontos (earn/bonus) e soma ao total acumulado no cartão."""
    if points <= 0:
        return
    await db.users.update_one({"_id": user_id},
                              {"$inc": {"loyalty.points": points, "loyalty.lifetime_points": points}})
    await _log(db, user_id, kind, points, description, order_id)


async def reserve_redeem(db: AsyncDatabase, user_id: ObjectId, points: int, order_id: ObjectId) -> bool:
    """Debita pontos de forma atômica: só debita se houver saldo."""
    if points <= 0:
        return True
    res = await db.users.update_one({"_id": user_id, "loyalty.points": {"$gte": points}},
                                    {"$inc": {"loyalty.points": -points}})
    if res.modified_count != 1:
        return False
    await _log(db, user_id, "redeem", -points, "Resgate em pedido", order_id)
    return True


async def refund_redeem(db: AsyncDatabase, user_id: ObjectId, points: int, order_id: ObjectId) -> None:
    if points <= 0:
        return
    await db.users.update_one({"_id": user_id}, {"$inc": {"loyalty.points": points}})
    await _log(db, user_id, "refund", points, "Estorno de pontos (pedido cancelado)", order_id)
