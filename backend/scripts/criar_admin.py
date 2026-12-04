"""Script seguro de provisionamento do administrador inicial em produção (sem senhas hardcoded).

Uso interativo:
    python -m scripts.criar_admin

Uso automatizado (CI/CD / provisionamento):
    ADMIN_NOME="Administrador TI" ADMIN_EMAIL="admin@hospital.com.br" ADMIN_SENHA="<senha-forte>" \
        python -m scripts.criar_admin
"""

import getpass
import os
import sys
from datetime import UTC, datetime

from sqlalchemy import func

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import gerar_hash_senha
from app.models.usuario import Usuario
from app.schemas.usuario import validar_regra_senha


def _obter_campo(env_var: str, prompt: str, padrao: str | None = None) -> str:
    valor = os.getenv(env_var, "").strip()
    if valor:
        return valor
    sufixo = f" [{padrao}]" if padrao else ""
    entrada = input(f"{prompt}{sufixo}: ").strip()
    return entrada or (padrao or "")


def _obter_senha() -> str:
    senha_env = os.getenv("ADMIN_SENHA", "")
    if senha_env:
        return validar_regra_senha(senha_env)

    senha = getpass.getpass("Senha forte do administrador (mín. 8 caracteres, letra e número): ")
    confirmacao = getpass.getpass("Confirme a senha: ")
    if senha != confirmacao:
        raise ValueError("As senhas informadas não conferem.")
    return validar_regra_senha(senha)


def criar_ou_promover_admin() -> None:
    nome = _obter_campo("ADMIN_NOME", "Nome completo do administrador", "Administrador do Sistema")
    email = _obter_campo("ADMIN_EMAIL", "E-mail corporativo do administrador").lower()
    if not email or "@" not in email:
        raise ValueError("Informe um e-mail corporativo válido.")

    senha = _obter_senha()
    senha_hash = gerar_hash_senha(senha)

    if settings.DATABASE_URL.startswith("sqlite"):
        Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        usuario = db.query(Usuario).filter(func.lower(Usuario.email) == email).first()
        if usuario is None:
            usuario = Usuario(
                nome=nome,
                email=email,
                senha_hash=senha_hash,
                cargo="Administrador de Sistemas",
                perfil="ADMIN",
                status="ATIVO",
                versao_token=0,
            )
            db.add(usuario)
            acao = "criado"
        else:
            usuario.nome = nome or usuario.nome
            usuario.senha_hash = senha_hash
            usuario.perfil = "ADMIN"
            usuario.status = "ATIVO"
            usuario.versao_token = (usuario.versao_token or 0) + 1
            usuario.data_atualizacao = datetime.now(UTC)
            acao = "atualizado (sessões anteriores revogadas)"

        db.commit()
        print(f"Administrador '{email}' {acao} com sucesso.")
    finally:
        db.close()


if __name__ == "__main__":
    try:
        criar_ou_promover_admin()
    except ValueError as exc:
        print(f"Erro de validação: {exc}", file=sys.stderr)
        sys.exit(1)
