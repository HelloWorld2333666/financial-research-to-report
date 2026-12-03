"""Company logos: find the recorded one, or cut the plain background off a file a person has.

    deck.py logo find "BNP Paribas"                      Wikidata's recorded logo files, with their Commons licence and asset key
    deck.py logo add "China Re" logo.png --source URL    cut the background, trim, keep as logo:china-re (local, not in git)

Logos are trademarks: they may only identify the company. Nothing is guessed: a wrong company is worse than no logo.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
from collections import deque
from pathlib import Path

import assets

API = "https://www.wikidata.org/w/api.php"
TRADEMARK = "Trademark of its owner; used only to identify the company"


def find(company: str, k: int = 3, get=assets.http_get) -> list[dict]:
    hits = get(API, {"action": "wbsearchentities", "search": company, "language": "en", "format": "json", "limit": "7"}).json().get("search", [])
    if not hits:
        return []
    ents = get(API, {"action": "wbgetentities", "ids": "|".join(h["id"] for h in hits), "props": "claims", "format": "json"}).json()["entities"]
    out = []
    for h in hits:
        claims = [c for c in ents[h["id"]].get("claims", {}).get("P154", []) if c["mainsnak"].get("datavalue")]
        now = [c for c in claims if "P582" not in c.get("qualifiers", {})]  # an end date means an old logo
        best = [c for c in now if c["rank"] == "preferred"] or [c for c in now if c["rank"] != "deprecated"]
        for c in best[-3:]:
            f = c["mainsnak"]["datavalue"]["value"]
            try:
                i = assets.commons_info(f, get)
                row = {"key": f"commons:{f}", "license": i["license"], "usable": bool(i["open"]), "vector": f.lower().endswith(".svg"), "page": i["page"]}
            except Exception as exc:  # noqa: BLE001 (one unreadable file must not hide the others)
                row = {"key": f"commons:{f}", "usable": False, "error": str(exc)[:120]}
            out.append({"company": h.get("label", ""), "what": h.get("description", ""), "wikidata": h["id"], **row})
        if len({r["wikidata"] for r in out}) >= k:
            break
    return out


def root() -> Path:
    return Path(os.environ.get("FRR_LOGOS") or assets.ROOT / "own-logos")


def slug(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    if not s:
        raise ValueError("give the company name in Latin letters")
    return s


def cut(data: bytes, holes: bool = False, tolerance: int = 24) -> bytes:
    """The logo without its plain background, trimmed, as PNG. Refuses a background that is not one plain colour."""
    from PIL import Image  # noqa: PLC0415

    im = Image.open(io.BytesIO(data))
    if im.width * im.height > 25_000_000:
        raise ValueError("the picture is too large")
    im = im.convert("RGBA")
    if max(im.size) > 1000:
        im.thumbnail((1000, 1000))
    w, h = im.size
    if min(w, h) < 24:
        raise ValueError("the picture is too small")
    src = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())
    edge = [i for i in range(w * h) if i < w or i >= w * (h - 1) or i % w in (0, w - 1)]
    if sum(src[i][3] < 16 for i in edge) < 0.5 * len(edge):
        mid = len(edge) // 2
        bg = tuple(sorted(src[i][c] for i in edge)[mid] for c in range(3))
        far = lambda p: max(abs(p[c] - bg[c]) for c in range(3))  # noqa: E731
        if sum(far(src[i]) <= tolerance for i in edge) < 0.9 * len(edge):
            raise ValueError("the background is not one plain colour: find a cleaner file (a press kit or an SVG)")
        out_ = bytearray(w * h)  # 1: background
        if holes:
            for i, p in enumerate(src):
                out_[i] = far(p) <= tolerance
        else:
            todo = deque(i for i in edge if far(src[i]) <= tolerance)
            for i in todo:
                out_[i] = 1
            while todo:
                i = todo.popleft()
                for j in ((i - 1) if i % w else -1, (i + 1) if (i + 1) % w else -1, i - w, i + w):
                    if 0 <= j < w * h and not out_[j] and far(src[j]) <= tolerance:
                        out_[j] = 1
                        todo.append(j)
        new = []
        for i, p in enumerate(src):
            if out_[i]:
                new.append((0, 0, 0, 0))
                continue
            x, y = i % w, i // w
            near = [j for dx in (-2, -1, 0, 1, 2) for dy in (-2, -1, 0, 1, 2) if 0 <= x + dx < w and 0 <= y + dy < h for j in (i + dx + dy * w,)] if any(
                0 <= x + dx < w and 0 <= y + dy < h and out_[i + dx + dy * w] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))) else []
            solid = max((src[j] for j in near if not out_[j]), key=far, default=p)
            if near and far(solid) > far(p):  # an edge pixel mixes logo and background: unmix it
                a = max(0.0, min(1.0, far(p) / far(solid)))
                new.append((*solid[:3], round(255 * a)))
            else:
                new.append(p)
        im.putdata(new)
    box = im.getchannel("A").point(lambda v: 255 if v > 16 else 0).getbbox()
    if not box:
        raise ValueError("nothing is left after removing the background")
    im = im.crop(box)
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


MAX_UPLOAD = 5_000_000


def upload(company: str, data: bytes, holes: bool = False) -> dict:
    """A logo sent through the website: cut, kept under a name with its own hash, so nobody's file replaces another's."""
    company = company.strip()
    if not company or len(company) > 80:
        raise ValueError("Write the company name (up to 80 characters).")
    if len(data) > MAX_UPLOAD:
        raise ValueError("The picture is over 5 MB. Use a smaller one.")
    if not data.startswith((b"\x89PNG", b"\xff\xd8", b"RIFF")):
        raise ValueError("Use a PNG, JPG or WebP picture.")
    try:
        png = cut(data, holes)
    except ValueError:
        raise
    except Exception:  # noqa: BLE001 (Pillow raises many kinds for a broken file)
        raise ValueError("This picture could not be opened.") from None
    base = re.sub(r"[^a-z0-9]+", "-", company.lower()).strip("-")[:40] or "logo"
    s = f"{base}-{hashlib.sha256(png).hexdigest()[:10]}"
    root().mkdir(parents=True, exist_ok=True)
    (root() / f"{s}.png").write_bytes(png)
    (root() / f"{s}.json").write_text(json.dumps({"company": company, "license": TRADEMARK, "attribution": company, "source_url": "uploaded by the user", "sha256": hashlib.sha256(png).hexdigest()}, indent=1))
    return {"key": f"logo:{s}", "company": company}


def chosen(folder: Path) -> dict:
    """The logos a project uses: {company: asset key}."""
    f = folder / "logos.json"
    return json.loads(f.read_text()) if f.exists() else {}


def choose(folder: Path, company: str, key: str) -> dict:
    company = company.strip()
    if not company or len(company) > 80 or not re.fullmatch(r"logo:[a-z0-9-]+|commons:[^/\\]{1,200}", key):
        raise ValueError("Choose a company and one of its logos.")
    assets.fetch(key)  # refuses a missing file or a licence a slide may not reuse
    out = {**chosen(folder), company: key}
    (folder / "logos.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    return out


def add(company: str, path: str, source: str, holes: bool = False) -> dict:
    if not re.match(r"https?://", source):
        raise ValueError("say where the file came from: --source https://…")
    f = Path(path)
    if f.suffix.lower() == ".svg":
        raise ValueError("an SVG needs no cutting; use a PNG or JPEG here")
    png, s = cut(f.read_bytes(), holes), slug(company)
    root().mkdir(parents=True, exist_ok=True)
    (root() / f"{s}.png").write_bytes(png)
    (root() / f"{s}.json").write_text(json.dumps({"company": company, "license": TRADEMARK, "attribution": company, "source_url": source, "sha256": hashlib.sha256(png).hexdigest()}, indent=1))
    return {"key": f"logo:{s}", "file": str(root() / f"{s}.png"), "look": "open the file and check the edges and the inside of letters; --holes also clears enclosed background"}


def load(name: str) -> tuple[bytes, dict]:
    if not re.fullmatch(r"[a-z0-9-]+", name) or not (root() / f"{name}.png").exists():
        raise ValueError(f"logo:{name}: not added on this computer (deck.py logo add)")
    return (root() / f"{name}.png").read_bytes(), json.loads((root() / f"{name}.json").read_text())
