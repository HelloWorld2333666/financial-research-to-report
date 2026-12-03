import io
import json

import pytest

pytest.importorskip("PIL")
from PIL import Image, ImageDraw  # noqa: E402

import assets  # noqa: E402
import logos  # noqa: E402


def png(bg=(255, 255, 255), noisy=False, ring=True):
    im = Image.new("RGB", (240, 160), bg)
    if noisy:
        im.putdata([((i * 37) % 256, (i * 91) % 256, (i * 13) % 256) for i in range(240 * 160)])
    d = ImageDraw.Draw(im)
    d.ellipse((70, 30, 170, 130), fill=(200, 20, 30))
    if ring:
        d.ellipse((100, 60, 140, 100), fill=bg)
    b = io.BytesIO(); im.save(b, "PNG")
    return b.getvalue()


def alpha(data):
    return Image.open(io.BytesIO(data)).getchannel("A")


@pytest.mark.parametrize("bg", [(255, 255, 255), (10, 40, 90), (240, 235, 220)])
def test_background_goes_logo_stays_and_is_trimmed(bg):
    a = alpha(logos.cut(png(bg)))
    assert 98 <= a.width <= 104 and a.getpixel((0, 0)) == 0 and a.getpixel((10, a.height // 2)) == 255
    assert a.getpixel((a.width // 2, a.height // 2)) == 255  # enclosed background stays unless asked
    h = alpha(logos.cut(png(bg), holes=True))
    assert h.getpixel((h.width // 2, h.height // 2)) == 0


def test_soft_edges_carry_no_background():
    big = Image.open(io.BytesIO(png())).resize((961, 641), Image.BICUBIC)
    b = io.BytesIO(); big.save(b, "PNG")
    im = Image.open(io.BytesIO(logos.cut(b.getvalue())))
    half = [p for p in im.get_flattened_data() if 30 < p[3] < 225]
    assert half and all(p[1] < 120 and p[2] < 120 for p in half)


def test_a_busy_background_is_refused():
    with pytest.raises(ValueError, match="plain"):
        logos.cut(png(noisy=True))


def test_added_logo_is_served_locally_and_needs_a_source(tmp_path, monkeypatch):
    monkeypatch.setenv("FRR_LOGOS", str(tmp_path / "own"))
    f = tmp_path / "a.png"; f.write_bytes(png())
    with pytest.raises(ValueError):
        logos.add("A Co", str(f), "somewhere")
    assert logos.add("A Co", str(f), "https://example.com/press")["key"] == "logo:a-co"
    assert assets.fetch("logo:a-co", tmp_path / "cache", None)["media_type"] == "image/png"
    with pytest.raises(ValueError):
        assets.fetch("logo:../x", tmp_path / "cache", None)


def test_find_skips_old_logos_and_shows_the_licence(monkeypatch):
    val = lambda f, rank="normal", **q: {"mainsnak": {"datavalue": {"value": f}}, "rank": rank, "qualifiers": q}  # noqa: E731

    class R:
        def __init__(s, d): s.d = d
        def json(s): return s.d

    def get(url, p):
        return R({"search": [{"id": "Q1", "label": "A", "description": "bank"}]} if p["action"] == "wbsearchentities" else
                 {"entities": {"Q1": {"claims": {"P154": [val("Old.svg", P582=[1]), val("New.svg"), val("Bad.svg", "deprecated")]}}}})
    monkeypatch.setattr(assets, "commons_info", lambda f, g: {"license": "Public domain", "open": True, "page": "p"})
    r = logos.find("A", get=get)
    assert [x["key"] for x in r] == ["commons:New.svg"] and r[0]["usable"] and r[0]["what"] == "bank"


def test_the_website_uploads_chooses_and_lists(tmp_path, monkeypatch):
    from starlette.testclient import TestClient

    import service

    monkeypatch.setenv("FRR_LOGOS", str(tmp_path / "own"))
    monkeypatch.setattr(assets, "fetch", lambda key, *a, **k: logos.load(key[5:]))
    monkeypatch.setattr(logos, "find", lambda c: [])
    c = TestClient(service.create_app(projects_root=tmp_path / "p"))
    pid = c.post("/api/projects", json={"title": "t"}).json()["project"]["id"]
    u = f"/api/projects/{pid}/logos"
    assert c.get(u + "/find?company=Zed").json()["found"] == []
    r = c.post(u + "/upload?company=Zed", content=png())
    assert r.status_code == 201 and r.json()["key"].startswith("logo:zed-")
    assert c.put(u, json={"company": "Zed", "key": r.json()["key"]}).json() == {"Zed": r.json()["key"]} == c.get(u).json()
    assert c.post(u + "/upload?company=", content=png()).status_code == 400
    assert c.post(u + "/upload?company=Z", content=b"<svg/>").status_code == 400
    assert c.post(u + "/upload?company=Z", content=png(noisy=True)).status_code == 400
    assert c.post(u + "/upload?company=Z", content=b"\x89PNG" + b"0" * 5_000_001).status_code == 400
    assert c.put(u, json={"company": "Z", "key": "logo:../x"}).status_code == 400
    assert c.get("/api/projects/none-000000/logos").status_code == 404
