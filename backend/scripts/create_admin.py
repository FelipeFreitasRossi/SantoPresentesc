"""Cria (ou promove) um usuário administrador.

Uso (dentro de backend/):  python -m scripts.create_admin email@loja.com "Nome" 'SenhaForte123'
"""
import asyncio
import sys

from app.core.database import close_client, get_db
from app.core.security import hash_password
from app.core.utils import now


async def main(email: str, name: str, password: str) -> None:
    db = get_db()
    await db.users.update_one(
        {"email": email.lower()},
        {"$set": {"role": "admin", "name": name, "password_hash": hash_password(password), "active": True},
         "$setOnInsert": {"loyalty": {"points": 0, "lifetime_points": 0}, "created_at": now()}},
        upsert=True)
    print(f"Administrador pronto: {email}")
    await close_client()


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    asyncio.run(main(*sys.argv[1:]))
