from pathlib import Path
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    # Lê backend/.env de onde quer que o servidor seja iniciado; "utf-8-sig" aceita arquivos salvos no Bloco de Notas (com BOM)
    model_config = SettingsConfigDict(env_file=(".env", str(_ENV_FILE)), env_file_encoding="utf-8-sig", extra="ignore")

    app_name: str = "SantoPresentesc API"
    # Endereço público da API (ex.: https://api.santopresentesc.com.br). Usado no retorno do pagamento e no webhook.
    public_url: str = "http://localhost:8000"

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "santopresentesc"

    jwt_secret: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7

    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
    # Painel administrativo (pasta admin/, React). Em produção: a URL onde o painel foi publicado.
    admin_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Fidelidade (cartão único Santo Club). Pontos são trocados só por produtos — nunca por desconto.
    loyalty_welcome_bonus: int = 100
    loyalty_points_per_real: float = 1.0

    # Frete — tabela usada quando o Melhor Envio não está configurado
    shipping_standard_cents: int = 1990
    shipping_express_cents: int = 3490
    shipping_free_from_cents: int = 29900

    # Melhor Envio (frete real por CEP)
    melhorenvio_token: str = ""
    melhorenvio_sandbox: bool = True
    melhorenvio_from_cep: str = ""  # CEP de onde a loja despacha
    melhorenvio_contact_email: str = "contato@santopresentesc.com.br"
    melhorenvio_services: str = "1,2"  # 1 = PAC, 2 = SEDEX (Correios)
    package_width_cm: int = 25
    package_height_cm: int = 5
    package_length_cm: int = 30

    # Mercado Pago — Checkout Transparente: Pix (QR Code) e cartão de crédito dentro do app; boleto nunca.
    mercadopago_access_token: str = ""  # secreto: só no servidor
    mercadopago_public_key: str = ""  # público: o app usa para proteger os dados do cartão (tokenização)
    mercadopago_webhook_secret: str = ""
    mercadopago_test_mode: bool = False  # true enquanto usar as credenciais de teste (mostra o aviso no app)
    store_statement_descriptor: str = "SANTOPRESENTE"
    max_installments: int = 6
    pix_expiration_minutes: int = 30
    max_card_attempts: int = 5  # por pedido (evita teste de cartões roubados)

    # Notificações push (Expo). Opcional: só se ativar "Enhanced security" no painel do Expo.
    expo_access_token: str = ""

    # Verificação de CPF na Receita Federal (API Consulta CPF do Serpro — serviço pago por consulta).
    # Sem chaves, o CPF é validado pelos dígitos verificadores e cada CPF só pode ter uma conta.
    serpro_consumer_key: str = ""
    serpro_consumer_secret: str = ""
    serpro_token_url: str = "https://gateway.apiserpro.serpro.gov.br/token"
    # Endereço da consulta (v3: CPF + data de nascimento DDMMAAAA). Confira no portal do Serpro e ajuste se preciso.
    serpro_cpf_url: str = "https://gateway.apiserpro.serpro.gov.br/consulta-cpf-df/v3/cpf/{cpf}/{nascimento}"

    # Pedidos não pagos são cancelados (e o estoque volta) depois deste prazo
    order_payment_timeout_hours: int = 48

    # E-mail (recuperação de senha). Sem SMTP configurado o código aparece no log do servidor.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "SantoPresentesc <nao-responda@santopresentesc.com.br>"
    smtp_starttls: bool = True

    # Imagens enviadas pelo painel
    max_image_mb: int = 5

    @property
    def cors_list(self) -> list[str]:
        raw = f"{self.cors_origins},{self.admin_origins}"
        return list(dict.fromkeys(o.strip().rstrip("/") for o in raw.split(",") if o.strip()))

    @property
    def serpro_enabled(self) -> bool:
        return bool(self.serpro_consumer_key and self.serpro_consumer_secret)

    @property
    def public_base(self) -> str:
        return self.public_url.rstrip("/")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
