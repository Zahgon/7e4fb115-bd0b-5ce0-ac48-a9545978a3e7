import asyncio
import json
import logging
import unicodedata
import os
import re
import uuid
from datetime import datetime, timezone

from bs4 import BeautifulSoup
from curl_cffi.requests import AsyncSession

from models import new_match_doc

BASE = "https://resultados.fpf.pt"
VALID_ESCALOES = ["U7", "U9", "U10", "U11", "U12", "U13", "U14", "U15", "U16", "U17"]
YOUTH = {"juvenil": 17, "iniciado": 15, "infantil": 13, "benjamim": 11, "traquina": 9, "petiz": 7}
YOUTH_KEYWORDS = [("JUVEN", "Juvenil"), ("JUN. \"B\"", "Juvenil"), ("INICIAD", "Iniciado"), ("JUN. \"C\"", "Iniciado"),
                  ("INFANT", "Infantil"), ("BENJAM", "Benjamim"), ("TRAQUIN", "Traquina"), ("PETI", "Petiz")]
ESCALAO_CATEGORY = {"U7": "Petizes", "U9": "Traquinas", "U10": "Benjamins", "U11": "Benjamins", "U12": "Infantis",
                    "U13": "Infantis", "U14": "Iniciados", "U15": "Iniciados", "U16": "Juvenis", "U17": "Juvenis"}


def display_competition(name: str, escalao: str) -> str:
    """FPF lists the club's Petizes team inside the Traquinas concentrations; show it as Petizes."""
    if escalao == "U7":
        return re.sub(r"SUB-?\s*9", "SUB-7", re.sub("TRAQUINAS", "PETIZES", name, flags=re.I), flags=re.I)
    return name


def contact_key(name: str) -> str:
    """Loose club-name key: no team letter, accents, quotes, punctuation or linking words."""
    s = unicodedata.normalize("NFKD", club_base(name)).encode("ascii", "ignore").decode()
    words = re.sub(r"[^a-z0-9 ]", " ", s.lower()).split()
    return " ".join(w for w in words if w not in {"de", "da", "do", "dos", "das", "e"})


AFVV_CLUB_IDS = [70046, 70039, 70028, 70001, 70025, 70047, 70005, 70003, 70004, 70040, 70002, 70033, 70006, 70023, 70021, 70035, 70038, 70036,
                 70049, 70027, 70032, 70034, 70007, 70008, 70009, 70010, 70037, 70011, 70030, 70012, 70013, 70026, 70024, 70041, 70056, 70014,
                 70015, 70050, 70016, 70017, 70052, 70018, 70031, 70020, 70019, 70051, 70022, 70057, 70029, 70055, 70044,
                 70048, 70054, 70045, 70043, 70053, 70058, 70042]
FPF_SITE = "https://www.fpf.pt/pt/Clubes/Detalhe-de-clube/Club/"


async def sync_club_contacts(db, store_logo, force=False):
    """Official club contacts (email, phone, address, crest) from the FPF club pages, refreshed weekly."""
    st = await db.fpf_status.find_one({"id": "contacts"}) or {}
    last = st.get("at")
    if not force and last and (datetime.now(timezone.utc) - datetime.fromisoformat(last)).days < 7:
        return await apply_club_contacts(db, store_logo)
    ids = set(AFVV_CLUB_IDS) | set(await db.club_contacts.distinct("club_id"))
    async with AsyncSession(impersonate="chrome") as s:
        for cid in ids:
            try:
                r = await s.get(f"{FPF_SITE}{cid}", timeout=30)
                m = re.search(r"var model = (\{.*?\});\s*\n", r.text) if r.status_code == 200 else None
                if not m:
                    continue
                d = json.loads(m.group(1))
                await db.club_contacts.update_one({"club_id": cid}, {"$set": {
                    "club_id": cid, "name": d.get("Description") or "", "base": club_base(d.get("Description") or ""),
                    "email": (d.get("Email") or "").strip(), "phone": (d.get("Phone") or "").strip(),
                    "address": ", ".join(x for x in [d.get("AddressName"), d.get("Location")] if x),
                    "website": d.get("Website") or "", "logo_url": d.get("Logo") if d.get("HasLogo") else "",
                }}, upsert=True)
            except Exception:
                log.warning("club contacts %s failed", cid)
            await asyncio.sleep(0.6)
    await db.fpf_status.update_one({"id": "contacts"}, {"$set": {"at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return await apply_club_contacts(db, store_logo)


async def apply_club_contacts(db, store_logo):
    """Fill email / phone / crest of FPF matches that are still empty (never overwrites Team Manager edits)."""
    contacts = {contact_key(c["name"]): c for c in await db.club_contacts.find({}, {"_id": 0}).to_list(2000) if c.get("name")}
    n = 0
    async for m in db.matches.find({"source": "fpf"}, {"_id": 0, "id": 1, "opponent": 1, "opponent_email": 1,
                                                       "phone_contact": 1, "opponent_logo": 1}):
        c = contacts.get(contact_key(m.get("opponent") or ""))
        if not c:
            continue
        patch = {}
        if c.get("email") and not (m.get("opponent_email") or "").strip():
            patch["opponent_email"] = c["email"]
        pc = m.get("phone_contact") or {}
        if c.get("phone") and not (pc.get("phone") or "").strip() and not (pc.get("name") or "").strip():
            patch["phone_contact"] = {"name": c["name"], "role": "Contacto oficial do clube (FPF)", "phone": c["phone"]}
        if c.get("address"):
            patch["opponent_address"] = c["address"]
        if not m.get("opponent_logo") and c.get("logo_url"):
            if not c.get("logo_ref"):
                try:
                    async with AsyncSession(impersonate="chrome") as s:
                        r = await s.get(c["logo_url"], timeout=20)
                    ctype = r.headers.get("content-type", "")
                    if r.status_code == 200 and ctype.startswith("image/") and len(r.content) > 500:
                        c["logo_ref"] = await store_logo(f"{c['base']}.png", r.content, ctype)
                        await db.club_contacts.update_one({"club_id": c["club_id"]}, {"$set": {"logo_ref": c["logo_ref"]}})
                except Exception:
                    pass
            if c.get("logo_ref"):
                patch["opponent_logo"] = c["logo_ref"]
        if patch:
            await db.matches.update_one({"id": m["id"]}, {"$set": patch})
            n += 1
    return n


MONTHS = {"jan": 1, "fev": 2, "mar": 3, "abr": 4, "mai": 5, "jun": 6, "jul": 7, "ago": 8, "set": 9, "out": 10, "nov": 11, "dez": 12}
log = logging.getLogger("fpf")


def _txt(el):
    return " ".join(el.get_text(" ", strip=True).split()) if el else ""


def _norm(name: str) -> str:
    return " ".join(name.lower().split())


CLUB_NAME = "corral"


def is_club(name: str) -> bool:
    """Whether a team FPF lists is one of the club's teams.

    FPF writes the club's name in several ways and changes it from one import to the next (Sc Corral, Sc Corral "B",
    Sc Corral B), so a team is the club's when its name contains the club's name."""
    return CLUB_NAME in name.lower()


def suggest_escalao(category: str, competition: str, team_name: str) -> str:
    m = re.search(r"SUB[\s.\-]*(\d{1,2})", competition.upper())
    if m:
        n = int(m.group(1))
    else:
        n = YOUTH.get(category.lower(), 17)
        second = re.search(r"2\.?\s*ª|2ª", competition) or re.search(r'"B"', team_name)
        if n in (17, 15) and second:
            n -= 1
    if n == 8:
        n = 9
    esc = f"U{n}"
    return esc if esc in VALID_ESCALOES else "U17"


def _season_label(d: datetime) -> str:
    y = d.year
    return f"{y}/{y + 1}" if d.month >= 7 else f"{y - 1}/{y}"


async def _get(s: AsyncSession, path: str, params=None) -> str:
    for attempt in range(4):
        try:
            r = await s.get(BASE + path, params=params, timeout=30)
            if r.status_code == 200:
                await asyncio.sleep(1.5)
                return r.text
            wait = 30 if r.status_code == 429 else 4
        except Exception:
            wait = 4
        await asyncio.sleep(wait * (attempt + 1))
    raise RuntimeError(f"Site da FPF indisponível de momento ({path}). Tenta novamente mais tarde.")


def parse_club(html: str):
    soup = BeautifulSoup(html, "lxml")
    sel = soup.select_one("#SeasonId option[selected]")
    season_id = sel["value"] if sel else None
    start_year = int(re.match(r"(\d{4})", sel.get_text()).group(1)) if sel else datetime.now().year
    blocks = soup.select(".containerFootballTypes > div")
    teams = []
    male = blocks[0].select_one("#male") if blocks else None
    for t in (male.select(".accordion-title[data-team-id]") if male else []):
        cat = _txt(t).strip()
        if cat.lower() in YOUTH:
            teams.append({"team_id": t["data-team-id"], "category": cat})
    return season_id, start_year, teams


def _parse_schedule(text: str, start_year: int):
    m = re.search(r"(\d{1,2})\s+([a-zç]{3})", text.lower())
    res = {}
    if m and m.group(2) in MONTHS:
        mo = MONTHS[m.group(2)]
        y = start_year if mo >= 7 else start_year + 1
        res["match_date"] = f"{y}-{mo:02d}-{int(m.group(1)):02d}"
    h = re.search(r"(\d{1,2}):(\d{2})", text)
    if h:
        res["kickoff"] = f"{int(h.group(1)):02d}:{h.group(2)}"
    return res


def parse_games(container, start_year: int):
    out = []
    if not container:
        return out
    for g in container.select("div.game"):
        home, away = _txt(g.select_one(".home-team")), _txt(g.select_one(".away-team"))
        if not (is_club(home) or is_club(away)):
            continue
        link = g.find_parent("a", class_="game-link")
        mid = re.search(r"matchId=(\d+)", link.get("href", "")) if link else None
        stadium = g.find_next_sibling("div", class_="game-list-stadium")
        item = {"fpf_match_id": mid.group(1) if mid else None, "home": home, "away": away, "venue": _txt(stadium)}
        sched = g.select_one(".game-schedule")
        item.update(_parse_schedule(_txt(sched), start_year))
        score_el = g.select_one(".score > span")
        sc = re.match(r"^\s*(\d+)\s*-\s*(\d+)", _txt(score_el)) if score_el else None
        if sc:
            item["score"] = (int(sc.group(1)), int(sc.group(2)))
        out.append(item)
    return out


def parse_team_competitions(html: str, start_year: int):
    soup = BeautifulSoup(html, "lxml")
    out = []
    for gr in soup.select(".game-results"):
        info = gr.select_one("a.info")
        m = re.search(r"competitionId=(\d+)", info.get("href", "")) if info else None
        if not m:
            continue
        out.append({"competition_id": m.group(1), "competition": _txt(info.select_one("strong")),
                    "matches": parse_games(gr.select_one("#matches"), start_year)})
    return out


def parse_match(html: str):
    soup = BeautifulSoup(html, "lxml")
    res = {}
    tp = _txt(soup.select_one(".info-time-place"))
    d = re.search(r"Data:\s*(\d{2})-(\d{2})-(\d{4})", tp)
    if d:
        res["match_date"] = f"{d.group(3)}-{d.group(2)}-{d.group(1)}"
    h = re.search(r"Hora:\s*(\d{1,2}:\d{2})", tp)
    if h:
        res["kickoff"] = h.group(1).zfill(5)
    v = re.search(r"Est[aá]dio:\s*(.+)$", tp)
    if v:
        res["venue"] = v.group(1).strip()
    resume = soup.select_one(".game-resume")
    if resume:
        sc = re.search(r"^\s*(\d+)\s*-\s*(\d+)\s*$", _txt(resume.select_one(".text-center strong")))
        if sc:
            res["score"] = (int(sc.group(1)), int(sc.group(2)))
        res["logos"] = [img.get("src", "") for img in resume.select("img")]
    return res


FUTURE_FIXTURES = 4


async def _upcoming_matches(db, s, comp_id, season_id, start_year, stats, include_past=False):
    """Club matches of a competition (club's series only; next few matchdays; past ones once if include_past)."""
    html = await _get(s, "/Competition/Details", {"competitionId": comp_id, "seasonId": season_id})
    soup = BeautifulSoup(html, "lxml")
    series = [b for b in soup.select("div.game-results[id^=htmlSerieId_]") if "corral" in b.get_text().lower()]
    scopes = series or [soup]
    found = []
    fixture_ids = []
    cached = set(await db.fpf_fixture_cache.distinct("fixture_id"))
    for scope in scopes:
        for gm in scope.select("[id^=classificationMatchSection_] #matches"):
            found.extend(parse_games(gm, start_year))
        future = 0
        for a in scope.select(".game-nav-slider a[href*=fixtureId]"):
            cls = a.get("class") or []
            fid = re.search(r"fixtureId=(\d+)", a["href"]).group(1)
            if "current" in cls:
                continue
            if "past" in cls:
                if include_past and fid not in cached:
                    fixture_ids.append((fid, True))
            elif future < FUTURE_FIXTURES:
                future += 1
                fixture_ids.append((fid, False))
    for fid, past in dict.fromkeys(fixture_ids):
        try:
            fs = BeautifulSoup(await _get(s, "/Competition/GetClassificationAndMatchesByFixture", {"fixtureId": fid}), "lxml")
            games = parse_games(fs.select_one("#matches"), start_year)
            found.extend(games)
            if past and all(g.get("score") for g in games):
                await db.fpf_fixture_cache.update_one({"fixture_id": fid}, {"$set": {"fixture_id": fid}}, upsert=True)
        except Exception:
            log.warning("fixture %s failed", fid)
            stats["errors"] += 1
    return found


async def run_sync(db, store_logo):
    """Import all AFVV youth matches of the club. store_logo(name, bytes, ctype) -> file ref."""
    club_id = os.environ["FPF_CLUB_ID"]
    assoc_id = os.environ["FPF_ASSOCIATION_ID"]
    stats = {"created": 0, "updated": 0, "competitions": 0, "errors": 0}
    async with AsyncSession(impersonate="chrome") as s:
        season_id, start_year, teams = parse_club(await _get(s, "/Club/Details", {"clubId": club_id}))
        afvv_html = await _get(s, "/Competition/GetCompetitionsByAssociation", {"associationId": assoc_id, "seasonId": season_id})
        afvv = set(re.findall(r"competitionId=(\d+)", afvv_html))
        done = set()
        for t in teams:
            try:
                comps = parse_team_competitions(await _get(s, "/Team/TeamCompetitions",
                                                           {"teamId": t["team_id"], "seasonId": season_id}), start_year)
            except Exception:
                log.warning("team %s failed", t["team_id"])
                stats["errors"] += 1
                continue
            for c in comps:
                if c["competition_id"] not in afvv:
                    continue
                done.add(c["competition_id"])
                stats["competitions"] += 1
                try:
                    games = c["matches"] + await _upcoming_matches(db, s, c["competition_id"], season_id, start_year, stats)
                except Exception:
                    log.warning("competition %s failed", c["competition_id"])
                    stats["errors"] += 1
                    games = c["matches"]
                await _import_games(db, s, t["category"], c, games, season_id, store_logo, stats)
        # Youth AFVV competitions where the club plays but that are not linked to a club team on FPF
        for c in parse_youth_competitions(afvv_html):
            if c["competition_id"] in done:
                continue
            try:
                games = await _upcoming_matches(db, s, c["competition_id"], season_id, start_year, stats, include_past=True)
            except Exception:
                log.warning("competition %s failed", c["competition_id"])
                stats["errors"] += 1
                continue
            if games:
                stats["competitions"] += 1
                await _import_games(db, s, c["category"], c, games, season_id, store_logo, stats)
        stats["logos"] = await fill_logos(db, s, store_logo)
    try:
        stats["contacts"] = await sync_club_contacts(db, store_logo)
    except Exception:
        log.exception("club contacts failed")
    return stats


def parse_youth_competitions(html: str):
    soup = BeautifulSoup(html, "lxml")
    out = []
    for a in soup.select("a[href*=competitionId]"):
        name = _txt(a)
        up = name.upper()
        if "FUTSAL" in up:
            continue
        cat = next((c for k, c in YOUTH_KEYWORDS if k in up), None)
        if cat:
            out.append({"competition_id": re.search(r"competitionId=(\d+)", a["href"]).group(1),
                        "competition": name, "category": cat})
    return list({c["competition_id"]: c for c in out}.values())


async def organizer_for_venue(db, venue: str):
    """Club that usually hosts matches at this venue (from imported matches)."""
    if not venue:
        return None
    counts = {}
    async for m in db.matches.find({"venue": venue, "is_concentration": {"$ne": True}},
                                   {"_id": 0, "home_away": 1, "opponent": 1, "opponent_logo": 1}):
        host = "SC Corral" if m.get("home_away") == "home" else re.sub(r'\s*"[A-Z]"\s*$', "", m["opponent"]).strip()
        n, logo = counts.get(host, (0, None))
        counts[host] = (n + 1, logo or (m.get("opponent_logo") if host != "SC Corral" else None))
    if not counts:
        return None
    host = max(counts, key=lambda k: counts[k][0])
    return host, counts[host][1]


async def _import_concentrations(db, category, c, games, season_id, stats):
    by_team_date = {}
    for g in games:
        if g.get("match_date"):
            our = g["home"] if is_club(g["home"]) else g["away"]
            by_team_date.setdefault((our, g["match_date"]), []).append(g)
    for (our, date), gs in by_team_date.items():
        mp = await _mapping_for(db, category, c, our, season_id)
        venue = next((g["venue"] for g in gs if g.get("venue")), "")
        org = await organizer_for_venue(db, venue)
        organizer, logo = org if org else ("Concentração", None)
        fpf_key = f"conc|{c['competition_id']}|{date}|{_norm(our)}"
        patch = {
            "opponent": organizer, "home_away": "home" if organizer == "SC Corral" else "away",
            "is_concentration": True, "competition": display_competition(c["competition"], mp["escalao"]),
            "competition_type": "Campeonato",
            "official": True, "match_date": date, "kickoff": min((g.get("kickoff") or "") for g in gs) or "",
            "venue": venue, "escalao": mp["escalao"], "fpf_mapping_key": mp["key"], "fpf_key": fpf_key,
            "fpf_match_id": None, "fpf_team_name": our, "season": _season_label(datetime.strptime(date, "%Y-%m-%d")),
            "fpf_synced_at": datetime.now(timezone.utc).isoformat(),
        }
        existing = await db.matches.find_one({"fpf_key": fpf_key}, {"_id": 0, "id": 1, "opponent_logo": 1}) or \
            await db.matches.find_one({"fpf_key": f"conc|{c['competition_id']}|{date}", "fpf_team_name": our},
                                      {"_id": 0, "id": 1, "opponent_logo": 1})
        if existing:
            if logo and not existing.get("opponent_logo"):
                patch["opponent_logo"] = logo
            await db.matches.update_one({"id": existing["id"]}, {"$set": patch})
            stats["updated"] += 1
        else:
            await db.matches.insert_one(new_match_doc({**patch, "opponent_logo": logo, "source": "fpf"}))
            stats["created"] += 1


async def _import_games(db, s, category, c, games, season_id, store_logo, stats):
    if category in ("Traquina", "Petiz"):
        try:
            await _import_concentrations(db, category, c, games, season_id, stats)
        except Exception:
            log.exception("concentration import failed %s", c["competition_id"])
            stats["errors"] += 1
        return
    seen = set()
    for g in games:
        k = (_norm(g["home"]), _norm(g["away"]), g.get("match_date"))
        if k in seen:
            continue
        seen.add(k)
        try:
            await _import_match(db, s, category, c, g, season_id, store_logo, stats)
        except Exception:
            log.exception("match import failed %s", g)
            stats["errors"] += 1


def club_base(name: str) -> str:
    return _norm(re.sub(r'\s*"[A-Z]"\s*$', "", name))


def parse_all_links(html: str):
    soup = BeautifulSoup(html, "lxml")
    out = []
    for a in soup.select("a.game-link"):
        mm = re.search(r"matchId=(\d+)", a.get("href", ""))
        if mm:
            out.append((mm.group(1), _txt(a.select_one(".home-team")), _txt(a.select_one(".away-team"))))
    return out


async def fill_logos(db, s, store_logo):
    """Fetch official FPF club crests for every opponent still without a logo."""
    missing = {}
    for name in await db.matches.distinct("opponent", {"source": "fpf", "opponent_logo": None}):
        missing.setdefault(club_base(name), []).append(name)
    if not missing:
        return 0
    found = {}
    for t in await db.teams.find({"logo": {"$ne": None}}, {"_id": 0}).to_list(2000):
        b = club_base(t["name"])
        if b in missing:
            found[b] = t["logo"]
    candidates = {}
    async for m in db.matches.find({"fpf_match_id": {"$ne": None}}, {"_id": 0, "fpf_match_id": 1, "opponent": 1}):
        candidates.setdefault(club_base(m["opponent"]), m["fpf_match_id"])
    if any(b not in found and b not in candidates for b in missing):
        for comp_id in await db.fpf_mappings.distinct("competition_id"):
            mp = await db.fpf_mappings.find_one({"competition_id": comp_id}, {"_id": 0, "season_id": 1})
            try:
                html = await _get(s, "/Competition/Details", {"competitionId": comp_id, "seasonId": mp["season_id"]})
            except Exception:
                continue
            soup = BeautifulSoup(html, "lxml")
            fids = [re.search(r"fixtureId=(\d+)", a["href"]).group(1)
                    for a in soup.select(".game-nav-slider a.past[href*=fixtureId]")]
            links = parse_all_links(html)
            for fid in fids:
                try:
                    links += parse_all_links(await _get(s, "/Competition/GetClassificationAndMatchesByFixture", {"fixtureId": fid}))
                except Exception:
                    pass
            for mid, home, away in links:
                for side in (home, away):
                    candidates.setdefault(club_base(side), mid)
    count = 0
    for base, names in missing.items():
        ref = found.get(base)
        if not ref and base in candidates:
            try:
                soup = BeautifulSoup(await _get(s, "/Match/GetMatchInformation", {"matchId": candidates[base]}), "lxml")
            except Exception:
                continue
            for img in soup.select("img[src*='/Club/Logo/']"):
                if club_base(img.get("alt", "")) == base:
                    try:
                        r = await s.get(BASE + img["src"], timeout=20)
                        ctype = r.headers.get("content-type", "")
                        if r.status_code == 200 and ctype.startswith("image/") and len(r.content) > 200:
                            ref = await store_logo(f"{base}.png", r.content, ctype)
                    except Exception:
                        pass
                    break
        if not ref:
            continue
        for name in names:
            key = name.strip().lower()
            await db.teams.update_one(
                {"name_key": key},
                {"$set": {"name": name, "name_key": key, "logo": ref}, "$setOnInsert": {"id": str(uuid.uuid4()), "email": ""}},
                upsert=True,
            )
            res = await db.matches.update_many({"opponent": name, "opponent_logo": None}, {"$set": {"opponent_logo": ref}})
            count += res.modified_count
    return count


async def _mapping_for(db, category, comp, team_name, season_id):
    key = f"{comp['competition_id']}|{team_name}"
    mp = await db.fpf_mappings.find_one({"key": key}, {"_id": 0})
    if not mp:
        mp = {
            "id": str(uuid.uuid4()), "key": key, "competition_id": comp["competition_id"],
            "competition": comp["competition"], "category": category, "team_name": team_name,
            "season_id": season_id, "escalao": suggest_escalao(category, comp["competition"], team_name),
        }
        try:
            await db.fpf_mappings.insert_one(dict(mp))
        except Exception:
            mp = await db.fpf_mappings.find_one({"key": key}, {"_id": 0})
    return mp


async def _import_match(db, s, category, comp, g, season_id, store_logo, stats):
    home_is_us = is_club(g["home"])
    our = g["home"] if home_is_us else g["away"]
    opponent = g["away"] if home_is_us else g["home"]
    mp = await _mapping_for(db, category, comp, our, season_id)
    fpf_key = f"{comp['competition_id']}|{_norm(g['home'])}|{_norm(g['away'])}"
    q = {"fpf_match_id": g["fpf_match_id"]} if g.get("fpf_match_id") else {"fpf_key": fpf_key, "fpf_match_id": None}
    existing = await db.matches.find_one(q, {"_id": 0})
    if not existing and g.get("fpf_match_id"):
        existing = await db.matches.find_one({"fpf_key": fpf_key, "fpf_match_id": None}, {"_id": 0})
    if existing and existing.get("result_us") is not None and existing.get("kickoff") and "score" in g:
        return
    det = {}
    if g.get("fpf_match_id") and not (existing and existing.get("kickoff") and existing.get("result_us") is not None):
        det = parse_match(await _get(s, "/Match/GetMatchInformation", {"matchId": g["fpf_match_id"]}))
    date = det.get("match_date") or g.get("match_date", "")
    patch = {
        "opponent": opponent, "home_away": "home" if home_is_us else "away",
        "competition": display_competition(comp["competition"], mp["escalao"]),
        "competition_type": "Taça" if "TAÇA" in comp["competition"].upper() else "Campeonato",
        "official": True, "match_date": date, "kickoff": det.get("kickoff") or g.get("kickoff", ""),
        "venue": det.get("venue") or g.get("venue", ""), "escalao": mp["escalao"], "fpf_mapping_key": mp["key"],
        "fpf_key": fpf_key, "fpf_match_id": g.get("fpf_match_id"), "fpf_team_name": our,
        "fpf_synced_at": datetime.now(timezone.utc).isoformat(),
    }
    if date:
        patch["season"] = _season_label(datetime.strptime(date, "%Y-%m-%d"))
    sc = det.get("score") or g.get("score")
    if sc:
        patch["result_us"], patch["result_them"] = (sc if home_is_us else (sc[1], sc[0]))
    logo = await _opponent_logo(db, s, opponent, det.get("logos") or [], home_is_us, store_logo)
    if existing:
        if logo and not existing.get("opponent_logo"):
            patch["opponent_logo"] = logo
        await db.matches.update_one({"id": existing["id"]}, {"$set": patch})
        stats["updated"] += 1
    else:
        await db.matches.insert_one(new_match_doc({**patch, "opponent_logo": logo, "source": "fpf"}))
        stats["created"] += 1


async def _opponent_logo(db, s, name, logos, home_is_us, store_logo):
    key = name.strip().lower()
    team = await db.teams.find_one({"name_key": key}, {"_id": 0})
    if team and team.get("logo"):
        return team["logo"]
    base = club_base(name)
    for t in await db.teams.find({"logo": {"$ne": None}}, {"_id": 0, "name": 1, "logo": 1}).to_list(5000):
        if club_base(t["name"]) == base:
            return t["logo"]
    src = logos[1] if home_is_us and len(logos) > 1 else (logos[0] if logos else "")
    if not src or "default" in src.lower():
        return None
    try:
        r = await s.get(src if src.startswith("http") else BASE + src, timeout=20)
        ctype = r.headers.get("content-type", "image/png")
        if r.status_code != 200 or not ctype.startswith("image/"):
            return None
        ref = await store_logo(f"{key}.png", r.content, ctype)
    except Exception:
        return None
    await db.teams.update_one(
        {"name_key": key},
        {"$set": {"name": name, "name_key": key, "logo": ref}, "$setOnInsert": {"id": str(uuid.uuid4()), "email": ""}},
        upsert=True,
    )
    return ref
