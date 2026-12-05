"""Envio de e-mail por SMTP (ex.: Gmail com senha de app, Zoho, Hostinger, SendGrid SMTP)."""
import asyncio
import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

log = logging.getLogger("santo.email")


def enabled() -> bool:
    return bool(settings.smtp_host and settings.smtp_user)


def _send_sync(to: str, subject: str, text: str, html: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=20) as s:
            s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as s:
            if settings.smtp_starttls:
                s.starttls()
            s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)


async def send(to: str, subject: str, text: str, html: str) -> bool:
    if not enabled():
        log.warning("SMTP não configurado. E-mail para %s não enviado. Conteúdo:\n%s", to, text)
        return False
    try:
        await asyncio.to_thread(_send_sync, to, subject, text, html)
        return True
    except Exception:
        log.exception("Falha ao enviar e-mail para %s", to)
        return False


def reset_code_email(name: str, code: str) -> tuple[str, str, str]:
    subject = "Seu código para redefinir a senha — SantoPresentesc"
    text = (f"Olá, {name}!\n\nSeu código para redefinir a senha é: {code}\n"
            "Ele vale por 15 minutos. Se não foi você que pediu, ignore este e-mail.\n\nSantoPresentesc")
    html = f"""
    <div style="font-family:Arial,sans-serif;background:#F5F5EF;padding:32px">
      <div style="max-width:460px;margin:auto;background:#FCFCF8;border-radius:16px;padding:28px;border:1px solid #ECE7DC">
        <p style="color:#8F3013;letter-spacing:3px;font-size:11px;font-weight:bold;margin:0">SANTOPRESENTESC</p>
        <h2 style="color:#1C1815;font-family:Georgia,serif;font-weight:normal">Redefinir senha</h2>
        <p style="color:#4A423D">Olá, {name}! Use o código abaixo no app. Ele vale por 15 minutos.</p>
        <p style="font-size:32px;letter-spacing:10px;font-weight:bold;color:#8F3013;text-align:center;margin:24px 0">{code}</p>
        <p style="color:#7A716B;font-size:12px">Se não foi você que pediu, ignore este e-mail. Sua senha continua a mesma.</p>
      </div>
    </div>"""
    return subject, text, html
