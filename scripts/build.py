#!/usr/bin/env python3
"""Construit le site à partir des pages d'articles. Aucune dépendance (python3 seul).

Chaque fichier articles/<slug>.html est la source unique de son article : ses balises
<meta name="pa:..."> (titre, résumé, date, catégorie, GP, auteur, image) et son texte
entre <!-- contenu --> et <!-- /contenu -->. Le script :

  - régénère chaque page d'article depuis templates/article.html (en-tête, pied de page,
    SEO, Open Graph, JSON-LD), ce qui garde les 500 pages cohérentes sans copier-coller ;
  - injecte les blocs communs (templates/head.html, header.html, footer.html) dans
    index.html et 404.html entre les marqueurs <!-- @head --> ... <!-- /@head --> ;
  - écrit data/articles/index.json (catalogue complet, chargé à la demande)
    et data/articles/latest.json (12 derniers + nombre d'articles par GP, chargé partout) ;
  - écrit sitemap.xml et feed.xml (RSS des 30 derniers articles).

Usage :
  python3 scripts/build.py           construit
  python3 scripts/build.py --check   échoue si un fichier n'est pas à jour ou si un article est invalide
Pour un nouvel article : copier templates/nouvel-article.html dans articles/<slug>.html.
"""
from __future__ import annotations

import html
import json
import math
import os
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
ARTICLES_DIR = ROOT / "articles"
TEMPLATES = ROOT / "templates"
OUT_DIR = ROOT / "data" / "articles"
SITE_URL = os.environ.get("SITE_URL", "https://ryunea.github.io/paddock-actu/").rstrip("/") + "/"
LATEST_COUNT = 12
FEED_COUNT = 30

CATEGORIES = {"motogp": "MotoGP", "moto2": "Moto2", "moto3": "Moto3", "paddock": "Paddock"}
# Nom français des Grands Prix (même table que js/lib/format.js)
GP_NAMES = {
    "THA": "Grand Prix de Thaïlande", "BRA": "Grand Prix du Brésil", "USA": "Grand Prix des États-Unis",
    "AME": "Grand Prix des Amériques", "ARG": "Grand Prix d'Argentine", "SPA": "Grand Prix d'Espagne",
    "FRA": "Grand Prix de France", "CAT": "Grand Prix de Catalogne", "ITA": "Grand Prix d'Italie",
    "HUN": "Grand Prix de Hongrie", "CZE": "Grand Prix de Tchéquie", "NED": "Grand Prix des Pays-Bas",
    "GER": "Grand Prix d'Allemagne", "GBR": "Grand Prix de Grande-Bretagne", "ARA": "Grand Prix d'Aragón",
    "RSM": "Grand Prix de Saint-Marin", "EMI": "Grand Prix d'Émilie-Romagne", "AUT": "Grand Prix d'Autriche",
    "JPN": "Grand Prix du Japon", "INA": "Grand Prix d'Indonésie", "AUS": "Grand Prix d'Australie",
    "MAL": "Grand Prix de Malaisie", "QAT": "Grand Prix du Qatar", "POR": "Grand Prix du Portugal",
    "VAL": "Grand Prix de Valence", "KAZ": "Grand Prix du Kazakhstan", "IND": "Grand Prix d'Inde",
}
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
          "septembre", "octobre", "novembre", "décembre"]

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
GP_RE = re.compile(r"^[A-Z]{3}$")
META_RE = re.compile(r'<meta\s+name="pa:([a-z-]+)"\s+content="([^"]*)"\s*/?>', re.I)
CONTENT_RE = re.compile(r"<!-- contenu -->\n?(.*?)\n?<!-- /contenu -->", re.S)
# Contenu d'article interdit : scripts, gestionnaires d'événements, URLs javascript:, iframes...
UNSAFE_RE = re.compile(r"<\s*(script|iframe|object|embed|form|base|meta|link|style)\b|<[^>]*\son[a-z]+\s*=|javascript:|data:text/html", re.I)
PLACEHOLDER_RE = re.compile(r"\{\{(\w+)\}\}")


class ArticleError(Exception):
    pass


def esc(value) -> str:
    return html.escape(str(value), quote=True)


def fill(template: str, values: dict) -> str:
    def repl(m):
        if m.group(1) not in values:
            raise KeyError(f"variable de gabarit manquante : {m.group(1)}")
        return values[m.group(1)]
    return PLACEHOLDER_RE.sub(repl, template)


def partial(name: str, root: str) -> str:
    return fill((TEMPLATES / f"{name}.html").read_text(encoding="utf-8").rstrip("\n"), {"root": root})


def normalize_date(raw: str) -> str:
    """'2026-12-8' -> '2026-12-08' ; refuse toute date invalide."""
    m = re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})", raw.strip())
    if not m:
        raise ArticleError(f"date invalide « {raw} » (format attendu AAAA-MM-JJ)")
    try:
        return date(int(m[1]), int(m[2]), int(m[3])).isoformat()
    except ValueError as e:
        raise ArticleError(f"date invalide « {raw} » ({e})") from None


def check_image(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ArticleError(f"l'image doit être une URL https:// (reçu « {url} »)")
    return url


def date_long(iso: str) -> str:
    d = date.fromisoformat(iso)
    day = "1er" if d.day == 1 else str(d.day)
    return f"{day} {MONTHS[d.month - 1]} {d.year}"


def text_of(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", " ", fragment))


def clean_content(content: str) -> str:
    content = re.sub(r"[ \t]*<(h[1-6]|p)>\s*</\1>[ \t]*\n?", "", content)  # balises vides
    content = content.replace("<h1>", "<h2>").replace("</h1>", "</h2>")  # un seul h1 par page
    return content.strip("\n")


def parse_article(path: Path) -> dict:
    source = path.read_text(encoding="utf-8")
    slug = path.stem
    if not SLUG_RE.match(slug):
        raise ArticleError("nom de fichier invalide (minuscules, chiffres et tirets uniquement)")
    meta = {k.lower(): html.unescape(v).strip() for k, v in META_RE.findall(source)}
    content_match = CONTENT_RE.search(source)
    if not content_match:
        raise ArticleError("marqueurs <!-- contenu --> / <!-- /contenu --> introuvables")
    content = clean_content(content_match.group(1))
    if UNSAFE_RE.search(content):
        raise ArticleError("contenu non autorisé (script, iframe, attribut on*=, javascript:...)")

    for key in ("title", "excerpt", "date", "category", "author", "image"):
        if not meta.get(key):
            raise ArticleError(f"balise <meta name=\"pa:{key}\"> manquante ou vide")
    category = meta["category"].lower()
    if category not in CATEGORIES:
        raise ArticleError(f"catégorie inconnue « {category} » ({', '.join(CATEGORIES)})")
    gp = meta.get("gp", "").upper()
    if gp and not GP_RE.match(gp):
        raise ArticleError(f"code GP invalide « {gp} » (3 lettres, ex. AUT)")

    date = normalize_date(meta["date"])
    # Saison du GP : par défaut l'année de publication (pa:season pour un article publié en janvier sur la saison passée)
    season = meta.get("season", "") or date[:4]
    if not re.fullmatch(r"\d{4}", season):
        raise ArticleError(f"saison invalide « {season} » (4 chiffres, ex. 2026)")

    words = len(text_of(content).split())
    return {
        "slug": slug,
        "title": meta["title"],
        "excerpt": meta["excerpt"],
        "date": date,
        "category": category,
        "gp": gp,
        "season": season,
        "author": meta["author"],
        "image": check_image(meta["image"]),
        "image_alt": meta.get("image-alt", ""),
        "content": content,
        "read_time": max(1, math.ceil(words / 230)),
    }


def render_article(a: dict, template: str, shared: dict) -> str:
    url = f"{SITE_URL}articles/{a['slug']}.html"
    jsonld = json.dumps({
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        "headline": a["title"],
        "description": a["excerpt"],
        "image": a["image"],
        "datePublished": a["date"],
        "author": {"@type": "Person", "name": a["author"]},
        "publisher": {"@type": "Organization", "name": "PaddockActu"},
        "mainEntityOfPage": url,
        "inLanguage": "fr",
    }, ensure_ascii=False).replace("</", "<\\/")
    gp_chip = ""
    if a["gp"]:
        gp_chip = f'<a class="gp-chip" href="../#calendrier/{esc(a["season"])}/{esc(a["gp"])}">{esc(GP_NAMES.get(a["gp"], "Grand Prix " + a["gp"]))}</a>'
    values = {k: esc(a[k]) for k in ("slug", "title", "excerpt", "date", "category", "gp", "author", "image", "image_alt", "read_time")}
    values.update(shared)
    values.update({
        "url": esc(url),
        "jsonld": jsonld,
        "gp_chip": gp_chip,
        "category_label": esc(CATEGORIES[a["category"]]),
        "date_long": esc(date_long(a["date"])),
        "content": a["content"],
    })
    return fill(template, values)


def inject(source: str, name: str, block: str) -> str:
    pattern = re.compile(rf"(<!-- @{name} -->\n).*?(\n?[ \t]*<!-- /@{name} -->)", re.S)
    if not pattern.search(source):
        raise ArticleError(f"marqueurs <!-- @{name} --> introuvables")
    return pattern.sub(lambda m: m.group(1) + block + "\n" + m.group(2).lstrip("\n"), source, count=1)


def card(a: dict) -> dict:
    """Champs utiles aux cartes : le catalogue reste léger même avec des milliers d'articles."""
    entry = {k: a[k] for k in ("slug", "title", "excerpt", "date", "category", "author", "image")}
    if a["gp"]:
        entry["gp"] = a["gp"]
        entry["season"] = int(a["season"])
    entry["read"] = a["read_time"]
    return entry


def rss(articles: list[dict]) -> str:
    items = []
    for a in articles[:FEED_COUNT]:
        link = f"{SITE_URL}articles/{a['slug']}.html"
        pub = datetime.fromisoformat(a["date"]).replace(hour=12, tzinfo=timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")
        items.append(
            f"    <item>\n      <title>{esc(a['title'])}</title>\n      <link>{esc(link)}</link>\n"
            f"      <guid isPermaLink=\"true\">{esc(link)}</guid>\n      <pubDate>{pub}</pubDate>\n"
            f"      <category>{esc(CATEGORIES[a['category']])}</category>\n"
            f"      <description>{esc(a['excerpt'])}</description>\n    </item>")
    return ("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\">\n  <channel>\n"
            f"    <title>PaddockActu</title>\n    <link>{esc(SITE_URL)}</link>\n"
            "    <description>L'actualité MotoGP, Moto2 et Moto3 en français.</description>\n"
            "    <language>fr</language>\n" + "\n".join(items) + "\n  </channel>\n</rss>\n")


def sitemap(articles: list[dict]) -> str:
    urls = [f"  <url><loc>{esc(SITE_URL)}</loc></url>"]
    urls += [f"  <url><loc>{esc(SITE_URL)}articles/{a['slug']}.html</loc><lastmod>{a['date']}</lastmod></url>" for a in articles]
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(urls) + "\n</urlset>\n")


def dump(data) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"


def main() -> int:
    check = "--check" in sys.argv
    errors, outputs = [], {}

    root_shared = {name: partial(name, "../") for name in ("head", "header", "footer")}
    template = (TEMPLATES / "article.html").read_text(encoding="utf-8")

    articles = []
    for path in sorted(ARTICLES_DIR.glob("*.html")):
        try:
            a = parse_article(path)
        except ArticleError as e:
            errors.append(f"{path.relative_to(ROOT)} : {e}")
            continue
        articles.append(a)
        outputs[path] = render_article(a, template, root_shared)

    articles.sort(key=lambda a: (a["date"], a["slug"]), reverse=True)

    for page in ("index.html", "404.html"):
        path = ROOT / page
        if not path.exists():
            continue
        root = "" if page == "index.html" else "./"
        text = path.read_text(encoding="utf-8")
        try:
            for name in ("head", "header", "footer"):
                text = inject(text, name, partial(name, root))
        except ArticleError as e:
            errors.append(f"{page} : {e}")
            continue
        outputs[path] = text

    gp_counts: dict[str, int] = {}
    for a in articles:
        if a["gp"]:
            key = f'{a["season"]}/{a["gp"]}'
            gp_counts[key] = gp_counts.get(key, 0) + 1
    cards = [card(a) for a in articles]
    outputs[OUT_DIR / "index.json"] = dump({"total": len(cards), "items": cards})
    outputs[OUT_DIR / "latest.json"] = dump({"total": len(cards), "gp": gp_counts, "items": cards[:LATEST_COUNT]})
    outputs[ROOT / "feed.xml"] = rss(articles)
    outputs[ROOT / "sitemap.xml"] = sitemap(articles)

    if errors:
        print("Articles invalides :", *errors, sep="\n  ", file=sys.stderr)

    stale = []
    for path, content in outputs.items():
        current = path.read_text(encoding="utf-8") if path.exists() else None
        if current == content:
            continue
        stale.append(path.relative_to(ROOT).as_posix())
        if not check:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8", newline="\n")

    if check and stale:
        print("Fichiers à régénérer (python3 scripts/build.py) :", *stale, sep="\n  ", file=sys.stderr)
    elif stale:
        print("Mis à jour :", *stale, sep="\n  ")
    print(f"{len(articles)} articles, {len(errors)} en erreur")
    return 1 if errors or (check and stale) else 0


if __name__ == "__main__":
    sys.exit(main())
