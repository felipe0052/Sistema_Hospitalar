from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

SEGREDOS_JWT_PADRAO = frozenset(
    {
        "troque-por-um-valor-grande-e-aleatorio",
        "intranet-decos-jwt-secret-key-2026-corporativo-seguro",
        "dev-only-jwt-secret-nao-usar-em-producao",
    }
)

SENHAS_BANCO_PADRAO = ("decos123", "oracle123")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # development | production (também aceita alias legado ENVIRONMENT).
    # Em produção: /docs desligado, HSTS ativo, segredo forte obrigatório e seed bloqueado.
    APP_ENV: str = Field(default="development", validation_alias=AliasChoices("APP_ENV", "ENVIRONMENT"))
    # IPs de proxies reversos confiáveis; só deles o cabeçalho X-Forwarded-For é aceito.
    TRUSTED_PROXIES: str = ""
    DATABASE_URL: str = "sqlite:///:memory:"
    JWT_SECRET: str = "dev-only-jwt-secret-nao-usar-em-producao"
    JWT_EXPIRES_MINUTES: int = 480
    CORS_ORIGINS: str = "http://localhost:5173"
    UPLOAD_DIR: str = "./uploads"
    UPLOAD_MAX_MB: int = 20
    DOCUMENTOS_MAX_MB: int = 10
    AVISOS_IMAGEM_MAX_MB: int = 5
    STORAGE_BACKEND: str = "local"

    # Integração Google Agenda (OAuth 2.0). O secret também é lido da variável legada "chave_google".
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = Field(default="", validation_alias=AliasChoices("GOOGLE_CLIENT_SECRET", "chave_google"))
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/google-agenda/callback"
    GOOGLE_TOKEN_ENCRYPTION_KEY: str = ""
    FRONTEND_URL: str = "http://localhost:5173"

    # Object Storage S3 / OCI (Semana 3/4)
    S3_ENDPOINT_URL: str = ""
    S3_BUCKET: str = "intranet-decos-pops"
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_REGION: str = "sa-saopaulo-1"

    # Semanas 5-6
    GEMINI_API_KEY: str = ""
    IA_MODELO_CHAT: str = "gemini-2.5-flash"
    # Embeddings locais de 384 dimensões (= VECTOR(384)). "auto": sentence-transformers se instalado, senão hashing.
    IA_MODELO_EMBEDDING: str = "sentence-transformers/all-MiniLM-L6-v2"
    IA_EMBEDDING_BACKEND: str = "auto"  # auto | local | hash
    IA_TIMEOUT_SEGUNDOS: int = 20

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def trusted_proxies_list(self) -> set[str]:
        return {ip.strip() for ip in self.TRUSTED_PROXIES.split(",") if ip.strip()}

    @property
    def em_producao(self) -> bool:
        env = self.APP_ENV.strip().lower()
        return env in ("prod", "production", "producao") or "https://" in self.CORS_ORIGINS

    def validar_seguranca(self) -> None:
        """Impede inicialização em produção com segredos padrão/fracos, CORS curinga ou banco inseguro."""
        if not self.em_producao:
            return

        segredo = (self.JWT_SECRET or "").strip()
        if not segredo or segredo in SEGREDOS_JWT_PADRAO or len(segredo) < 32:
            raise RuntimeError(
                "JWT_SECRET ausente, padrão ou com menos de 32 caracteres em produção. "
                "Defina um valor aleatório forte."
            )

        if any(origin == "*" for origin in self.cors_origins_list):
            raise RuntimeError("CORS_ORIGINS não pode usar '*' em produção.")

        db_url = (self.DATABASE_URL or "").strip()
        if db_url.startswith("sqlite"):
            raise RuntimeError("DATABASE_URL em SQLite não é permitida em produção. Configure o Oracle Database.")

        if any(f":{senha}@" in db_url or senha in db_url for senha in SENHAS_BANCO_PADRAO):
            raise RuntimeError("DATABASE_URL usa senha padrão de desenvolvimento em produção. Troque a credencial.")


def verificar_configuracao_producao(config: Settings) -> None:
    """Wrapper funcional para validação de segurança em produção."""
    config.validar_seguranca()


verificar_segredo_jwt = verificar_configuracao_producao

settings = Settings()
settings.validar_seguranca()
