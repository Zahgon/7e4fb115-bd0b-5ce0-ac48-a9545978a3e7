from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).parent / ".env")

import asyncio
import hmac
import logging
import os
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List

import bcrypt
import jwt
from bson import ObjectId
from fastapi import FastAPI, APIRouter, HTTPException, Request, UploadFile, File, Form, Depends, BackgroundTasks
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

import fpf
import report
import pdfs
from models import COORD, ESCALOES, new_match_doc, now_iso, current_season

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
fs = AsyncIOMotorGridFSBucket(db)

app = FastAPI()
api = APIRouter(prefix="/api")
logger = logging.getLogger("zaragoza")
logging.basicConfig(level=logging.INFO)

JWT_ALG = "HS256"
FILE_FIELDS = {"email_proof", "received_info", "kit_photos", "kit_photos_opponent", "convocatoria", "matchsheet"}
ALL_ACCESS_FUNCOES = ("Coordenador", "Diretor")
CHECKLIST = [
    ("balls", "Bolas (verificar pressão)"), ("match_vests", "Coletes"), ("armbands", "Braçadeiras"),
    ("blankets", "Mantas (apenas inverno)"), ("water", "Garrafas de água"), ("kits", "Equipamentos"),
    ("food_intra", "Alimentação intra-jogo"), ("food_post", "Alimentação pós-jogo"), ("veo", "VEO e suporte"),
    ("physio_bag", "Saco de fisioterapeuta"), ("ice_bag", "Mala de gelo"),
    ("referee_snacks", "Lanches para equipa de arbitragem (jogos em casa)"), ("rega", "Rega"),
    ("match_sheets", "Fichas de jogo"), ("afvv_card_folder", "Capa de cartões AFVV"),
]
TRIP_LABELS = {"treino": "Treino", "prep": "Jogo de preparação", "oficial": "Jogo oficial"}


# ---------- auth helpers ----------
def hash_pw(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def check_pw(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


def make_token(uid: str) -> str:
    payload = {"sub": uid, "type": "access", "exp": datetime.now(timezone.utc) + timedelta(days=7)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALG)


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "name", "role", "funcao", "escalao")}


def client_ip(request: Request) -> str:
    fwd = request.headers.get("X-Forwarded-For", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "")


async def current_user(request: Request) -> dict:
    token = None
    h = request.headers.get("Authorization", "")
    if h.startswith("Bearer "):
        token = h[7:]
    token = token or request.query_params.get("auth")
    if not token:
        raise HTTPException(401, "Sessão em falta")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALG])
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Sessão inválida ou expirada")
    u = await db.users.find_one({"id": payload.get("sub")}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(401, "Utilizador não encontrado")
    return u


def is_coord(u: dict) -> bool:
    return u.get("escalao") == COORD or u.get("role") in ("admin", "gestor") or u.get("funcao") in ALL_ACCESS_FUNCOES


async def coord_user(u: dict = Depends(current_user)) -> dict:
    if not is_coord(u):
        raise HTTPException(403, "Apenas Coordenação/Administração")
    return u


def esc_filter(u: dict) -> dict:
    return {} if is_coord(u) else {"escalao": u.get("escalao")}


# ---------- files ----------
async def store_file(filename: str, data: bytes, ctype: str) -> dict:
    fid = await fs.upload_from_stream(filename or "ficheiro", data, metadata={"content_type": ctype})
    return {"id": str(fid), "filename": filename, "content_type": ctype}


async def store_upload(file: UploadFile) -> dict:
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(400, "Ficheiro demasiado grande (máx. 15MB)")
    return await store_file(file.filename, data, file.content_type or "application/octet-stream")


async def delete_file(fid: str):
    try:
        await fs.delete(ObjectId(fid))
    except Exception:
        pass


@api.get("/files/{fid}")
async def get_file(fid: str, u: dict = Depends(current_user)):
    try:
        stream = await fs.open_download_stream(ObjectId(fid))
    except Exception:
        raise HTTPException(404, "Ficheiro não encontrado")
    data = await stream.read()
    ctype = (stream.metadata or {}).get("content_type", "application/octet-stream")
    return Response(data, media_type=ctype, headers={"Cache-Control": "private, max-age=86400"})


# ---------- auth routes ----------
class LoginIn(BaseModel):
    email: EmailStr
    password: str


class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    funcao: str = ""
    escalao: str


class UserIn(BaseModel):
    name: str = ""
    email: EmailStr
    password: str
    funcao: str = ""
    escalao: str = COORD


class PinIn(BaseModel):
    pin: str


@api.post("/auth/register")
async def register(body: RegisterIn):
    escalao = COORD if body.funcao in ALL_ACCESS_FUNCOES else body.escalao
    if escalao != COORD and escalao not in ESCALOES:
        raise HTTPException(400, "Escalão inválido. Contas de Coordenação são criadas pela Administração.")
    if escalao == COORD and body.funcao not in ALL_ACCESS_FUNCOES:
        raise HTTPException(400, "Escalão inválido. Contas de Coordenação são criadas pela Administração.")
    if len(body.password) < 6:
        raise HTTPException(400, "A password deve ter pelo menos 6 caracteres")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Já existe uma conta com este email")
    u = {"id": str(uuid.uuid4()), "email": email, "name": body.name.strip(), "funcao": body.funcao,
         "escalao": escalao, "role": "user", "password_hash": hash_pw(body.password), "created_at": now_iso()}
    await db.users.insert_one(dict(u))
    return {"token": make_token(u["id"]), "user": public_user(u)}


@api.post("/auth/login")
async def login(body: LoginIn, request: Request):
    email = body.email.lower()
    ident = f"{client_ip(request)}:{email}"
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("until", "") > now_iso():
        raise HTTPException(429, "Demasiadas tentativas. Tenta novamente dentro de 15 minutos.")
    u = await db.users.find_one({"email": email})
    if not u or not check_pw(body.password, u.get("password_hash", "")):
        until = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": ident}, {"$inc": {"count": 1}, "$set": {"until": until}}, upsert=True)
        raise HTTPException(401, "Email ou password incorretos")
    await db.login_attempts.delete_one({"identifier": ident})
    return {"token": make_token(u["id"]), "user": public_user(u)}


@api.post("/auth/pin-login")
async def pin_login(body: PinIn, request: Request):
    ident = f"pin:{client_ip(request)}"
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("until", "") > now_iso():
        raise HTTPException(429, "Demasiadas tentativas. Tenta novamente dentro de 15 minutos.")
    if not hmac.compare_digest(body.pin.strip(), os.environ["APP_MANAGER_PIN"]):
        until = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": ident}, {"$inc": {"count": 1}, "$set": {"until": until}}, upsert=True)
        raise HTTPException(401, "PIN incorreto")
    await db.login_attempts.delete_one({"identifier": ident})
    u = await db.users.find_one({"role": "gestor"}, {"_id": 0})
    return {"token": make_token(u["id"]), "user": public_user(u)}


@api.get("/auth/me")
async def me(u: dict = Depends(current_user)):
    return public_user(u)


@api.get("/auth/users")
async def list_users(u: dict = Depends(coord_user)):
    return await db.users.find({"role": {"$ne": "gestor"}}, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(1000)


@api.post("/auth/users")
async def create_user(body: UserIn, u: dict = Depends(coord_user)):
    if body.escalao not in ESCALOES + [COORD]:
        raise HTTPException(400, "Escalão inválido")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Já existe uma conta com este email")
    nu = {"id": str(uuid.uuid4()), "email": email, "name": body.name.strip(), "funcao": body.funcao,
          "escalao": COORD if body.funcao in ALL_ACCESS_FUNCOES else body.escalao, "role": "user", "password_hash": hash_pw(body.password), "created_at": now_iso()}
    await db.users.insert_one(dict(nu))
    return public_user(nu)


@api.delete("/auth/users/{uid}")
async def delete_user(uid: str, u: dict = Depends(coord_user)):
    target = await db.users.find_one({"id": uid})
    if not target or target.get("role") in ("admin", "gestor") or uid == u["id"]:
        raise HTTPException(400, "Não é possível eliminar este utilizador")
    await db.users.delete_one({"id": uid})
    return {"ok": True}


# ---------- teams & competitions ----------
@api.get("/teams")
async def list_teams(u: dict = Depends(current_user)):
    return await db.teams.find({}, {"_id": 0}).sort("name", 1).to_list(2000)


@api.post("/teams")
async def upsert_team(name: str = Form(...), email: str = Form(""), file: Optional[UploadFile] = File(None),
                      u: dict = Depends(current_user)):
    key = name.strip().lower()
    patch = {"name": name.strip(), "name_key": key}
    if email:
        patch["email"] = email
    if file:
        patch["logo"] = await store_upload(file)
    await db.teams.update_one({"name_key": key}, {"$set": patch, "$setOnInsert": {"id": str(uuid.uuid4())}}, upsert=True)
    if file:
        await propagate_logo(name.strip(), patch["logo"])
    return await db.teams.find_one({"name_key": key}, {"_id": 0})


@api.get("/competitions")
async def list_competitions(u: dict = Depends(current_user)):
    names = sorted(n for n in await db.matches.distinct("competition") if n)
    return [{"id": str(i), "name": n} for i, n in enumerate(names)]


# ---------- matches ----------
class MatchIn(BaseModel):
    opponent: str
    home_away: str = "home"
    competition: str = ""
    competition_type: str = "Campeonato"
    match_date: str = ""
    kickoff: str = ""
    venue: str = ""
    opponent_email: str = ""
    season: str = ""
    official: bool = True
    escalao: str = ""
    opponent_logo: Optional[dict] = None


UPDATABLE = {"opponent", "home_away", "competition", "competition_type", "match_date", "kickoff", "venue",
             "opponent_email", "official", "escalao", "opponent_logo", "kit", "kit_opponent", "checklist", "transport",
             "venue_address", "fan_behavior",
             "infra_checks", "phone_contact", "result_us", "result_them", "video_link", "notes", "invites"}


async def get_match_for(mid: str, u: dict) -> dict:
    m = await db.matches.find_one({"id": mid, **esc_filter(u)}, {"_id": 0})
    if not m:
        raise HTTPException(404, "Jogo não encontrado")
    return m


@api.get("/matches")
async def list_matches(u: dict = Depends(current_user)):
    return await db.matches.find(esc_filter(u), {"_id": 0}).sort([("match_date", 1), ("kickoff", 1)]).to_list(5000)


@api.post("/matches")
async def create_match(body: MatchIn, u: dict = Depends(current_user)):
    data = body.model_dump()
    data["escalao"] = data["escalao"] if is_coord(u) else u.get("escalao")
    if data["escalao"] not in ESCALOES:
        raise HTTPException(400, "Escalão inválido")
    data["season"] = data["season"] or current_season()
    doc = new_match_doc(data)
    await db.matches.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@api.get("/matches/{mid}")
async def get_match(mid: str, u: dict = Depends(current_user)):
    return await get_match_for(mid, u)


@api.put("/matches/{mid}")
async def update_match(mid: str, patch: dict, u: dict = Depends(current_user)):
    await get_match_for(mid, u)
    clean = {k: v for k, v in patch.items() if k in UPDATABLE}
    if "fan_behavior" in clean:
        fb = clean["fan_behavior"] if isinstance(clean["fan_behavior"], dict) else {}
        for side in ("us", "them"):
            v = fb.get(side)
            if v is not None and (not isinstance(v, int) or isinstance(v, bool) or not 0 <= v <= 5):
                raise HTTPException(400, "A avaliação tem de ser um número de 0 a 5")
        clean["fan_behavior"] = {"us": fb.get("us"), "them": fb.get("them"), "notes": str(fb.get("notes") or "")}
    if "escalao" in clean and (not is_coord(u) or clean["escalao"] not in ESCALOES):
        clean.pop("escalao")
    if clean:
        await db.matches.update_one({"id": mid}, {"$set": clean})
        if "escalao" in clean:
            await db.expenses.update_many({"match_id": mid}, {"$set": {"escalao": clean["escalao"]}})
        if clean.get("opponent_logo"):
            m = await db.matches.find_one({"id": mid}, {"_id": 0, "opponent": 1})
            await propagate_logo(m.get("opponent", ""), clean["opponent_logo"])
    return await get_match_for(mid, u)


async def backfill_logos():
    """Copy crests already set on one match to every match of the same club still missing it."""
    by_base = {}
    async for m in db.matches.find({"opponent_logo": {"$ne": None}}, {"_id": 0, "opponent": 1, "opponent_logo": 1}):
        by_base.setdefault(fpf.club_base(m["opponent"]), m["opponent_logo"])
    for t in await db.teams.find({"logo": {"$ne": None}}, {"_id": 0, "name": 1, "logo": 1}).to_list(5000):
        by_base.setdefault(fpf.club_base(t["name"]), t["logo"])
    for name in await db.matches.distinct("opponent", {"opponent_logo": None}):
        logo = by_base.get(fpf.club_base(name))
        if logo:
            await db.matches.update_many({"opponent": name, "opponent_logo": None}, {"$set": {"opponent_logo": logo}})


async def propagate_logo(opponent: str, logo: dict):
    """Apply a club crest to every match and team entry of the same club (all escalões, A/B teams)."""
    base = fpf.club_base(opponent)
    if not base:
        return
    names = {n for n in await db.matches.distinct("opponent") if fpf.club_base(n) == base}
    names |= {t["name"] for t in await db.teams.find({}, {"_id": 0, "name": 1}).to_list(5000) if fpf.club_base(t["name"]) == base}
    names.add(opponent.strip())
    for n in names:
        await db.matches.update_many({"opponent": n}, {"$set": {"opponent_logo": logo}})
        await db.teams.update_one({"name_key": n.lower()}, {"$set": {"name": n, "name_key": n.lower(), "logo": logo},
                                                          "$setOnInsert": {"id": str(uuid.uuid4()), "email": ""}}, upsert=True)


@api.delete("/matches/{mid}")
async def delete_match(mid: str, u: dict = Depends(current_user)):
    m = await get_match_for(mid, u)
    refs = [f for fld in FILE_FIELDS for f in (m.get(fld) or [])]
    refs += [p for r in (m.get("infra_checks") or []) for p in (r.get("photos") or [])]
    refs += [p for it in (m.get("nonconformities") or []) for p in report.nc_photos(it)]
    async for e in db.expenses.find({"match_id": mid, "invoice": {"$ne": None}}, {"invoice": 1}):
        refs.append(e["invoice"])
    for ref in refs:
        await delete_file(ref["id"])
    async for lg in db.vehicle_logs.find({"match_id": mid}, {"km_start_photo": 1, "km_end_photo": 1}):
        for k in ("km_start_photo", "km_end_photo"):
            if lg.get(k):
                await delete_file(lg[k]["id"])
    await db.vehicle_logs.delete_many({"match_id": mid})
    await db.matches.delete_one({"id": mid})
    await db.expenses.delete_many({"match_id": mid})
    return {"ok": True}


@api.post("/matches/{mid}/files")
async def add_match_file(mid: str, field: str, file: UploadFile = File(...), u: dict = Depends(current_user)):
    if field not in FILE_FIELDS:
        raise HTTPException(400, "Campo inválido")
    await get_match_for(mid, u)
    ref = await store_upload(file)
    await db.matches.update_one({"id": mid}, {"$push": {field: ref}})
    return ref


@api.delete("/matches/{mid}/files/{fid}")
async def remove_match_file(mid: str, fid: str, field: str, u: dict = Depends(current_user)):
    if field not in FILE_FIELDS:
        raise HTTPException(400, "Campo inválido")
    await get_match_for(mid, u)
    await db.matches.update_one({"id": mid}, {"$pull": {field: {"id": fid}}})
    await delete_file(fid)
    return {"ok": True}


@api.post("/matches/{mid}/infra/{rid}/photo")
async def add_infra_photo(mid: str, rid: str, file: UploadFile = File(...), u: dict = Depends(current_user)):
    m = await get_match_for(mid, u)
    if not any(r.get("id") == rid for r in m.get("infra_checks") or []):
        raise HTTPException(404, "Registo não encontrado")
    ref = await store_upload(file)
    await db.matches.update_one({"id": mid, "infra_checks.id": rid}, {"$push": {"infra_checks.$.photos": ref}})
    return ref


@api.delete("/matches/{mid}/infra/{rid}/photo/{fid}")
async def remove_infra_photo(mid: str, rid: str, fid: str, u: dict = Depends(current_user)):
    await get_match_for(mid, u)
    await db.matches.update_one({"id": mid, "infra_checks.id": rid}, {"$pull": {"infra_checks.$.photos": {"id": fid}}})
    await delete_file(fid)
    return {"ok": True}


@api.post("/matches/{mid}/nonconformities")
async def add_nonconformity(mid: str, caption: str = Form(""), files: List[UploadFile] = File(...), u: dict = Depends(current_user)):
    await get_match_for(mid, u)
    if not caption.strip():
        raise HTTPException(400, "Escreve a legenda da não conformidade")
    if not 1 <= len(files) <= 3:
        raise HTTPException(400, "Junta entre 1 e 3 fotos")
    if any(not (f.content_type or "").startswith("image/") for f in files):
        raise HTTPException(400, "Só são aceites fotos")
    photos = [await store_upload(f) for f in files]
    item = {"id": str(uuid.uuid4()), "caption": caption.strip(), "photos": photos,
            "created_at": now_iso(), "created_by": u.get("name", "")}
    await db.matches.update_one({"id": mid}, {"$push": {"nonconformities": item}})
    return item


@api.put("/matches/{mid}/nonconformities/{nid}")
async def edit_nonconformity(mid: str, nid: str, body: dict, u: dict = Depends(current_user)):
    await get_match_for(mid, u)
    res = await db.matches.update_one({"id": mid, "nonconformities.id": nid},
                                      {"$set": {"nonconformities.$.caption": str(body.get("caption", "")).strip()}})
    if not res.matched_count:
        raise HTTPException(404, "Não conformidade não encontrada")
    return {"ok": True}


@api.delete("/matches/{mid}/nonconformities/{nid}")
async def remove_nonconformity(mid: str, nid: str, u: dict = Depends(current_user)):
    m = await get_match_for(mid, u)
    for it in m.get("nonconformities") or []:
        if it["id"] == nid:
            for p in report.nc_photos(it):
                await delete_file(p["id"])
    await db.matches.update_one({"id": mid}, {"$pull": {"nonconformities": {"id": nid}}})
    return {"ok": True}


def _pdf(data: bytes, name: str) -> Response:
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{name}"'})


async def _report_images(m: dict, logs: list) -> dict:
    refs = [f for fld in FILE_FIELDS for f in (m.get(fld) or [])]
    refs += [p for r in (m.get("infra_checks") or []) for p in (r.get("photos") or [])]
    refs += [p for it in (m.get("nonconformities") or []) for p in report.nc_photos(it)]
    refs += [lg[k] for lg in logs for k in ("km_start_photo", "km_end_photo") if lg.get(k)]
    if m.get("opponent_logo"):
        refs.append(m["opponent_logo"])
    out = {}
    for ref in refs:
        try:
            stream = await fs.open_download_stream(ObjectId(ref["id"]))
            data = await stream.read()
            ctype = (stream.metadata or {}).get("content_type", "")
            out[ref["id"]] = await asyncio.to_thread(pdfs.to_images, data, ctype, ref.get("filename", ""))
        except Exception:
            logger.warning("report image %s failed", ref.get("id"))
    return out


@api.get("/matches/{mid}/report.pdf")
async def match_report(mid: str, u: dict = Depends(current_user)):
    m = await get_match_for(mid, u)
    logs = await db.vehicle_logs.find({"match_id": mid}, {"_id": 0}).sort("created_at", 1).to_list(500)
    imgs = await _report_images(m, logs)
    data = await asyncio.to_thread(report.match_report, m, logs, CHECKLIST, imgs)
    return _pdf(data, "relatorio.pdf")


@api.get("/matches/{mid}/expenses-receipt.pdf")
async def expenses_receipt(mid: str, u: dict = Depends(current_user)):
    m = await get_match_for(mid, u)
    exps = await db.expenses.find({"match_id": mid, "status": "paid"}, {"_id": 0}).sort("date", 1).to_list(500)
    return _pdf(pdfs.expenses_receipt(m, exps), "recibo_despesas.pdf")


# ---------- expenses ----------
class ExpenseIn(BaseModel):
    description: str
    category: str = "Outro"
    amount: float = Field(0, ge=0)
    date: str = ""
    match_id: str


@api.get("/expenses")
async def list_expenses(match_id: Optional[str] = None, u: dict = Depends(current_user)):
    q = esc_filter(u)
    if match_id:
        q["match_id"] = match_id
    return await db.expenses.find(q, {"_id": 0}).sort("date", -1).to_list(5000)


@api.post("/expenses")
async def create_expense(body: ExpenseIn, u: dict = Depends(current_user)):
    m = await get_match_for(body.match_id, u)
    e = {**body.model_dump(), "id": str(uuid.uuid4()), "status": "pending", "invoice": None,
         "escalao": m.get("escalao"), "created_by": u["id"], "created_at": now_iso()}
    await db.expenses.insert_one(dict(e))
    return e


async def get_expense_for(eid: str, u: dict) -> dict:
    e = await db.expenses.find_one({"id": eid, **esc_filter(u)}, {"_id": 0})
    if not e:
        raise HTTPException(404, "Despesa não encontrada")
    return e


@api.put("/expenses/{eid}")
async def update_expense(eid: str, patch: dict, u: dict = Depends(current_user)):
    await get_expense_for(eid, u)
    clean = {k: v for k, v in patch.items() if k in {"description", "category", "amount", "date", "status"}}
    if clean.get("status") not in (None, "paid", "pending"):
        raise HTTPException(400, "Estado inválido")
    if "amount" in clean:
        try:
            clean["amount"] = float(clean["amount"])
        except (TypeError, ValueError):
            raise HTTPException(400, "Valor inválido")
        if clean["amount"] < 0:
            raise HTTPException(400, "O valor não pode ser negativo")
    await db.expenses.update_one({"id": eid}, {"$set": clean})
    return await get_expense_for(eid, u)


@api.delete("/expenses/{eid}")
async def delete_expense(eid: str, u: dict = Depends(current_user)):
    e = await get_expense_for(eid, u)
    if e.get("invoice"):
        await delete_file(e["invoice"]["id"])
    await db.expenses.delete_one({"id": eid})
    return {"ok": True}


@api.post("/expenses/{eid}/invoice")
async def upload_invoice(eid: str, file: UploadFile = File(...), u: dict = Depends(current_user)):
    await get_expense_for(eid, u)
    ref = await store_upload(file)
    await db.expenses.update_one({"id": eid}, {"$set": {"invoice": ref}})
    return ref


# ---------- vehicle logs ----------
class VehicleLogIn(BaseModel):
    plate: str = ""
    vehicle_type: str = "carrinha_9"
    trip_type: str = "treino"
    location: str = ""
    owner: str = ""
    driver: str = ""
    km_start: Optional[float] = None
    km_end: Optional[float] = None
    escalao: str = ""
    match_id: Optional[str] = None
    created_at: Optional[str] = None


def _log_fields(body: VehicleLogIn, u: dict) -> dict:
    d = body.model_dump(exclude={"created_at"})
    d["escalao"] = d["escalao"] if is_coord(u) else u.get("escalao")
    if d["escalao"] not in ESCALOES:
        raise HTTPException(400, "Escalão inválido")
    if d["km_start"] is not None and d["km_end"] is not None and d["km_end"] < d["km_start"]:
        raise HTTPException(400, "Os km à chegada não podem ser inferiores aos km à partida")
    if body.created_at:
        d["created_at"] = body.created_at
    return d


@api.get("/vehicle-logs")
async def list_logs(match_id: Optional[str] = None, u: dict = Depends(current_user)):
    q = esc_filter(u)
    if match_id:
        q["match_id"] = match_id
    return await db.vehicle_logs.find(q, {"_id": 0}).sort("created_at", -1).to_list(5000)


@api.post("/vehicle-logs")
async def create_log(body: VehicleLogIn, u: dict = Depends(current_user)):
    if body.match_id:
        m = await get_match_for(body.match_id, u)
        body.escalao = m["escalao"]
        body.trip_type = "oficial" if m.get("official") else "prep"
        body.location = body.location or m.get("venue") or ""
    d = _log_fields(body, u)
    d.setdefault("created_at", datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M"))
    d.update({"id": str(uuid.uuid4()), "km_start_photo": None, "km_end_photo": None, "created_by": u["id"]})
    await db.vehicle_logs.insert_one(dict(d))
    return d


async def get_log_for(lid: str, u: dict) -> dict:
    lg = await db.vehicle_logs.find_one({"id": lid, **esc_filter(u)}, {"_id": 0})
    if not lg:
        raise HTTPException(404, "Registo não encontrado")
    return lg


@api.put("/vehicle-logs/{lid}")
async def update_log(lid: str, body: VehicleLogIn, u: dict = Depends(current_user)):
    await get_log_for(lid, u)
    await db.vehicle_logs.update_one({"id": lid}, {"$set": _log_fields(body, u)})
    return await get_log_for(lid, u)


@api.delete("/vehicle-logs/{lid}")
async def delete_log(lid: str, u: dict = Depends(current_user)):
    lg = await get_log_for(lid, u)
    for k in ("km_start_photo", "km_end_photo"):
        if lg.get(k):
            await delete_file(lg[k]["id"])
    await db.vehicle_logs.delete_one({"id": lid})
    return {"ok": True}


@api.post("/vehicle-logs/{lid}/photo")
async def upload_log_photo(lid: str, which: str, file: UploadFile = File(...), u: dict = Depends(current_user)):
    if which not in ("start", "end"):
        raise HTTPException(400, "Parâmetro inválido")
    lg = await get_log_for(lid, u)
    key = f"km_{which}_photo"
    if lg.get(key):
        await delete_file(lg[key]["id"])
    ref = await store_upload(file)
    await db.vehicle_logs.update_one({"id": lid}, {"$set": {key: ref}})
    return ref


@api.delete("/vehicle-logs/{lid}/photo")
async def delete_log_photo(lid: str, which: str, u: dict = Depends(current_user)):
    if which not in ("start", "end"):
        raise HTTPException(400, "Parâmetro inválido")
    lg = await get_log_for(lid, u)
    key = f"km_{which}_photo"
    if lg.get(key):
        await delete_file(lg[key]["id"])
    await db.vehicle_logs.update_one({"id": lid}, {"$set": {key: None}})
    return {"ok": True}


@api.get("/vehicle-logs/report.pdf")
async def km_report(period: str = "all", escalao: str = "all", u: dict = Depends(current_user)):
    q = esc_filter(u)
    if is_coord(u) and escalao != "all":
        q["escalao"] = escalao
    now = datetime.now(timezone.utc)
    if period == "month":
        q["created_at"] = {"$gte": now.strftime("%Y-%m")}
        label = f"Mês {now.strftime('%m/%Y')}"
    elif period == "season":
        start = now.year if now.month >= 7 else now.year - 1
        q["created_at"] = {"$gte": f"{start}-07"}
        label = f"Época {start}/{start + 1}"
    else:
        label = "Acumulado"
    logs = await db.vehicle_logs.find(q, {"_id": 0}).sort("created_at", 1).to_list(5000)
    for lg in logs:
        lg["trip_label"] = TRIP_LABELS.get(lg.get("trip_type"), "")
    esc_lbl = q.get("escalao", "Todos os escalões")
    return _pdf(pdfs.km_report(logs, f"Registo de Kilometragem · {label}", esc_lbl), "kilometragem.pdf")


# ---------- FPF import ----------
_sync_lock = asyncio.Lock()


async def do_fpf_sync(trigger: str):
    if _sync_lock.locked():
        return
    async with _sync_lock:
        await db.fpf_status.update_one({"id": "status"}, {"$set": {"running": True, "started_at": now_iso(), "trigger": trigger}}, upsert=True)
        try:
            stats = await asyncio.wait_for(fpf.run_sync(db, store_file), timeout=3600)
            await db.fpf_status.update_one({"id": "status"}, {"$set": {
                "running": False, "last_run": now_iso(), "last_ok": now_iso(), "stats": stats, "error": None}})
        except Exception as ex:
            logger.exception("FPF sync failed")
            await db.fpf_status.update_one({"id": "status"}, {"$set": {"running": False, "last_run": now_iso(), "error": str(ex)}})


@api.get("/fpf/status")
async def fpf_status(u: dict = Depends(current_user)):
    st = await db.fpf_status.find_one({"id": "status"}, {"_id": 0}) or {"running": False}
    st["running"] = _sync_lock.locked()
    st["imported"] = await db.matches.count_documents({"source": "fpf", **esc_filter(u)})
    return st


@api.post("/fpf/sync")
async def fpf_sync(bg: BackgroundTasks, u: dict = Depends(coord_user)):
    if _sync_lock.locked():
        return {"started": False, "message": "Importação já em curso"}
    bg.add_task(do_fpf_sync, "manual")
    return {"started": True}


@api.get("/fpf/mappings")
async def fpf_mappings(u: dict = Depends(coord_user)):
    maps = await db.fpf_mappings.find({}, {"_id": 0}).sort([("category", 1), ("competition", 1)]).to_list(1000)
    for mp in maps:
        mp["matches"] = await db.matches.count_documents({"fpf_mapping_key": mp["key"]})
        mp["category_label"] = fpf.ESCALAO_CATEGORY.get(mp.get("escalao"), mp.get("category"))
        mp["competition_label"] = fpf.display_competition(mp.get("competition", ""), mp.get("escalao"))
    return maps


class MappingIn(BaseModel):
    escalao: str


@api.put("/fpf/mappings/{mid}")
async def update_mapping(mid: str, body: MappingIn, u: dict = Depends(coord_user)):
    if body.escalao not in ESCALOES:
        raise HTTPException(400, "Escalão inválido")
    mp = await db.fpf_mappings.find_one({"id": mid})
    if not mp:
        raise HTTPException(404, "Associação não encontrada")
    await db.fpf_mappings.update_one({"id": mid}, {"$set": {"escalao": body.escalao}})
    ids = await db.matches.distinct("id", {"fpf_mapping_key": mp["key"]})
    await db.matches.update_many({"fpf_mapping_key": mp["key"]}, {"$set": {
        "escalao": body.escalao, "competition": fpf.display_competition(mp.get("competition", ""), body.escalao)}})
    await db.expenses.update_many({"match_id": {"$in": ids}}, {"$set": {"escalao": body.escalao}})
    return {"ok": True, "updated": len(ids)}


@api.post("/cron/fpf-sync")
async def cron_fpf_sync(request: Request, bg: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    auth = request.headers.get("Authorization", "")
    secret = os.environ["WEBHOOK_CRON_SECRET"]
    if not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:], secret):
        raise HTTPException(401, "Unauthorized")
    try:
        body = await request.json()
    except Exception:
        body = {}
    if not isinstance(body, dict):
        raise HTTPException(400, "Invalid body")
    run_id = request.headers.get("X-Webhook-Id") or body.get("run_id") or str(uuid.uuid4())
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "at": now_iso()})
    except Exception:
        return {"accepted": True, "duplicate": True}
    bg.add_task(do_fpf_sync, "cron")
    return {"accepted": True}


@api.get("/")
async def root():
    return {"app": "Sport Clube Corral Formação"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.matches.create_index("id", unique=True)
    await db.matches.create_index("fpf_match_id", unique=True, partialFilterExpression={"fpf_match_id": {"$type": "string"}})
    await db.expenses.create_index("id", unique=True)
    await db.vehicle_logs.create_index("id", unique=True)
    await db.teams.create_index("name_key", unique=True)
    await db.fpf_mappings.create_index("key", unique=True)
    await db.cron_runs.create_index("run_id", unique=True)
    await db.login_attempts.create_index("identifier")
    await db.fpf_status.update_one({"id": "status"}, {"$set": {"running": False}})
    await backfill_logos()
    await db.users.update_many({"funcao": {"$in": list(ALL_ACCESS_FUNCOES)}}, {"$set": {"escalao": COORD}})
    asyncio.create_task(_contacts_on_start())


async def _contacts_on_start():
    try:
        await fpf.sync_club_contacts(db, store_file)
    except Exception:
        logger.exception("club contacts on startup failed")
    email, pw = os.environ["ADMIN_EMAIL"].lower(), os.environ["ADMIN_PASSWORD"]
    admin = await db.users.find_one({"email": email})
    if not admin:
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": email, "name": "Administração", "role": "admin",
                                   "funcao": "Coordenador", "escalao": COORD, "password_hash": hash_pw(pw), "created_at": now_iso()})
    elif not check_pw(pw, admin.get("password_hash", "")):
        await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_pw(pw)}})
    if not await db.users.find_one({"role": "gestor"}):
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": "user_559600da@example.com", "name": "Gestor de App", "role": "gestor",
                                   "funcao": "Gestor", "escalao": COORD, "password_hash": hash_pw(uuid.uuid4().hex), "created_at": now_iso()})


@app.on_event("shutdown")
async def shutdown():
    client.close()
