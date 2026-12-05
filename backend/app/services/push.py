"""Notificações no celular (push) pelo Expo Push Service, só para quem ativou em Perfil."""
import logging

import httpx
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings

log = logging.getLogger("santo.push")
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def order_text(event: str, order: dict) -> tuple[str, str] | None:
    """Título e texto do aviso para cada mudança de pedido (None = não avisa)."""
    n = order["number"]
    if event == "paid":
        return "Pagamento aprovado", f"Recebemos o pagamento do pedido {n}. Já vamos preparar tudo!"
    if event == "cancelled":
        return "Pedido cancelado", f"O pedido {n} foi cancelado."
    if event != "status":
        return None
    st = order.get("status")
    if st == "preparando":
        return "Pedido em preparação", f"Seu pedido {n} está sendo preparado com carinho."
    if st == "enviado":
        code = order.get("tracking_code")
        return "Pedido enviado", f"Seu pedido {n} foi enviado" + (f". Rastreio: {code}" if code else ".")
    if st == "saiu_para_entrega":
        return "Saiu para entrega", f"Seu pedido {n} saiu para entrega. Fique de olho!"
    if st == "entregue":
        return "Pedido entregue", f"Seu pedido {n} foi entregue. Aproveite e que Deus abençoe!"
    return None


async def send_to_user(db: AsyncDatabase, user: dict, title: str, body: str, data: dict) -> None:
    tokens = [t["token"] for t in (user.get("push_tokens") or []) if t.get("token")]
    if not tokens or not user.get("notify_orders"):
        return
    messages = [{"to": t, "title": title, "body": body, "data": data, "sound": "default",
                 "channelId": "pedidos", "priority": "high"} for t in tokens[:10]]
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if settings.expo_access_token:
        headers["Authorization"] = f"Bearer {settings.expo_access_token}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(EXPO_PUSH_URL, json=messages, headers=headers)
        result = r.json().get("data", []) if r.status_code < 400 else []
        if r.status_code >= 400:
            log.warning("Expo Push %s: %s", r.status_code, r.text[:300])
    except Exception:
        log.exception("Falha ao enviar notificação push")
        return
    # Celular desinstalou o app ou desativou: remove o token para não tentar de novo
    dead = [messages[i]["to"] for i, t in enumerate(result)
            if isinstance(t, dict) and (t.get("details") or {}).get("error") == "DeviceNotRegistered"]
    if dead:
        await db.users.update_one({"_id": user["_id"]}, {"$pull": {"push_tokens": {"token": {"$in": dead}}}})
