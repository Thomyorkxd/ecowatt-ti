import os, hashlib, hmac, base64, json, time, secrets, datetime as dt
from pathlib import Path
from zoneinfo import ZoneInfo
import psycopg
from psycopg.rows import dict_row
from fastapi import FastAPI, Header, HTTPException, Depends
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

DB = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/ecowatt")
KEY = os.getenv("API_KEY", "cambia-esta-clave")
SECRET = os.getenv("SECRET", KEY + "-sesion").encode()
INVITACION = os.getenv("INVITACION", "ecowatt")
TZ = ZoneInfo("America/Santiago")
WEB = Path(__file__).resolve().parent.parent
LOC = "l.ts AT TIME ZONE 'America/Santiago'"
app = FastAPI(title="EcoWatt TI")
def con(): return psycopg.connect(DB, row_factory=dict_row)

class Lectura(BaseModel):
    equipo: str; sala: str; watts: float
    cpu: float = 0; fuente: str = "estimado"; intervalo_s: int = 60
    ts: dt.datetime | None = None

@app.post("/api/lectura")
def lectura(l: Lectura, x_api_key: str = Header(default="")):
    if x_api_key != KEY: raise HTTPException(401, "clave inválida")
    with con() as c:
        sid = c.execute("INSERT INTO salas(nombre) VALUES(%s) ON CONFLICT(nombre) DO UPDATE SET nombre=EXCLUDED.nombre RETURNING id", (l.sala,)).fetchone()["id"]
        eid = c.execute("INSERT INTO equipos(nombre,sala_id) VALUES(%s,%s) ON CONFLICT(nombre) DO UPDATE SET sala_id=EXCLUDED.sala_id RETURNING id", (l.equipo, sid)).fetchone()["id"]
        c.execute("INSERT INTO lecturas(equipo_id,ts,cpu,watts,fuente,intervalo_s) VALUES(%s,COALESCE(%s,now()),%s,%s,%s,%s)",
                  (eid, l.ts, l.cpu, l.watts, l.fuente, l.intervalo_s))
    return {"ok": True}

@app.get("/api/vivo")
def vivo():
    with con() as c:
        eq = c.execute("""SELECT DISTINCT ON (e.id) s.nombre sala, e.nombre equipo, l.watts, l.cpu, l.ts
            FROM lecturas l JOIN equipos e ON e.id=l.equipo_id JOIN salas s ON s.id=e.sala_id
            WHERE l.ts > now() - interval '3 minutes' ORDER BY e.id, l.ts DESC""").fetchall()
        k = c.execute(f"SELECT COALESCE(SUM(l.watts*l.intervalo_s)/3600000.0,0) k FROM lecturas l WHERE ({LOC})::date=(now() AT TIME ZONE 'America/Santiago')::date").fetchone()["k"]
    return {"equipos": eq, "kwh_hoy": k}

@app.get("/api/resumen")
def resumen(dias: int = 30):
    with con() as c:
        return c.execute("""SELECT s.nombre sala, COUNT(DISTINCT e.id) equipos, SUM(l.watts*l.intervalo_s)/3600000.0 kwh,
            SUM(l.intervalo_s)/3600.0 horas FROM lecturas l JOIN equipos e ON e.id=l.equipo_id JOIN salas s ON s.id=e.sala_id
            WHERE l.ts > now() - make_interval(days=>%s) GROUP BY 1 ORDER BY 1""", (dias,)).fetchall()

@app.get("/api/modelo")
def modelo(dias: int = 14):
    """Convierte lo medido en el inventario del dashboard: puestos, kW promedio, horas L-V y S-D por día."""
    hoy = dt.datetime.now(TZ).date(); ini = hoy - dt.timedelta(days=dias)
    q = f"""SELECT s.nombre sala, COUNT(DISTINCT e.id) puestos, AVG(l.watts)/1000.0 kw,
        COALESCE(SUM(l.intervalo_s) FILTER (WHERE EXTRACT(isodow FROM {LOC})<6),0)/3600.0 h_lv,
        COALESCE(SUM(l.intervalo_s) FILTER (WHERE EXTRACT(isodow FROM {LOC})>=6),0)/3600.0 h_sd,
        MIN(({LOC})::date) primero
        FROM lecturas l JOIN equipos e ON e.id=l.equipo_id JOIN salas s ON s.id=e.sala_id
        WHERE ({LOC})::date >= %s AND ({LOC})::date < %s GROUP BY s.nombre ORDER BY s.nombre"""
    rows = []
    with con() as c:
        for r in c.execute(q, (ini, hoy)).fetchall():
            ds = [r["primero"] + dt.timedelta(n) for n in range((hoy - r["primero"]).days)]
            nlv = sum(d.weekday() < 5 for d in ds) or 1; nsd = sum(d.weekday() >= 5 for d in ds) or 1
            rows.append({"s": r["sala"], "e": "PC medido (agente)", "c": r["puestos"], "p": round(r["kw"], 4),
                         "hs": round(r["h_lv"]/(r["puestos"]*nlv), 2), "hf": round(r["h_sd"]/(r["puestos"]*nsd), 2)})
    return {"rows": rows, "dias": dias}


# ---------- Cuentas de usuario (app móvil) ----------
def hash_pw(p, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + ":" + hashlib.scrypt(p.encode(), salt=salt, n=2**14, r=8, p=1).hex()
def check_pw(p, guardado):
    return hmac.compare_digest(hash_pw(p, bytes.fromhex(guardado.split(":")[0])), guardado)
def crear_token(uid, dias=30):
    b = base64.urlsafe_b64encode(json.dumps({"u": uid, "e": int(time.time()) + dias*86400}).encode()).decode()
    return b + "." + hmac.new(SECRET, b.encode(), "sha256").hexdigest()
def usuario(authorization: str = Header(default="")):
    try:
        b, sig = authorization.removeprefix("Bearer ").split(".")
        if not hmac.compare_digest(sig, hmac.new(SECRET, b.encode(), "sha256").hexdigest()): raise ValueError
        d = json.loads(base64.urlsafe_b64decode(b)); assert d["e"] > time.time()
        with con() as c: u = c.execute("SELECT id,nombre,email FROM usuarios WHERE id=%s", (d["u"],)).fetchone()
        assert u
    except Exception: raise HTTPException(401, "sesión inválida")
    return u

class Registro(BaseModel): nombre: str; email: str; password: str; codigo: str
class Login(BaseModel): email: str; password: str

@app.post("/api/registro")
def registro(r: Registro):
    if r.codigo != INVITACION: raise HTTPException(403, "código de invitación incorrecto")
    email = r.email.strip().lower()
    if "@" not in email or not r.nombre.strip(): raise HTTPException(400, "nombre o correo inválido")
    if len(r.password) < 8: raise HTTPException(400, "la contraseña debe tener al menos 8 caracteres")
    try:
        with con() as c:
            uid = c.execute("INSERT INTO usuarios(nombre,email,pass_hash) VALUES(%s,%s,%s) RETURNING id",
                            (r.nombre.strip(), email, hash_pw(r.password))).fetchone()["id"]
    except psycopg.errors.UniqueViolation: raise HTTPException(409, "ese correo ya está registrado")
    return {"token": crear_token(uid), "nombre": r.nombre.strip()}

@app.post("/api/login")
def login(l: Login):
    with con() as c: u = c.execute("SELECT id,nombre,pass_hash FROM usuarios WHERE email=%s", (l.email.strip().lower(),)).fetchone()
    if not u or not check_pw(l.password, u["pass_hash"]): raise HTTPException(401, "correo o contraseña incorrectos")
    return {"token": crear_token(u["id"]), "nombre": u["nombre"]}

@app.get("/api/movil")
def movil_datos(u=Depends(usuario)):
    return {"usuario": u["nombre"], **vivo(), "resumen": resumen(7)}

for d in ("css", "js", "data", "icons"): app.mount(f"/{d}", StaticFiles(directory=WEB/d), name=d)
@app.get("/")
def index(): return FileResponse(WEB/"index.html")
@app.get("/vivo")
def vivo_page(): return FileResponse(WEB/"vivo.html")
@app.get("/movil")
def movil(): return FileResponse(WEB/"movil.html")
@app.get("/manifest.webmanifest")
def manifest(): return FileResponse(WEB/"manifest.webmanifest", media_type="application/manifest+json")
