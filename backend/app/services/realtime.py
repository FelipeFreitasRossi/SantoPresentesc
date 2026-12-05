"""Atualizações em tempo real (WebSocket).

- O painel admin recebe todo pedido novo, pagamento aprovado, mudança de status e cancelamento.
- Cada cliente recebe só as mudanças dos PRÓPRIOS pedidos.
Ninguém precisa recarregar a página. As conexões ficam na memória deste servidor (uma instância);
se a conexão cair, o app/painel reconecta sozinho e recarrega os dados.
"""
import asyncio
import logging

from fastapi import WebSocket
from pymongo.asynchronous.database import AsyncDatabase

from app.core.utils import serialize
from app.services import push

log = logging.getLogger("santo.realtime")

ADMIN_TITLES = {
    "created": "Novo pedido",
    "paid": "Pagamento aprovado",
    "status": "Pedido atualizado",
    "cancelled": "Pedido cancelado",
    "late_payment": "Pagamento após cancelamento",
    "duplicate_payment": "Pagamento em dobro",
}


class _Client:
    __slots__ = ("ws", "user_id", "admin", "queue")

    def __init__(self, ws: WebSocket, user_id: str, admin: bool):
        self.ws, self.user_id, self.admin = ws, user_id, admin
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=200)


class Hub:
    def __init__(self):
        self.clients: set[_Client] = set()

    def add(self, ws: WebSocket, user_id: str, admin: bool) -> _Client:
        c = _Client(ws, user_id, admin)
        self.clients.add(c)
        return c

    def remove(self, c: _Client) -> None:
        self.clients.discard(c)

    def _put(self, c: _Client, msg: dict) -> None:
        try:
            c.queue.put_nowait(msg)
        except asyncio.QueueFull:
            pass  # conexão travada: ela será derrubada pelo ping e o cliente recarrega ao reconectar

    def to_user(self, user_id: str, msg: dict) -> None:
        for c in list(self.clients):
            if c.user_id == user_id:
                self._put(c, msg)

    def to_admins(self, msg: dict) -> None:
        for c in list(self.clients):
            if c.admin:
                self._put(c, msg)

    @property
    def admins_online(self) -> int:
        return sum(1 for c in self.clients if c.admin)


hub = Hub()


async def _notify(db: AsyncDatabase, order_id, event: str) -> None:
    from app.services.orders import public_order  # import tardio evita ciclo

    order = await db.orders.find_one({"_id": order_id})
    if not order:
        return
    public = serialize(public_order(order))
    hub.to_user(str(order["user_id"]), {"type": "order", "event": event, "order": public})

    # Push no celular (mesmo com o app fechado) para quem ativou em Perfil
    text = push.order_text(event, order)
    if text:
        owner = await db.users.find_one({"_id": order["user_id"]}, {"push_tokens": 1, "notify_orders": 1})
        if owner:
            await push.send_to_user(db, owner, text[0], text[1], {"type": "order", "order_id": public["id"]})
    if hub.admins_online:
        user = await db.users.find_one({"_id": order["user_id"]}, {"name": 1})
        hub.to_admins({
            "type": "order",
            "event": event,
            "title": ADMIN_TITLES.get(event, "Pedido"),
            "order": {
                "id": public["id"],
                "number": order["number"],
                "total_cents": order["total_cents"],
                "status": order["status"],
                "status_label": public.get("status_label"),
                "payment_status": order["payment_status"],
                "payment_method": order.get("payment_method"),
                "customer_name": (user or {}).get("name", ""),
                "redeem_points": order.get("redeem_points", 0),
            },
        })


def order_changed(db: AsyncDatabase, order_id, event: str) -> None:
    """Avisa painel e cliente sem atrasar a resposta da requisição (roda em segundo plano)."""
    async def run():
        try:
            await _notify(db, order_id, event)
        except Exception:
            log.exception("Falha ao enviar atualização em tempo real (%s)", event)

    try:
        asyncio.get_running_loop().create_task(run())
    except RuntimeError:
        pass  # fora de um loop (scripts): nada a avisar
