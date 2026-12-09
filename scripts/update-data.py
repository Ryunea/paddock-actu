#!/usr/bin/env python3
"""Récupère classements et calendriers depuis l'API officielle MotoGP, saison par saison.

    data/seasons.json            liste des saisons disponibles + saison en cours
    data/<année>/calendar.json   Grands Prix de la saison
    data/<année>/<catégorie>.json  classement pilotes (motogp, moto2, moto3)

Rien n'est codé en dur : la saison « en cours » est celle que l'API désigne comme telle,
donc le site passe tout seul à l'année suivante dès que le calendrier officiel est publié.
Les saisons terminées sont conservées et ne sont plus retéléchargées.

    python scripts/update-data.py          saison en cours + précédente + saisons manquantes
    python scripts/update-data.py --all    retélécharge toutes les saisons depuis FIRST_YEAR

Python 3.9+, aucune dépendance.
"""
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
API_V1 = "https://api.motogp.pulselive.com/motogp/v1"
API_V2 = "https://api.motogp.pulselive.com/motogp/v2"
FIRST_YEAR = 2012          # première saison avec les trois catégories actuelles (Moto3)
MAX_BYTES = 20 * 1024 * 1024

UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
CODE_RE = re.compile(r"^[A-Z]{3}$")
# Nom affiché par l'API -> identifiant du site (l'API ajoute « ™ » et a changé de libellés)
CATEGORY_PATTERNS = {"motogp": r"^MotoGP", "moto2": r"^Moto2", "moto3": r"^Moto3"}


def fetch(path, params=None, base=API_V1):
    """GET JSON, https uniquement vers l'API MotoGP, taille plafonnée, 3 essais."""
    url = f"{base}/{path}" + (f"?{urlencode(params)}" if params else "")
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "PaddockActu/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                final = urlparse(r.geturl())
                if final.scheme != "https" or final.hostname != "api.motogp.pulselive.com":
                    raise ValueError(f"redirection refusée : {r.geturl()}")
                body = r.read(MAX_BYTES + 1)
            if len(body) > MAX_BYTES:
                raise ValueError("réponse trop volumineuse")
            return json.loads(body)
        except urllib.error.HTTPError as e:
            # 404 = saison sans classement (pas encore de course) : inutile de réessayer
            if e.code in (400, 404):
                return None
            if attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(5)
    return None


def text(value):
    return value.strip() if isinstance(value, str) else None


def number(value):
    try:
        return None if value in (None, "") else float(value) if "." in str(value) else int(value)
    except (TypeError, ValueError):
        return None


def standings(season_uuid, category_uuid):
    data = fetch("results/world-standings", {"category": category_uuid, "season": season_uuid, "type": "rider"}, API_V2)
    rows = ((data or {}).get("classification") or {}).get("rider") or []
    out = []
    for row in rows:
        rider = row.get("rider") or {}
        uuid = str(rider.get("riders_api_uuid") or "")
        out.append({
            "position": row.get("position"),
            "points": row.get("points") or 0,
            "race_wins": row.get("race_wins") or 0,
            "podiums": row.get("podiums") or 0,
            "sprint_wins": row.get("sprint_wins") or 0,
            "position_change": row.get("position_change") or 0,
            "last_positions": row.get("last_positions") or {},
            "rider": {
                "full_name": text(rider.get("full_name")) or "",
                "number": rider.get("number"),
                "country": text((rider.get("country") or {}).get("iso")),
                "uuid": uuid if UUID_RE.match(uuid) else None,
            },
            "team": {"name": text(row.get("team_name")) or ""},
            "manufacturer": text((row.get("constructor") or {}).get("name")) or "",
        })
    return out


def calendar(season_uuid, year):
    events = fetch("events", {"seasonUuid": season_uuid, "seasonYear": year}) or []
    gps = sorted((e for e in events if e.get("kind") == "GP"), key=lambda e: e.get("date_start") or "")
    out = []
    for i, ev in enumerate(gps, 1):
        circuit = ev.get("circuit") or {}
        track = (circuit.get("tracks") or [{}])[0] or {}
        laps = {c.get("category_timing_id"): c for c in ev.get("event_categories") or []}
        code = text(ev.get("shortname")) or ""
        out.append({
            "round": i,
            "name": text(ev.get("additional_name")) or text(ev.get("name")),
            "full_name": text(ev.get("name")),
            "shortname": code if CODE_RE.match(code) else f"R{i:02d}",
            "country": text(ev.get("country")),
            "status": ev.get("status"),
            "date_start": ev.get("date_start"),
            "date_end": ev.get("date_end"),
            "circuit": text(circuit.get("name")),
            "city": text(circuit.get("city")),
            "track_image": ((track.get("assets") or {}).get("simple") or {}).get("path"),
            "track": {
                "length_m": number(track.get("lenght")),
                "width_m": number(track.get("width")),
                "longest_straight_m": number(track.get("longest_straight")),
                "left_corners": number(track.get("left_corners")),
                "right_corners": number(track.get("right_corners")),
            },
            "laps": {
                "motogp": (laps.get(3) or {}).get("num_laps"),
                "motogp_sprint": (laps.get(3) or {}).get("sprint_num_laps"),
                "moto2": (laps.get(2) or {}).get("num_laps"),
                "moto3": (laps.get(1) or {}).get("num_laps"),
            },
        })
    return out


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


def update_season(year, season_uuid):
    folder = DATA / str(year)
    cats = fetch("results/categories", {"seasonUuid": season_uuid}) or []
    for slug, pattern in CATEGORY_PATTERNS.items():
        cat = next((c for c in cats if re.match(pattern, c.get("name") or "", re.I)), None)
        if not cat or not UUID_RE.match(str(cat.get("id"))):
            continue
        rows = standings(season_uuid, cat["id"])
        # Ne jamais écraser un bon fichier par une réponse vide ou en erreur
        if rows:
            write_json(folder / f"{slug}.json", {"classification": rows})
            print(f"  {slug} : {len(rows)} pilotes")
    events = calendar(season_uuid, year)
    if events:
        write_json(folder / "calendar.json", events)
        print(f"  calendrier : {len(events)} Grands Prix")
    return folder


def describe(year):
    """Ce que le site trouvera pour cette saison (lu sur disque, donc toujours exact)."""
    folder = DATA / str(year)
    cal = folder / "calendar.json"
    entry = {
        "year": year,
        "calendar": cal.exists(),
        "standings": [c for c in CATEGORY_PATTERNS if (folder / f"{c}.json").exists()],
    }
    if cal.exists():
        events = json.loads(cal.read_text(encoding="utf-8"))
        entry["rounds"] = len(events)
        entry["finished"] = bool(events) and all(e.get("status") == "FINISHED" for e in events)
    return entry


def main():
    force_all = "--all" in sys.argv
    seasons = fetch("results/seasons") or []
    seasons = [s for s in seasons if UUID_RE.match(str(s.get("id"))) and isinstance(s.get("year"), int)]
    current = next((s for s in seasons if s.get("current")), None)
    if not current:
        print("Saison courante introuvable", file=sys.stderr)
        return 1
    current_year = current["year"]
    previous = load_previous()
    stamps = previous.get("updated", {})
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    for s in sorted(seasons, key=lambda s: s["year"], reverse=True):
        year = s["year"]
        if year < FIRST_YEAR or year > current_year:
            continue
        known = describe(year)
        # Une saison terminée et complète ne change plus : on ne la retélécharge pas
        frozen = known.get("finished") and len(known["standings"]) == 3 and year < current_year - 1
        if frozen and not force_all:
            continue
        print(f"Saison {year}")
        try:
            update_season(year, s["id"])
            stamps[str(year)] = now
        except Exception as e:  # une saison en échec ne bloque pas les autres
            print(f"  échec : {e}", file=sys.stderr)

    entries = []
    for folder in sorted(DATA.glob("[0-9][0-9][0-9][0-9]"), reverse=True):
        year = int(folder.name)
        entry = describe(year)
        if entry["calendar"] or entry["standings"]:
            entry["updated_at"] = stamps.get(str(year))
            entries.append(entry)
    write_json(DATA / "seasons.json", {"current": current_year, "updated": stamps, "seasons": entries})
    print(f"{len(entries)} saisons, saison en cours : {current_year}")
    return 0


def load_previous():
    path = DATA / "seasons.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


if __name__ == "__main__":
    sys.exit(main())
