import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import account, admin, auth, catalog, public, realtime
from app.core.config import settings
from app.core.database import close_client, create_indexes, get_db
from app.services import email, orders, payments

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("santo")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.jwt_secret == "dev-only-change-me":
        log.warning("JWT_SECRET padrão em uso — defina um valor no .env antes de publicar")
    await create_indexes()
    cfg = payments.public_config()
    log.info("Pagamento no app: Pix %s · cartão %s%s", "ATIVO" if cfg["pix_enabled"] else "desativado",
             "ATIVO" if cfg["card_enabled"] else "desativado", " (modo de teste)" if cfg["test_mode"] else "")
    if not payments.enabled():
        log.warning("Mercado Pago não configurado: pedidos ficam aguardando aprovação manual no painel")
    elif not settings.mercadopago_public_key:
        log.warning("MERCADOPAGO_PUBLIC_KEY vazio: o pagamento com cartão no app fica desativado (Pix funciona)")
    if not settings.serpro_enabled:
        log.warning("Serpro não configurado: CPF validado só pelos dígitos e por 1 conta por CPF (sem consulta à Receita)")
    if not email.enabled():
        log.warning("SMTP não configurado: códigos de recuperação de senha aparecerão apenas neste log")
    task = asyncio.create_task(_expire_loop())
    yield
    task.cancel()
    await close_client()


async def _expire_loop():
    """A cada 15 minutos cancela pedidos não pagos no prazo e devolve o estoque."""
    while True:
        try:
            await orders.expire_unpaid(get_db())
        except Exception:
            log.exception("Falha ao expirar pedidos")
        await asyncio.sleep(15 * 60)


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan,
              description="API da SantoPresentesc (moda católica): catálogo, contas, favoritos, pedidos e Santo Club.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("Erro não tratado em %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Erro interno. Tente novamente em instantes."})


@app.get("/api/health", tags=["infra"])
async def health():
    return {"status": "ok"}


for r in (auth.router, catalog.router, account.router, admin.router, public.router, realtime.router):
    app.include_router(r, prefix="/api")
