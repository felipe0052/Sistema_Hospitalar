"""Integração opcional com o Google Agenda (OAuth 2.0 + Calendar API v3, via REST/httpx)."""

import base64
import hashlib
import threading
import uuid
from datetime import UTC, date, datetime, time, timedelta
from urllib.parse import quote, urlencode

import httpx
import jwt
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import Conflito, NaoEncontrado, RegraNegocio
from app.models.evento import Evento
from app.models.google_agenda import EventoGoogle, IntegracaoGoogle
from app.models.usuario import Usuario

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
CALENDAR_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
ESCOPO = "https://www.googleapis.com/auth/calendar.events"
FUSO = "America/Sao_Paulo"
TIMEOUT = 15
_OAUTH_STATE_TYP = "google_oauth_state"

_lock_states = threading.Lock()
_states_usados: dict[str, datetime] = {}


def configurado() -> bool:
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def _exigir_configuracao() -> None:
    if not configurado():
        raise RegraNegocio("A integração com o Google Agenda não está configurada no servidor.")


# ---------- Criptografia do refresh token ----------
def _fernet() -> Fernet:
    chave_dedicada = (settings.GOOGLE_TOKEN_ENCRYPTION_KEY or "").strip()
    if chave_dedicada:
        chave = hashlib.sha256(f"google-agenda-key:{chave_dedicada}".encode()).digest()
    else:
        chave = hashlib.sha256(f"google-agenda:{settings.JWT_SECRET}".encode()).digest()
    return Fernet(base64.urlsafe_b64encode(chave))


def _cifrar(texto: str) -> str:
    return _fernet().encrypt(texto.encode()).decode()


def _decifrar(texto: str) -> str:
    try:
        return _fernet().decrypt(texto.encode()).decode()
    except InvalidToken as exc:
        raise RegraNegocio("Conexão com o Google inválida. Conecte novamente.") from exc


# ---------- Chamadas HTTP (isoladas para facilitar testes) ----------
def _post_form(url: str, data: dict) -> httpx.Response:
    return httpx.post(url, data=data, timeout=TIMEOUT)


def _calendar(metodo: str, token: str, caminho: str = "", corpo: dict | None = None) -> httpx.Response:
    return httpx.request(
        metodo,
        f"{CALENDAR_URL}{caminho}",
        headers={"Authorization": f"Bearer {token}"},
        json=corpo,
        timeout=TIMEOUT,
    )


# ---------- Fluxo OAuth ----------
def _consumir_jti_unico(jti: str, expira_em: datetime) -> bool:
    """Garante que cada state OAuth seja aceito uma única vez (anti-replay)."""
    agora = datetime.now(UTC)
    with _lock_states:
        expirados = [k for k, dt in _states_usados.items() if dt <= agora]
        for k in expirados:
            _states_usados.pop(k, None)
        if jti in _states_usados:
            return False
        _states_usados[jti] = expira_em
        return True


def gerar_url_conexao(usuario: Usuario) -> str:
    _exigir_configuracao()
    # "state" assinado de uso único: vincula o retorno do Google ao usuário e à sessão ativa
    exp = datetime.now(UTC) + timedelta(minutes=10)
    state = jwt.encode(
        {
            "sub": str(usuario.id_usuario),
            "typ": _OAUTH_STATE_TYP,
            "ver": int(usuario.versao_token or 0),
            "jti": uuid.uuid4().hex,
            "exp": exp,
        },
        settings.JWT_SECRET,
        algorithm="HS256",
    )
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": ESCOPO,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state,
    }
    return f"{AUTH_URL}?{urlencode(params)}"


def concluir_conexao(db: Session, code: str, state: str) -> None:
    _exigir_configuracao()
    try:
        payload = jwt.decode(state, settings.JWT_SECRET, algorithms=["HS256"])
        if payload.get("typ") != _OAUTH_STATE_TYP:
            raise ValueError("Tipo de token inválido para state OAuth.")
        id_usuario = int(payload["sub"])
        jti = str(payload.get("jti") or "")
        ver_state = payload.get("ver")
        exp_ts = payload.get("exp")
        if not jti or ver_state is None or exp_ts is None:
            raise ValueError("State OAuth incompleto.")
    except Exception as exc:
        raise RegraNegocio("Solicitação de conexão inválida ou expirada. Tente novamente.") from exc

    expira_em = datetime.fromtimestamp(float(exp_ts), tz=UTC)
    if not _consumir_jti_unico(jti, expira_em):
        raise RegraNegocio("Solicitação de conexão já utilizada ou expirada. Tente novamente.")

    usuario = db.get(Usuario, id_usuario)
    if usuario is None or usuario.status != "ATIVO" or int(usuario.versao_token or 0) != int(ver_state):
        raise RegraNegocio("Sessão inválida ou usuário inativo. Tente novamente.")

    resp = _post_form(
        TOKEN_URL,
        {
            "code": code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
        },
    )
    dados = resp.json() if resp.content else {}
    refresh = dados.get("refresh_token")
    if resp.status_code != 200 or not refresh:
        raise RegraNegocio("O Google não autorizou a conexão. Tente novamente.")

    integracao = db.get(IntegracaoGoogle, id_usuario)
    if integracao is None:
        db.add(IntegracaoGoogle(id_usuario=id_usuario, refresh_token=_cifrar(refresh)))
    else:
        integracao.refresh_token = _cifrar(refresh)
    db.commit()


def _integracao(db: Session, usuario: Usuario) -> IntegracaoGoogle:
    integracao = db.get(IntegracaoGoogle, usuario.id_usuario)
    if integracao is None:
        raise RegraNegocio("Conecte sua conta do Google Agenda primeiro.")
    return integracao


def _access_token(db: Session, integracao: IntegracaoGoogle) -> str:
    resp = _post_form(
        TOKEN_URL,
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "refresh_token": _decifrar(integracao.refresh_token),
            "grant_type": "refresh_token",
        },
    )
    token = (resp.json() if resp.content else {}).get("access_token")
    if resp.status_code != 200 or not token:
        # Acesso revogado/expirado no Google: remove a conexão para o usuário reconectar
        if resp.status_code in (400, 401):
            _apagar_vinculos(db, integracao.id_usuario)
            db.commit()
        raise RegraNegocio("Sua conexão com o Google expirou. Conecte novamente.")
    return token


def _apagar_vinculos(db: Session, id_usuario: int) -> None:
    db.query(EventoGoogle).filter(EventoGoogle.id_usuario == id_usuario).delete()
    db.query(IntegracaoGoogle).filter(IntegracaoGoogle.id_usuario == id_usuario).delete()


def status(db: Session, usuario: Usuario) -> dict:
    conectado = db.get(IntegracaoGoogle, usuario.id_usuario) is not None
    ids = (
        [v.id_evento for v in db.query(EventoGoogle).filter(EventoGoogle.id_usuario == usuario.id_usuario)]
        if conectado
        else []
    )
    integracao = db.get(IntegracaoGoogle, usuario.id_usuario)
    return {
        "configurado": configurado(),
        "conectado": conectado,
        "receber_todos": bool(integracao and integracao.receber_todos == "S"),
        "eventos_adicionados": ids,
    }


def revogar_sem_commit(db: Session, id_usuario: int) -> None:
    """Revoga o refresh token no Google (best-effort) e remove os vínculos locais sem efetuar commit."""
    integracao = db.get(IntegracaoGoogle, id_usuario)
    if integracao is None:
        return
    try:
        _post_form(REVOKE_URL, {"token": _decifrar(integracao.refresh_token)})
    except Exception:  # noqa: BLE001 - revogar é best-effort; a conexão local é removida de qualquer forma
        pass
    _apagar_vinculos(db, id_usuario)


def desconectar(db: Session, usuario: Usuario) -> None:
    integracao = db.get(IntegracaoGoogle, usuario.id_usuario)
    if integracao is None:
        return
    revogar_sem_commit(db, usuario.id_usuario)
    db.commit()


# ---------- Eventos ----------
def _corpo_evento(evento: Evento) -> dict:
    inicio = evento.data_inicio
    fim = evento.data_fim or (inicio + timedelta(hours=1))
    corpo = {
        "summary": evento.titulo,
        "start": {"dateTime": inicio.isoformat(), "timeZone": FUSO},
        "end": {"dateTime": fim.isoformat(), "timeZone": FUSO},
        "source": {"title": "Intranet Decós", "url": settings.FRONTEND_URL},
    }
    if evento.descricao:
        corpo["description"] = evento.descricao
    if evento.local:
        corpo["location"] = evento.local
    return corpo


def adicionar_evento(db: Session, usuario: Usuario, id_evento: int) -> None:
    _exigir_configuracao()
    evento = db.query(Evento).filter(Evento.id_evento == id_evento).first()
    if evento is None:
        raise NaoEncontrado("Evento não encontrado.")
    token = _access_token(db, _integracao(db, usuario))
    _enviar(db, usuario.id_usuario, evento, token)
    db.commit()


def _enviar(db: Session, id_usuario: int, evento: Evento, token: str) -> bool:
    """Cria ou atualiza o evento na agenda do usuário. Devolve True se criou uma cópia nova."""
    vinculo = (
        db.query(EventoGoogle)
        .filter(EventoGoogle.id_usuario == id_usuario, EventoGoogle.id_evento == evento.id_evento)
        .first()
    )
    if vinculo is not None:
        resp = _calendar("PUT", token, f"/{quote(vinculo.google_event_id, safe='')}", _corpo_evento(evento))
        if resp.status_code == 200:
            return False
        if resp.status_code not in (404, 410):
            raise RegraNegocio("Não foi possível atualizar o evento no Google Agenda.")
        db.delete(vinculo)  # apagado manualmente no Google: recria abaixo
        db.flush()

    resp = _calendar("POST", token, "", _corpo_evento(evento))
    if resp.status_code not in (200, 201):
        raise RegraNegocio("Não foi possível adicionar o evento ao Google Agenda.")
    db.add(EventoGoogle(id_usuario=id_usuario, id_evento=evento.id_evento, google_event_id=resp.json()["id"]))
    db.flush()
    return True


_sincronizando: set[int] = set()
_trava_sincronizacao = threading.Lock()


def sincronizar(db: Session, usuario: Usuario) -> dict:
    """Botão "Sincronizar eventos": envia ao Google os eventos de hoje em diante que ainda não estão na agenda.

    Nunca duplica (o vínculo EVENTOS_GOOGLE evita), continua se um evento falhar e devolve um resumo.
    """
    _exigir_configuracao()
    with _trava_sincronizacao:
        if usuario.id_usuario in _sincronizando:
            raise Conflito("Sincronização em andamento.")
        _sincronizando.add(usuario.id_usuario)
    try:
        integracao = _integracao(db, usuario)
        try:
            token = _access_token(db, integracao)
        except RegraNegocio as exc:
            raise Conflito("Reconecte sua conta do Google Agenda.") from exc

        ja_enviados = {
            v.id_evento for v in db.query(EventoGoogle).filter(EventoGoogle.id_usuario == usuario.id_usuario)
        }
        inicio_hoje = datetime.combine(date.today(), time.min)
        futuros = db.query(Evento).filter(Evento.data_inicio >= inicio_hoje).order_by(Evento.data_inicio).all()

        resumo: dict = {"criados": 0, "atualizados": 0, "sem_alteracao": 0, "erros": []}
        for evento in futuros:
            if evento.id_evento in ja_enviados:
                resumo["sem_alteracao"] += 1  # edições já são propagadas por sincronizar_atualizacao
                continue
            try:
                _enviar(db, usuario.id_usuario, evento, token)
                db.commit()
                resumo["criados"] += 1
            except Exception as exc:  # noqa: BLE001 - um evento com falha não interrompe os demais
                db.rollback()
                mensagem = exc.detail if isinstance(exc, RegraNegocio) else "Falha ao enviar o evento."
                resumo["erros"].append({"id_evento": evento.id_evento, "mensagem": mensagem})
        return resumo
    finally:
        _sincronizando.discard(usuario.id_usuario)


def definir_receber_todos(db: Session, usuario: Usuario, ativo: bool) -> int:
    """Liga/desliga o envio automático. Ao ligar, envia agora os eventos futuros que ainda não estão na agenda."""
    _exigir_configuracao()
    integracao = _integracao(db, usuario)
    integracao.receber_todos = "S" if ativo else "N"
    novos = 0
    if ativo:
        token = _access_token(db, integracao)
        ja_enviados = {
            v.id_evento for v in db.query(EventoGoogle).filter(EventoGoogle.id_usuario == usuario.id_usuario)
        }
        futuros = db.query(Evento).filter(Evento.data_inicio >= datetime.now()).order_by(Evento.data_inicio).all()
        for evento in futuros:
            if evento.id_evento not in ja_enviados and _enviar(db, usuario.id_usuario, evento, token):
                novos += 1
    db.commit()
    return novos


def sincronizar_criacao(db: Session, evento: Evento) -> None:
    """Evento novo na Intranet: envia para usuários ATIVOS que ativaram "receber todos os eventos" (best-effort)."""
    if not configurado():
        return
    integracoes_ativas = (
        db.query(IntegracaoGoogle)
        .join(Usuario, Usuario.id_usuario == IntegracaoGoogle.id_usuario)
        .filter(IntegracaoGoogle.receber_todos == "S", Usuario.status == "ATIVO")
        .all()
    )
    for integracao in integracoes_ativas:
        try:
            _enviar(db, integracao.id_usuario, evento, _access_token(db, integracao))
            db.commit()
        except Exception:  # noqa: BLE001 - falha na agenda de um usuário não pode quebrar a criação do evento
            db.rollback()


def remover_evento(db: Session, usuario: Usuario, id_evento: int) -> None:
    vinculo = (
        db.query(EventoGoogle)
        .filter(EventoGoogle.id_usuario == usuario.id_usuario, EventoGoogle.id_evento == id_evento)
        .first()
    )
    if vinculo is None:
        return
    token = _access_token(db, _integracao(db, usuario))
    resp = _calendar("DELETE", token, f"/{quote(vinculo.google_event_id, safe='')}")
    if resp.status_code not in (200, 204, 404, 410):
        raise RegraNegocio("Não foi possível remover o evento do Google Agenda.")
    db.delete(vinculo)
    db.commit()


# ---------- Sincronização quando o evento muda na Intranet (best-effort) ----------
def _para_cada_vinculo(db: Session, id_evento: int, acao) -> None:
    for vinculo in db.query(EventoGoogle).filter(EventoGoogle.id_evento == id_evento).all():
        usuario = db.get(Usuario, vinculo.id_usuario)
        if usuario is None or usuario.status != "ATIVO":
            continue
        integracao = db.get(IntegracaoGoogle, vinculo.id_usuario)
        if integracao is None:
            continue
        try:
            acao(vinculo, _access_token(db, integracao))
        except Exception:  # noqa: BLE001 - falha na agenda de um usuário não pode quebrar a edição do evento
            db.rollback()


def sincronizar_atualizacao(db: Session, evento: Evento) -> None:
    if not configurado():
        return
    corpo = _corpo_evento(evento)
    _para_cada_vinculo(
        db, evento.id_evento, lambda v, t: _calendar("PUT", t, f"/{quote(v.google_event_id, safe='')}", corpo)
    )


def sincronizar_exclusao(db: Session, id_evento: int) -> None:
    """Remove as cópias do Google. Deve ser chamado antes de excluir o evento (FK com EVENTOS_GOOGLE)."""
    if configurado():
        _para_cada_vinculo(
            db, id_evento, lambda v, t: _calendar("DELETE", t, f"/{quote(v.google_event_id, safe='')}")
        )
    db.query(EventoGoogle).filter(EventoGoogle.id_evento == id_evento).delete()
