from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.usuario import Usuario
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.usuario import UsuarioOut
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Autenticação"])


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Autentica um colaborador pelo e-mail corporativo e senha, com proteção contra força bruta (UC01 / RNF03)."""
    client_ip = request.client.host if request.client else "local"
    # X-Forwarded-For só é aceito quando a conexão vem de um proxy confiável;
    # caso contrário, um atacante trocaria o cabeçalho para escapar do bloqueio por força bruta.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and client_ip in settings.trusted_proxies_list:
        client_ip = forwarded.split(",")[-1].strip() or client_ip
    return auth_service.login(db, payload, client_ip=client_ip)


@router.get("/me", response_model=UsuarioOut)
def me(
    db: Session = Depends(get_db),
    usuario_atual: Usuario = Depends(get_current_user),
) -> UsuarioOut:
    """Retorna os dados e o perfil do usuário autenticado."""
    return auth_service.montar_usuario_out(db, usuario_atual)
