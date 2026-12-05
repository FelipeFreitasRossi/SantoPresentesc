"""Rotas públicas sem login: webhook do Mercado Pago, página de retorno do pagamento e imagens."""
import logging

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import HTMLResponse, Response
from pymongo.asynchronous.database import AsyncDatabase

from app.api.deps import db_dep
from app.services import payments

router = APIRouter(tags=["público"])
log = logging.getLogger("santo.webhook")


@router.get("/payments/config")
async def payments_config():
    """Dados públicos do pagamento (a chave pública do Mercado Pago é feita para ficar no app)."""
    return payments.public_config()


@router.post("/payments/webhook")
async def mercadopago_webhook(request: Request, db: AsyncDatabase = Depends(db_dep)):
    q = request.query_params
    try:
        body = await request.json()
    except Exception:
        body = {}
    data_id = q.get("data.id") or q.get("id") or str((body.get("data") or {}).get("id") or "") or None
    topic = q.get("type") or q.get("topic") or body.get("type")
    if not payments.valid_signature(request.headers.get("x-signature"), request.headers.get("x-request-id"), q.get("data.id") or data_id):
        log.warning("Webhook com assinatura inválida (data.id=%s)", data_id)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Assinatura inválida")
    try:
        await payments.handle_webhook(db, topic, data_id)
    except Exception:
        log.exception("Erro ao processar webhook %s", data_id)
    return {"ok": True}  # 200 rápido: o Mercado Pago reenvia se não receber


_RETURN_TEXT = {
    "approved": ("Pagamento aprovado!", "Obrigado pela compra. Volte ao app para acompanhar o seu pedido."),
    "pending": ("Pagamento em processamento", "Assim que o Mercado Pago confirmar, o pedido é atualizado no app."),
    "failure": ("Pagamento não concluído", "Volte ao app para tentar novamente. Seu pedido continua reservado por algumas horas."),
}


@router.get("/payments/return", response_class=HTMLResponse)
async def payment_return(status: str = "pending"):
    title, text = _RETURN_TEXT.get(status, _RETURN_TEXT["pending"])
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title></head>
<body style="margin:0;font-family:Arial,sans-serif;background:#F5F5EF;display:flex;min-height:100vh;align-items:center;justify-content:center">
<div style="max-width:420px;padding:32px;text-align:center">
<p style="color:#8F3013;letter-spacing:3px;font-size:11px;font-weight:bold">SANTOPRESENTESC</p>
<h1 style="font-family:Georgia,serif;font-weight:normal;color:#1C1815">{title}</h1>
<p style="color:#4A423D;line-height:1.5">{text}</p>
<p style="color:#7A716B;font-size:13px">Você já pode fechar esta janela.</p>
</div></body></html>"""


@router.get("/images/{image_id}")
async def get_image(image_id: str, db: AsyncDatabase = Depends(db_dep)):
    try:
        doc = await db.images.find_one({"_id": ObjectId(image_id)})
    except (InvalidId, TypeError):
        doc = None
    if not doc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imagem não encontrada")
    return Response(content=bytes(doc["data"]), media_type=doc.get("content_type", "image/jpeg"),
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})
