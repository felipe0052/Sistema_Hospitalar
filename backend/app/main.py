import os
from pathlib import Path

from fastapi import Depends, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import models  # noqa: F401
from app.core.config import settings
from app.core.database import Base, engine, get_db
from app.core.exceptions import registrar_exception_handlers
from app.routers import api_router

settings.validar_seguranca()

# Se estiver rodando em SQLite local (desenvolvimento sem container Oracle), garante tabelas criadas.
if settings.DATABASE_URL.startswith("sqlite"):
    Base.metadata.create_all(bind=engine)
    if os.getenv("SEED_ON_START", "").lower() == "true":
        from scripts.seed_usuarios import executar_seed

        executar_seed()

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="Intranet Hospitalar Decós Corporativa — API",
    description="API REST para autenticação, controle de acesso e módulos corporativos do Hospital Decós.",
    version="1.0.0",
    docs_url=None if settings.em_producao else "/docs",
    redoc_url=None if settings.em_producao else "/redoc",
    openapi_url=None if settings.em_producao else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def adicionar_headers_seguranca(request: Request, call_next) -> Response:
    response: Response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if settings.em_producao:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith(("/api/v1/auth", "/api/v1/usuarios")):
        response.headers.setdefault("Cache-Control", "no-store")
        response.headers.setdefault("Pragma", "no-cache")
    return response


registrar_exception_handlers(app)


@app.get("/api/v1/health", tags=["Saúde"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Verifica a saúde da API e a conectividade com o banco de dados (§7.11)."""
    bind = db.get_bind()
    eh_sqlite = bind.dialect.name == "sqlite" if bind is not None else settings.DATABASE_URL.startswith("sqlite")
    sql = "SELECT 1" if eh_sqlite else "SELECT 1 FROM DUAL"
    db.execute(text(sql))
    return {"status": "ok", "banco": "ok"}


app.include_router(api_router, prefix="/api/v1")
