"""Agente EcoWatt TI: corre en cada PC, mide uso de CPU, estima los watts y los envía al servidor."""
import json, os, socket, time, datetime as dt, urllib.request
import psutil
DIR = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(DIR, "config.json"), encoding="utf-8"))
COLA = os.path.join(DIR, "cola.jsonl")          # lecturas pendientes si no hay red

def watts(cpu):  # modelo lineal: reposo + (max - reposo) x carga + monitor
    return cfg["w_reposo"] + (cfg["w_max"] - cfg["w_reposo"]) * cpu / 100.0 + cfg["w_monitor"]

def enviar(d):
    req = urllib.request.Request(cfg["servidor"].rstrip("/") + "/api/lectura", json.dumps(d).encode(),
                                 {"Content-Type": "application/json", "X-API-Key": cfg["api_key"]})
    urllib.request.urlopen(req, timeout=10).read()

def vaciar_cola():
    if not os.path.exists(COLA): return
    pend = [l for l in open(COLA, encoding="utf-8") if l.strip()]
    for i, l in enumerate(pend):
        try: enviar(json.loads(l))
        except Exception: pend = pend[i:]; break
    else: pend = []
    open(COLA, "w", encoding="utf-8").writelines(pend)

def main():
    equipo = cfg.get("equipo") or socket.gethostname()
    iv = int(os.getenv("ECOWATT_INTERVALO", cfg.get("intervalo_s", 60)))
    psutil.cpu_percent(None)
    while True:
        time.sleep(iv)
        cpu = psutil.cpu_percent(None)   # promedio desde la lectura anterior
        d = {"equipo": equipo, "sala": cfg["sala"], "cpu": round(cpu, 1), "watts": round(watts(cpu), 1),
             "fuente": "estimado", "intervalo_s": iv, "ts": dt.datetime.now(dt.timezone.utc).isoformat()}
        try: enviar(d); vaciar_cola()
        except Exception: open(COLA, "a", encoding="utf-8").write(json.dumps(d) + "\n")

if __name__ == "__main__": main()
