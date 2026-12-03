import threading
from datetime import UTC, datetime, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.escopo import listar_setores_liderados
from app.core.exceptions import MuitasTentativas, NaoAutorizado
from app.core.security import criar_token, gerar_hash_senha, verificar_senha
from app.models.usuario import Usuario
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.usuario import SetorLideradoOut, UsuarioOut

MSG_LOGIN_INVALIDO = "E-mail ou senha inválidos. Procure o ADMIN."
MAX_TENTATIVAS_LOGIN = 5
JANELA_BLOQUEIO_MINUTOS = 15
MAX_CHAVES_MEMORIA = 10_000

# Hash fictício pré-calculado para equalizar tempo de resposta quando o e-mail não existe (anti-enumeração)
_HASH_DUMMY = gerar_hash_senha("dummy-equalizacao-tempo-login-decos")

_lock_tentativas = threading.Lock()
_tentativas_falhas: dict[str, list[datetime]] = {}


def limpar_tentativas_login() -> None:
    """Limpa o registro em memória de tentativas de login (útil para testes e manutenção)."""
    with _lock_tentativas:
        _tentativas_falhas.clear()


def _chave_tentativa(email_norm: str, _client_ip: str | None = None) -> str:
    # Chave baseada exclusivamente no e-mail normalizado para impedir bypass via spoofing de IP / X-Forwarded-For
    return email_norm


def _podar_memoria_se_necessario(limite: datetime) -> None:
    if len(_tentativas_falhas) < MAX_CHAVES_MEMORIA:
        return
    expiradas = [k for k, datas in _tentativas_falhas.items() if not any(dt >= limite for dt in datas)]
    for k in expiradas:
        _tentativas_falhas.pop(k, None)
    if len(_tentativas_falhas) >= MAX_CHAVES_MEMORIA:
        # Remove as chaves mais antigas caso ainda exceda o teto
        ordenadas = sorted(_tentativas_falhas.items(), key=lambda kv: max(kv[1]) if kv[1] else limite)
        for k, _ in ordenadas[: len(_tentativas_falhas) - MAX_CHAVES_MEMORIA + 1]:
            _tentativas_falhas.pop(k, None)


def _verificar_bloqueio_forca_bruta(chave: str, agora: datetime) -> None:
    limite = agora - timedelta(minutes=JANELA_BLOQUEIO_MINUTOS)
    with _lock_tentativas:
        historico = [dt for dt in _tentativas_falhas.get(chave, []) if dt >= limite]
        if historico:
            _tentativas_falhas[chave] = historico
        else:
            _tentativas_falhas.pop(chave, None)

        if len(historico) >= MAX_TENTATIVAS_LOGIN:
            raise MuitasTentativas(
                "Muitas tentativas de autenticação inválidas. Aguarde 15 minutos e tente novamente."
            )


def _registrar_falha_login(chave: str, agora: datetime) -> None:
    limite = agora - timedelta(minutes=JANELA_BLOQUEIO_MINUTOS)
    with _lock_tentativas:
        _podar_memoria_se_necessario(limite)
        historico = [dt for dt in _tentativas_falhas.get(chave, []) if dt >= limite]
        historico.append(agora)
        _tentativas_falhas[chave] = historico


def _limpar_falhas_chave(chave: str) -> None:
    with _lock_tentativas:
        _tentativas_falhas.pop(chave, None)


def montar_usuario_out(db: Session, usuario: Usuario) -> UsuarioOut:
    out = UsuarioOut.model_validate(usuario)
    out.setores_liderados = [
        SetorLideradoOut.model_validate(s) for s in listar_setores_liderados(db, usuario)
    ]
    return out


def login(
    db: Session,
    dados: LoginRequest,
    client_ip: str | None = None,
    agora: datetime | None = None,
) -> TokenResponse:
    email_normalizado = dados.email.strip().lower()
    instante = agora or datetime.now(UTC)
    chave = _chave_tentativa(email_normalizado, client_ip)

    _verificar_bloqueio_forca_bruta(chave, instante)

    usuario = (
        db.query(Usuario)
        .options(joinedload(Usuario.setor))
        .filter(func.lower(Usuario.email) == email_normalizado)
        .first()
    )

    hash_para_verificar = usuario.senha_hash if usuario is not None else _HASH_DUMMY
    senha_confere = verificar_senha(dados.senha, hash_para_verificar)

    if usuario is None or not senha_confere or usuario.status == "INATIVO":
        _registrar_falha_login(chave, instante)
        raise NaoAutorizado(MSG_LOGIN_INVALIDO)

    _limpar_falhas_chave(chave)

    token = criar_token(usuario)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        usuario=montar_usuario_out(db, usuario),
    )
