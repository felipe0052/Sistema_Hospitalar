import io

from fastapi.testclient import TestClient
from PIL import Image

from app.services import aviso_service
from app.storage.storage_service import LocalStorage

PNG_FALSO = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def _obter_headers(client: TestClient, email: str, senha: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "senha": senha})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _id_setor(client: TestClient, nome: str) -> int:
    setores = client.get("/api/v1/setores").json()
    return next(s["id_setor"] for s in setores if s["nome"] == nome)


def _png_real() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (30, 120, 200)).save(buf, format="PNG")
    return buf.getvalue()


def test_filtro_de_avisos_por_setor(client: TestClient):
    h_mkt = _obter_headers(client, "marketing@decos.com.br", "Mkt@12345")
    id_uti = _id_setor(client, "UTI")
    id_rh = _id_setor(client, "RH")

    r1 = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={
            "titulo": "Novidade da UTI",
            "conteudo": "<p>Texto da UTI</p>",
            "categoria": "NOTICIA",
            "id_setor": id_uti,
        },
    )
    assert r1.status_code == 201
    assert r1.json()["setor"]["nome"] == "UTI"

    r2 = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={"titulo": "Novidade do RH", "conteudo": "<p>Texto do RH</p>", "categoria": "NOTICIA", "id_setor": id_rh},
    )
    assert r2.status_code == 201

    r3 = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={"titulo": "Aviso geral", "conteudo": "<p>Para todos</p>", "categoria": "COMUNICADO", "id_setor": ""},
    )
    assert r3.status_code == 201
    assert r3.json()["setor"] is None

    res = client.get(f"/api/v1/avisos?id_setor={id_uti}", headers=h_mkt)
    assert res.status_code == 200
    titulos = [a["titulo"] for a in res.json()["itens"]]
    assert titulos == ["Novidade da UTI"]

    # Visitante vê apenas avisos globais (sem setor)
    res_visitante = client.get("/api/v1/avisos")
    assert res_visitante.status_code == 200
    titulos_visitante = [a["titulo"] for a in res_visitante.json()["itens"]]
    assert "Aviso geral" in titulos_visitante
    assert "Novidade da UTI" not in titulos_visitante
    assert "Novidade do RH" not in titulos_visitante
    assert client.get(f"/api/v1/avisos/{r1.json()['id_aviso']}").status_code == 404

    # Colaborador da UTI vê global + UTI, mas não vê aviso do RH
    h_colab = _obter_headers(client, "colaborador@decos.com.br", "Colab@123")
    res_colab = client.get("/api/v1/avisos", headers=h_colab)
    assert res_colab.status_code == 200
    titulos_colab = [a["titulo"] for a in res_colab.json()["itens"]]
    assert "Aviso geral" in titulos_colab
    assert "Novidade da UTI" in titulos_colab
    assert "Novidade do RH" not in titulos_colab
    assert client.get(f"/api/v1/avisos/{r1.json()['id_aviso']}", headers=h_colab).status_code == 200
    assert client.get(f"/api/v1/avisos/{r2.json()['id_aviso']}", headers=h_colab).status_code == 404

    # Dashboard respeita visibilidade de setor
    dash_visitante = client.get("/api/v1/dashboard").json()
    titulos_dash_vis = [a["titulo"] for a in dash_visitante["ultimos_avisos"]]
    assert "Novidade da UTI" not in titulos_dash_vis
    assert "Novidade do RH" not in titulos_dash_vis

    dash_colab = client.get("/api/v1/dashboard", headers=h_colab).json()
    titulos_dash_colab = [a["titulo"] for a in dash_colab["ultimos_avisos"]]
    assert "Novidade da UTI" in titulos_dash_colab
    assert "Novidade do RH" not in titulos_dash_colab

    # Notificações de avisos setorizados aparecem apenas para o setor
    notifs_colab = client.get("/api/v1/notificacoes", headers=h_colab).json()["itens"]
    titulos_notif_colab = [n["titulo"] for n in notifs_colab]
    assert "Novidade da UTI" in titulos_notif_colab
    assert "Novidade do RH" not in titulos_notif_colab

    r_invalido = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={"titulo": "Setor errado", "conteudo": "<p>x</p>", "id_setor": 9999},
    )
    assert r_invalido.status_code == 404


def test_imagem_do_aviso(client: TestClient, tmp_path, monkeypatch):
    storage = LocalStorage(tmp_path)
    monkeypatch.setattr(aviso_service, "get_storage_service", lambda: storage)
    h_mkt = _obter_headers(client, "marketing@decos.com.br", "Mkt@12345")
    h_colab = _obter_headers(client, "colaborador@decos.com.br", "Colab@123")

    aviso = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={"titulo": "Aviso com foto", "conteudo": "<p>Veja a foto</p>", "categoria": "NOTICIA"},
    ).json()
    assert aviso["tem_imagem"] is False

    r_colab = client.post(
        f"/api/v1/avisos/{aviso['id_aviso']}/imagem",
        headers=h_colab,
        files={"imagem": ("foto.png", _png_real(), "image/png")},
    )
    assert r_colab.status_code == 403

    r_txt = client.post(
        f"/api/v1/avisos/{aviso['id_aviso']}/imagem",
        headers=h_mkt,
        files={"imagem": ("foto.png", b"nao sou imagem", "image/png")},
    )
    assert r_txt.status_code == 415
    
    r_falso = client.post(
        f"/api/v1/avisos/{aviso['id_aviso']}/imagem",
        headers=h_mkt,
        files={"imagem": ("foto.png", PNG_FALSO, "image/png")},
    )
    assert r_falso.status_code == 415

    r_ok = client.post(
        f"/api/v1/avisos/{aviso['id_aviso']}/imagem",
        headers=h_mkt,
        files={"imagem": ("foto.png", _png_real(), "image/png")},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["tem_imagem"] is True

    r_img = client.get(f"/api/v1/avisos/{aviso['id_aviso']}/imagem")
    assert r_img.status_code == 200
    assert r_img.headers["content-type"] == "image/webp"
    assert Image.open(io.BytesIO(r_img.content)).format == 'WEBP'

    r_del = client.delete(f"/api/v1/avisos/{aviso['id_aviso']}/imagem", headers=h_mkt)
    assert r_del.status_code == 204
    assert client.get(f"/api/v1/avisos/{aviso['id_aviso']}/imagem").status_code == 404

    # Imagem de aviso setorizado só é acessível para o setor e gestores
    id_rh = _id_setor(client, "RH")
    aviso_rh = client.post(
        "/api/v1/avisos",
        headers=h_mkt,
        json={"titulo": "Foto do RH", "conteudo": "<p>RH</p>", "categoria": "NOTICIA", "id_setor": id_rh},
    ).json()
    assert (
        client.post(
            f"/api/v1/avisos/{aviso_rh['id_aviso']}/imagem",
            headers=h_mkt,
            files={"imagem": ("foto.png", _png_real(), "image/png")},
        ).status_code
        == 200
    )
    assert client.get(f"/api/v1/avisos/{aviso_rh['id_aviso']}/imagem").status_code == 404
    assert client.get(f"/api/v1/avisos/{aviso_rh['id_aviso']}/imagem", headers=h_colab).status_code == 404
    assert client.get(f"/api/v1/avisos/{aviso_rh['id_aviso']}/imagem", headers=h_mkt).status_code == 200
