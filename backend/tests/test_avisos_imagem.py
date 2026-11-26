import io
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.aviso import Aviso
from app.services import aviso_service
from app.storage.storage_service import LocalStorage


@pytest.fixture(autouse=True)
def _storage_isolado(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Cada teste grava as imagens numa pasta temporária."""
    monkeypatch.setattr(aviso_service, "get_storage_service", lambda: LocalStorage(tmp_path))


def _headers(client: TestClient, email: str = "marketing@decos.com.br", senha: str = "Mkt@12345") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "senha": senha})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _novo_aviso(client: TestClient, headers: dict[str, str]) -> int:
    corpo = {"titulo": "Notícia com foto", "conteudo": "<p>Texto.</p>", "categoria": "NOTICIA"}
    res = client.post("/api/v1/avisos", headers=headers, json=corpo)
    assert res.status_code == 201
    return res.json()["id_aviso"]


def _imagem(formato: str = "PNG", tamanho: tuple[int, int] = (3000, 2000), exif: bool = False) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", tamanho, (30, 120, 200))
    if exif:
        dados = Image.Exif()
        dados[0x010F] = "CameraSecreta"
        img.save(buf, format=formato, exif=dados)
    else:
        img.save(buf, format=formato)
    return buf.getvalue()


def _enviar(client: TestClient, headers: dict[str, str] | None, id_aviso: int, conteudo: bytes):
    return client.post(
        f"/api/v1/avisos/{id_aviso}/imagem",
        headers=headers or {},
        files={"imagem": ("foto", conteudo, "application/octet-stream")},
    )


def _arquivos(tmp_path: Path) -> list[Path]:
    return sorted((tmp_path / "avisos").rglob("*.*")) if (tmp_path / "avisos").exists() else []


@pytest.mark.parametrize("formato", ["JPEG", "PNG", "WEBP"])
def test_upload_regrava_em_webp_com_no_maximo_1200px(client: TestClient, tmp_path: Path, formato: str):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)

    res = _enviar(client, h, id_aviso, _imagem(formato))
    assert res.status_code == 200 and res.json()["tem_imagem"] is True

    arquivos = _arquivos(tmp_path)
    assert len(arquivos) == 1 and arquivos[0].suffix == ".webp"
    img = client.get(f"/api/v1/avisos/{id_aviso}/imagem")
    assert img.headers["content-type"] == "image/webp"
    assert max(Image.open(io.BytesIO(img.content)).size) <= 1200


def test_upload_remove_exif_e_gps(client: TestClient):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)
    assert _enviar(client, h, id_aviso, _imagem("JPEG", (800, 600), exif=True)).status_code == 200

    img = client.get(f"/api/v1/avisos/{id_aviso}/imagem")
    assert len(Image.open(io.BytesIO(img.content)).getexif()) == 0


@pytest.mark.parametrize(
    "conteudo",
    [
        b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        b"texto qualquer renomeado",
        b"\x89PNG\r\n\x1a\n" + b"\x00" * 64,  # só o cabeçalho de PNG
        _imagem("GIF", (50, 50)),
        _imagem("PNG", (200, 200))[:150],  # PNG truncado
    ],
    ids=["svg", "texto", "png-falso", "gif", "png-truncado"],
)
def test_upload_rejeita_o_que_nao_e_jpeg_png_webp(client: TestClient, tmp_path: Path, conteudo: bytes):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)
    res = _enviar(client, h, id_aviso, conteudo)
    assert res.status_code == 415 and "imagem" in res.json()["erros"]
    assert _arquivos(tmp_path) == []


def test_upload_vazio_e_acima_do_limite(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)
    assert _enviar(client, h, id_aviso, b"").status_code == 400

    monkeypatch.setattr(settings, "AVISOS_IMAGEM_MAX_MB", 1)
    assert _enviar(client, h, id_aviso, b"\x89PNG" + b"0" * 1_200_000).status_code == 413


def test_upload_exige_gestor_e_aviso_existente(client: TestClient):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)
    png = _imagem("PNG", (100, 100))
    colaborador = _headers(client, "colaborador@decos.com.br", "Colab@123")

    assert _enviar(client, None, id_aviso, png).status_code == 401
    assert _enviar(client, colaborador, id_aviso, png).status_code == 403
    assert _enviar(client, h, 999999, png).status_code == 404


def test_trocar_remover_e_excluir_nao_deixam_arquivo_orfao(client: TestClient, tmp_path: Path):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)

    _enviar(client, h, id_aviso, _imagem("PNG", (500, 500)))
    primeiro = _arquivos(tmp_path)
    _enviar(client, h, id_aviso, _imagem("JPEG", (500, 500)))
    segundo = _arquivos(tmp_path)
    assert len(segundo) == 1 and segundo != primeiro  # trocou: o arquivo antigo foi apagado

    assert client.delete(f"/api/v1/avisos/{id_aviso}/imagem", headers=h).status_code == 204
    assert client.delete(f"/api/v1/avisos/{id_aviso}/imagem", headers=h).status_code == 204  # idempotente
    assert _arquivos(tmp_path) == []
    assert client.get(f"/api/v1/avisos/{id_aviso}").json()["tem_imagem"] is False

    _enviar(client, h, id_aviso, _imagem("PNG", (500, 500)))
    assert client.delete(f"/api/v1/avisos/{id_aviso}", headers=h).status_code == 204
    assert _arquivos(tmp_path) == []


def test_imagem_de_aviso_expirado_so_para_gestor_e_etag(client: TestClient, db_session: Session):
    h = _headers(client)
    id_aviso = _novo_aviso(client, h)
    _enviar(client, h, id_aviso, _imagem("PNG", (400, 300)))

    primeira = client.get(f"/api/v1/avisos/{id_aviso}/imagem")  # público, sem login
    assert primeira.status_code == 200 and "no-cache" in primeira.headers["cache-control"]
    cond = client.get(f"/api/v1/avisos/{id_aviso}/imagem", headers={"If-None-Match": primeira.headers["etag"]})
    assert cond.status_code == 304

    aviso = db_session.get(Aviso, id_aviso)
    aviso.data_expiracao = date.today() - timedelta(days=1)
    db_session.commit()

    assert client.get(f"/api/v1/avisos/{id_aviso}/imagem").status_code == 404
    gestor = client.get(f"/api/v1/avisos/{id_aviso}/imagem", headers=h)
    assert gestor.status_code == 200 and gestor.headers["cache-control"] == "private, no-cache"