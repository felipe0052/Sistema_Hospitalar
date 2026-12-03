from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_optional_user, require_roles
from app.models.usuario import Usuario
from app.schemas.aviso import (
    AvisoIn,
    AvisoOut,
    PaginadoAvisosOut,
    PaginadoAvisosResumoOut,
)
from app.services import aviso_service

router = APIRouter(prefix="/avisos", tags=["Avisos e Notícias"])


@router.get("", response_model=PaginadoAvisosResumoOut)
def listar_avisos(
    busca: str | None = Query(default=None, description="Busca por título ou conteúdo"),
    categoria: str | None = Query(
        default=None,
        description="Filtro por categoria (NOTICIA, COMUNICADO, PROMOCAO, MUDANCA_SETOR, DESTAQUE_CORPORATIVO)",
    ),
    destaque: bool | None = Query(default=None, description="Filtro por destaque (true/false)"),
    id_setor: int | None = Query(default=None, description="Filtro por ID do setor"),
    pagina: int = Query(default=1, ge=1, description="Número da página"),
    tamanho: int = Query(default=20, ge=1, le=100, description="Itens por página (máx. 100)"),
    db: Session = Depends(get_db),
    usuario_atual: Usuario | None = Depends(get_optional_user),
) -> PaginadoAvisosResumoOut:
    """Lista apenas avisos vigentes com paginação e filtros (UC05)."""
    return aviso_service.listar_avisos(
        db=db,
        busca=busca,
        categoria=categoria,
        destaque=destaque,
        pagina=pagina,
        tamanho=tamanho,
        id_setor=id_setor,
        usuario_atual=usuario_atual,
    )


@router.get("/gestao", response_model=PaginadoAvisosOut)
def listar_avisos_gestao(
    busca: str | None = Query(default=None, description="Busca por título ou conteúdo"),
    categoria: str | None = Query(
        default=None,
        description="Filtro por categoria (NOTICIA, COMUNICADO, PROMOCAO, MUDANCA_SETOR, DESTAQUE_CORPORATIVO)",
    ),
    destaque: bool | None = Query(default=None, description="Filtro por destaque (true/false)"),
    incluir_expirados: bool = Query(
        default=False,
        description="Se true, inclui avisos cuja data de expiração já venceu",
    ),
    id_setor: int | None = Query(default=None, description="Filtro por ID do setor"),
    pagina: int = Query(default=1, ge=1, description="Número da página"),
    tamanho: int = Query(default=20, ge=1, le=100, description="Itens por página (máx. 100)"),
    db: Session = Depends(get_db),
    _gestor: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> PaginadoAvisosOut:
    """Lista avisos para gestão corporativa, permitindo incluir expirados (UC04)."""
    return aviso_service.listar_avisos_gestao(
        db=db,
        busca=busca,
        categoria=categoria,
        destaque=destaque,
        incluir_expirados=incluir_expirados,
        pagina=pagina,
        tamanho=tamanho,
        id_setor=id_setor,
    )


@router.get("/{id_aviso}", response_model=AvisoOut)
def obter_aviso(
    id_aviso: int,
    db: Session = Depends(get_db),
    usuario_atual: Usuario | None = Depends(get_optional_user),
) -> AvisoOut:
    """Obtém os detalhes completos de um aviso pelo ID (UC05)."""
    return aviso_service.obter_aviso(db, id_aviso, usuario_atual)


@router.post("", response_model=AvisoOut, status_code=status.HTTP_201_CREATED)
def criar_aviso(
    payload: AvisoIn,
    db: Session = Depends(get_db),
    usuario_atual: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> AvisoOut:
    """Publica um novo aviso ou notícia no mural (UC04)."""
    return aviso_service.criar_aviso(db, payload, usuario_atual)


@router.put("/{id_aviso}", response_model=AvisoOut)
def atualizar_aviso(
    id_aviso: int,
    payload: AvisoIn,
    db: Session = Depends(get_db),
    usuario_atual: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> AvisoOut:
    """Atualiza um aviso existente (UC04)."""
    return aviso_service.atualizar_aviso(db, id_aviso, payload, usuario_atual)


@router.delete("/{id_aviso}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_aviso(
    id_aviso: int,
    db: Session = Depends(get_db),
    _usuario_atual: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> Response:
    """Exclui fisicamente um aviso do mural (UC04)."""
    aviso_service.excluir_aviso(db, id_aviso)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{id_aviso}/imagem", response_model=AvisoOut)
def enviar_imagem_aviso(
    id_aviso: int,
    imagem: UploadFile = File(...),
    db: Session = Depends(get_db),
    usuario_atual: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> AvisoOut:
    # Rota síncrona de propósito: o reprocessamento com Pillow usa CPU e roda no threadpool.
    limite = settings.AVISOS_IMAGEM_MAX_MB * 1024 * 1024
    conteudo = imagem.file.read(limite + 1)  # lê no máximo limite+1 bytes: detecta excesso sem carregar tudo
    return aviso_service.salvar_imagem_aviso(db, id_aviso, conteudo, usuario_atual)


@router.get("/{id_aviso}/imagem")
def obter_imagem_aviso(
    id_aviso: int,
    request: Request,
    db: Session = Depends(get_db),
    usuario_atual: Usuario | None = Depends(get_optional_user),
) -> Response:
    conteudo, mime, etag, publico = aviso_service.abrir_imagem_aviso(db, id_aviso, usuario_atual)
    cabecalhos = {"ETag": etag, "Cache-Control": "public, no-cache" if publico else "private, no-cache"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=cabecalhos)
    return Response(content=conteudo, media_type=mime, headers=cabecalhos)


@router.delete("/{id_aviso}/imagem", status_code=status.HTTP_204_NO_CONTENT)
def remover_imagem_aviso(
    id_aviso: int,
    db: Session = Depends(get_db),
    _usuario_atual: Usuario = Depends(require_roles("ADMIN", "RH", "MARKETING")),
) -> Response:
    aviso_service.remover_imagem_aviso(db, id_aviso)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
