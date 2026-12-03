import re
from datetime import date, datetime
from html import escape, unescape
from html.parser import HTMLParser
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CategoriaAvisoLiteral = Literal["NOTICIA", "COMUNICADO", "PROMOCAO", "MUDANCA_SETOR", "DESTAQUE_CORPORATIVO"]
PrioridadeAvisoLiteral = Literal["NORMAL", "URGENTE"]

TAGS_PERMITIDAS = {"p", "br", "b", "strong", "i", "em", "ul", "ol", "li", "a"}
TAGS_IGNORAR_CONTEUDO = {"script", "style", "iframe", "object", "embed", "svg", "math"}
_PREFIXOS_HREF_SEGUROS = ("http://", "https://", "mailto:")


def _normalizar_href_seguro(valor_attr: str) -> str | None:
    """Valida e normaliza atributo href, bloqueando esquemas inseguros e URLs protocol-relative (//)."""
    decodificado = unescape(valor_attr)
    # Remove caracteres de controle e espaços invisíveis usados para mascarar esquemas como java\tscript:
    limpo = re.sub(r"[\x00-\x1f\x7f]+", "", decodificado).strip()
    if not limpo:
        return None
    lower = limpo.lower()
    if lower.startswith(_PREFIXOS_HREF_SEGUROS):
        return escape(limpo, quote=True)
    if limpo.startswith("/") and not limpo.startswith("//"):
        return escape(limpo, quote=True)
    return None


class _SanitizadorHTMLAviso(HTMLParser):
    """Sanitizador HTML que preserva apenas as tags permitidas em S2-T1."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.partes: list[str] = []
        self._profundidade_ignorada = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        if tag_lower in TAGS_IGNORAR_CONTEUDO:
            self._profundidade_ignorada += 1
            return
        if self._profundidade_ignorada > 0:
            return
        if tag_lower not in TAGS_PERMITIDAS:
            return

        if tag_lower == "br":
            self.partes.append("<br>")
            return

        if tag_lower == "a":
            href_seguro = None
            for nome_attr, valor_attr in attrs:
                if nome_attr and nome_attr.lower() == "href" and valor_attr:
                    href_seguro = _normalizar_href_seguro(valor_attr)
                    break
            if href_seguro:
                self.partes.append(f'<a href="{href_seguro}">')
            else:
                self.partes.append("<a>")
            return

        self.partes.append(f"<{tag_lower}>")

    def handle_endtag(self, tag: str) -> None:
        tag_lower = tag.lower()
        if tag_lower in TAGS_IGNORAR_CONTEUDO:
            if self._profundidade_ignorada > 0:
                self._profundidade_ignorada -= 1
            return
        if self._profundidade_ignorada > 0:
            return
        if tag_lower in TAGS_PERMITIDAS and tag_lower != "br":
            self.partes.append(f"</{tag_lower}>")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        if self._profundidade_ignorada > 0:
            return
        if tag_lower == "br":
            self.partes.append("<br>")

    def handle_data(self, data: str) -> None:
        if self._profundidade_ignorada == 0:
            self.partes.append(escape(data, quote=False))

    def handle_entityref(self, name: str) -> None:
        if self._profundidade_ignorada == 0:
            self.partes.append(f"&{name};")

    def handle_charref(self, name: str) -> None:
        if self._profundidade_ignorada == 0:
            self.partes.append(f"&#{name};")


class _ExtratorTextoHTML(HTMLParser):
    """Extrai texto puro sem tags HTML para geração do resumo."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.partes: list[str] = []
        self._profundidade_ignorada = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        if tag_lower in TAGS_IGNORAR_CONTEUDO:
            self._profundidade_ignorada += 1
        elif tag_lower in {"p", "br", "li", "div"}:
            self.partes.append(" ")

    def handle_endtag(self, tag: str) -> None:
        tag_lower = tag.lower()
        if tag_lower in TAGS_IGNORAR_CONTEUDO and self._profundidade_ignorada > 0:
            self._profundidade_ignorada -= 1
        elif tag_lower in {"p", "li", "ul", "ol", "div"}:
            self.partes.append(" ")

    def handle_data(self, data: str) -> None:
        if self._profundidade_ignorada == 0:
            self.partes.append(data)


def sanitizar_html_aviso(conteudo: str) -> str:
    parser = _SanitizadorHTMLAviso()
    parser.feed(conteudo)
    parser.close()
    return "".join(parser.partes).strip()


def extrair_resumo_sem_html(conteudo: str, tamanho_max: int = 200) -> str:
    extrator = _ExtratorTextoHTML()
    extrator.feed(unescape(conteudo or ""))
    extrator.close()
    texto_limpo = re.sub(r"\s+", " ", "".join(extrator.partes)).strip()
    return texto_limpo[:tamanho_max]


class AutorAvisoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_usuario: int
    nome: str


class SetorAvisoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_setor: int
    nome: str


class AvisoIn(BaseModel):
    titulo: str = Field(min_length=3, max_length=200)
    conteudo: str = Field(min_length=1, max_length=50000)
    categoria: CategoriaAvisoLiteral = "COMUNICADO"
    destaque: bool = False
    prioridade: PrioridadeAvisoLiteral = "NORMAL"
    data_expiracao: date | None = None
    id_setor: int | None = None

    @field_validator("id_setor", mode="before")
    @classmethod
    def _limpar_setor(cls, v):
        if v == "":
            return None
        return v

    @model_validator(mode="after")
    def _destaque_corporativo_implica_destaque(self):
        # A categoria "Destaque Corporativo" publica o aviso no banner do Dashboard e no mural
        if self.categoria == "DESTAQUE_CORPORATIVO":
            self.destaque = True
        return self

    @field_validator("titulo", mode="before")
    @classmethod
    def _limpar_titulo(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip()
        return v

    @field_validator("conteudo", mode="before")
    @classmethod
    def _validar_e_sanitizar_conteudo(cls, v: str) -> str:
        if not isinstance(v, str) or not v.strip():
            raise ValueError("Este campo é obrigatório.")
        sanitizado = sanitizar_html_aviso(v)
        texto_puro = extrair_resumo_sem_html(sanitizado, tamanho_max=50)
        if not texto_puro:
            raise ValueError("O conteúdo do aviso não pode estar em branco.")
        return sanitizado

    @field_validator("data_expiracao", mode="before")
    @classmethod
    def _limpar_data_expiracao(cls, v):
        if v == "" or v is None:
            return None
        if isinstance(v, str):
            v = v.strip()
            match = re.match(r"^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$", v)
            if match:
                dia, mes, ano = match.groups()
                try:
                    return date(int(ano), int(mes), int(dia))
                except ValueError as err:
                    raise ValueError(f"Data de expiração inválida: {err}") from err
        return v


class AvisoResumo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_aviso: int
    titulo: str
    resumo: str
    categoria: CategoriaAvisoLiteral
    destaque: bool
    prioridade: PrioridadeAvisoLiteral = "NORMAL"
    data_publicacao: datetime
    autor: AutorAvisoOut | None = None
    setor: SetorAvisoOut | None = None
    tem_imagem: bool = False


class AvisoOut(AvisoResumo):
    conteudo: str
    data_expiracao: date | None = None
    data_atualizacao: datetime | None = None
    expirado: bool = False


class PaginadoAvisosResumoOut(BaseModel):
    itens: list[AvisoResumo]
    total: int
    pagina: int
    tamanho: int


class PaginadoAvisosOut(BaseModel):
    itens: list[AvisoOut]
    total: int
    pagina: int
    tamanho: int
