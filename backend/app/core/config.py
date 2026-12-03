from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str = "oracle+oracledb://decos:decos123@localhost:1521/?service_name=FREEPDB1"
    JWT_SECRET: str = "troque-por-um-valor-grande-e-aleatorio"
    # development | production. Em produção: docs desligados, HSTS e segredo forte obrigatório.
    APP_ENV: str = "development"
    # IPs de proxies reversos confiáveis; só deles o cabeçalho X-Forwarded-For é aceito.
    TRUSTED_PROXIES: str = ""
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
    def em_producao(self) -> bool:
        return self.APP_ENV.strip().lower() in {"production", "producao", "prod"}

    @property
    def trusted_proxies_list(self) -> set[str]:
        return {ip.strip() for ip in self.TRUSTED_PROXIES.split(",") if ip.strip()}

    def validar_seguranca(self) -> None:
        """Impede subir em produção com segredos padrão ou fracos."""
        if not self.em_producao:
            return
        fracos = {"", "troque-por-um-valor-grande-e-aleatorio", "intranet-decos-jwt-secret-key-2026-corporativo-seguro"}
        if self.JWT_SECRET in fracos or len(self.JWT_SECRET) < 32:
            raise RuntimeError(
                "JWT_SECRET ausente, padrão ou com menos de 32 caracteres. Defina um valor aleatório forte."
            )
        if "decos123" in self.DATABASE_URL:
            raise RuntimeError("DATABASE_URL usa a senha padrão de desenvolvimento.")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
settings.validar_seguranca()
