"""WebSocket de atualizações em tempo real: /api/ws?token=<JWT>."""
import asyncio
import contextlib

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.database import get_db
from app.core.security import decode_access_token
from app.services.realtime import hub

router = APIRouter(tags=["tempo real"])
PING_SECONDS = 25


@router.websocket("/ws")
async def updates(websocket: WebSocket, token: str = ""):
    # O navegador não deixa mandar cabeçalho Authorization no WebSocket: o token vem na URL
    try:
        payload = decode_access_token(token)
        user = await get_db().users.find_one({"_id": ObjectId(payload["sub"])}, {"role": 1, "active": 1})
    except (jwt.PyJWTError, InvalidId, KeyError):
        user = None
    if not user or not user.get("active", True):
        await websocket.close(code=4401)  # sessão inválida: o app não insiste
        return

    await websocket.accept()
    client = hub.add(websocket, str(user["_id"]), user.get("role") == "admin")
    await websocket.send_json({"type": "hello", "admin": client.admin})

    async def sender():
        while True:
            try:
                msg = await asyncio.wait_for(client.queue.get(), timeout=PING_SECONDS)
            except asyncio.TimeoutError:
                msg = {"type": "ping"}  # mantém a conexão viva (proxies derrubam conexões paradas)
            await websocket.send_json(msg)

    async def receiver():
        while True:
            await websocket.receive_text()  # o cliente só manda "ping"; serve para detectar a desconexão

    tasks = [asyncio.create_task(sender()), asyncio.create_task(receiver())]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    except WebSocketDisconnect:
        pass
    finally:
        hub.remove(client)
        for t in tasks:
            t.cancel()
            with contextlib.suppress(BaseException):
                await t
        with contextlib.suppress(Exception):
            await websocket.close()
