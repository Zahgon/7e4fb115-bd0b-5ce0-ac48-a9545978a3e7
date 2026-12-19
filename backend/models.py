import uuid
from datetime import datetime, timezone

COORD = "Coordenação/Administração"
ESCALOES = ["U7", "U9", "U10", "U11", "U12", "U13", "U14", "U15", "U16", "U17"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def current_season() -> str:
    d = datetime.now(timezone.utc)
    return f"{d.year}/{d.year + 1}" if d.month >= 7 else f"{d.year - 1}/{d.year}"


def new_match_doc(data: dict) -> dict:
    kit_part = {"shirt": "", "shorts": "", "socks": ""}
    doc = {
        "id": str(uuid.uuid4()),
        "opponent": "", "home_away": "home", "competition": "", "competition_type": "Campeonato",
        "match_date": "", "kickoff": "", "venue": "", "opponent_email": "", "season": current_season(),
        "official": True, "escalao": "U17", "opponent_logo": None, "source": "manual",
        "kit": {"outfield": dict(kit_part), "gk": dict(kit_part), "vests": ""},
        "checklist": {}, "transport": {"comitiva": None, "vehicles": []}, "infra_checks": [],
        "email_proof": [], "received_info": [], "kit_photos": [], "convocatoria": [], "matchsheet": [],
        "phone_contact": {"name": "", "role": "", "phone": ""},
        "result_us": None, "result_them": None, "video_link": "", "notes": "",
        "created_at": now_iso(),
    }
    doc.update({k: v for k, v in data.items() if v is not None or k == "opponent_logo"})
    return doc
