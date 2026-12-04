#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SARL EL HOUDA TRANS — SERVEUR ERP RÉSEAU (LAN / VPN / LOCAL)
Zero external dependencies (Python 3 Standard Library only: http.server + sqlite3)
"""
import os
import sys
import json
import math as _eht_math

def _eht_json_dumps(obj):
    return json.dumps(_eht_sanitize_json(obj), ensure_ascii=False)

def _eht_sanitize_json(obj):
    if isinstance(obj, float):
        if _eht_math.isnan(obj) or _eht_math.isinf(obj):
            return 0.0
        return obj
    if isinstance(obj, dict):
        return {k: _eht_sanitize_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_eht_sanitize_json(v) for v in obj]
    return obj

import csv
import io
import re
import ast
import unicodedata
import base64
import secrets
import time
from http.cookies import SimpleCookie
import html as html_lib
import socket
import sqlite3
import datetime
import webbrowser
import threading
from urllib.parse import urlparse, parse_qs, unquote
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "el_houda_trans.db")
STATIC_DIR = os.path.join(BASE_DIR, "static")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
BACKUPS_DIR = os.path.join(BASE_DIR, "backups")
os.makedirs(os.path.join(UPLOADS_DIR, "flotte"), exist_ok=True)
os.makedirs(BACKUPS_DIR, exist_ok=True)
PORT = int(os.environ.get("EL_HOUDA_PORT", "8090"))
ACTIVE_PORT = PORT

ROLE_MODULES = {
    "DIRECTEUR": [
        "dashboard", "impressions", "stock", "archive_stock", "inventaire", "flotte", "bc", "br", "feu_vert", "bs", "om",
        "fournisseurs", "etat_fournisseur", "sous_traitants", "clients", "factures",
        "contrats", "pointage", "penalites_entp", "rapports_periodiques", "rh", "transfert_rh", "paie", "badges_rh", "tenues_rh", "releves_rh", "caisse_admin",
        "audit", "sauvegardes", "utilisateurs"
    ],
    "DIRECTION_GENERALE": [
        "dashboard", "impressions", "stock", "archive_stock", "inventaire", "flotte", "bc", "br", "feu_vert", "bs", "om",
        "fournisseurs", "etat_fournisseur", "sous_traitants", "clients", "factures",
        "contrats", "pointage", "penalites_entp", "rapports_periodiques", "rh", "transfert_rh", "paie", "badges_rh", "tenues_rh", "releves_rh", "caisse_admin",
        "audit", "sauvegardes"
    ],
    "MAGASIN_ACHATS": [
        "dashboard", "impressions", "stock", "archive_stock", "inventaire", "flotte", "bc", "br", "feu_vert", "bs", "om", "fournisseurs"
    ],
    "FINANCE_COMMERCIAL": [
        "dashboard", "impressions", "fournisseurs", "etat_fournisseur", "br", "bc", "sous_traitants",
        "clients", "factures", "contrats", "pointage", "penalites_entp", "rapports_periodiques", "caisse_admin", "flotte"
    ],
    "RESSOURCES_HUMAINES": [
        "dashboard", "impressions", "rh", "transfert_rh", "paie", "badges_rh", "tenues_rh", "releves_rh", "caisse_admin", "om", "flotte"
    ],
}

def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=15000;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("""CREATE TABLE IF NOT EXISTS undo_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date_heure TEXT NOT NULL,
        utilisateur TEXT NOT NULL,
        action_label TEXT NOT NULL,
        table_name TEXT NOT NULL,
        undo_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        undone INTEGER DEFAULT 0
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS app_governance_settings (
        cfg_key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT,
        updated_by TEXT
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        utilisateur TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at REAL NOT NULL
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS user_presets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        utilisateur TEXT NOT NULL,
        scope TEXT NOT NULL,
        nom TEXT NOT NULL,
        is_default INTEGER DEFAULT 0,
        config_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )""")
    cli_cols = [r[1] for r in conn.execute("PRAGMA table_info(clients)").fetchall()]
    if "facture_config_json" not in cli_cols:
        conn.execute("ALTER TABLE clients ADD COLUMN facture_config_json TEXT DEFAULT ''")
    fd_cols = [r[1] for r in conn.execute("PRAGMA table_info(flotte_documents)").fetchall()]
    for cname, cdef in [("statut", "TEXT DEFAULT 'ACTIF'"), ("num_doc", "TEXT DEFAULT ''"), ("compagnie", "TEXT DEFAULT ''"), ("date_debut", "TEXT DEFAULT ''"), ("observation", "TEXT DEFAULT ''")]:
        if cname not in fd_cols:
            conn.execute(f"ALTER TABLE flotte_documents ADD COLUMN {cname} {cdef}")
    conn.execute("""CREATE TABLE IF NOT EXISTS flotte_conducteurs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flotte_id INTEGER NOT NULL,
        immatriculation TEXT NOT NULL,
        engin_nom TEXT DEFAULT '',
        employe_id INTEGER DEFAULT 0,
        conducteur_nom TEXT NOT NULL,
        poste_equipe TEXT DEFAULT 'TITULAIRE',
        date_debut TEXT NOT NULL,
        date_fin TEXT DEFAULT '',
        motif TEXT DEFAULT 'AFFECTATION INITIALE',
        statut TEXT DEFAULT 'EN COURS',
        observation TEXT DEFAULT '',
        utilisateur TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")
    return conn


def create_sqlite_backup(prefix="auto_quotidien", keep_max=60):
    """Create a 100% safe online SQLite backup (WAL-safe) in backups/."""
    os.makedirs(BACKUPS_DIR, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y-%m-%d") if prefix == "auto_quotidien" else datetime.datetime.now().strftime("%Y-%m-%d_%H%M%S")
    fname = f"el_houda_trans_{prefix}_{ts}.db"
    dst_path = os.path.join(BACKUPS_DIR, fname)
    src = sqlite3.connect(DB_PATH, timeout=30)
    dst = sqlite3.connect(dst_path)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    # Retention cleanup for auto daily backups
    if prefix == "auto_quotidien":
        autos = sorted([f for f in os.listdir(BACKUPS_DIR) if f.startswith("el_houda_trans_auto_quotidien_") and f.endswith(".db")])
        while len(autos) > keep_max:
            old_f = autos.pop(0)
            try: os.remove(os.path.join(BACKUPS_DIR, old_f))
            except Exception: pass
    return fname, round(os.path.getsize(dst_path) / 1024.0, 1)

def ensure_daily_backup():
    today_tag = datetime.datetime.now().strftime("%Y-%m-%d")
    expected = os.path.join(BACKUPS_DIR, f"el_houda_trans_auto_quotidien_{today_tag}.db")
    if not os.path.isfile(expected):
        try:
            create_sqlite_backup("auto_quotidien")
        except Exception:
            pass

def start_daily_backup_daemon():
    def _loop():
        import time
        while True:
            ensure_daily_backup()
            time.sleep(1800)  # Check every 30 minutes
    t = threading.Thread(target=_loop, daemon=True)
    t.start()

def list_backups():
    os.makedirs(BACKUPS_DIR, exist_ok=True)
    out = []
    for fn in sorted(os.listdir(BACKUPS_DIR), reverse=True):
        if not fn.endswith(".db"):
            continue
        fp = os.path.join(BACKUPS_DIR, fn)
        st = os.stat(fp)
        dt = datetime.datetime.fromtimestamp(st.st_mtime).strftime("%d/%m/%Y %H:%M:%S")
        btype = "AUTO QUOTIDIEN" if "auto_quotidien" in fn else ("SÉCURITÉ PRÉ-RESTAURATION" if "avant_restauration" in fn else "MANUEL")
        out.append({"filename": fn, "date": dt, "taille_ko": round(st.st_size / 1024.0, 1), "type": btype})
    return out

def push_undo(conn, user, label, table_name, undo_type, payload):
    conn.execute(
        "INSERT INTO undo_history (date_heure, utilisateur, action_label, table_name, undo_type, payload_json, undone) VALUES (?,?,?,?,?,?,0)",
        (now_str(), up(user) or "DIRECTEUR", label, table_name, undo_type, json.dumps(payload, ensure_ascii=False))
    )

def now_str():
    return datetime.datetime.now().strftime("%d/%m/%Y %H:%M:%S")

def today_str():
    return datetime.datetime.now().strftime("%d/%m/%Y")

def up(v):
    return str(v or "").strip().upper()


def safe_eval_formula(expr_raw):
    s = str(expr_raw or "").strip().replace(",", ".").replace("×", "*").replace("÷", "/").replace("−", "-")
    if not s:
        return 0.0
    s = re.sub(r'(\d+(?:\.\d+)?)%', r'(\1/100.0)', s)
    if not re.match(r'^[0-9+\-*/().\s]+$', s):
        return 0.0
    try:
        node = ast.parse(s, mode="eval").body
        def _ev(n):
            if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
                return float(n.value)
            if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)):
                v = _ev(n.operand)
                return v if isinstance(n.op, ast.UAdd) else -v
            if isinstance(n, ast.BinOp):
                l, r = _ev(n.left), _ev(n.right)
                if isinstance(n.op, ast.Add): return l + r
                if isinstance(n.op, ast.Sub): return l - r
                if isinstance(n.op, ast.Mult): return l * r
                if isinstance(n.op, ast.Div): return (l / r) if abs(r) > 1e-12 else 0.0
            raise ValueError("Opération non autorisée")
        return round(float(_ev(node)), 2)
    except Exception:
        return 0.0

def flt(v):
    try:
        return float(str(v).replace(",", ".").replace(" ", "")) if v not in (None, "") else 0.0
    except Exception:
        return 0.0


def safe_join(base_dir, rel_path):
    """Prevent path traversal outside base_dir."""
    base_abs = os.path.abspath(base_dir)
    clean_rel = unquote(str(rel_path or "")).lstrip("/\\")
    target = os.path.abspath(os.path.join(base_abs, clean_rel))
    if os.path.commonpath([base_abs, target]) != base_abs:
        return None
    return target

def esc(v):
    return html_lib.escape(str(v or ""), quote=True)

def log_audit(conn, user, role, action, module, ref, details, ip):
    conn.execute(
        """INSERT INTO journal_audit (date_heure, utilisateur, role, action, module, reference, details, poste_ip)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (now_str(), up(user) or "SYSTÈME", up(role) or "DIRECTEUR", up(action), up(module), up(ref), up(details)[:250], ip)
    )

def nombre_en_lettres_fr(n):
    """Convert a float DA amount to French words (Dinars Algériens & Centimes)."""
    units = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
             "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"]
    tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"]

    def under_100(x):
        if x < 20:
            return units[x]
        t, u = divmod(x, 10)
        if t in (7, 9):
            u += 10
            if t == 7 and u == 11:
                return "soixante et onze"
            return tens[t] + "-" + units[u]
        if u == 0:
            return tens[t] + ("s" if t == 8 else "")
        if u == 1 and t < 8:
            return tens[t] + " et un"
        return tens[t] + "-" + units[u]

    def under_1000(x):
        h, r = divmod(x, 100)
        res = ""
        if h == 1:
            res = "cent"
        elif h > 1:
            res = units[h] + " cent" + ("s" if r == 0 else "")
        if r > 0:
            res = (res + " " if res else "") + under_100(r)
        return res

    def to_words(x):
        if x == 0:
            return "zéro"
        parts = []
        for val, sing, plur in [(10**9, "milliard", "milliards"), (10**6, "million", "millions"), (10**3, "mille", "mille")]:
            q, x = divmod(x, val)
            if q > 0:
                if val == 1000 and q == 1:
                    parts.append("mille")
                else:
                    parts.append(under_1000(q) + " " + (sing if q == 1 else plur))
        if x > 0:
            parts.append(under_1000(x))
        return " ".join(parts)

    n = round(abs(float(n)), 2)
    ent = int(n)
    cts = int(round((n - ent) * 100))
    txt = to_words(ent).upper() + " DINARS ALGÉRIENS"
    if cts > 0:
        txt += " ET " + to_words(cts).upper() + " CENTIMES"
    return txt

def parse_date_fr(s):
    s = str(s or "").strip()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.datetime.strptime(s[:10], fmt).date()
        except Exception:
            pass
    return None


def eval_doc_status(date_str, required=True):
    if not required:
        return {"statut": "NON SOUMIS", "jours": None}
    s = str(date_str or "").strip()
    if not s or s in ("-", "/", "N/A"):
        return {"statut": "NON RENSEIGNÉ", "jours": None}
    d = parse_date_fr(s)
    if not d:
        return {"statut": "FORMAT INVALIDE", "jours": None}
    rem = (d - datetime.date.today()).days
    if rem < 0:
        return {"statut": "EXPIRÉ", "jours": rem}
    if rem <= 30:
        return {"statut": "BIENTÔT", "jours": rem}
    return {"statut": "VALIDE", "jours": rem}

def norm_imm(s):
    return re.sub(r'[^A-Z0-9]', '', up(s))

def norm_imm_strict(s):
    k = norm_imm(s)
    return re.sub(r'^0+', '', k) if len(k) >= 4 else k

def norm_des_key(s):
    t = unicodedata.normalize("NFD", up(s))
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return re.sub(r'[^A-Z0-9]+', ' ', t).strip()


def compute_cump_map(conn):
    """Compute live moving CUMP (Coût Unitaire Moyen Pondéré) per piece from stock_initial + non-archived BR/BS."""
    state = {}
    for r in conn.execute("SELECT UPPER(TRIM(designation)) AS d, stock_initial, pu_da FROM stock_pieces"):
        q0 = float(r["stock_initial"] or 0)
        p0 = float(r["pu_da"] or 0)
        state[r["d"]] = {"qty": q0, "cump": p0, "has_price": p0 > 0}

    # Gather non-archived movements (BR entries & BS exits/returns) in chronological order
    events = []
    for r in conn.execute("SELECT id, date_br, UPPER(TRIM(designation)) AS d, quantite, pu_ht FROM br_reception WHERE COALESCE(stock_archived, 0)=0 ORDER BY id ASC"):
        dt = parse_date_fr(r["date_br"]) or datetime.date(2026, 1, 1)
        events.append((dt, 0, int(r["id"]), "BR", r["d"], float(r["quantite"] or 0), float(r["pu_ht"] or 0)))
    for r in conn.execute("SELECT id, date_bs, UPPER(TRIM(designation)) AS d, UPPER(TRIM(type_mvt)) AS t, quantite FROM sorties_atelier WHERE COALESCE(stock_archived, 0)=0 ORDER BY id ASC"):
        dt = parse_date_fr(r["date_bs"]) or datetime.date(2026, 1, 1)
        events.append((dt, 1, int(r["id"]), r["t"], r["d"], float(r["quantite"] or 0), 0.0))

    events.sort(key=lambda x: (x[0], x[1], x[2]))

    for _, _, _, ev_type, des, qte, pu in events:
        if des not in state:
            state[des] = {"qty": 0.0, "cump": 0.0, "has_price": False}
        st = state[des]
        if ev_type == "BR":
            if pu > 0 and qte > 0:
                if st["has_price"] and st["qty"] > 0:
                    st["cump"] = round((st["qty"] * st["cump"] + qte * pu) / (st["qty"] + qte), 2)
                else:
                    st["cump"] = round(pu, 2)
                    st["has_price"] = True
            st["qty"] = round(st["qty"] + qte, 4)
        elif ev_type == "RETOUR":
            st["qty"] = round(st["qty"] + qte, 4)
        else:
            st["qty"] = round(st["qty"] - qte, 4)

    return {k: round(v["cump"], 2) for k, v in state.items()}

def get_piece_pu_map(conn):
    pu_map = compute_cump_map(conn)
    for r in conn.execute("SELECT UPPER(TRIM(designation)) AS d, pu_ht FROM br_reception WHERE pu_ht > 0 ORDER BY id DESC"):
        if pu_map.get(r["d"], 0.0) <= 0:
            pu_map[r["d"]] = float(r["pu_ht"])
    # Fallback to stock_archive_2026 for historical BS items so equipment consumption is 100% accurate
    try:
        for r in conn.execute("SELECT UPPER(TRIM(designation)) AS d, pu_da FROM stock_archive_2026 WHERE pu_da > 0"):
            if pu_map.get(r["d"], 0.0) <= 0:
                pu_map[r["d"]] = float(r["pu_da"])
    except Exception:
        pass
    return pu_map

def get_flotte_lookup(conn):
    lk = {}
    for r in conn.execute("SELECT id, code, propriete, proprietaire_nom, immatriculation, marque, capacite FROM flotte"):
        d = dict(r)
        cap = f" ({d['capacite']})" if str(d.get("capacite") or "").strip() else ""
        d["nom_complet"] = f"{d['marque']}{cap}".strip()
        d["owner_label"] = d["proprietaire_nom"] or ("EL HOUDA TRANS" if "PROPRE" in up(d.get("propriete")) else "SOUS-TRAITANT")
        k = norm_imm(d["immatriculation"])
        if k:
            lk[k] = d
    return lk


def resolve_sous_traitant(conn, owner_name):
    """Resolve a flotte owner name to a sous_traitants row (exact, alias, token match, or auto-create)."""
    nm = up(owner_name)
    if not nm or nm in ("SOUS-TRAITANT", "SOUS TRAITANT", "EL HOUDA", "EL HOUDA TRANS"):
        return None
    aliases = {
        "NOUR EDDINE KRAKIR": "KRAKIR NOUREDDINE",
        "BARGHACHE SALIM": "BERGHACHE",
        "CHEHITI LAID": "LAID MOUNIR",
        "MONIR MILAH": "LAID MOUNIR",
    }
    target = aliases.get(nm, nm)
    row = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (target,)).fetchone()
    if row:
        return row
    # Token overlap match
    toks = [t for t in re.findall(r'[A-Z0-9]{3,}', target) if t not in ("SARL", "EURL", "ETS")]
    if toks:
        for r in conn.execute("SELECT * FROM sous_traitants").fetchall():
            rn = up(r["nom"])
            if all(t in rn for t in toks) or (len(toks) == 1 and toks[0] in rn):
                return r
    # Auto-create subcontractor account so no consumption is ever lost
    cnt = conn.execute("SELECT COUNT(*) FROM sous_traitants").fetchone()[0] + 1
    code = f"ST-{cnt:03d}"
    cur = conn.execute("INSERT INTO sous_traitants (code, nom, total_prestations, total_reglements, observation) VALUES (?,?,0,0,'CRÉÉ AUTO PAR BS')", (code, target))
    return conn.execute("SELECT * FROM sous_traitants WHERE id=?", (cur.lastrowid,)).fetchone()

def enrich_flotte_rows(conn):
    doc_cnts = {r[0]: r[1] for r in conn.execute("SELECT flotte_id, COUNT(*) FROM flotte_documents GROUP BY flotte_id").fetchall()}
    cond_map = {}
    for cr in conn.execute("SELECT flotte_id, conducteur_nom, poste_equipe FROM flotte_conducteurs WHERE statut='EN COURS' ORDER BY id ASC").fetchall():
        cond_map.setdefault(cr["flotte_id"], []).append(f"{cr['conducteur_nom']} ({cr['poste_equipe']})")
    pu_map = get_piece_pu_map(conn)
    conso_map = {}
    for r in conn.execute("SELECT immatriculation, designation, type_mvt, quantite FROM sorties_atelier"):
        k = norm_imm(r["immatriculation"])
        if not k: continue
        q = float(r["quantite"] or 0)
        if up(r["type_mvt"]) == "RETOUR":
            q = -q
        val = q * pu_map.get(up(r["designation"]), 0.0)
        conso_map[k] = round(conso_map.get(k, 0.0) + val, 2)
    rows = []
    for r in conn.execute("SELECT * FROM flotte ORDER BY id ASC"):
        d = dict(r)
        cap = f" ({d['capacite']})" if str(d.get("capacite") or "").strip() else ""
        d["nom_complet"] = f"{d['marque']}{cap}".strip()
        d["conso_total_da"] = round(max(0.0, conso_map.get(norm_imm(d["immatriculation"]), 0.0)), 2)
        is_infra = "INFRA" in up(d.get("propriete"))
        ct_req = bool(d.get("ct_requis", 1)) and (not is_infra)
        d["ct_requis"] = 1 if ct_req else 0
        d["ct_status"] = eval_doc_status(d.get("date_ct"), required=ct_req)
        d["assur_status"] = eval_doc_status(d.get("date_assur"), required=(not is_infra))
        d["cabex_status"] = eval_doc_status(d.get("date_cabex"), required=(not is_infra and "VÉHICULE" not in up(d.get("propriete"))))
        d["nb_docs"] = doc_cnts.get(d["id"], 0)
        d["conducteurs_actifs"] = cond_map.get(d["id"], [])
        d["conducteurs_str"] = " / ".join(d["conducteurs_actifs"]) if d["conducteurs_actifs"] else "-"
        statuses = [d["ct_status"]["statut"], d["assur_status"]["statut"], d["cabex_status"]["statut"]]
        if is_infra:
            d["alerte_globale"] = "INTERNE"
        elif "EXPIRÉ" in statuses:
            d["alerte_globale"] = "EXPIRÉ"
        elif "BIENTÔT" in statuses:
            d["alerte_globale"] = "BIENTÔT"
        elif "NON RENSEIGNÉ" in statuses:
            d["alerte_globale"] = "INCOMPLET"
        else:
            d["alerte_globale"] = "CONFORME"
        rows.append(d)
    return rows


def next_bc_number(conn, fourn):
    fourn_u = up(fourn)
    pref_r = conn.execute("SELECT code_prefixe FROM fournisseurs WHERE UPPER(TRIM(nom))=?", (fourn_u,)).fetchone()
    if pref_r and str(pref_r["code_prefixe"] or "").strip():
        pref = re.sub(r'[^A-Z0-9]', '', up(pref_r["code_prefixe"])) or "FR"
    else:
        words = [w for w in re.findall(r'[A-Z0-9]+', fourn_u) if w not in ("SARL", "EURL", "ETS", "SNC", "SPA")]
        if len(words) >= 2:
            pref = (words[0][0] + words[1][0] + (words[1][1] if len(words[1]) > 1 else "")).upper()
        elif words:
            pref = words[0][:3].upper()
        else:
            pref = "FR"
    yr = datetime.date.today().year
    if yr >= 2027:
        pat = re.compile(rf'^{re.escape(pref)}-BC-(\d+)/{yr}$', re.IGNORECASE)
        max_seq = 0
        for r in conn.execute("SELECT DISTINCT num_bc FROM bc_commandes WHERE UPPER(TRIM(fournisseur))=?", (fourn_u,)):
            m = pat.match(up(r["num_bc"]))
            if m:
                max_seq = max(max_seq, int(m.group(1)))
        seq = max_seq + 1
        num_bc = f"{pref}-BC-{seq:03d}/{yr}"
        while conn.execute("SELECT 1 FROM bc_commandes WHERE UPPER(num_bc)=?", (num_bc,)).fetchone():
            seq += 1
            num_bc = f"{pref}-BC-{seq:03d}/{yr}"
        return num_bc
    pat = re.compile(rf'^{re.escape(pref)}-BC-(\d+)$', re.IGNORECASE)
    max_seq = 0
    for r in conn.execute("SELECT DISTINCT num_bc FROM bc_commandes WHERE UPPER(TRIM(fournisseur))=?", (fourn_u,)):
        m = pat.match(up(r["num_bc"]))
        if m:
            max_seq = max(max_seq, int(m.group(1)))
    seq = max_seq + 1
    num_bc = f"{pref}-BC-{seq:03d}"
    while conn.execute("SELECT 1 FROM bc_commandes WHERE UPPER(num_bc)=?", (num_bc,)).fetchone():
        seq += 1
        num_bc = f"{pref}-BC-{seq:03d}"
    return num_bc


# === V121 ENGINE: ISO 9001 / ENTERPRISE WAREHOUSE TRACEABILITY & QUALITY CONTROL ===
def _ensure_iso_stock_cols(conn):
    try:
        existing = {r["name"] for r in conn.execute("PRAGMA table_info(stock_pieces)").fetchall()}
        alters = [
            ("statut_conformite", "TEXT DEFAULT 'CONFORME'"),
            ("emplacement_iso", "TEXT DEFAULT ''"),
            ("lot_ref", "TEXT DEFAULT ''"),
            ("controle_qualite", "TEXT DEFAULT 'VÉRIFIÉ'")
        ]
        for col, cdef in alters:
            if col not in existing:
                conn.execute(f"ALTER TABLE stock_pieces ADD COLUMN {col} {cdef}")
    except Exception:
        pass

def get_stock_rows(conn):
    """Return all stock items with live calculated entrees, sorties, retours, stock_final, valeur + last in/out."""
    _ensure_br_v44_cols(conn)
    br_map, last_in = {}, {}
    for row in conn.execute("SELECT UPPER(TRIM(designation)) AS d, quantite, date_br FROM br_reception WHERE COALESCE(stock_archived, 0)=0 AND UPPER(COALESCE(type_ligne, 'PIÈCE')) NOT LIKE '%SERVICE%' ORDER BY id ASC"):
        k = row["d"]
        q = float(row["quantite"] or 0)
        br_map[k] = br_map.get(k, 0.0) + q
        last_in[k] = (q, str(row["date_br"] or ""))
    so_map, ret_map, last_out = {}, {}, {}
    for row in conn.execute("SELECT UPPER(TRIM(designation)) AS d, UPPER(TRIM(type_mvt)) AS t, quantite, date_bs FROM sorties_atelier WHERE COALESCE(stock_archived, 0)=0 ORDER BY id ASC"):
        k = row["d"]
        q = float(row["quantite"] or 0)
        if row["t"] == "RETOUR":
            ret_map[k] = ret_map.get(k, 0.0) + q
        else:
            so_map[k] = so_map.get(k, 0.0) + q
            last_out[k] = (q, str(row["date_bs"] or ""))

    cump_map = compute_cump_map(conn)
    _ensure_iso_stock_cols(conn)
    items = []
    for r in conn.execute("SELECT * FROM stock_pieces ORDER BY id ASC"):
        d = dict(r)
        key = up(d["designation"])
        ent = br_map.get(key, 0.0)
        sor = so_map.get(key, 0.0)
        ret = ret_map.get(key, 0.0)
        sf = round(float(d["stock_initial"] or 0) + ent - sor + ret, 2)
        pu_init = float(d["pu_da"] or 0)
        pu = cump_map.get(key, pu_init)
        d["pu_initial"] = pu_init
        d["pu_da"] = pu
        li_q, li_d = last_in.get(key, (0.0, ""))
        lo_q, lo_d = last_out.get(key, (0.0, ""))
        d["entrees"] = ent
        d["sorties"] = sor
        d["retours"] = ret
        d["stock_final"] = sf
        d["valeur_totale"] = round(sf * pu, 2)
        d["derniere_entree_qte"] = li_q
        d["derniere_entree_date"] = li_d
        d["derniere_sortie_qte"] = lo_q
        d["derniere_sortie_date"] = lo_d
        d["alerte"] = "RUPTURE" if sf <= 0 else ("BAS" if sf <= float(d["stock_min"] or 0) else "OK")
        items.append(d)
    return items

def fmt_da(v):
    try: return f"{float(v or 0):,.2f}".replace(",", " ")
    except Exception: return "0.00"

def _default_governance_settings():
    return {
        "company": {
            "nom": "SARL EL HOUDA TRANS",
            "activite": "LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION — TERRASSEMENT & MAINTENANCE INDUSTRIELLE",
            "siege_1": "Siège Hassi Messaoud : BP 223 Zone Industrielle Route d'Ouargla — Tél / Fax : 029.78.24.83",
            "siege_2": "Siège Khenchela : Cité 17 Juin Kais — Tél / Fax : 032.77.73.73 | E-mail : Elhouda_trans@outlook.fr",
            "rc": "40/01-0482974B14",
            "nif": "001440048297433",
            "ai": "40030216464",
            "nis": "",
            "rib": "004 00307 400 0027091-66 CPA BATNA"
        },
        "logo": {
            "url": "/static/logo.png",
            "position": "left",
            "width_px": 68,
            "watermark": False,
            "watermark_opacity": 8
        },
        "stamp": {
            "enabled": True,
            "label": "SARL EL HOUDA TRANS — DIRECTION / VISA",
            "position": "bottom-right",
            "scale": 100,
            "block_drafts": True
        },
        "docs": {
            "BC": {"title": "BON DE COMMANDE FOURNISSEUR / SERVICE", "orientation": "portrait", "show_prices": True, "show_obs": True, "sig1": "VISA MAGASINIER", "sig2": "VISA FOURNISSEUR", "sig3": "LA DIRECTION", "visa_roles": ["DIRECTEUR"], "stamp_statuses": ["VALIDÉ", "EN COURS", "REÇU"]},
            "BR": {"title": "BON DE RÉCEPTION (ENTRÉE STOCK)", "orientation": "portrait", "show_prices": True, "show_obs": True, "sig1": "VISA MAGASINIER", "sig2": "VISA FOURNISSEUR", "sig3": "VISA FINANCE / DIRECTION", "visa_roles": ["DIRECTEUR", "COMPTABLE"], "stamp_statuses": ["FEU VERT FINANCE", "VALIDÉ - DIRECTION"]},
            "BS": {"title": "BON DE SORTIE / INTERVENTION ATELIER", "orientation": "portrait", "show_prices": False, "show_obs": True, "sig1": "VISA MAGASINIER", "sig2": "VISA BÉNÉFICIAIRE / CHAUFFEUR", "sig3": "VISA RESPONSABLE ATELIER", "visa_roles": ["DIRECTEUR", "MAGASINIER"], "stamp_statuses": ["SORTIE", "RETOUR", "VALIDÉ"]},
            "OM": {"title": "ORDRE DE MISSION OFFICIEL", "orientation": "portrait", "show_prices": False, "show_obs": True, "sig1": "CHEF D'EXPLOITATION", "sig2": "INTÉRESSÉ / CHAUFFEUR", "sig3": "LA DIRECTION", "visa_roles": ["DIRECTEUR"], "stamp_statuses": ["ACTIF", "EN COURS", "VALIDÉ"]},
            "FAC": {"title": "FACTURE CLIENT", "orientation": "portrait", "show_prices": True, "show_obs": True, "sig1": "SERVICE FACTURATION", "sig2": "ACCUSÉ RÉCEPTION CLIENT", "sig3": "LA DIRECTION", "visa_roles": ["DIRECTEUR"], "stamp_statuses": ["ÉMISE", "PAYÉE", "PARTIELLE", "VALIDÉE"]},
            "INV": {"title": "PROCÈS-VERBAL D'INVENTAIRE ANNUEL", "orientation": "landscape", "show_prices": True, "show_obs": True, "sig1": "COMMISSION D'INVENTAIRE", "sig2": "MAGASINIER", "sig3": "LA DIRECTION", "visa_roles": ["DIRECTEUR"], "stamp_statuses": ["CLÔTURÉ"]}
        }
    }

def _get_governance_settings(conn):
    cfg = _default_governance_settings()
    try:
        row = conn.execute("SELECT value_json FROM app_governance_settings WHERE cfg_key='MAIN'").fetchone()
        if row and row["value_json"]:
            saved = json.loads(row["value_json"])
            for k in ("company", "logo", "stamp"):
                if isinstance(saved.get(k), dict):
                    cfg[k].update(saved[k])
            if isinstance(saved.get("docs"), dict):
                for dk, dv in saved["docs"].items():
                    if dk in cfg["docs"] and isinstance(dv, dict):
                        cfg["docs"][dk].update(dv)
                    elif isinstance(dv, dict):
                        cfg["docs"][dk] = dv
    except Exception:
        pass
    return cfg

def render_print_html(doc_type, doc_id, conn):
    """Generate clean, official A4 printable HTML with logo, letterhead, and signatures."""
    title = ""
    meta_rows = []
    headers = []
    body_rows = []
    footer_note = ""
    _gov = _get_governance_settings(conn)
    _dcfg = _gov.get("docs", {}).get(doc_type, {})
    _land_set = {'RECAP_FRN', 'LISTE_FLOTTE', 'ETAT_FRN', 'ETAT_TP_ZONES', 'RECAP_CLI', 'ETAT_ST', 'ETAT_POINTAGE', 'ETAT_RELEVES', 'RECAP_ST', 'ETAT_CLI', 'ETAT_RELEVES_HIST'}
    page_orient = "landscape" if (_dcfg.get("orientation") == "landscape" or (not _dcfg.get("orientation") and doc_type in _land_set)) else "portrait"
    sig1 = _dcfg.get("sig1") or "VISA MAGASINIER"
    sig2 = _dcfg.get("sig2") or "VISA BÉNÉFICIAIRE / FOURNISSEUR"
    sig3 = _dcfg.get("sig3") if "sig3" in _dcfg else "LA DIRECTION"

    if doc_type == "BS":
        rows = conn.execute("SELECT * FROM sorties_atelier WHERE UPPER(num_bs)=? ORDER BY id", (up(doc_id),)).fetchall()
        if not rows:
            return "<h2>Document introuvable</h2>"
        r0 = rows[0]
        title = f"BON DE SORTIE / INTERVENTION ATELIER — N° {r0['num_bs']}"
        meta_rows = [
            (f"N° BON : {r0['num_bs']}", f"DATE : {r0['date_bs']}", f"N° ORDRE DE MISSION : {r0['num_om']}"),
            (f"TYPE : {r0['type_mvt']}", f"BÉNÉFICIAIRE : {r0['beneficiaire']}", f"TOTAL LIGNES : {len(rows)}"),
        ]
        fl_lk = get_flotte_lookup(conn)
        headers = ["N°", "DÉSIGNATION PIÈCE", "QTÉ", "IMMATRICULATION / ENGIN & PROPRIÉTAIRE", "SITE D'INTERVENTION", "REMARQUE"]
        for i, r in enumerate(rows, 1):
            fi = fl_lk.get(norm_imm(r["immatriculation"]))
            imm_cell = f"<b>{esc(r['immatriculation'])}</b>"
            if fi:
                imm_cell += f"<br><small>{esc(fi['nom_complet'])} — <b>{esc(fi['owner_label'])}</b></small>"
            body_rows.append([i, esc(r["designation"]), f"{r['quantite']:g}", imm_cell, esc(r["site"]), esc(r["remarque"])])
        sig1, sig2, sig3 = "VISA RESPONSABLE", "VISA BÉNÉFICIAIRE", ""

    elif doc_type == "BR":
        rows = conn.execute("SELECT * FROM br_reception WHERE UPPER(num_br)=? ORDER BY id", (up(doc_id),)).fetchall()
        if not rows:
            return "<h2>Document introuvable</h2>"
        r0 = rows[0]
        tot_ht = sum(float(r["montant_ht"] or 0) for r in rows)
        tot_tva = sum(float(r["montant_tva"] or 0) for r in rows)
        tot_ttc = sum(float(r["montant_ttc"] or 0) for r in rows)
        title = f"BON DE RÉCEPTION (ENTRÉE STOCK) — N° {r0['num_br']}"
        meta_rows = [
            (f"N° BR : {r0['num_br']}", f"DATE : {r0['date_br']}", f"FOURNISSEUR : {r0['fournisseur']}"),
            (f"N° BC : {r0['num_bc']}", f"N° BL / FACT : {r0['num_bl']}", f"MODE : {r0['mode_paiement']} | {r0['statut_validation']} | {r0['statut_paiement']}"),
        ]
        headers = ["N°", "DÉSIGNATION PIÈCE", "QTÉ", "P.U HT (DA)", "MONTANT HT", "TVA 19%", "MONTANT TTC"]
        for i, r in enumerate(rows, 1):
            body_rows.append([i, r["designation"], f"{r['quantite']:g}", f"{r['pu_ht']:,.2f}", f"{r['montant_ht']:,.2f}", f"{r['montant_tva']:,.2f}", f"{r['montant_ttc']:,.2f}"])
        footer_note = f"TOTAL HT : {tot_ht:,.2f} DA &nbsp;|&nbsp; TVA 19% : {tot_tva:,.2f} DA &nbsp;|&nbsp; <b>TOTAL TTC : {tot_ttc:,.2f} DA</b><br><small>Arrêté le présent bon à la somme de : <b>{nombre_en_lettres_fr(tot_ttc)}</b></small>"

    elif doc_type == "BC":
        _ensure_bc_v40_cols(conn)
        rows = conn.execute("SELECT * FROM bc_commandes WHERE UPPER(num_bc)=? ORDER BY id", (up(doc_id),)).fetchall()
        if not rows:
            return "<h2>Document introuvable</h2>"
        r0 = dict(rows[0])
        title = f"BON DE COMMANDE FOURNISSEUR / SERVICE — N° {r0['num_bc']}"
        mp_note = r0.get("mode_paiement_note") or "Paiement traditionnel sur facture"
        meta_rows = [
            (f"N° BC : {r0['num_bc']}", f"DATE : {r0['date_bc']}", f"{'PRESTATAIRE (HORS LISTE)' if int(r0.get('prestataire_libre') or 0)==1 else 'FOURNISSEUR'} : {r0['fournisseur']}"),
            (f"DEMANDEUR : {r0['demandeur']}", f"OBJET : {r0['objet']}", f"STATUT : {r0['statut']}"),
            (f"MODE DE PAIEMENT : {mp_note}", "", ""),
        ]
        headers = ["N°", "TYPE", "DÉSIGNATION / SERVICE", "QTÉ", "P.U (DA)", "MONTANT (DA)", "REMARQUE"]
        tot_bc = 0.0
        for i, r in enumerate(rows, 1):
            rd = dict(r)
            q = flt(rd.get("quantite"))
            pu = flt(rd.get("pu_ht"))
            mht = flt(rd.get("montant_ht")) or round(q * pu, 2)
            tot_bc += mht
            body_rows.append([i, rd.get("type_ligne") or "PIÈCE", rd["designation"], f"{q:g}", f"{pu:,.2f}" if pu else "-", f"{mht:,.2f}" if mht else "-", rd["remarque"] or ""])
        if tot_bc > 0:
            body_rows.append(["", "", "TOTAL GÉNÉRAL ESTIMÉ (DA)", "", "", f"{tot_bc:,.2f}", ""])
        sig1, sig2, sig3 = "SERVICE ACHATS / MAGASIN", "ACCUSÉ FOURNISSEUR / PRESTATAIRE", "LA DIRECTION"

    elif doc_type == "OM":
        r = conn.execute("SELECT * FROM ordres_mission WHERE UPPER(num_om)=? LIMIT 1", (up(doc_id),)).fetchone()
        if not r:
            return "<h2>Ordre de Mission introuvable</h2>"
        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>ORDRE DE MISSION {r['num_om']}</title>
<style>
  @page {{ size: A4 portrait; margin: 14mm; }}
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 18px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 210mm; margin: 0 auto; padding: 14mm 18mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); min-height: 265mm; display: flex; flex-direction: column; }}
  .no-print {{ text-align: center; margin-bottom: 14px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 10px 24px; border-radius: 6px; font-size: 14px; font-weight: 600; cursor: pointer; margin: 0 6px; }}
  .lh {{ display: flex; align-items: center; border-bottom: 2.5px solid #1B263B; padding-bottom: 10px; margin-bottom: 14px; }}
  .lh img {{ width: 86px; height: 86px; object-fit: contain; margin-right: 14px; }}
  .lh-t {{ flex: 1; text-align: center; }}
  .lh-t h1 {{ margin: 0; font-size: 20px; color: #1B263B; }}
  .lh-t .s {{ color: #5C2434; font-weight: 700; font-size: 11px; }}
  .lh-t .a {{ font-size: 10px; color: #374151; margin-top: 3px; line-height: 1.4; }}
  .date-r {{ text-align: right; font-size: 13px; font-weight: 700; margin-bottom: 12px; }}
  .om-h {{ text-align: center; margin-bottom: 20px; }}
  .om-h h2 {{ margin: 0; font-size: 22px; text-decoration: underline; letter-spacing: 1px; color: #1B263B; }}
  .om-h .srv {{ font-size: 14px; font-weight: 700; margin-top: 4px; color: #5C2434; }}
  .om-h .num {{ font-size: 14px; font-weight: 700; margin-top: 6px; }}
  .om-tbl {{ width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 10px; }}
  .om-tbl td {{ padding: 10px 8px; border-bottom: 1px dotted #9ca3af; }}
  .om-tbl td.k {{ width: 34%; font-weight: 700; color: #1B263B; }}
  .om-tbl td.v {{ font-weight: 600; }}
  .om-foot {{ margin-top: auto; padding-top: 36px; display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 700; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>SARL EL HOUDA TRANS</h1><div class="s">LOCATION MATERIEL - GENIE CIVIL ET MANUTENTION &bull; TERASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div><div class="a">Siège Hassi Messaoud : BP 223 Zone Industrielle Route D'Ouargla Hassi Messaoud – Ouargla Tél/Fax : 029.78.24.83<br>Siège Khenchela : Cité 17 Juin Kais Khenchela Tél/Fax : 032.77.73.73 &nbsp;|&nbsp; E-mail : Elhouda_trans@outlook.fr</div></div></div>
    <div class="date-r">Date-Le : {r['date_le']}</div>
    <div class="om-h"><h2>ORDRE DE MISSION</h2><div class="srv">SERVICE LOGISTIQUE</div><div class="num">N° : {r['num_om']}</div></div>
    <table class="om-tbl">
      <tr><td class="k">Nom &amp; Prénom :</td><td class="v">{r['nom_prenom']}</td></tr>
      <tr><td class="k">Profession :</td><td class="v">{r['profession']}</td></tr>
      <tr><td class="k">Destination :</td><td class="v">{r['destination']}</td></tr>
      <tr><td class="k">Accompagné :</td><td class="v">{r['accompagne']}</td></tr>
      <tr><td class="k">Objet de mission :</td><td class="v">{r['objet']}</td></tr>
      <tr><td class="k">Date de départ :</td><td class="v">{r['date_depart']}</td></tr>
      <tr><td class="k">Date de retour :</td><td class="v">{r['date_retour']}</td></tr>
      <tr><td class="k">Moyen de Transport :</td><td class="v">{r['moyen_transport']}</td></tr>
      <tr><td class="k">Matricule :</td><td class="v">{r['matricule']}</td></tr>
      <tr><td class="k">N° Mobile :</td><td class="v">{r['mobile']}</td></tr>
    </table>
    <div class="om-foot"><div>Départ-Le : ............................</div><div>Arrivée-Le : ............................</div><div>LA DIRECTION</div></div>
  </div>
</body></html>"""
        title = f"ORDRE DE MISSION — SERVICE LOGISTIQUE — N° {r['num_om']}"
        meta_rows = [
            (f"N° OM : {r['num_om']}", f"DATE-LE : {r['date_le']}", f"N° BS LIÉ : {r['num_bs_lie']}"),
        ]
        headers = ["N°", "RUBRIQUE", "DÉTAILS DE LA MISSION"]
        fields = [
            ("NOM & PRÉNOM", r["nom_prenom"]),
            ("PROFESSION", r["profession"]),
            ("DESTINATION", r["destination"]),
            ("ACCOMPAGNÉ DE", r["accompagne"]),
            ("OBJET DE MISSION", r["objet"]),
            ("DATE DE DÉPART", r["date_depart"]),
            ("DATE DE RETOUR", r["date_retour"]),
            ("MOYEN DE TRANSPORT", r["moyen_transport"]),
            ("MATRICULE", r["matricule"]),
            ("N° MOBILE", r["mobile"]),
        ]
        for i, (k, v) in enumerate(fields, 1):
            body_rows.append([i, f"<b>{k}</b>", v or "-"])
        sig1, sig2, sig3 = "DÉPART-LE : .......................", "ARRIVÉE-LE : .......................", "LA DIRECTION"

    elif doc_type == "FAC":
        if str(doc_id).isdigit():
            r = conn.execute("SELECT * FROM factures_clients WHERE id=? LIMIT 1", (int(doc_id),)).fetchone()
        else:
            r = conn.execute("SELECT * FROM factures_clients WHERE UPPER(num_facture)=? ORDER BY id DESC LIMIT 1", (up(doc_id),)).fetchone()
        if not r:
            return "<h2>Facture introuvable</h2>"
        rd = dict(r)
        cli_row = conn.execute("SELECT * FROM clients WHERE UPPER(TRIM(nom))=? LIMIT 1", (up(rd.get("client")),)).fetchone()
        if not cli_row and rd.get("client"):
            first_w = up(rd["client"]).split()[0]
            if len(first_w) >= 3:
                cli_row = conn.execute("SELECT * FROM clients WHERE UPPER(nom) LIKE ? LIMIT 1", (f"%{first_w}%",)).fetchone()
        cli_d = dict(cli_row) if cli_row else {}

        cfg = {}
        try:
            if rd.get("cols_config"):
                cfg = json.loads(rd["cols_config"])
        except Exception:
            cfg = {}

        lignes = []
        try:
            if rd.get("lignes_json"):
                lignes = json.loads(rd["lignes_json"])
        except Exception:
            lignes = []

        nbr_j = float(rd.get("nbr_jours") or 0)
        tarif_j = float(rd.get("tarif_jour") or 0)
        ht_base = float(rd.get("montant_ht") or 0)
        hs_m = float(rd.get("hs_montant") or 0)
        pen_m = float(rd.get("pen_montant") or 0)
        tva_m = float(rd.get("montant_tva") or 0)
        rg_m = float(rd.get("retenue_garantie") or 0)
        net_m = float(rd.get("net_a_payer") or 0)
        rg_lbl = str(rd.get("regime_rg") or "0%").strip()
        is_exo = (up(rd.get("regime_tva")) != "OUI")
        show_unite = cfg.get("unite", any(str(l.get("unite") or "").strip() for l in lignes))
        show_site = cfg.get("site", bool(str(rd.get("lieu_site") or "").strip()))
        show_contrat = cfg.get("show_contrat", True)
        show_fiscal = cfg.get("show_fiscal", True)
        show_qte = cfg.get("show_qte", True)
        show_pu = cfg.get("show_pu", True)
        show_tva_exo = cfg.get("show_tva_exo", True)
        show_franchise = cfg.get("show_franchise", True)
        show_mode_p = cfg.get("show_mode_p", True)
        show_cb = cfg.get("show_cb", True)
        show_lettres = cfg.get("show_lettres", True)
        hs_label = str(cfg.get("hs_label") or "HEURES SUPPLÉMENTAIRES").strip()
        pen_label = str(cfg.get("pen_label") or "PÉNALITÉ DE RETARD").strip()
        hs_detail = str(cfg.get("hs_detail") or "").strip()
        pen_detail = str(cfg.get("pen_detail") or "").strip()
        show_hs_row = cfg.get("hs", hs_m > 0) and (hs_m > 0) and not any("HEURE" in str(l.get("description") or "").upper() and "SUPP" in str(l.get("description") or "").upper() for l in lignes)
        show_pen_row = cfg.get("pen", pen_m > 0) and (pen_m > 0)
        show_rg_row = (rg_m > 0)

        if not lignes:
            lignes = [{
                "description": rd.get("designation") or "LOCATION MATÉRIEL",
                "quantite": nbr_j if nbr_j > 0 else 1,
                "unite": "Jour",
                "pu_ht": tarif_j if tarif_j > 0 else ht_base,
                "montant_ht": ht_base
            }]

        doit_name = rd.get("client_complet") or cli_d.get("nom_complet") or rd.get("client") or ""
        fiscal_lines = [f"<div class='doit-title'>Doit : {esc(doit_name)}</div>"]
        if show_fiscal:
            if cli_d.get("adresse"): fiscal_lines.append(f"<div><b>Adresse :</b> {esc(cli_d['adresse'])}</div>")
            if cli_d.get("rc"): fiscal_lines.append(f"<div><b>R.C N° :</b> {esc(cli_d['rc'])}</div>")
            if cli_d.get("nif"): fiscal_lines.append(f"<div><b>N.I.F N° :</b> {esc(cli_d['nif'])}</div>")
            if cli_d.get("nis"): fiscal_lines.append(f"<div><b>N.I.S N° :</b> {esc(cli_d['nis'])}</div>")
            if cli_d.get("ai"): fiscal_lines.append(f"<div><b>A.I N° :</b> {esc(cli_d['ai'])}</div>")
            if cli_d.get("rib"): fiscal_lines.append(f"<div><b>RIB :</b> {esc(cli_d['rib'])}</div>")

        tbl_rows_html = []
        colsp = 2 + (1 if show_qte else 0) + (1 if show_unite else 0) + (1 if show_pu else 0)
        for lg in lignes:
            desc_html = esc(lg.get("description") or "").replace("\n", "<br>")
            q_v = float(lg.get("quantite") or 0)
            q_s = f"{q_v:g}" if q_v > 0 else ""
            u_s = esc(lg.get("unite") or "Jour")
            pu_v = float(lg.get("pu_ht") or 0)
            mt_v = float(lg.get("montant_ht") or 0)
            tds = [f"<td class='desc'>{desc_html}</td>"]
            if show_qte: tds.append(f"<td class='c'>{q_s}</td>")
            if show_unite: tds.append(f"<td class='c'>{u_s}</td>")
            if show_pu: tds.append(f"<td class='n'>{pu_v:,.2f}</td>")
            tds.append(f"<td class='n'><b>{mt_v:,.2f}</b></td>")
            tbl_rows_html.append("<tr>" + "".join(tds) + "</tr>")

        if show_site and rd.get("lieu_site"):
            tbl_rows_html.append(f"<tr class='proj-row'><td colspan='{colsp}'><b>PROJET / SITE :</b> {esc(rd['lieu_site'])}</td></tr>")

        tot_rows = [f"<tr><td class='tk'>TOTAL HT :</td><td class='tv'>{ht_base:,.2f} DA</td></tr>"]
        if show_hs_row:
            hs_sub = f" <small style='font-weight:600;color:#4B5563'>({esc(hs_detail)})</small>" if hs_detail else ""
            tot_rows.append(f"<tr><td class='tk'>{esc(hs_label)}{hs_sub} :</td><td class='tv'>+{hs_m:,.2f} DA</td></tr>")
        if show_pen_row:
            pen_sub = f" <small style='font-weight:600;color:#4B5563'>({esc(pen_detail)})</small>" if pen_detail else ""
            tot_rows.append(f"<tr><td class='tk'>{esc(pen_label)}{pen_sub} :</td><td class='tv'>-{pen_m:,.2f} DA</td></tr>")
        if show_rg_row:
            tot_rows.append(f"<tr><td class='tk'>RETENUE DE GARANTIE {esc(rg_lbl)} :</td><td class='tv'>-{rg_m:,.2f} DA</td></tr>")
        if is_exo:
            if show_tva_exo:
                tot_rows.append("<tr><td class='tk'>TAUX DE TVA 19% :</td><td class='tv'>EXO</td></tr>")
            tot_rows.append(f"<tr class='net-row'><td class='tk'>NET À PAYER HT :</td><td class='tv'>{net_m:,.2f} DA</td></tr>")
        else:
            tot_rows.append(f"<tr><td class='tk'>TAUX DE TVA 19% :</td><td class='tv'>+{tva_m:,.2f} DA</td></tr>")
            tot_rows.append(f"<tr class='net-row'><td class='tk'>TOTAL TTC / NET À PAYER :</td><td class='tv'>{net_m:,.2f} DA</td></tr>")

        bank_cb = rd.get("bank_cb") or cli_d.get("bank_cb_defaut") or "004 00307 400 0027091-66 CPA BATNA"
        mode_p = rd.get("mode_paiement") or "CHÈQUE OU VIREMENT"
        th_parts = ["<th>Description</th>"]
        if show_qte: th_parts.append("<th style='width:68px'>Quantité</th>")
        if show_unite: th_parts.append("<th style='width:62px'>Unité</th>")
        if show_pu: th_parts.append("<th style='width:118px'>Prix unitaire HT</th>")
        th_parts.append("<th style='width:125px'>Prix total HT</th>")
        th_cols = "".join(th_parts)

        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>FACTURE N° {rd['num_facture']}</title>
<style>
  @page {{ size: A4 portrait; margin: 12mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111827; margin: 0; padding: 16px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 210mm; min-height: 270mm; margin: 0 auto; padding: 12mm 14mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); display: flex; flex-direction: column; }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13.5px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .top-hdr {{ display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #1B263B; padding-bottom: 10px; margin-bottom: 14px; }}
  .comp-info h1 {{ margin: 0; font-size: 21px; color: #1B263B; letter-spacing: 0.4px; }}
  .comp-info .act {{ font-size: 10.5px; font-weight: 700; color: #5C2434; margin-top: 2px; line-height: 1.35; }}
  .comp-info .leg {{ font-size: 10.5px; color: #1F2937; margin-top: 7px; line-height: 1.45; font-weight: 600; }}
  .logo-box img {{ width: 96px; height: 96px; object-fit: contain; }}
  .meta-grid {{ display: flex; justify-content: space-between; gap: 18px; margin-bottom: 14px; font-size: 12px; }}
  .meta-left {{ flex: 1; line-height: 1.7; }}
  .meta-left .fac-num {{ font-size: 15px; font-weight: 800; color: #1B263B; }}
  .meta-left .ctr {{ margin-top: 8px; font-weight: 700; color: #111827; font-size: 11.5px; }}
  .meta-right {{ flex: 1.15; border: 1.2px solid #9CA3AF; border-radius: 6px; padding: 8px 12px; background: #FAFAFA; line-height: 1.48; font-size: 11.2px; }}
  .doit-title {{ font-size: 13px; font-weight: 800; color: #1B263B; margin-bottom: 3px; }}
  table.fac-tbl {{ width: 100%; border-collapse: collapse; font-size: 11.8px; margin-bottom: 12px; }}
  table.fac-tbl th {{ background: #1B263B; color: #fff; padding: 8px 7px; border: 1px solid #1B263B; text-align: center; font-weight: 700; }}
  table.fac-tbl td {{ border: 1px solid #9CA3AF; padding: 8px 7px; vertical-align: top; }}
  td.desc {{ line-height: 1.5; font-weight: 600; }}
  td.c {{ text-align: center; white-space: nowrap; }}
  td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .proj-row td {{ background: #F3F4F6; font-size: 11.5px; padding: 6px 8px; }}
  .tot-wrap {{ display: flex; justify-content: flex-end; margin-bottom: 16px; }}
  table.tot-tbl {{ width: 340px; border-collapse: collapse; font-size: 12px; }}
  table.tot-tbl td {{ border: 1px solid #9CA3AF; padding: 6px 10px; }}
  td.tk {{ background: #F3F4F6; font-weight: 700; color: #1B263B; }}
  td.tv {{ text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .net-row td {{ background: #1B263B !important; color: #fff !important; font-size: 13px; font-weight: 800; }}
  .arr-box {{ font-size: 12px; line-height: 1.6; margin-bottom: 14px; padding: 9px 12px; background: #FBF6E6; border: 1px solid #D97706; border-radius: 5px; }}
  .notes {{ font-size: 11.5px; line-height: 1.7; font-weight: 600; color: #1F2937; }}
  .sig-row {{ margin-top: auto; padding-top: 28px; display: flex; justify-content: flex-end; }}
  .sig-box {{ width: 220px; text-align: center; font-size: 13px; font-weight: 800; color: #1B263B; padding-bottom: 50px; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; min-height:265mm; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / ENREGISTRER EN PDF</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="top-hdr">
      <div class="comp-info">
        <h1>SARL EL HOUDA TRANS</h1>
        <div class="act">LOCATION MATERIEL - GENIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div>
        <div class="leg">
          RCN° : 40/01-0482974B14 &nbsp;|&nbsp; NIF : 001440048297433 &nbsp;|&nbsp; AI N° : 40030216464<br>
          {f"CB N° : {esc(bank_cb)}" if show_cb else ""}
        </div>
      </div>
      <div class="logo-box"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="meta-grid">
      <div class="meta-left">
        <div class="fac-num">Numéro de facture : {rd['num_facture']}</div>
        <div><b>Date de facture :</b> {rd['date_facture']}</div>
        {f"<div class='ctr'>{esc(rd['num_contrat'])}</div>" if (show_contrat and rd.get('num_contrat')) else ""}
      </div>
      <div class="meta-right">{"".join(fiscal_lines)}</div>
    </div>
    <table class="fac-tbl">
      <thead><tr>{th_cols}</tr></thead>
      <tbody>{"".join(tbl_rows_html)}</tbody>
    </table>
    <div class="tot-wrap"><table class="tot-tbl">{"".join(tot_rows)}</table></div>
    {f"<div class='arr-box'>La présente facture est arrêtée à la somme de : <b>{nombre_en_lettres_fr(net_m)}</b></div>" if show_lettres else ""}
    <div class="notes">
      {"<div>✓ Facture établie en franchise de la T.V.A</div>" if (is_exo and show_franchise) else ""}
      {f"<div>Mode de paiement : {esc(mode_p)}</div>" if show_mode_p else ""}
    </div>
    <div class="sig-row"><div class="sig-box">La Direction / Responsable</div></div>
  </div>
</body></html>"""

    elif doc_type == "INV":
        inv = conn.execute("SELECT * FROM inventaires WHERE id=?", (int(doc_id),)).fetchone()
        if not inv:
            return "<h2>Inventaire introuvable</h2>"
        rows = conn.execute("SELECT * FROM inventaire_lignes WHERE inventaire_id=? ORDER BY ABS(ecart) DESC, code_piece ASC", (int(doc_id),)).fetchall()
        title = f"PROCÈS-VERBAL D'INVENTAIRE — {inv['code_inv']} ({inv['libelle']})"
        meta_rows = [
            (f"CODE : {inv['code_inv']}", f"DATE CRÉATION : {inv['date_creation']}", f"ZONE : {inv['zone_filtre']}"),
            (f"STATUT : {inv['statut']}", f"DATE CLÔTURE : {inv['date_cloture'] or 'EN COURS'}", f"TOTAL ARTICLES : {len(rows)}"),
        ]
        headers = ["CODE", "DÉSIGNATION", "ZONE", "THÉORIQUE", "PHYSIQUE", "ÉCART", "VAL. ÉCART (DA)"]
        tot_ev = 0.0
        for r in rows:
            tot_ev += float(r["valeur_ecart"] or 0)
            body_rows.append([r["code_piece"], r["designation"], r["zone"], f"{r['stock_theorique']:g}", f"{r['stock_physique']:g}", f"{r['ecart']:+g}", f"{r['valeur_ecart']:+,.2f}"])
        footer_note = f"<b>VALEUR TOTALE DES ÉCARTS D'INVENTAIRE : {tot_ev:+,.2f} DA</b>"
        sig1, sig2, sig3 = "COMMISSION D'INVENTAIRE", "MAGASINIER", "LA DIRECTION"

    elif doc_type == "RECAP_CLI":
        rows = conn.execute("SELECT * FROM clients ORDER BY nom ASC").fetchall()
        title = "FICHE DE SUIVI RÉCAPITULATIF DES CLIENTS 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"NOMBRE DE CLIENTS : {len(rows)}", "EXERCICE : 2026")]
        headers = ["N°", "CLIENT", "TOTAL DÉBIT (DA)", "TOTAL CRÉDIT (DA)", "SOLDE RESTANT (DA)", "OBSERVATIONS"]
        td, tc = 0.0, 0.0
        for i, r in enumerate(rows, 1):
            d, cr = float(r["total_debit"] or 0), float(r["total_credit"] or 0)
            td += d; tc += cr
            body_rows.append([i, f"<b>{r['nom']}</b>", f"{d:,.2f}", f"{cr:,.2f}", f"<b>{d-cr:,.2f}</b>", r["observation"] or ""])
        footer_note = f"TOTAL DÉBIT : {td:,.2f} DA &nbsp;|&nbsp; TOTAL CRÉDIT : {tc:,.2f} DA &nbsp;|&nbsp; <b>SOLDE GLOBAL À ENCAISSER : {td-tc:,.2f} DA</b>"
        sig1, sig2, sig3 = "SERVICE COMMERCIAL", "SERVICE COMPTABILITÉ", "LA DIRECTION"

    elif doc_type == "ETAT_CLI":
        cli = conn.execute("SELECT * FROM clients WHERE UPPER(nom)=? LIMIT 1", (up(doc_id),)).fetchone()
        ops = conn.execute("SELECT * FROM client_operations WHERE UPPER(client) LIKE ? ORDER BY id ASC", (f"%{up(doc_id)}%",)).fetchall()
        title = f"FICHE DE SUIVI DU COMPTE CLIENT — {up(doc_id)}"
        td = float(cli["total_debit"]) if cli else sum(float(o["debit"] or 0) for o in ops)
        tc = float(cli["total_credit"]) if cli else sum(float(o["credit"] or 0) for o in ops)
        meta_rows = [(f"CLIENT : {up(doc_id)}", f"DATE : {today_str()}", f"SOLDE : {td-tc:,.2f} DA")]
        headers = ["N°", "DATE", "DESCRIPTION / N° FACTURE", "DÉBIT (DA)", "CRÉDIT (DA)", "OBSERVATION"]
        for i, o in enumerate(ops, 1):
            body_rows.append([i, o["date_op"], o["description"], f"{float(o['debit'] or 0):,.2f}", f"{float(o['credit'] or 0):,.2f}", o["observation"] or ""])
        if not body_rows:
            body_rows.append([1, today_str(), "SOLDE CUMULÉ COMPTE CLIENT", f"{td:,.2f}", f"{tc:,.2f}", cli["observation"] if cli else ""])
        footer_note = f"TOTAL DÉBIT : {td:,.2f} DA &nbsp;|&nbsp; TOTAL CRÉDIT : {tc:,.2f} DA &nbsp;|&nbsp; <b>SOLDE RESTANT : {td-tc:,.2f} DA</b>"
        sig1, sig2, sig3 = "SERVICE FINANCE", "VISA CLIENT", "LA DIRECTION"

    elif doc_type == "RECAP_FRN":
        rows = conn.execute("SELECT * FROM fournisseurs ORDER BY nom ASC").fetchall()
        title = "ÉTAT RÉCAPITULATIF DES FACTURES FOURNISSEURS 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"NOMBRE DE FOURNISSEURS : {len(rows)}", "EXERCICE : 2026")]
        headers = ["N°", "FOURNISSEUR", "TOTAL ACHATS / FACT. (DA)", "RÈGLEMENTS (DA)", "RESTE À PAYER (DA)", "AVOIR (DA)"]
        ta, tp = 0.0, 0.0
        for i, r in enumerate(rows, 1):
            nm = up(r["nom"])
            init_a = float(r["total_achats_init"] or 0)
            init_p = float(r["total_paye_init"] or 0)
            pay = conn.execute("SELECT COALESCE(SUM(montant),0) FROM paiements_fournisseurs WHERE UPPER(fournisseur)=?", (nm,)).fetchone()[0]
            t_a, t_p = init_a, init_p + pay
            if t_a == 0 and t_p == 0: continue
            ta += t_a; tp += t_p
            body_rows.append([len(body_rows)+1, f"<b>{nm}</b>", f"{t_a:,.2f}", f"{t_p:,.2f}", f"<b>{max(0.0, t_a-t_p):,.2f}</b>", f"{max(0.0, t_p-t_a):,.2f}"])
        footer_note = f"TOTAL ACHATS : {ta:,.2f} DA &nbsp;|&nbsp; TOTAL RÈGLEMENTS : {tp:,.2f} DA &nbsp;|&nbsp; <b>SOLDE FOURNISSEURS : {ta-tp:,.2f} DA</b>"
        sig1, sig2, sig3 = "SERVICE ACHATS / MAGASIN", "SERVICE FINANCE", "LA DIRECTION"

    elif doc_type == "ETAT_FRN":
        nm = up(doc_id)
        ops = conn.execute("SELECT * FROM fournisseur_operations WHERE UPPER(fournisseur) LIKE ? ORDER BY id ASC", (f"%{nm}%",)).fetchall()
        brs = conn.execute("SELECT num_br, date_br, num_bl, SUM(montant_ht) AS ht, SUM(montant_tva) AS tva, SUM(montant_ttc) AS ttc, mode_paiement, statut_validation, statut_paiement, ref_paiement FROM br_reception WHERE UPPER(fournisseur)=? GROUP BY num_br ORDER BY id ASC", (nm,)).fetchall()
        pays = conn.execute("SELECT * FROM paiements_fournisseurs WHERE UPPER(fournisseur)=? ORDER BY id ASC", (nm,)).fetchall()
        rows_html = []
        t_ttc, t_reg = 0.0, 0.0
        for o in ops:
            ht, tva, ttc, reg = float(o["montant_ht"] or 0), float(o["tva"] or 0), float(o["montant_ttc"] or 0), float(o["reglement"] or 0)
            t_ttc += ttc; t_reg += reg
            rows_html.append(f"<tr><td class='c'>{o['date_op']}</td><td class='c'>{o['num_fact']}</td><td class='n'>{ht:,.2f}</td><td class='n'>{tva:,.2f}</td><td class='n'><b>{ttc:,.2f}</b></td><td class='n'>{reg:,.2f}</td><td class='c'>{o['date_reglement']}</td><td class='c'>{o['nature']}</td><td class='n'></td><td>{o['observation']}</td></tr>")
        for b in brs:
            ht, tva, ttc = float(b["ht"] or 0), float(b["tva"] or 0), float(b["ttc"] or 0)
            t_ttc += ttc
            rows_html.append(f"<tr><td class='c'>{b['date_br']}</td><td class='c'>{b['num_br']} {b['num_bl']}</td><td class='n'>{ht:,.2f}</td><td class='n'>{tva:,.2f}</td><td class='n'><b>{ttc:,.2f}</b></td><td class='n'></td><td class='c'></td><td class='c'>{b['mode_paiement']}</td><td class='n'></td><td>{b['statut_validation']} | {b['statut_paiement']}</td></tr>")
        for p in pays:
            reg = float(p["montant"] or 0)
            t_reg += reg
            rows_html.append(f"<tr><td class='c'></td><td class='c'></td><td class='n'></td><td class='n'></td><td class='n'></td><td class='n'><b>{reg:,.2f}</b></td><td class='c'>{p['date_paiement']}</td><td class='c'>{p['mode_paiement']}</td><td class='n'></td><td>{p['ref_paiement']} {p['br_couverts']}</td></tr>")
        while len(rows_html) < 12:
            rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")
        solde = t_ttc - t_reg
        yr = datetime.date.today().year
        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>FOURNISSEUR : {nm} {yr}</title>
<style>
  @page {{ size: A4 landscape; margin: 10mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 14px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 10mm 12mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .top-row {{ display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }}
  .title-boxes {{ flex: 1; max-width: 62%; }}
  .box-sarl {{ background: #d9d9d9; border: 1.5px solid #333; padding: 6px 14px; font-size: 20px; font-weight: 800; letter-spacing: 0.6px; margin-bottom: 8px; }}
  .box-frn {{ background: #d9d9d9; border: 1.5px solid #333; padding: 5px 14px; font-size: 15px; font-weight: 700; text-decoration: underline; }}
  .old-logo img {{ height: 82px; width: auto; object-fit: contain; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 11px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 6px 5px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 4px 6px; height: 20px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11.5px; padding: 6px; }}
  .foot-bar {{ display: flex; justify-content: space-between; align-items: center; margin-top: 14px; font-size: 11.5px; font-weight: 700; }}
  .date-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 4px 16px; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="top-row">
      <div class="title-boxes">
        <div class="box-sarl">SARL EL HOUDA TRANS</div>
        <div class="box-frn">FOURNISSEUR : {nm} {yr}</div>
      </div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <table class="old-tbl">
      <thead><tr><th>Date</th><th>N° Fact</th><th>Montant HT</th><th>TVA</th><th>Montant TTC</th><th>Règlement</th><th>Date</th><th>Nature</th><th>Solde</th><th>Observations</th></tr></thead>
      <tbody>{"".join(rows_html)}</tbody>
      <tfoot><tr class="tot-row"><td class="c">{today_str()}</td><td colspan="3" class="c">TOTAUX</td><td class="n">{t_ttc:,.2f}</td><td class="n">{t_reg:,.2f}</td><td colspan="2"></td><td class="n">{solde:,.2f}</td><td></td></tr></tfoot>
    </table>
  </div>
</body></html>"""

    elif doc_type == "RECAP_ST":
        rows = conn.execute("SELECT * FROM sous_traitants ORDER BY nom ASC").fetchall()
        title = "ÉTAT RÉCAPITULATIF DES SOUS-TRAITANTS — ANNÉE 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"NOMBRE DE SOUS-TRAITANTS : {len(rows)}", "EXERCICE : 2026")]
        headers = ["N°", "SOUS-TRAITANT", "PRESTATIONS / SOLDE (DA)", "RÈGLEMENTS / AVANCES (DA)", "RESTE À PAYER (DA)", "OBSERVATIONS"]
        tp, tr, t_reste, t_av = 0.0, 0.0, 0.0, 0.0
        for i, r in enumerate(rows, 1):
            p, rg = float(r["total_prestations"] or 0), float(r["total_reglements"] or 0)
            reste = max(0.0, p - rg)
            av = max(0.0, rg - p)
            if p > 0:
                tp += p; tr += rg
            t_reste += reste; t_av += av
            obs_txt = f"AVANCE : {av:,.2f} DA" if av > 0 else (r["observation"] or "")
            body_rows.append([i, f"<b>{r['nom']}</b>", f"{p:,.2f}", f"{rg:,.2f}", f"<b>{reste:,.2f}</b>", obs_txt])
        footer_note = f"TOTAL PRESTATIONS : {tp:,.2f} DA &nbsp;|&nbsp; TOTAL RÈGLEMENTS : {tr:,.2f} DA &nbsp;|&nbsp; <b>RESTE À PAYER : {t_reste:,.2f} DA</b> &nbsp;|&nbsp; <b style='color:#1E5631'>AVANCES EN NOTRE FAVEUR : {t_av:,.2f} DA</b>"
        sig1, sig2, sig3 = "SERVICE LOGISTIQUE", "SERVICE FINANCE", "LA DIRECTION"

    elif doc_type == "ETAT_ST":
        parts_id = str(doc_id or "").split("||")
        nm = up(parts_id[0])
        p_mode = up(parts_id[1]) if len(parts_id) > 1 and parts_id[1] else "ALL"
        p_du = parts_id[2].strip() if len(parts_id) > 2 else ""
        p_au = parts_id[3].strip() if len(parts_id) > 3 else ""
        stmt = _compute_st_statement(conn, None, nm, p_mode, p_du, p_au)
        ops = stmt["operations"] if stmt else []
        st_r = stmt["sous_traitant"] if stmt else None
        rows_html = []
        tm, tr = 0.0, 0.0
        solde_ant = stmt["solde_anterieur"] if stmt else 0.0
        running_s = solde_ant
        imms = []
        if p_mode in ("FROM", "RANGE") and abs(solde_ant) > 0.01:
            rows_html.append(f"<tr style='background:#fef9c3'><td class='c'>REPORT</td><td></td><td></td><td class='n'></td><td colspan='2' class='c'><b>SOLDE ANTÉRIEUR</b></td><td></td><td class='n'></td><td class='c'>{p_du}</td><td class='n'><b>{solde_ant:,.2f}</b></td><td>Report avant période</td></tr>")
        for o in ops:
            mht, reg = float(o["montant_ht"] or 0), float(o["reglement"] or 0)
            tm += mht; tr += reg
            running_s += (mht - reg)
            if o["immatriculation"] and o["immatriculation"] not in imms:
                imms.append(o["immatriculation"])
            nj_s = f"{float(o['nbr_jours']):g}" if o["nbr_jours"] else ""
            pu_s = f"{float(o['pu']):,.2f}" if o["pu"] else ""
            mht_s = f"{mht:,.2f}" if mht else ""
            reg_s = f"{reg:,.2f}" if reg else ""
            rows_html.append(f"<tr><td class='c'>{o['mois']}</td><td class='c'>{nj_s}</td><td class='n'>{pu_s}</td><td class='n'><b>{mht_s}</b></td><td class='c'>{o['du']}</td><td class='c'>{o['au']}</td><td class='c'>{o['immatriculation']}</td><td class='n'>{reg_s}</td><td class='c'>{o['date_reglement']}</td><td class='n'><b>{running_s:,.2f}</b></td><td>{o['observation']}</td></tr>")
        if st_r and not ops and p_mode == "ALL":
            tm, tr = float(st_r["total_prestations"] or 0), float(st_r["total_reglements"] or 0)
            running_s = tm - tr
            rows_html.append(f"<tr><td class='c'>CUMUL</td><td></td><td></td><td class='n'><b>{tm:,.2f}</b></td><td></td><td></td><td></td><td class='n'><b>{tr:,.2f}</b></td><td></td><td class='n'><b>{running_s:,.2f}</b></td><td>{st_r['observation']}</td></tr>")
        while len(rows_html) < 14:
            rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")
        solde = running_s
        yr = datetime.date.today().year
        per_lbl = f"Du {p_du} au {p_au}" if p_mode == "RANGE" else (f"À partir du {p_du}" if p_mode == "FROM" else str(yr))
        imm_txt = (" / ".join(imms[:3]) if imms else "-") + f" | Période : {per_lbl}"
        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>SOUS-TRAITANT : {nm} {yr}</title>
<style>
  @page {{ size: A4 landscape; margin: 9mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 12px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 9mm 11mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .st-hdr {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
  .st-center {{ flex: 1; text-align: center; }}
  .st-center h1 {{ margin: 0; font-size: 24px; letter-spacing: 1px; font-family: 'Times New Roman', serif; }}
  .st-center .sub {{ font-size: 10px; font-weight: 700; color: #333; margin-top: 2px; }}
  .old-logo img {{ height: 74px; width: auto; object-fit: contain; }}
  .st-meta {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 13px; font-weight: 700; }}
  .yr-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 3px 22px; font-size: 14px; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 10.5px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 5px 4px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 3.5px 5px; height: 18px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11px; padding: 5px; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="st-hdr">
      <div style="width:120px"></div>
      <div class="st-center">
        <h1>SARL EL HOUDA TRANS</h1>
        <div class="sub">LOCATION MATERIEL - GENIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div>
      </div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="st-meta">
      <div>Sous-Traitant : <span style="text-decoration:underline">{nm}</span></div>
      <div class="yr-box">{yr}</div>
      <div style="font-size:11.5px">IMM : {imm_txt}</div>
    </div>
    <table class="old-tbl">
      <thead>
        <tr><th rowspan="2">Mois</th><th rowspan="2">N/jour</th><th rowspan="2">P.UNIT</th><th rowspan="2">Montant HT</th><th colspan="2">Période</th><th rowspan="2">Immatriculation</th><th rowspan="2">Règlement / Avance</th><th rowspan="2">Date</th><th rowspan="2">Solde</th><th rowspan="2">Observations</th></tr>
        <tr><th>Du</th><th>Au</th></tr>
      </thead>
      <tbody>{"".join(rows_html)}</tbody>
      <tfoot><tr class="tot-row"><td class="c">{today_str()}</td><td colspan="2" class="c">S/TOTAL</td><td class="n">{tm:,.2f}</td><td colspan="3"></td><td class="n">{tr:,.2f}</td><td></td><td class="n">{solde:,.2f}</td><td></td></tr></tfoot>
    </table>
  </div>
</body></html>"""

    elif doc_type == "RECAP_PAIE":
        rows = conn.execute("SELECT categorie, COUNT(*) AS nb, SUM(sal_mensuel) AS sm, SUM(reliquat) AS relq, SUM(frais_voyage) AS fr, SUM(retenue) AS ret, SUM(avance) AS av, SUM(net_a_payer) AS net FROM paie_mensuelle GROUP BY categorie").fetchall()
        title = "ÉTAT RÉCAPITULATIF DES SALAIRES MENSUELS"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", "SOCIÉTÉ : SARL EL HOUDA TRANS", "MODE : CCP / BANQUE / CAISSE")]
        headers = ["CATÉGORIE PERSONNEL", "EFFECTIF", "BASE SALAIRE (DA)", "RELIQUAT + FRAIS", "RETENUES", "AVANCES", "NET À PAYER (DA)"]
        tnb, tnet = 0, 0.0
        for r in rows:
            tnb += int(r["nb"]); tnet += float(r["net"] or 0)
            body_rows.append([f"<b>{r['categorie']}</b>", r["nb"], f"{float(r['sm'] or 0):,.2f}", f"{float(r['relq'] or 0)+float(r['fr'] or 0):,.2f}", f"{float(r['ret'] or 0):,.2f}", f"{float(r['av'] or 0):,.2f}", f"<b>{float(r['net'] or 0):,.2f}</b>"])
        footer_note = f"EFFECTIF TOTAL : <b>{tnb} EMPLOYÉS</b> &nbsp;|&nbsp; <b>TOTAL NET À PAYER : {tnet:,.2f} DA</b><br><small>Arrêté le présent état à la somme de : <b>{nombre_en_lettres_fr(tnet)}</b></small>"
        sig1, sig2, sig3 = "SERVICE RH / PAIE", "SERVICE FINANCE", "LA DIRECTION"

    elif doc_type == "PAIE_CCP":
        cat = up(doc_id)
        if cat and cat != "TOUS":
            rows = conn.execute("SELECT * FROM paie_mensuelle WHERE UPPER(categorie) LIKE ? AND net_a_payer>0 ORDER BY nom ASC", (f"%{cat}%",)).fetchall()
            title = f"BORDEREAU DE VIREMENT SALAIRE CCP / BANQUE — {cat}"
        else:
            rows = conn.execute("SELECT * FROM paie_mensuelle WHERE net_a_payer>0 ORDER BY categorie, nom ASC").fetchall()
            title = "BORDEREAU DE VIREMENT SALAIRE CCP / BANQUE (TOUT LE PERSONNEL)"
        meta_rows = [(f"DATE : {today_str()}", f"EFFECTIF : {len(rows)}", "COMPTE : SARL EL HOUDA TRANS")]
        headers = ["N°", "NOM", "PRÉNOM", "FONCTION / SITE", "N° CCP / RIB", "NET À PAYER (DA)"]
        tnet = 0.0
        for i, r in enumerate(rows, 1):
            tnet += float(r["net_a_payer"] or 0)
            body_rows.append([i, f"<b>{r['nom']}</b>", r["prenom"], r["fonction"], r["rib_ccp"] or "-", f"<b>{float(r['net_a_payer'] or 0):,.2f}</b>"])
        footer_note = f"<b>TOTAL VIREMENTS ({len(rows)} EMPLOYÉS) : {tnet:,.2f} DA</b><br><small>Arrêté à la somme de : <b>{nombre_en_lettres_fr(tnet)}</b></small>"
        sig1, sig2, sig3 = "SERVICE RH / PAIE", "COMPTABILITÉ", "LA DIRECTION"

    elif doc_type == "LISTE_CNAS":
        acc = up(doc_id)
        if acc and acc != "TOUS":
            rows = conn.execute("SELECT * FROM personnel_rh WHERE UPPER(compte_cnas) LIKE ? ORDER BY nom ASC", (f"%{acc}%",)).fetchall()
            title = f"LISTE DU PERSONNEL DÉCLARÉ — COMPTE {acc}"
        else:
            rows = conn.execute("SELECT * FROM personnel_rh ORDER BY compte_cnas, nom ASC").fetchall()
            title = "LISTE GLOBALE DU PERSONNEL DÉCLARÉ CNAS (COMPTES 44 / 45 / 67)"
        meta_rows = [(f"DATE : {today_str()}", f"EFFECTIF : {len(rows)}", f"COMPTE EMPLOYEUR : {acc or 'TOUS'}")]
        headers = ["N°", "N° ASSURANCE (CNAS)", "NOM & PRÉNOM", "DATE NAISSANCE", "DATE RECRUTEMENT", "POSTE", "COMPTE"]
        for i, r in enumerate(rows, 1):
            body_rows.append([i, r["num_cnas"] or "-", f"<b>{r['nom']} {r['prenom']}</b>", r["date_naissance"] or "-", r["date_entree"] or "-", r["poste"] or "-", r["compte_cnas"]])
        sig1, sig2, sig3 = "SERVICE RH", "COMPTABILITÉ / CNAS", "LA DIRECTION"

    elif doc_type == "ATTESTATION_TRAVAIL":
        _ensure_v190_rh_cols(conn)
        emp = None
        if doc_id.isdigit():
            emp = conn.execute("SELECT * FROM personnel_rh WHERE id=?", (int(doc_id),)).fetchone()
        if not emp:
            emp = conn.execute("SELECT * FROM personnel_rh WHERE UPPER(TRIM(matricule))=? OR UPPER(TRIM(nom || ' ' || prenom)) LIKE ?", (up(doc_id), f"%{up(doc_id)}%")).fetchone()
        ed = dict(emp) if emp else {}
        nom_c = f"{ed.get('nom', '')} {ed.get('prenom', '')}".strip() or "EMPLOYÉ"
        mat_c = ed.get("matricule") or "-"
        poste_c = ed.get("poste") or "AGENT"
        dt_naiss = ed.get("date_naissance") or "-"
        lieu_naiss = ed.get("lieu_naissance") or "-"
        cnas_c = ed.get("num_cnas") or "-"
        dt_ent_c = ed.get("date_entree") or "-"
        contrat_c = ed.get("contrat") or "CDI"
        site_c = ed.get("site_actuel") or "HASSI MESSAOUD"
        title = "ATTESTATION DE TRAVAIL"
        meta_rows = [
            (f"RÉFÉRENCE : ATT-RH-{mat_c}", f"DATE D'ÉMISSION : {today_str()}", f"LIEU : HASSI MESSAOUD")
        ]
        headers = ["RUBRIQUE ADMINISTRATIVE", "INFORMATIONS DU SALARIÉ"]
        body_rows = [
            ["Matricule Interne", f"<b>{mat_c}</b>"],
            ["Nom &amp; Prénom", f"<b>{nom_c}</b>"],
            ["Date et Lieu de Naissance", f"Né(e) le {dt_naiss} à {lieu_naiss}"],
            ["N° Sécurité Sociale (CNAS)", cnas_c],
            ["Fonction / Poste Occupé", f"<b>{poste_c}</b>"],
            ["Type de Contrat", contrat_c],
            ["Date de Recrutement", f"<b>{dt_ent_c}</b>"],
            ["Affectation Principale", site_c],
            ["Attestation", f"La Direction de la <b>SARL EL HOUDA TRANS</b> atteste que l'intéressé(e) susnommé(e) est employé(e) au sein de notre entreprise depuis le <b>{dt_ent_c}</b> jusqu'à ce jour en qualité de <b>{poste_c}</b>. La présente attestation est délivrée à l'intéressé(e) pour servir et valoir ce que de droit."]
        ]
        sig1, sig2, sig3 = "SERVICE RESSOURCES HUMAINES", "RESPONSABLE ADMINISTRATIF", "LA DIRECTION"

    elif doc_type == "ETAT_RELEVES_RH":
        _ensure_v190_rh_cols(conn)
        rows = conn.execute("SELECT * FROM personnel_rh WHERE statut='ACTIF' ORDER BY engin_affecte ASC, nom ASC").fetchall()
        title = "PLANNING DES RELÈVES & SYSTÈME DE TRAVAIL (4×4 & GRUTIERS 12H)"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"EFFECTIF ACTIF : {len(rows)}", "ROTATION VENDREDI → JEUDI")]
        headers = ["MATRICULE", "NOM & PRÉNOM", "POSTE", "SYSTÈME", "ENGIN AFFECTÉ", "SITE", "EXP. PERMIS", "VISITE MÉD."]
        for r in rows:
            rd = dict(r)
            body_rows.append([
                rd.get("matricule") or "-",
                f"<b>{rd.get('nom','')} {rd.get('prenom','')}</b>",
                rd.get("poste") or "-",
                rd.get("systeme_travail") or "4x4",
                rd.get("engin_affecte") or "-",
                rd.get("site_actuel") or "-",
                rd.get("date_exp_permis") or "-",
                rd.get("date_exp_visite_med") or "-"
            ])
        sig1, sig2, sig3 = "CHEF DE PARC / LOGISTIQUE", "SERVICE RH", "LA DIRECTION"

    elif doc_type == "ETAT_RAPPORT_PERIODE":
        parts = str(doc_id or "").split("|")
        rtype = up(parts[0]) if len(parts) > 0 and parts[0] else "ENGIN_CONSO"
        sc = up(parts[1]) if len(parts) > 1 and parts[1] else "ALL"
        targs = parts[2].strip() if len(parts) > 2 else ""
        du_s = parts[3].strip() if len(parts) > 3 else ""
        au_s = parts[4].strip() if len(parts) > 4 else ""
        if rtype == "CLIENTS_FIN":
            md = "RANGE" if (du_s and au_s) else ("FROM" if du_s else ("RANGE" if au_s else "ALL"))
            return render_print_html("ETAT_CLI_PERIODE", f"{sc}||{targs}||{md}||{du_s}||{au_s}", conn)
        if rtype == "SUPPLIERS_FIN":
            md = "RANGE" if (du_s and au_s) else ("FROM" if du_s else ("RANGE" if au_s else "ALL"))
            return render_print_html("ETAT_FRN_PERIODE_V2", f"{sc}||{targs}||{md}||{du_s}||{au_s}", conn)

        if rtype == "ENGIN_ACTIVITE":
            return _render_engin_activity_print(_compute_engin_activity_report(conn, sc, targs, du_s, au_s), targs, sc, du_s, au_s)

        rep = _compute_unified_period_report(conn, rtype, sc, targs, du_s, au_s)
        is_eng = (rtype == "ENGIN_CONSO")
        per_lbl = f"Du {du_s} au {au_s}" if (du_s and au_s) else (f"À partir du {du_s}" if du_s else (f"Jusqu'au {au_s}" if au_s else "Tout l'historique"))
        cible_lbl = targs if sc == "SINGLE" else (f"Sélection multiple ({len(rep['summary'])})" if sc == "MULTI" else ("Tout le parc matériel" if is_eng else "Tous les sous-traitants"))
        sum_rows_html = []
        for s in rep.get("summary") or []:
            lbl = s.get("engin") if is_eng else s.get("sous_traitant")
            sum_rows_html.append(f"<tr><td><b>{esc(lbl)}</b></td><td class='c'>{s.get('nb_ops', 0)}</td><td class='n'>{flt(s.get('qte_net')):g}</td><td class='n'><b>{flt(s.get('valeur_da')):,.2f}</b></td></tr>")
        det_rows_html = []
        for l in rep.get("lignes") or []:
            lbl = l.get("engin") if is_eng else l.get("sous_traitant")
            det_rows_html.append(f"<tr><td class='c'>{esc(l.get('date_op'))}</td><td class='c'><b>{esc(l.get('ref_doc'))}</b></td><td>{esc(lbl)}</td><td>{esc(l.get('designation'))}</td><td class='c'>{esc(l.get('site'))}</td><td class='n'>{flt(l.get('quantite')):g}</td><td class='n'>{flt(l.get('pu_da')):,.2f}</td><td class='n'><b>{flt(l.get('valeur_da')):,.2f}</b></td></tr>")
        while len(det_rows_html) < 10:
            det_rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")

        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>RAPPORT CONSOMMATION PÉRIODE — {esc(cible_lbl)}</title>
<style>
  @page {{ size: A4 landscape; margin: 9mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 12px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 9mm 11mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .st-hdr {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
  .st-center {{ flex: 1; text-align: center; }}
  .st-center h1 {{ margin: 0; font-size: 23px; letter-spacing: 1px; font-family: 'Times New Roman', serif; }}
  .st-center .sub {{ font-size: 10px; font-weight: 700; color: #333; margin-top: 2px; }}
  .old-logo img {{ height: 74px; width: auto; object-fit: contain; }}
  .st-meta {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12.5px; font-weight: 700; }}
  .yr-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 3px 18px; font-size: 13px; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 10.6px; margin-bottom: 12px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 5px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 4px 6px; height: 18px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11px; padding: 6px; }}
  .sigs {{ display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; }}
  .sig {{ flex: 1; border: 1px solid #666; min-height: 52px; text-align: center; font-size: 10.5px; font-weight: 700; }}
  .sig div {{ background: #e5e7eb; padding: 4px; border-bottom: 1px solid #666; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="st-hdr">
      <div style="width:110px"></div>
      <div class="st-center">
        <h1>SARL EL HOUDA TRANS</h1>
        <div class="sub">LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div>
      </div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="st-meta">
      <div>CONSOMMATION PAR {'ENGIN' if is_eng else 'SOUS-TRAITANT'} : <span style="text-decoration:underline">{esc(cible_lbl)}</span></div>
      <div class="yr-box">Période : {esc(per_lbl)}</div>
      <div style="font-size:11.5px">Édité le : {today_str()}</div>
    </div>
    <table class="old-tbl">
      <thead><tr><th>{'Engin / Immatriculation' if is_eng else 'Sous-Traitant'}</th><th>Opérations</th><th>Quantité Nette</th><th>Valeur Consommée (DA)</th></tr></thead>
      <tbody>{"".join(sum_rows_html) if sum_rows_html else "<tr><td colspan='4' class='c'>Aucune consommation sur la période</td></tr>"}</tbody>
      <tfoot><tr class="tot-row"><td class="c">TOTAUX SYNTHÈSE</td><td class="c">{len(rep.get('lignes') or [])}</td><td class="n">{flt(rep.get('total_qte')):g}</td><td class="n">{flt(rep.get('total_valeur_da')):,.2f} DA</td></tr></tfoot>
    </table>
    <table class="old-tbl">
      <thead><tr><th>Date</th><th>N° Bon (BS)</th><th>{'Engin' if is_eng else 'Sous-Traitant'}</th><th>Désignation Pièce</th><th>Site</th><th>Qté</th><th>P.U (DA)</th><th>Valeur (DA)</th></tr></thead>
      <tbody>{"".join(det_rows_html)}</tbody>
    </table>
    <div class="sigs"><div class="sig"><div>SERVICE MAGASIN / ATELIER</div></div><div class="sig"><div>SERVICE FINANCE</div></div><div class="sig"><div>LA DIRECTION</div></div></div>
  </div>
</body></html>"""

    elif doc_type == "ETAT_CLI_PERIODE":
        parts = str(doc_id or "").split("||")
        sc = up(parts[0]) if len(parts) > 0 and parts[0] else "SINGLE"
        targs = parts[1].strip() if len(parts) > 1 else ""
        mode = up(parts[2]) if len(parts) > 2 and parts[2] else "ALL"
        du_s = parts[3].strip() if len(parts) > 3 else ""
        au_s = parts[4].strip() if len(parts) > 4 else ""
        st = _compute_client_period_statement(conn, None, targs if sc == "SINGLE" else "", sc, targs, mode, du_s, au_s)
        if not st:
            return "<h2>Relevé client introuvable</h2>"
        per_lbl = f"Du {du_s} au {au_s}" if mode == "RANGE" else (f"À partir du {du_s}" if mode == "FROM" else "Tout l'historique")
        cible_lbl = targs if sc == "SINGLE" else (f"Sélection multiple ({len(st['items'])} clients)" if sc == "MULTI" else f"Tous les clients ({len(st['items'])})")
        rows_html = []
        if sc == "SINGLE":
            solde_ouv = st["solde_ouverture"]
            run_s = solde_ouv
            if mode in ("FROM", "RANGE") and abs(solde_ouv) > 0.01:
                rows_html.append(f"<tr style='background:#fef9c3'><td class='c'>{esc(du_s)}</td><td colspan='2'><b>SOLDE D'OUVERTURE (AVANT PÉRIODE)</b></td><td class='n'></td><td class='n'></td><td class='n'><b>{solde_ouv:,.2f}</b></td><td>Report antérieur</td></tr>")
            for o in st["operations"]:
                dv, cv = flt(o.get("debit")), flt(o.get("credit"))
                run_s += (dv - cv)
                rows_html.append(f"<tr><td class='c'>{esc(o.get('date_op'))}</td><td><b>{esc(o.get('description'))}</b></td><td class='c'>{esc(o.get('client_nom'))}</td><td class='n'>{dv:,.2f}</td><td class='n'>{cv:,.2f}</td><td class='n'><b>{run_s:,.2f}</b></td><td>{esc(o.get('observation'))}</td></tr>")
            while len(rows_html) < 12:
                rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")
            tbl_head = "<tr><th>Date</th><th>Description / N° Facture</th><th>Client</th><th>Factures / Débit (DA)</th><th>Encaissements (DA)</th><th>Solde Cumulé (DA)</th><th>Observations</th></tr>"
            tbl_foot = f"<tr class='tot-row'><td class='c'>{today_str()}</td><td colspan='2' class='c'>TOTAUX PÉRIODE (Ouv. : {st['solde_ouverture']:,.2f} DA)</td><td class='n'>{st['periode_debit']:,.2f}</td><td class='n'>{st['periode_credit']:,.2f}</td><td class='n'>{st['solde_final']:,.2f}</td><td></td></tr>"
        else:
            for it in st["items"]:
                rows_html.append(f"<tr><td class='c'><b>{esc(it['code'])}</b></td><td><b>{esc(it['client'])}</b></td><td class='n'>{it['solde_ouverture']:,.2f}</td><td class='n'>{it['factures_periode']:,.2f}</td><td class='n'>{it['encaissements_periode']:,.2f}</td><td class='n'><b>{it['solde_final']:,.2f}</b></td></tr>")
            while len(rows_html) < 12:
                rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>")
            tbl_head = "<tr><th>Code</th><th>Client</th><th>Solde Ouverture (DA)</th><th>Factures Période (DA)</th><th>Encaissements Période (DA)</th><th>Solde Final (DA)</th></tr>"
            tbl_foot = f"<tr class='tot-row'><td colspan='2' class='c'>TOTAUX GÉNÉRAUX ({len(st['items'])} CLIENTS)</td><td class='n'>{st['solde_ouverture']:,.2f}</td><td class='n'>{st['periode_debit']:,.2f}</td><td class='n'>{st['periode_credit']:,.2f}</td><td class='n'>{st['solde_final']:,.2f}</td></tr>"

        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>RELEVÉ PÉRIODE CLIENTS — {esc(cible_lbl)}</title>
<style>
  @page {{ size: A4 landscape; margin: 9mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 12px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 9mm 11mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .st-hdr {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
  .st-center {{ flex: 1; text-align: center; }}
  .st-center h1 {{ margin: 0; font-size: 23px; letter-spacing: 1px; font-family: 'Times New Roman', serif; }}
  .st-center .sub {{ font-size: 10px; font-weight: 700; color: #333; margin-top: 2px; }}
  .old-logo img {{ height: 74px; width: auto; object-fit: contain; }}
  .st-meta {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12.5px; font-weight: 700; }}
  .yr-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 3px 18px; font-size: 13px; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 10.8px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 6px 5px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 4px 6px; height: 19px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11.2px; padding: 6px; }}
  .sigs {{ display: flex; justify-content: space-between; gap: 16px; margin-top: 18px; }}
  .sig {{ flex: 1; border: 1px solid #666; min-height: 56px; text-align: center; font-size: 10.5px; font-weight: 700; }}
  .sig div {{ background: #e5e7eb; padding: 4px; border-bottom: 1px solid #666; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="st-hdr">
      <div style="width:110px"></div>
      <div class="st-center">
        <h1>SARL EL HOUDA TRANS</h1>
        <div class="sub">LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div>
      </div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="st-meta">
      <div>RELEVÉ PÉRIODE CLIENT(S) : <span style="text-decoration:underline">{esc(cible_lbl)}</span></div>
      <div class="yr-box">Période : {esc(per_lbl)}</div>
      <div style="font-size:11.5px">Édité le : {today_str()}</div>
    </div>
    <table class="old-tbl">
      <thead>{tbl_head}</thead>
      <tbody>{"".join(rows_html)}</tbody>
      <tfoot>{tbl_foot}</tfoot>
    </table>
    <div class="sigs"><div class="sig"><div>SERVICE COMMERCIAL</div></div><div class="sig"><div>SERVICE FINANCE</div></div><div class="sig"><div>LA DIRECTION</div></div></div>
  </div>
</body></html>"""

    elif doc_type == "ETAT_FRN_PERIODE_V2":
        parts = str(doc_id or "").split("||")
        sc = up(parts[0]) if len(parts) > 0 and parts[0] else "SINGLE"
        targs = parts[1].strip() if len(parts) > 1 else ""
        mode = up(parts[2]) if len(parts) > 2 and parts[2] else "ALL"
        du_s = parts[3].strip() if len(parts) > 3 else ""
        au_s = parts[4].strip() if len(parts) > 4 else ""
        st = _compute_supplier_period_statement(conn, None, targs if sc == "SINGLE" else "", sc, targs, mode, du_s, au_s)
        if not st:
            return "<h2>Relevé fournisseur introuvable</h2>"
        per_lbl = f"Du {du_s} au {au_s}" if mode == "RANGE" else (f"À partir du {du_s}" if mode == "FROM" else "Tout l'historique")
        cible_lbl = targs if sc == "SINGLE" else (f"Sélection multiple ({len(st['items'])} fournisseurs)" if sc == "MULTI" else f"Tous les fournisseurs ({len(st['items'])})")
        rows_html = []
        if sc == "SINGLE":
            solde_ouv = st["solde_ouverture"]
            run_s = solde_ouv
            if mode in ("FROM", "RANGE") and abs(solde_ouv) > 0.01:
                rows_html.append(f"<tr style='background:#fef9c3'><td class='c'>{esc(du_s)}</td><td colspan='4'><b>SOLDE D'OUVERTURE (AVANT PÉRIODE)</b></td><td class='n'></td><td class='c'></td><td class='n'><b>{solde_ouv:,.2f}</b></td><td>Report antérieur</td></tr>")
            for o in st["operations"]:
                av, rv = flt(o.get("achats_ttc")), flt(o.get("reglement"))
                run_s += (av - rv)
                rows_html.append(f"<tr><td class='c'>{esc(o.get('date_op'))}</td><td class='c'><b>{esc(o.get('num_piece'))}</b></td><td class='n'>{flt(o.get('montant_ht')):,.2f}</td><td class='n'>{flt(o.get('tva')):,.2f}</td><td class='n'><b>{av:,.2f}</b></td><td class='n'>{rv:,.2f}</td><td class='c'>{esc(o.get('date_reglement'))}</td><td class='n'><b>{run_s:,.2f}</b></td><td>{esc(o.get('observation'))}</td></tr>")
            while len(rows_html) < 12:
                rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")
            tbl_head = "<tr><th>Date</th><th>N° Fact / BR / Pièce</th><th>Montant HT</th><th>TVA</th><th>Achats TTC (DA)</th><th>Règlements (DA)</th><th>Date Règl.</th><th>Solde Cumulé (DA)</th><th>Observations</th></tr>"
            tbl_foot = f"<tr class='tot-row'><td class='c'>{today_str()}</td><td colspan='3' class='c'>TOTAUX PÉRIODE (Ouv. : {st['solde_ouverture']:,.2f} DA)</td><td class='n'>{st['periode_achats']:,.2f}</td><td class='n'>{st['periode_reglements']:,.2f}</td><td></td><td class='n'>{st['solde_final']:,.2f}</td><td></td></tr>"
        else:
            for it in st["items"]:
                rows_html.append(f"<tr><td class='c'><b>{esc(it['code'])}</b></td><td><b>{esc(it['fournisseur'])}</b></td><td class='n'>{it['solde_ouverture']:,.2f}</td><td class='n'>{it['achats_periode']:,.2f}</td><td class='n'>{it['reglements_periode']:,.2f}</td><td class='n'><b>{it['solde_final']:,.2f}</b></td></tr>")
            while len(rows_html) < 12:
                rows_html.append("<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>")
            tbl_head = "<tr><th>Code</th><th>Fournisseur</th><th>Solde Ouverture (DA)</th><th>Achats / Factures Période (DA)</th><th>Règlements Période (DA)</th><th>Solde Final (DA)</th></tr>"
            tbl_foot = f"<tr class='tot-row'><td colspan='2' class='c'>TOTAUX GÉNÉRAUX ({len(st['items'])} FOURNISSEURS)</td><td class='n'>{st['solde_ouverture']:,.2f}</td><td class='n'>{st['periode_achats']:,.2f}</td><td class='n'>{st['periode_reglements']:,.2f}</td><td class='n'>{st['solde_final']:,.2f}</td></tr>"

        return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>RELEVÉ PÉRIODE FOURNISSEURS — {esc(cible_lbl)}</title>
<style>
  @page {{ size: A4 landscape; margin: 9mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 12px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 9mm 11mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .st-hdr {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
  .st-center {{ flex: 1; text-align: center; }}
  .st-center h1 {{ margin: 0; font-size: 23px; letter-spacing: 1px; font-family: 'Times New Roman', serif; }}
  .st-center .sub {{ font-size: 10px; font-weight: 700; color: #333; margin-top: 2px; }}
  .old-logo img {{ height: 74px; width: auto; object-fit: contain; }}
  .st-meta {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12.5px; font-weight: 700; }}
  .yr-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 3px 18px; font-size: 13px; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 10.8px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 6px 5px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 4px 6px; height: 19px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11.2px; padding: 6px; }}
  .sigs {{ display: flex; justify-content: space-between; gap: 16px; margin-top: 18px; }}
  .sig {{ flex: 1; border: 1px solid #666; min-height: 56px; text-align: center; font-size: 10.5px; font-weight: 700; }}
  .sig div {{ background: #e5e7eb; padding: 4px; border-bottom: 1px solid #666; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="st-hdr">
      <div style="width:110px"></div>
      <div class="st-center">
        <h1>SARL EL HOUDA TRANS</h1>
        <div class="sub">LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div>
      </div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="st-meta">
      <div>RELEVÉ PÉRIODE FOURNISSEUR(S) : <span style="text-decoration:underline">{esc(cible_lbl)}</span></div>
      <div class="yr-box">Période : {esc(per_lbl)}</div>
      <div style="font-size:11.5px">Édité le : {today_str()}</div>
    </div>
    <table class="old-tbl">
      <thead>{tbl_head}</thead>
      <tbody>{"".join(rows_html)}</tbody>
      <tfoot>{tbl_foot}</tfoot>
    </table>
    <div class="sigs"><div class="sig"><div>SERVICE ACHATS / MAGASIN</div></div><div class="sig"><div>SERVICE FINANCE</div></div><div class="sig"><div>LA DIRECTION</div></div></div>
  </div>
</body></html>"""

    elif doc_type == "ETAT_FRN_PERIODE":
        p_parts = str(doc_id or "").split("|")
        p_sc = p_parts[0] if len(p_parts) > 0 else "SINGLE"
        p_nm = p_parts[1] if len(p_parts) > 1 else ""
        p_grp = p_parts[2] if len(p_parts) > 2 else ""
        p_du = p_parts[3] if len(p_parts) > 3 else ""
        p_au = p_parts[4] if len(p_parts) > 4 else ""
        rep = _compute_suppliers_period_finance(conn, p_sc, p_nm, p_grp, p_du, p_au)
        title = "SITUATION FINANCIÈRE FOURNISSEURS PAR PÉRIODE"
        meta_rows = [(f"PÉRIODE : {p_du or 'DÉBUT'} → {p_au or 'FIN'}", f"PÉRIMÈTRE : {p_sc}", f"DATE : {today_str()}")]
        headers = ["FOURNISSEUR", "ACHATS / FACTURES (DA)", "RÈGLEMENTS (DA)", "SOLDE (DA)"]
        for it in rep.get("items") or []:
            body_rows.append([f"<b>{it['fournisseur']}</b>", f"{it['achats']:,.2f}", f"{it['regle']:,.2f}", f"<b>{it['solde']:,.2f}</b>"])
        footer_note = f"TOTAL ACHATS : <b>{rep['total_achats']:,.2f} DA</b> &nbsp;|&nbsp; TOTAL RÈGLEMENTS : <b>{rep['total_regle']:,.2f} DA</b> &nbsp;|&nbsp; <b>SOLDE : {rep['solde']:,.2f} DA</b>"
        sig1, sig2, sig3 = "SERVICE ACHATS", "SERVICE FINANCE", "LA DIRECTION"

    elif doc_type == "ETAT_CONTRATS":
        try:
            _ensure_v60_contrats_cols(conn)
        except Exception:
            pass
        today = datetime.date.today()
        rows = conn.execute("SELECT * FROM contrats_clients ORDER BY id ASC").fetchall()
        title = "REGISTRE DE SUIVI DES CONTRATS & BONS DE COMMANDE CLIENTS"
        meta_rows = [(f"DATE DE RÉFÉRENCE : {today_str()}", f"TOTAL CONTRATS : {len(rows)}", "SUIVI DES ÉCHÉANCES & TARIFICATION")]
        headers = ["CODE", "CLIENT", "MATÉRIEL", "N° CONTRAT / BC", "DÉBUT", "FIN", "JOURS REST.", "TARIFICATION / ESTIMATION (DA)", "SITE", "PROPRE / S-T"]
        for r in rows:
            rd = dict(r)
            d0 = parse_date_fr(rd.get("date_debut"))
            df_s, rem_s = "-", "-"
            if d0:
                df = d0 + datetime.timedelta(days=int(rd.get("duree_jours") or 0) + int(rd.get("jours_supp") or 0))
                df_s = df.strftime("%d/%m/%Y")
                rem_s = str((df - today).days)
            mt_mode = up(rd.get("mode_tarif")) or "PAR_ENGIN"
            mt_est = flt(rd.get("montant_estime"))
            mt_forf = flt(rd.get("tarif_forfait"))
            if mt_mode == "FORFAIT_GLOBAL" and mt_forf > 0:
                tarif_txt = f"Forfait Global : {fmt_da(mt_forf)} DA"
            elif mt_est > 0:
                tarif_txt = f"Par Engin : {fmt_da(mt_est)} DA"
            else:
                tarif_txt = "-"
            body_rows.append([rd.get("code"), f"<b>{rd.get('client')}</b>", rd.get("materiel"), rd.get("num_contrat"), rd.get("date_debut"), df_s, f"<b>{rem_s}</b>", tarif_txt, rd.get("site"), rd.get("sous_traitant")])
        sig1, sig2, sig3 = "SERVICE COMMERCIAL", "SERVICE LOGISTIQUE", "LA DIRECTION"

    elif doc_type == "ETAT_POINTAGE":
        ms = up(doc_id)
        if ms and ms != "TOUS":
            rows = conn.execute("SELECT * FROM pointage_clients WHERE UPPER(mois) LIKE ? ORDER BY id ASC", (f"%{ms}%",)).fetchall()
            title = f"ÉTAT DE POINTAGE & MISE À DISPOSITION — {ms}"
        else:
            rows = conn.execute("SELECT * FROM pointage_clients ORDER BY id DESC LIMIT 120").fetchall()
            title = "ÉTAT DE POINTAGE & MISE À DISPOSITION CLIENTS (ENTP)"
        meta_rows = [(f"DATE : {today_str()}", f"LIGNES : {len(rows)}", f"PÉRIODE : {ms or 'DERNIERS MOIS'}")]
        headers = ["BC", "MOIS", "SITE / TP", "N° FACTURE", "IMMATRICULATION", "PROPRIÉTAIRE", "JOURS", "NET HT (DA)", "GASOIL"]
        t_ht, t_gas = 0.0, 0.0
        for r in rows:
            ht = float(r["nbr_jours"] or 0) * float(r["tarif_jour"] or 0) - float(r["penalite"] or 0)
            gas = float(r["gasoil"] or 0)
            t_ht += ht; t_gas += gas
            body_rows.append([r["num_bc"], r["mois"], f"<b>{r['site_tp']}</b>", r["num_facture"], r["immatriculation"], r["proprietaire"], f"{float(r['nbr_jours'] or 0):g}", f"{ht:,.2f}", f"{gas:,.2f}"])
        footer_note = f"<b>TOTAL NET HT : {t_ht:,.2f} DA</b> &nbsp;|&nbsp; TOTAL GASOIL : {t_gas:,.2f} DA"
        sig1, sig2, sig3 = "SERVICE LOGISTIQUE", "SERVICE FACTURATION", "LA DIRECTION"

    elif doc_type == "LISTE_FLOTTE":
        rows = enrich_flotte_rows(conn)
        filt = up(doc_id)
        if filt == "PROPRE":
            rows = [r for r in rows if "PROPRE" in up(r["propriete"])]
            title = "LISTE OFFICIELLE DU MATÉRIEL PROPRE — SARL EL HOUDA TRANS"
        elif filt == "SOUS-TRAITANT":
            rows = [r for r in rows if up(r["propriete"]) == "SOUS-TRAITANT"]
            title = "LISTE OFFICIELLE DU MATÉRIEL SOUS-TRAITANT"
        else:
            rows = [r for r in rows if "INFRA" not in up(r["propriete"])]
            title = "LISTE OFFICIELLE DE LA FLOTTE MATÉRIEL & CONFORMITÉ DOCUMENTS"
        meta_rows = [(f"DATE : {today_str()}", f"TOTAL ENGINS : {len(rows)}", f"FILTRE : {filt or 'COMPLET'}")]
        headers = ["CODE", "PROPRIÉTAIRE", "IMMATRICULATION", "MARQUE / TONNAGE", "SITE ACTUEL", "ASSURANCE", "CONTRÔLE TECH.", "CAB-EX"]
        for r in rows:
            body_rows.append([r["code"], r["proprietaire_nom"], f"<b>{r['immatriculation']}</b>", f"{r['marque']} {r['capacite']}".strip(), r["site_actuel"],
                              r["date_assur"] or r["assur_status"]["statut"],
                              "NON SOUMIS" if not r["ct_requis"] else (r["date_ct"] or r["ct_status"]["statut"]),
                              r["date_cabex"] or r["cabex_status"]["statut"]])
        sig1, sig2, sig3 = "CHEF DE PARC / ATELIER", "SERVICE LOGISTIQUE", "LA DIRECTION"


    elif doc_type == "ETAT_TENUES":
        _auto_import_v49_seed(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM tenues_securite ORDER BY id DESC").fetchall()]
        tot = sum(flt(r["montant"]) for r in rows)
        title = "ÉTAT DES TENUES DE SÉCURITÉ & ÉQUIPEMENTS EPI — 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"TOTAL REMISES : {len(rows)}", f"TOTAL ENGAGÉ : {fmt_da(tot)} DA")]
        headers = ["MOIS", "NOM & PRÉNOM", "FONCTION", "AFFECTATION / SITE", "DATE ENLÈVEMENT", "TYPE TENUE", "MONTANT (DA)"]
        for r in rows:
            body_rows.append([r["mois"], f"<b>{r['nom_prenom']}</b>", r["fonction"], r["affectation"], r["date_enlevement"], r["type_tenue"], fmt_da(r["montant"])])
        body_rows.append(["", "<b>TOTAL GÉNÉRAL</b>", "", "", "", "", f"<b>{fmt_da(tot)} DA</b>"])
        sig1, sig2, sig3 = "SERVICE HSE / MAGASIN", "RESSOURCES HUMAINES", "LA DIRECTION"

    elif doc_type == "ETAT_COMPTE_RESTAURANT":
        _ensure_v193_caisses_tables(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM compte_restaurant_ops ORDER BY id DESC").fetchall()]
        tot_r = sum(flt(r["montant"]) for r in rows)
        title = "ÉTAT DU COMPTE RESTAURANT — SUIVI DES FRAIS DE RESTAURATION"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"OPÉRATIONS : {len(rows)}", f"TOTAL ENGAGÉ : {fmt_da(tot_r)} DA")]
        headers = ["DATE", "MATRICULE", "EMPLOYÉ / SITE", "DÉSIGNATION", "REPAS", "MONTANT (DA)", "RÉF. / OBSERVATION"]
        for r in rows[:400]:
            body_rows.append([r["date_op"], r["employe_matricule"] or "-", f"<b>{r['employe_nom'] or r['site_affectation']}</b>", r["designation"], r["nb_repas"] or 1, f"<b>{fmt_da(r['montant'])}</b>", f"{r['ref_justif'] or ''} {r['observation'] or ''}".strip()])
        footer_note = f"<b>TOTAL COMPTE RESTAURANT : {fmt_da(tot_r)} DA</b>"
        sig1, sig2, sig3 = "GESTIONNAIRE BASE DE VIE", "SERVICE COMPTABILITÉ", "LA DIRECTION"

    elif doc_type == "ETAT_CAISSE_BASE_VIE":
        _ensure_v193_caisses_tables(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM caisse_base_vie_ops ORDER BY id DESC").fetchall()]
        tot_rec = sum(flt(r["recette"]) for r in rows)
        tot_dep = sum(flt(r["depense"]) for r in rows)
        solde = tot_rec - tot_dep
        title = "ÉTAT DE LA CAISSE BASE DE VIE (VENTES MATIÈRES RÉFORMÉES & DÉVELOPPEMENT)"
        meta_rows = [(f"DATE : {today_str()}", f"RECETTES : {fmt_da(tot_rec)} DA | DÉPENSES : {fmt_da(tot_dep)} DA", f"SOLDE DISPONIBLE : {fmt_da(solde)} DA")]
        headers = ["DATE", "CATÉGORIE", "DÉSIGNATION", "ACHETEUR / FOURNISSEUR", "RECETTE (DA)", "DÉPENSE (DA)", "RÉF. / OBS."]
        for r in rows[:400]:
            body_rows.append([r["date_op"], r["categorie_materiau"], f"<b>{r['designation']}</b>", r["tiers_nom"] or "-", fmt_da(r["recette"]) if flt(r["recette"]) else "-", fmt_da(r["depense"]) if flt(r["depense"]) else "-", f"{r['ref_doc'] or ''} {r['observation'] or ''}".strip()])
        footer_note = f"RECETTES : <b>{fmt_da(tot_rec)} DA</b> &nbsp;|&nbsp; DÉPENSES : <b>{fmt_da(tot_dep)} DA</b> &nbsp;|&nbsp; <b>SOLDE CAISSE BASE DE VIE : {fmt_da(solde)} DA</b>"
        sig1, sig2, sig3 = "RESPONSABLE BASE DE VIE", "SERVICE FINANCE", "LA DIRECTION"

    elif doc_type == "ETAT_REGIE_MAGASINIER":
        _ensure_v193_caisses_tables(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM caisse_magasinier_ops ORDER BY id DESC").fetchall()]
        remis = sum(flt(r["montant"]) for r in rows if up(r["type_op"]) == "FONDS_REMIS")
        just = sum(flt(r["montant"]) for r in rows if up(r["type_op"]) == "DEPENSE_JUSTIF")
        rendu = sum(flt(r["montant"]) for r in rows if up(r["type_op"]) == "ESPECES_RENDUES")
        ecart = remis - just - rendu
        title = "ÉTAT D'AUDIT DE LA RÉGIE MAGASINIER / ÉCONOME"
        meta_rows = [(f"FONDS REMIS : {fmt_da(remis)} DA", f"JUSTIFICATIFS : {fmt_da(just)} DA | RENDU : {fmt_da(rendu)} DA", f"RELIQUAT / ÉCART : {fmt_da(ecart)} DA")]
        headers = ["DATE", "CYCLE", "TYPE OPÉRATION", "DÉSIGNATION", "MONTANT (DA)", "RÉF. JUSTIF.", "STATUT"]
        for r in rows[:400]:
            body_rows.append([r["date_op"], r.get("cycle_id") or "-", r["type_op"], f"<b>{r['designation']}</b>", f"<b>{fmt_da(r['montant'])}</b>", r["ref_justif"] or "-", r["statut"] or "OUVERT"])
        footer_note = f"FONDS REMIS : <b>{fmt_da(remis)} DA</b> &nbsp;|&nbsp; JUSTIFICATIFS : <b>{fmt_da(just)} DA</b> &nbsp;|&nbsp; RENDU : <b>{fmt_da(rendu)} DA</b> &nbsp;|&nbsp; <b>RELIQUAT EN MAIN : {fmt_da(ecart)} DA</b>"
        sig1, sig2, sig3 = "MAGASINIER / ÉCONOME", "AUDITEUR / FINANCE", "LA DIRECTION"

    elif doc_type == "ETAT_CAISSE":
        _auto_import_v49_seed(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM caisse_admin ORDER BY id DESC").fetchall()]
        tot_r = sum(flt(r["recette"]) for r in rows)
        tot_d = sum(flt(r["depense"]) for r in rows)
        solde = tot_r - tot_d
        title = "ÉTAT DE CAISSE ADMINISTRATION — 2026"
        meta_rows = [(f"OPÉRATIONS : {len(rows)}", f"RECETTES : {fmt_da(tot_r)} DA | DÉPENSES : {fmt_da(tot_d)} DA", f"SOLDE CAISSE : {fmt_da(solde)} DA")]
        headers = ["DATE", "DÉSIGNATION", "DÉPENSE (DA)", "RECETTE (DA)", "OBSERVATION"]
        for r in rows[:500]:
            body_rows.append([r["date_op"], f"<b>{r['designation']}</b>", fmt_da(r["depense"]) if flt(r["depense"]) else "-", fmt_da(r["recette"]) if flt(r["recette"]) else "-", r["observation"] or ""])
        body_rows.append(["", "<b>TOTAUX GÉNÉRAUX (TOUTES OPÉRATIONS)</b>", f"<b>{fmt_da(tot_d)}</b>", f"<b>{fmt_da(tot_r)}</b>", f"<b>SOLDE : {fmt_da(solde)} DA</b>"])
        sig1, sig2, sig3 = "CAISSIER / ADMIN", "SERVICE FINANCES", "LA DIRECTION"

    elif doc_type == "ETAT_RELEVES":
        _ensure_v51_releves_equipes(conn)
        _ensure_v55_tp_zones(conn)
        zmap = {up(r["site_tp"]): dict(r) for r in conn.execute("SELECT * FROM tp_zones").fetchall()}
        rows = [dict(r) for r in conn.execute("SELECT * FROM releves_equipes ORDER BY site_tp ASC").fetchall()]
        title = "PLANNING DES ÉQUIPES & RELÈVES GRUTIERS PAR SITE TP — 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"SITES ACTIFS : {len(rows)}", "SYSTÈME 2×2 (4 SEMAINES / 4 SEMAINES)")]
        headers = ["SITE TP", "CLIENT / ZONE", "EN SERVICE (SUR SITE)", "EN CONGÉ (RELÈVE)", "DERNIÈRE RELÈVE", "PROCHAINE RELÈVE", "NOTES"]
        for r in rows:
            z = zmap.get(up(r["site_tp"]))
            ztxt = f"Zone {z['zone']} ({z['delai_jours']*24}h)" if z else "-"
            act = "<br>".join([x for x in [f"{r['actif1']} ({r['actif1_tel']})" if r["actif1"] else "", f"{r['actif2']} ({r['actif2_tel']})" if r["actif2"] else ""] if x])
            cng = "<br>".join([x for x in [f"{r['conge1']} ({r['conge1_tel']})" if r["conge1"] else "", f"{r['conge2']} ({r['conge2_tel']})" if r["conge2"] else ""] if x])
            body_rows.append([f"<b>{r['site_tp']}</b>", f"{r['client_nom']}<br><small>{ztxt}</small>", act or "-", cng or "-", r["last_releve_date"] or "-", f"<b>{r['next_releve_date'] or '-'}</b>", r["notes"] or ""])
        sig1, sig2, sig3 = "COORDINATEUR LOGISTIQUE", "RESSOURCES HUMAINES", "LA DIRECTION"

    elif doc_type == "ETAT_RELEVES_HIST":
        _auto_import_v49_seed(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM releves_grutiers ORDER BY id DESC LIMIT 300").fetchall()]
        title = "HISTORIQUE DES MOUVEMENTS & RELÈVES GRUTIERS — 2026"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"MOUVEMENTS AFFICHÉS : {len(rows)}", "ENTRANTS / SORTANTS")]
        headers = ["PÉRIODE / MOIS", "SITE TP", "JOUR", "DATE RELÈVE", "ENTRANT (SUR SITE)", "SORTANT (CONGÉ)"]
        for r in rows:
            body_rows.append([r["mois"], f"<b>{r['site_tp']}</b>", r["jour"], r["date_releve"], f"<b>{r['entrant']}</b>", r["sortant"]])
        sig1, sig2, sig3 = "COORDINATEUR LOGISTIQUE", "RESSOURCES HUMAINES", "LA DIRECTION"

    elif doc_type == "ETAT_BADGES":
        _ensure_v50_badges_tables(conn)
        rows = [dict(r) for r in conn.execute("SELECT id, name, num, job, blood, expiry, print_count, last_printed_at, print_notes FROM badges_rh ORDER BY print_count DESC, name ASC").fetchall()]
        nb_lost = sum(1 for r in rows if int(r["print_count"] or 0) >= 3)
        title = "REGISTRE DES BADGES EMPLOYÉS & SUIVI DES IMPRESSIONS / PERTES"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"TOTAL BADGES : {len(rows)}", f"ALERTES PERTES (≥3) : {nb_lost}")]
        headers = ["N° BADGE", "NOM & PRÉNOM", "FONCTION", "G.S", "EXPIRATION", "NB IMPR.", "DERNIÈRE IMPR.", "OBSERVATIONS"]
        for r in rows:
            pc = int(r["print_count"] or 0)
            p_lbl = f"<b style='color:#b91c1c'>{pc} (ALERTE)</b>" if pc >= 3 else str(pc)
            last_note = str(r["print_notes"] or "").splitlines()[-1] if r["print_notes"] else ""
            body_rows.append([f"<b>{r['num']}</b>", f"<b>{r['name']}</b>", r["job"], r["blood"] or "-", r["expiry"] or "-", p_lbl, r["last_printed_at"] or "-", last_note[:70]])
        sig1, sig2, sig3 = "RESSOURCES HUMAINES", "SERVICE SÉCURITÉ HSE", "LA DIRECTION"

    elif doc_type == "ETAT_TP_ZONES":
        _ensure_v55_tp_zones(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM tp_zones ORDER BY zone ASC, site_tp ASC").fetchall()]
        title = "ÉTAT DES ZONES MOBILES DES APPAREILS TP — CONTRAT ENTP (ARTICLE 19)"
        meta_rows = [(f"DATE D'ÉDITION : {today_str()}", f"TOTAL TP SUIVIS : {len(rows)}", "ZONES 1 (24H) / 2 (48H) / 3 (72H)")]
        headers = ["SITE / APPAREIL TP", "ZONE CONTRACTUELLE", "DÉLAI DE GRÂCE", "CHAMP / RÉGION ACTUELLE", "DERNIÈRE MAJ"]
        for r in rows:
            body_rows.append([f"<b>{r['site_tp']}</b>", f"<b>ZONE {r['zone']}</b>", f"{int(r['delai_jours'] or 1)*24} HEURES ({r['delai_jours']}j)", r["region_label"] or "-", r["updated_at"] or "-"])
        sig1, sig2, sig3 = "LOGISTIQUE & OPÉRATIONS", "SERVICE COMMERCIAL", "LA DIRECTION"

    else:
        return "<h2>Type de document non reconnu</h2>"

    meta_html = "".join(
        "<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>"
        for row in meta_rows
    )
    th_html = "".join(f"<th>{h}</th>" for h in headers)
    tr_html = "".join(
        "<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>"
        for row in body_rows
    )
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
  @page {{ size: A4 portrait; margin: 12mm; }}
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 18px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 210mm; margin: 0 auto; padding: 14mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 14px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 10px 24px; border-radius: 6px; font-size: 14px; font-weight: 600; cursor: pointer; margin: 0 6px; }}
  .no-print button.close {{ background: #6b7280; }}
  .letterhead {{ display: flex; align-items: center; border-bottom: 3px solid #1B263B; padding-bottom: 10px; margin-bottom: 10px; }}
  .letterhead img {{ width: 88px; height: 88px; object-fit: contain; margin-right: 14px; }}
  .lh-text {{ flex: 1; text-align: center; }}
  .lh-text h1 {{ margin: 0; font-size: 20px; color: #1B263B; letter-spacing: 0.5px; }}
  .lh-text .sub {{ color: #5C2434; font-weight: 700; font-size: 11px; margin-top: 2px; }}
  .lh-text .addr {{ font-size: 10px; color: #374151; margin-top: 3px; line-height: 1.4; }}
  .legal {{ background: #F4F5F7; text-align: center; font-size: 9.5px; font-weight: 700; color: #1B263B; padding: 5px; margin-bottom: 12px; border: 1px solid #d1d5db; }}
  .doc-title {{ background: #1B263B; color: #fff; text-align: center; padding: 9px; font-size: 14px; font-weight: 700; letter-spacing: 0.4px; margin-bottom: 10px; }}
  table.meta {{ width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }}
  table.meta td {{ border: 1px solid #d1d5db; padding: 6px 8px; font-weight: 600; background: #fafafa; }}
  table.data {{ width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }}
  table.data th {{ background: #1B263B; color: #fff; padding: 7px 6px; border: 1px solid #1B263B; text-align: center; }}
  table.data td {{ border: 1px solid #d1d5db; padding: 6px; }}
  table.data tr:nth-child(even) td {{ background: #f9fafb; }}
  .footer-note {{ background: #fbf6e6; border: 1px solid #d97706; padding: 9px 12px; font-size: 11.5px; margin-bottom: 22px; }}
  .sigs {{ display: flex; justify-content: space-between; gap: 12px; margin-top: 26px; }}
  .sig-box {{ flex: 1; border: 1px solid #9ca3af; min-height: 75px; text-align: center; }}
  .sig-box .st {{ background: #f4f5f7; font-weight: 700; font-size: 10.5px; padding: 5px; border-bottom: 1px solid #d1d5db; color: #1B263B; }}
  @media print {{
    body {{ background: #fff; padding: 0; }}
    .sheet {{ box-shadow: none; padding: 0; max-width: 100%; }}
    .no-print {{ display: none; }}
  }}
</style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">🖨️ IMPRIMER / ENREGISTRER EN PDF</button>
    <button class="close" onclick="window.close()">FERMER</button>
  </div>
  <div class="sheet">
    <div class="letterhead" style="flex-direction:{'row-reverse' if _gov['logo'].get('position')=='right' else 'row'}">
      <img src="{esc(_gov['logo'].get('url') or '/static/logo.png')}" alt="Logo" style="width:{int(_gov['logo'].get('width_px') or 68)}px;height:{int(_gov['logo'].get('width_px') or 68)}px;object-fit:contain">
      <div class="lh-text">
        <h1>{esc(_gov['company'].get('nom') or 'SARL EL HOUDA TRANS')}</h1>
        <div class="sub">{esc(_gov['company'].get('activite') or '')}</div>
        <div class="addr">
          {esc(_gov['company'].get('siege_1') or '')}<br>
          {esc(_gov['company'].get('siege_2') or '')}
        </div>
      </div>
    </div>
    <div class="legal">RC N° : {esc(_gov['company'].get('rc') or '')} &nbsp;|&nbsp; NIF : {esc(_gov['company'].get('nif') or '')} &nbsp;|&nbsp; AI : {esc(_gov['company'].get('ai') or '')}{(' &nbsp;|&nbsp; NIS : ' + esc(_gov['company'].get('nis'))) if _gov['company'].get('nis') else ''} &nbsp;|&nbsp; CB : {esc(_gov['company'].get('rib') or '')}</div>
    <div class="doc-title">{title}</div>
    <table class="meta">{meta_html}</table>
    <table class="data"><thead><tr>{th_html}</tr></thead><tbody>{tr_html}</tbody></table>
    {f'<div class="footer-note">{footer_note}</div>' if footer_note else ''}
    <div class="sigs" style="border:none;background:none;box-shadow:none">
      <div class="sig-box" style="border:none;background:none;box-shadow:none"><div class="st">{sig1}</div></div>
      <div class="sig-box" style="border:none;background:none;box-shadow:none"><div class="st">{sig2}</div></div>
      {f'<div class="sig-box" style="border:none;background:none;box-shadow:none"><div class="st">{sig3}</div></div>' if sig3 else ''}
    </div>

  </div>
</body>
</html>"""



# === V39 ENGINE: PURE-PYTHON STYLED XLSX GENERATOR & PCPAIE POINTAGE HELPERS ===
from xml.sax.saxutils import escape as _xml_escape
import zipfile as _zipfile

_MOIS_FR = {
    "01": "JANVIER", "02": "FÉVRIER", "03": "MARS", "04": "AVRIL",
    "05": "MAI", "06": "JUIN", "07": "JUILLET", "08": "AOÛT",
    "09": "SEPTEMBRE", "10": "OCTOBRE", "11": "NOVEMBRE", "12": "DÉCEMBRE"
}

def _mois_label(mois_code):
    parts = str(mois_code or "").split("-")
    if len(parts) == 2 and parts[1] in _MOIS_FR:
        return f"{_MOIS_FR[parts[1]]} {parts[0]}"
    return str(mois_code or "")



def _parse_date_iso_py(s):
    s = str(s or "").strip()
    m = re.match(r'^(\d{2})/(\d{2})/(\d{4})', s)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    return ""

def _compute_sorties_analytics(conn, date_from="2026-11-28", date_to="", group="month"):
    # Map designation -> pu_da from stock_pieces as fallback when sortie pu_da == 0
    sp_prices = {}
    for r in conn.execute("SELECT UPPER(TRIM(designation)) AS d, COALESCE(pu_da, 0) AS p FROM stock_pieces WHERE COALESCE(pu_da,0) > 0"):
        sp_prices[r["d"]] = float(r["p"])

    rows = conn.execute("""
        SELECT num_bs, date_bs, type_mvt, designation, quantite, pu_da,
               frais_mo, frais_transport, frais_autres, site, immatriculation
        FROM sorties_atelier
        WHERE UPPER(COALESCE(type_mvt, 'SORTIE')) != 'RETOUR'
    """).fetchall()

    total_val = 0.0
    bs_set = set()
    nb_lignes = 0
    buckets = {}
    site_totals = {}
    engin_totals = {}

    for r in rows:
        d_iso = _parse_date_iso_py(r["date_bs"])
        if date_from and (not d_iso or d_iso < date_from):
            continue
        if date_to and (not d_iso or d_iso > date_to):
            continue

        q = float(r["quantite"] or 0)
        pu = float(r["pu_da"] or 0)
        if pu <= 0:
            pu = sp_prices.get(up(r["designation"]), 0.0)
        val = round(q * pu + float(r["frais_mo"] or 0) + float(r["frais_transport"] or 0) + float(r["frais_autres"] or 0), 2)

        total_val += val
        nb_lignes += 1
        if r["num_bs"]:
            bs_set.add(r["num_bs"])

        # Period bucket key
        if d_iso and len(d_iso) >= 10:
            if group == "year":
                bkey = d_iso[:4]
            elif group == "week":
                try:
                    dt_obj = datetime.datetime.strptime(d_iso[:10], "%Y-%m-%d")
                    iso_y, iso_w, _ = dt_obj.isocalendar()
                    bkey = f"{iso_y}-S{iso_w:02d}"
                except Exception:
                    bkey = d_iso[:7]
            else:
                bkey = d_iso[:7]
        else:
            bkey = "SANS DATE"

        if bkey not in buckets:
            buckets[bkey] = {"label": bkey, "val": 0.0, "bs": set(), "nb_lignes": 0}
        buckets[bkey]["val"] = round(buckets[bkey]["val"] + val, 2)
        buckets[bkey]["nb_lignes"] += 1
        if r["num_bs"]:
            buckets[bkey]["bs"].add(r["num_bs"])

        st = up(r["site"]) or "NON SPÉCIFIÉ"
        site_totals[st] = round(site_totals.get(st, 0.0) + val, 2)

        eng = up(r["immatriculation"]) or "DIVERS / ATELIER"
        engin_totals[eng] = round(engin_totals.get(eng, 0.0) + val, 2)

    series = [
        {"label": k, "val": v["val"], "nb_bs": len(v["bs"]), "nb_lignes": v["nb_lignes"]}
        for k, v in sorted(buckets.items(), key=lambda x: x[0])
    ]

    def _top_breakdown(dmap, tot):
        items = sorted(dmap.items(), key=lambda x: x[1], reverse=True)
        out = []
        other = 0.0
        for idx, (k, v) in enumerate(items):
            if v <= 0:
                continue
            if idx < 7:
                out.append({"label": k, "val": round(v, 2), "pct": round((v / tot * 100.0), 1) if tot > 0 else 0.0})
            else:
                other += v
        if other > 0:
            out.append({"label": "AUTRES", "val": round(other, 2), "pct": round((other / tot * 100.0), 1) if tot > 0 else 0.0})
        return out

    return {
        "date_from": date_from,
        "date_to": date_to,
        "group": group,
        "total_val": round(total_val, 2),
        "nb_bs": len(bs_set),
        "nb_lignes": nb_lignes,
        "series": series,
        "by_site": _top_breakdown(site_totals, total_val),
        "by_engin": _top_breakdown(engin_totals, total_val),
    }




# === V49 ENGINE: RH/ADMIN TABLES (TENUES, CAISSE, RELEVES) + SAFE SEED (NEVER TOUCHES STOCK/BONS/FACTURES) ===

# === V50 ENGINE: BADGES RH IN SQLITE (WITH PRINT COUNTER & LOSS TRACKING) ===

# === V51 ENGINE: SMART RELEVES GRUTIERS (2x2 SWAP, INDIVIDUAL REPLACEMENT, WHATSAPP DISPATCH) ===
def _add_days_ddmmyyyy(dt_str, days=28):
    try:
        d = datetime.datetime.strptime(str(dt_str or "").strip()[:10], "%d/%m/%Y")
        return (d + datetime.timedelta(days=days)).strftime("%d/%m/%Y")
    except Exception:
        return (datetime.datetime.now() + datetime.timedelta(days=days)).strftime("%d/%m/%Y")

def _fr_day_name(dt_str):
    days = ["LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"]
    try:
        d = datetime.datetime.strptime(str(dt_str or "").strip()[:10], "%d/%m/%Y")
        return days[d.weekday()]
    except Exception:
        return days[datetime.datetime.now().weekday()]

def _fr_month_label(dt_str):
    months = ["", "JANVIER", "FEVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOUT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DECEMBRE"]
    try:
        d = datetime.datetime.strptime(str(dt_str or "").strip()[:10], "%d/%m/%Y")
        return f"{months[d.month]} {d.year}"
    except Exception:
        n = datetime.datetime.now()
        return f"{months[n.month]} {n.year}"

def _build_phone_lookup(conn):
    lookup = {}
    try:
        for r in conn.execute("SELECT nom, prenom, telephone FROM personnel_rh"):
            tel = str(r["telephone"] or "").strip()
            if tel:
                k1 = up(f"{r['nom']} {r['prenom']}")
                k2 = up(f"{r['prenom']} {r['nom']}")
                if k1: lookup[k1] = tel
                if k2: lookup[k2] = tel
    except Exception:
        pass
    seed_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "v49_rh_admin_seed.json")
    if os.path.exists(seed_file):
        try:
            with open(seed_file, "r", encoding="utf-8") as f:
                sd = json.load(f)
            for p in sd.get("phones") or []:
                nm = up(p.get("nom_complet"))
                tel = str(p.get("telephone") or "").strip()
                if nm and tel and nm not in lookup:
                    lookup[nm] = tel
        except Exception:
            pass
    return lookup

def _find_phone(name, lookup):
    u = up(name)
    if not u: return ""
    if u in lookup: return lookup[u]
    for k, v in lookup.items():
        if len(u) >= 5 and (u in k or k in u):
            return v
    return ""


# === V55 ENGINE: MOBILE TP RIGS ZONES (DYNAMIC RELOCATION FOR ENTP ART. 19) ===

# === V57 ENGINE: SAFE FINANCE RECONCILIATION (ENTP + DEDUP 2026 + TRAIFI MOHAMED — NEVER TOUCHES STOCK/BR/BC/BS) ===

# === V58 ENGINE: FLOTTE AUTO-CODE (MAX+1), DYNAMIC SITES PERSISTENCE, CONTRACT LINKAGE ===

# === V60 ENGINE: CONTRATS MULTI-MATERIELS, FULL CRUD (SAVE/EDIT/DELETE) & QUICK-ADD DROPDOWNS ===

# === V62 ENGINE: AUTO-SYNC FLOTTE SOUS-TRAITANTS -> SOUS_TRAITANTS TABLE ===
def _next_st_code(conn):
    mx = 0
    try:
        for r in conn.execute("SELECT code FROM sous_traitants").fetchall():
            m = re.search(r'(\d+)', str(r["code"] or ""))
            if m:
                v = int(m.group(1))
                if v > mx: mx = v
    except Exception:
        pass
    return f"ST-{mx + 1:03d}"

def _ensure_st_account(conn, nom, source="FLOTTE"):
    target = up(nom)
    if not target or target in ("SOUS-TRAITANT", "EL HOUDA TRANS", "EL HOUDA", "PROPRE", "-"):
        return None
    ex = conn.execute("SELECT id, code, nom FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (target,)).fetchone()
    if ex:
        return dict(ex)
    code = _next_st_code(conn)
    cur = conn.execute(
        "INSERT INTO sous_traitants (code, nom, total_prestations, total_reglements, observation) VALUES (?,?,0,0,?)",
        (code, target, f"CRÉÉ AUTO ({source}) {today_str()}")
    )
    return {"id": cur.lastrowid, "code": code, "nom": target}


# === V63 ENGINE: SOUS-TRAITANTS RENTAL WITHOUT CONTRACT + DEDUCTIONS + PERIOD STATEMENT ===

# === V65 ENGINE: UNIFIED PAYMENTS (ST & FOURNISSEURS: SINGLE/INSTALLMENTS, CHEQUE/CASH, WITH/WITHOUT TVA) + CONTRACT BILLING RULES ===

# === V72 ENGINE: DYNAMIC RBAC USERS, PURGE LEGACY ACCOUNTS, CUSTOM MODULE PERMISSIONS & PASSWORD MANAGEMENT ===
ALL_MODULE_IDS_V72 = [
    "dashboard", "impressions",
    "stock", "archive_stock", "inventaire", "flotte",
    "bc", "br", "feu_vert", "bs", "om",
    "fournisseurs", "etat_fournisseur", "sous_traitants", "clients", "factures", "penalites_entp", "contrats", "pointage", "rapports_periodiques",
    "rh", "transfert_rh", "paie", "badges_rh", "tenues_rh", "releves_rh", "caisse_admin",
    "audit", "sauvegardes", "utilisateurs"
]


# === V73 ENGINE: REAL RH PAYROLL-ELIGIBLE EMPLOYEES ONLY + DEDUPLICATION ===

# === V74 ENGINE: COFFRE / CAISSE PROFILES (RIB/CCP) + LOANS/RETURNS + MAGASINIER IMPREST / JUSTIFICATIFS ===

# === V78 ENGINE: LINK ALL NON-COMPANY FLOTTE EQUIPMENT TO THEIR OWNING SOUS-TRAITANT ===
def _is_company_flotte_row(row):
    prop = up(row.get("propriete") if isinstance(row, dict) else row["propriete"])
    pnom = up(row.get("proprietaire_nom") if isinstance(row, dict) else row["proprietaire_nom"])
    if "PROPRE" in prop or "INFRA" in prop:
        return True
    if pnom in ("", "EL HOUDA", "EL HOUDA TRANS", "SARL EL HOUDA TRANS", "PROPRE", "SOUS-TRAITANT", "SOUS TRAITANT", "-"):
        return False if prop == "SOUS-TRAITANT" and pnom not in ("", "EL HOUDA", "EL HOUDA TRANS", "SARL EL HOUDA TRANS", "SOUS-TRAITANT", "SOUS TRAITANT", "-") else ("EL HOUDA" in pnom)
    return False

def _get_st_flotte_links(conn):
    fl_rows = [dict(r) for r in conn.execute("SELECT * FROM flotte ORDER BY id ASC").fetchall()]
    st_rows = [dict(r) for r in conn.execute("SELECT * FROM sous_traitants ORDER BY nom ASC").fetchall()]
    by_st = {}
    for f in fl_rows:
        prop = up(f.get("propriete"))
        pnom = up(f.get("proprietaire_nom"))
        if "INFRA" in prop:
            continue
        is_own_company = ("PROPRE" in prop and (not pnom or "EL HOUDA" in pnom)) or (pnom in ("EL HOUDA", "EL HOUDA TRANS", "SARL EL HOUDA TRANS"))
        if is_own_company:
            continue
        owner_key = pnom if pnom and pnom not in ("SOUS-TRAITANT", "SOUS TRAITANT", "-") else "SOUS-TRAITANT NON NOMMÉ"
        cap = f" ({f['capacite']})" if str(f.get("capacite") or "").strip() else ""
        item = {
            "id": f.get("id"),
            "code": f.get("code") or "",
            "immatriculation": f.get("immatriculation") or "",
            "marque": f.get("marque") or "",
            "capacite": f.get("capacite") or "",
            "nom_complet": f"{f.get('marque') or ''}{cap}".strip(),
            "site_actuel": f.get("site_actuel") or "",
            "statut": f.get("statut") or "",
            "proprietaire_nom": owner_key
        }
        # Match against sous_traitants names
        matched_st = owner_key
        for s in st_rows:
            sn = up(s.get("nom"))
            if not sn:
                continue
            if sn == owner_key or (len(owner_key) >= 3 and (owner_key in sn or sn in owner_key)):
                matched_st = sn
                break
        by_st.setdefault(matched_st, []).append(item)
    return by_st


# === V80 ENGINE: SUPPLIER NON-PAID INVOICES / RELEVÉS ACCUMULATION & BATCH SETTLEMENT ===

# === V95 ENGINE: FULL SUPPLIER DATA SYNC FROM ETAT_FOURNISSEURS_2026_PROPRE-v2.xlsx ===
def _apply_v95_fournisseurs_sync(conn):
    try:
        done = conn.execute("SELECT valeur FROM parametres WHERE type_param='V95_FRN_PROPRE_V2_DONE' LIMIT 1").fetchone()
        if done:
            return
        sp = os.path.join(os.path.dirname(os.path.abspath(__file__)), "v95_fournisseurs_propre_v2.json")
        if not os.path.exists(sp):
            return
        with open(sp, "r", encoding="utf-8") as fp:
            payload = json.load(fp)
        sup_map = payload.get("suppliers") or {}
        ops_list = payload.get("operations") or []

        for snm, sinfo in sup_map.items():
            u_nm = up(snm)
            if not u_nm:
                continue
            ex = conn.execute("SELECT id FROM fournisseurs WHERE UPPER(TRIM(nom))=? LIMIT 1", (u_nm,)).fetchone()
            t_ttc = flt(sinfo.get("total_ttc"))
            t_reg = flt(sinfo.get("total_reglement"))
            if not ex:
                pref = re.sub(r'[^A-Z0-9]+', '', u_nm)[:4] or "FRN"
                conn.execute(
                    "INSERT INTO fournisseurs (nom, code_prefixe, total_achats_init, total_paye_init, observation) VALUES (?,?,?,?,?)",
                    (u_nm, pref, t_ttc, t_reg, "IMPORT ETAT FOURNISSEURS 2026 PROPRE V2")
                )

        existing_keys = set()
        for r in conn.execute("SELECT fournisseur, date_op, num_fact, montant_ttc, reglement FROM fournisseur_operations").fetchall():
            k = (up(r["fournisseur"]), str(r["date_op"] or "").strip(), up(r["num_fact"]), round(flt(r["montant_ttc"]), 2), round(flt(r["reglement"]), 2))
            existing_keys.add(k)

        for op in ops_list:
            u_fn = up(op.get("fournisseur"))
            d_op = str(op.get("date_op") or "").strip()
            nf = up(op.get("num_fact"))
            m_ht = round(flt(op.get("montant_ht")), 2)
            m_tva = round(flt(op.get("tva")), 2)
            m_ttc = round(flt(op.get("montant_ttc")), 2)
            m_reg = round(flt(op.get("reglement")), 2)
            d_rg = str(op.get("date_reglement") or "").strip()
            obs = str(op.get("observation") or "").strip()
            k = (u_fn, d_op, nf, m_ttc, m_reg)
            if k not in existing_keys:
                existing_keys.add(k)
                conn.execute(
                    "INSERT INTO fournisseur_operations (fournisseur, date_op, num_fact, montant_ht, tva, montant_ttc, reglement, date_reglement, observation) VALUES (?,?,?,?,?,?,?,?,?)",
                    (u_fn, d_op, nf, m_ht, m_tva, m_ttc, m_reg, d_rg, obs)
                )

        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('V95_FRN_PROPRE_V2_DONE', ?)", (today_str(),))
        conn.commit()
    except Exception:
        pass

def _ensure_v80_factures_fourn_table(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS factures_fournisseurs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fournisseur TEXT NOT NULL,
        num_facture TEXT NOT NULL,
        date_facture TEXT DEFAULT '',
        categorie TEXT DEFAULT 'GASOIL',
        montant_ht REAL DEFAULT 0,
        tva_taux REAL DEFAULT 0,
        montant_tva REAL DEFAULT 0,
        montant_ttc REAL DEFAULT 0,
        statut_reglement TEXT DEFAULT 'NON PAYÉE',
        ref_paiement TEXT DEFAULT '',
        date_paiement TEXT DEFAULT '',
        observation TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")

def _ensure_v159_caisse_tables(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS avances_employes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        emp_id INTEGER DEFAULT 0,
        matricule TEXT DEFAULT '',
        nom_complet TEXT NOT NULL,
        type_avantage TEXT DEFAULT 'AVANCE',
        date_op TEXT NOT NULL,
        montant_total REAL DEFAULT 0,
        montant_deduit REAL DEFAULT 0,
        statut TEXT DEFAULT 'EN COURS',
        observation TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS caisse_magasinier_ops (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type_op TEXT NOT NULL,
        date_op TEXT NOT NULL,
        periode_label TEXT DEFAULT '',
        designation TEXT NOT NULL,
        montant REAL DEFAULT 0,
        ref_justif TEXT DEFAULT '',
        beneficiaire_engin TEXT DEFAULT '',
        observation TEXT DEFAULT '',
        statut TEXT DEFAULT 'OUVERT',
        created_at TEXT DEFAULT ''
    )""")

def _ensure_v74_coffre_tables(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS coffre_personnes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom_complet TEXT NOT NULL,
        fonction TEXT DEFAULT '',
        telephone TEXT DEFAULT '',
        rib_ccp TEXT DEFAULT '',
        type_compte TEXT DEFAULT 'PERSONNE',
        solde_en_cours REAL DEFAULT 0,
        observation TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS coffre_mouvements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        personne_id INTEGER NOT NULL,
        nom_complet TEXT NOT NULL,
        type_mvt TEXT NOT NULL,
        date_op TEXT NOT NULL,
        montant REAL DEFAULT 0,
        mode_op TEXT DEFAULT 'ESPÈCES',
        ref_op TEXT DEFAULT '',
        motif TEXT DEFAULT '',
        justificatif_ref TEXT DEFAULT '',
        observation TEXT DEFAULT '',
        utilisateur TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")

def _get_payroll_rh_employees(conn):
    """Return deduplicated active RH employees eligible for payroll (salaire_base > 0 or on paie_mensuelle)."""
    paid_names = set()
    try:
        for r in conn.execute("SELECT nom, prenom FROM paie_mensuelle WHERE COALESCE(sal_mensuel, 0) > 0 OR COALESCE(net_a_payer, 0) > 0").fetchall():
            k = re.sub(r'[^A-Z0-9]+', ' ', up(f"{r['nom'] or ''} {r['prenom'] or ''}")).strip()
            if k:
                paid_names.add(k)
    except Exception:
        pass

    emps = [dict(r) for r in conn.execute("SELECT * FROM personnel_rh ORDER BY nom ASC, prenom ASC").fetchall()]
    seen = set()
    out = []
    for e in emps:
        st = up(e.get("statut") or "ACTIF")
        if st in ("SORTI", "DÉMISSION", "DEMISSION", "LICENCIÉ", "LICENCIE", "RADIÉ", "RADIE", "INACTIF", "SUSPENDU"):
            continue
        full_nm = f"{up(e.get('nom'))} {up(e.get('prenom'))}".strip()
        if not full_nm:
            continue
        sb = flt(e.get("salaire_base") or 0)
        cnas = up(e.get("num_cnas") or "")
        clean_k = re.sub(r'[^A-Z0-9]+', ' ', full_nm).strip()
        if sb <= 0 and clean_k not in paid_names and not cnas:
            continue
        if clean_k in seen:
            continue
        seen.add(clean_k)
        e["nom_complet"] = full_nm
        e["salaire_base"] = sb
        out.append(e)
    return out

def _ensure_v72_users_schema(conn):
    for stmt in [
        "ALTER TABLE utilisateurs ADD COLUMN metier TEXT DEFAULT ''",
        "ALTER TABLE utilisateurs ADD COLUMN modules_json TEXT DEFAULT ''",
        "ALTER TABLE utilisateurs ADD COLUMN employe_id INTEGER DEFAULT 0",
        "ALTER TABLE utilisateurs ADD COLUMN created_at TEXT DEFAULT ''"
    ]:
        try:
            conn.execute(stmt)
        except Exception:
            pass

    # One-time purge of legacy default accounts (GERANT1, GERANT2, MAGASIN, FINANCE, RH) while preserving DIRECTEUR
    try:
        done = conn.execute("SELECT valeur FROM parametres WHERE type_param='V72_LEGACY_USERS_PURGED' LIMIT 1").fetchone()
        if not done:
            conn.execute("DELETE FROM utilisateurs WHERE UPPER(TRIM(utilisateur)) IN ('GERANT1','GERANT2','MAGASIN','FINANCE','RH')")
            dir_row = conn.execute("SELECT id FROM utilisateurs WHERE UPPER(TRIM(utilisateur))='DIRECTEUR' LIMIT 1").fetchone()
            if not dir_row:
                conn.execute(
                    "INSERT INTO utilisateurs (utilisateur, mot_de_passe, role, statut, perimetre, metier, modules_json) VALUES ('DIRECTEUR', 'admin2026', 'DIRECTEUR', 'ACTIF', 'TOUT', 'DIRECTEUR GÉNÉRAL', ?)",
                    (json.dumps(ALL_MODULE_IDS_V72),)
                )
            else:
                conn.execute(
                    "UPDATE utilisateurs SET role='DIRECTEUR', statut='ACTIF', metier='DIRECTEUR GÉNÉRAL', modules_json=? WHERE id=?",
                    (json.dumps(ALL_MODULE_IDS_V72), dir_row["id"])
                )
            conn.execute("DELETE FROM parametres WHERE type_param='V72_LEGACY_USERS_PURGED'")
            conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('V72_LEGACY_USERS_PURGED', ?)", (today_str(),))
            conn.commit()
    except Exception:
        pass

def _resolve_user_modules_v72(conn, row):
    rl = up(row["role"])
    if rl == "DIRECTEUR":
        return list(ALL_MODULE_IDS_V72)
    try:
        raw_mj = row["modules_json"] if "modules_json" in row.keys() else ""
        if raw_mj:
            arr = json.loads(raw_mj)
            if isinstance(arr, list) and len(arr) > 0:
                valid = [str(m).strip() for m in arr if str(m).strip() in ALL_MODULE_IDS_V72]
                if valid:
                    return valid
    except Exception:
        pass
    return list(ROLE_MODULES.get(rl, ["dashboard"]))

def _ensure_v65_cols(conn):
    for stmt in [
        "ALTER TABLE contrats_clients ADD COLUMN billing_rules_json TEXT DEFAULT ''",
        "ALTER TABLE paiements_fournisseurs ADD COLUMN montant_ht REAL DEFAULT 0",
        "ALTER TABLE paiements_fournisseurs ADD COLUMN tva_taux REAL DEFAULT 0",
        "ALTER TABLE paiements_fournisseurs ADD COLUMN montant_tva REAL DEFAULT 0",
        "ALTER TABLE paiements_fournisseurs ADD COLUMN type_reglement TEXT DEFAULT 'UNIQUE'",
        "ALTER TABLE paiements_fournisseurs ADD COLUMN echeancier_json TEXT DEFAULT '[]'",
        "ALTER TABLE soustraitant_operations ADD COLUMN montant_base_reg REAL DEFAULT 0",
        "ALTER TABLE soustraitant_operations ADD COLUMN tva_taux REAL DEFAULT 0",
        "ALTER TABLE soustraitant_operations ADD COLUMN montant_tva_reg REAL DEFAULT 0",
        "ALTER TABLE soustraitant_operations ADD COLUMN mode_paiement TEXT DEFAULT ''",
        "ALTER TABLE soustraitant_operations ADD COLUMN ref_paiement TEXT DEFAULT ''"
    ]:
        try:
            conn.execute(stmt)
        except Exception:
            pass

def _ensure_v63_st_tables(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS soustraitant_locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sous_traitant_id INTEGER,
        sous_traitant TEXT,
        immatriculation TEXT,
        engin_label TEXT,
        type_location TEXT DEFAULT 'SANS_CONTRAT',
        date_debut TEXT,
        date_fin TEXT,
        mode_tarif TEXT DEFAULT 'JOUR',
        quantite REAL DEFAULT 1,
        jours_supp_mois REAL DEFAULT 0,
        tarif_unitaire REAL DEFAULT 0,
        hs_actif INTEGER DEFAULT 0,
        hs_mode TEXT DEFAULT 'FIXE',
        hs_qty REAL DEFAULT 0,
        hs_val REAL DEFAULT 0,
        montant_base REAL DEFAULT 0,
        montant_hs REAL DEFAULT 0,
        brut_prestation REAL DEFAULT 0,
        maint_charge TEXT DEFAULT 'PROPRIETAIRE',
        maint_montant REAL DEFAULT 0,
        trans_charge TEXT DEFAULT 'PROPRIETAIRE',
        trans_montant REAL DEFAULT 0,
        chauffeur_mode TEXT DEFAULT 'SON_CHAUFFEUR_LUI_PAIE',
        chauffeur_nom TEXT DEFAULT '',
        chauffeur_calc_mode TEXT DEFAULT 'FORFAIT',
        chauffeur_jours REAL DEFAULT 0,
        chauffeur_tarif_jour REAL DEFAULT 0,
        chauffeur_montant REAL DEFAULT 0,
        total_deductions REAL DEFAULT 0,
        net_a_payer REAL DEFAULT 0,
        observation TEXT DEFAULT '',
        created_at TEXT DEFAULT ''
    )""")
    for col_def in [
        "ALTER TABLE soustraitant_operations ADD COLUMN type_op TEXT DEFAULT 'STANDARD'",
        "ALTER TABLE soustraitant_operations ADD COLUMN loc_id INTEGER DEFAULT 0",
        "ALTER TABLE soustraitant_operations ADD COLUMN details_json TEXT DEFAULT ''"
    ]:
        try:
            conn.execute(col_def)
        except Exception:
            pass

def _op_best_date(op):
    for k in ("du", "date_reglement", "au"):
        v = str(op.get(k) or "").strip()
        d = parse_date_fr(v)
        if d:
            return d
    m_str = str(op.get("mois") or "").strip()
    m = re.match(r'^(\d{1,2})/(\d{4})$', m_str)
    if m:
        try:
            return datetime.date(int(m.group(2)), int(m.group(1)), 1)
        except Exception:
            pass
    return None

def _compute_st_statement(conn, st_id=None, st_nom="", mode="ALL", du_s="", au_s=""):
    _ensure_v63_st_tables(conn)
    st_r = None
    if st_id:
        st_r = conn.execute("SELECT * FROM sous_traitants WHERE id=?", (int(st_id),)).fetchone()
    if not st_r and st_nom:
        st_r = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (up(st_nom),)).fetchone()
    if not st_r:
        return None
    st_d = dict(st_r)
    nm = up(st_d["nom"])
    raw_ops = [dict(r) for r in conn.execute("SELECT * FROM soustraitant_operations WHERE UPPER(TRIM(sous_traitant))=? ORDER BY id ASC", (nm,)).fetchall()]

    # Check if aggregate totals exceed detailed ops (e.g. historical opening balance before ops tracking)
    ops_tot_p = sum(flt(o.get("montant_ht")) for o in raw_ops)
    ops_tot_r = sum(flt(o.get("reglement")) for o in raw_ops)
    db_tot_p = flt(st_d.get("total_prestations"))
    db_tot_r = flt(st_d.get("total_reglements"))
    base_untracked_solde = round((db_tot_p - db_tot_r) - (ops_tot_p - ops_tot_r), 2)
    if abs(base_untracked_solde) < 1.0:
        base_untracked_solde = 0.0

    d_du = parse_date_fr(du_s) if (mode in ("FROM", "RANGE") and du_s) else None
    d_au = parse_date_fr(au_s) if (mode == "RANGE" and au_s) else None

    solde_anterieur = base_untracked_solde
    filtered_ops = []
    period_p = 0.0
    period_r = 0.0
    running = solde_anterieur

    for o in raw_ops:
        dt = _op_best_date(o)
        mht = flt(o.get("montant_ht"))
        reg = flt(o.get("reglement"))
        if d_du and dt and dt < d_du:
            solde_anterieur += (mht - reg)
            running = solde_anterieur
            continue
        if d_au and dt and dt > d_au:
            continue
        period_p += mht
        period_r += reg
        running += (mht - reg)
        o_copy = dict(o)
        o_copy["solde_cumule"] = round(running, 2)
        filtered_ops.append(o_copy)

    last_reg = None
    last_maint = None
    tot_maint_period = 0.0
    for o in filtered_ops:
        reg_v = flt(o.get("reglement"))
        obs_u = up(o.get("observation"))
        top_u = up(o.get("type_op") or "")
        is_maint = ("MAINTENANCE" in obs_u) or ("RÉPARATION" in obs_u) or ("REPARATION" in obs_u) or ("IMPUTATION MAINTENANCE" in obs_u)
        if is_maint and reg_v > 0:
            tot_maint_period = round(tot_maint_period + reg_v, 2)
            last_maint = {
                "date": o.get("date_reglement") or o.get("du") or o.get("mois") or "-",
                "montant": round(reg_v, 2),
                "immatriculation": o.get("immatriculation") or "-",
                "observation": o.get("observation") or ""
            }
        if reg_v > 0:
            last_reg = {
                "date": o.get("date_reglement") or o.get("du") or o.get("mois") or "-",
                "montant": round(reg_v, 2),
                "mode": o.get("mode_paiement") or "",
                "ref": o.get("ref_paiement") or "",
                "observation": o.get("observation") or ""
            }

    return {
        "sous_traitant": st_d,
        "mode": mode,
        "du": du_s,
        "au": au_s,
        "solde_anterieur": round(solde_anterieur, 2),
        "period_prestations": round(period_p, 2),
        "period_reglements": round(period_r, 2),
        "period_maintenance": tot_maint_period,
        "period_net": round(period_p - period_r, 2),
        "solde_final": round(running, 2),
        "last_reglement": last_reg,
        "last_maintenance": last_maint,
        "global_prestations": round(db_tot_p, 2),
        "global_reglements": round(db_tot_r, 2),
        "global_solde": round(db_tot_p - db_tot_r, 2),
        "operations": filtered_ops
    }

def _sync_v62_flotte_sous_traitants(conn):
    try:
        done = conn.execute("SELECT valeur FROM parametres WHERE type_param='V62_ST_FLOTTE_SYNC_DONE' LIMIT 1").fetchone()
        if done:
            return 0
    except Exception:
        pass
    added = 0
    try:
        rows = conn.execute("SELECT DISTINCT proprietaire_nom FROM flotte WHERE UPPER(TRIM(propriete))='SOUS-TRAITANT'").fetchall()
        for r in rows:
            pnom = up(r["proprietaire_nom"])
            if pnom and pnom not in ("SOUS-TRAITANT", "EL HOUDA TRANS", "EL HOUDA", "-"):
                ex = conn.execute("SELECT 1 FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (pnom,)).fetchone()
                if not ex:
                    _ensure_st_account(conn, pnom, source="FLOTTE")
                    added += 1
        conn.execute("DELETE FROM parametres WHERE type_param='V62_ST_FLOTTE_SYNC_DONE'")
        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('V62_ST_FLOTTE_SYNC_DONE', ?)", (today_str(),))
        conn.commit()
    except Exception:
        pass
    return added


def _ensure_v189_chat_schema(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender TEXT NOT NULL,
            sender_role TEXT DEFAULT '',
            recipient TEXT NOT NULL DEFAULT 'TOUS',
            channel TEXT NOT NULL DEFAULT 'GENERAL',
            message TEXT NOT NULL,
            ref_type TEXT DEFAULT '',
            ref_code TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            read_by_json TEXT DEFAULT '[]'
        )
    """)
    try:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_chat_messages_id ON chat_messages(id)")
    except Exception:
        pass

def _sanitize_chat_text(v, max_len=1500):
    s = str(v or "").replace("\x00", "").strip()
    if len(s) > max_len:
        s = s[:max_len]
    return s




def _compute_st_period_consumption(conn, st_nom, du_s="", au_s=""):
    target = up(st_nom)
    d_du = parse_date_fr(du_s) if du_s else None
    d_au = parse_date_fr(au_s) if au_s else None
    pu_map = get_piece_pu_map(conn)
    fl_lk = get_flotte_lookup(conn)
    lignes = []
    tot_val = 0.0
    tot_qte = 0.0
    for r in conn.execute("SELECT * FROM sorties_atelier ORDER BY id DESC"):
        imm = up(r["immatriculation"])
        fi = fl_lk.get(norm_imm(imm))
        owner_u = up((fi or {}).get("owner_label") or "")
        st_resolved = resolve_sous_traitant(conn, owner_u) if owner_u else None
        st_match = (owner_u == target) or (target and target in owner_u) or (st_resolved and up(st_resolved["nom"]) == target)
        if not st_match:
            continue
        dt = parse_date_fr(r["date_bs"])
        if d_du and dt and dt < d_du:
            continue
        if d_au and dt and dt > d_au:
            continue
        q = float(r["quantite"] or 0)
        is_ret = (up(r["type_mvt"]) == "RETOUR")
        q_net = -q if is_ret else q
        pu = float(r["pu_da"] or 0) or pu_map.get(up(r["designation"]), 0.0)
        val = round(q_net * pu, 2)
        tot_val = round(tot_val + val, 2)
        tot_qte = round(tot_qte + q_net, 2)
        lignes.append({
            "num_bs": r["num_bs"],
            "date_bs": r["date_bs"],
            "designation": r["designation"],
            "immatriculation": imm,
            "site": r["site"],
            "quantite": q_net,
            "pu_da": pu,
            "valeur_da": val
        })
    return {
        "sous_traitant": target,
        "du": du_s,
        "au": au_s,
        "total_qte": tot_qte,
        "total_valeur_da": tot_val,
        "lignes": lignes
    }

def _compute_suppliers_period_finance(conn, scope="SINGLE", nom="", group_str="", du_s="", au_s=""):
    sc = up(scope) or "SINGLE"
    d_du = parse_date_fr(du_s) if du_s else None
    d_au = parse_date_fr(au_s) if au_s else None

    all_frn = [up(r["nom"]) for r in conn.execute("SELECT nom FROM fournisseurs ORDER BY nom ASC").fetchall() if up(r["nom"])]
    if sc == "SINGLE":
        targets = [up(nom)] if up(nom) else []
    elif sc == "GROUP":
        parts = [up(x) for x in re.split(r'[;,|]+', str(group_str or "")) if up(x)]
        targets = []
        for p in parts:
            matched = [f for f in all_frn if f == p or p in f]
            targets.extend(matched or [p])
        targets = list(dict.fromkeys(targets))
    else:
        targets = all_frn

    t_set = set(targets)
    agg = {k: {"fournisseur": k, "achats": 0.0, "regle": 0.0, "solde": 0.0} for k in targets}

    for r in conn.execute("SELECT fournisseur, date_br, montant_ttc FROM br_reception WHERE COALESCE(stock_archived,0)=0"):
        fn = up(r["fournisseur"])
        if t_set and fn not in t_set:
            continue
        dt = parse_date_fr(r["date_br"])
        if d_du and dt and dt < d_du:
            continue
        if d_au and dt and dt > d_au:
            continue
        if fn in agg:
            agg[fn]["achats"] = round(agg[fn]["achats"] + flt(r["montant_ttc"]), 2)

    for r in conn.execute("SELECT fournisseur, date_paiement, montant FROM paiements_fournisseurs"):
        fn = up(r["fournisseur"])
        if t_set and fn not in t_set:
            continue
        dt = parse_date_fr(r["date_paiement"])
        if d_du and dt and dt < d_du:
            continue
        if d_au and dt and dt > d_au:
            continue
        if fn in agg:
            agg[fn]["regle"] = round(agg[fn]["regle"] + flt(r["montant"]), 2)

    items = []
    tot_a = 0.0
    tot_r = 0.0
    for k in targets:
        row_i = agg[k]
        row_i["solde"] = round(row_i["achats"] - row_i["regle"], 2)
        tot_a = round(tot_a + row_i["achats"], 2)
        tot_r = round(tot_r + row_i["regle"], 2)
        items.append(row_i)

    return {
        "scope": sc,
        "du": du_s,
        "au": au_s,
        "total_achats": tot_a,
        "total_regle": tot_r,
        "solde": round(tot_a - tot_r, 2),
        "items": items
    }


def _ensure_v193_caisses_tables(conn):
    _ensure_v49_tables(conn)
    _ensure_v159_caisse_tables(conn)
    _ensure_v191_avance_deduction_schema(conn)
    for stmt in [
        "ALTER TABLE caisse_admin ADD COLUMN categorie TEXT DEFAULT 'GENERAL'",
        "ALTER TABLE caisse_admin ADD COLUMN ref_doc TEXT DEFAULT ''",
        "ALTER TABLE caisse_magasinier_ops ADD COLUMN cycle_id TEXT DEFAULT 'CYCLE-001'",
        "ALTER TABLE caisse_magasinier_ops ADD COLUMN remis_par TEXT DEFAULT ''",
        "ALTER TABLE caisse_magasinier_ops ADD COLUMN clture_date TEXT DEFAULT ''",
    ]:
        try:
            conn.execute(stmt)
        except Exception:
            pass

    conn.execute("""
        CREATE TABLE IF NOT EXISTS compte_restaurant_ops (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date_op TEXT NOT NULL,
            mois_label TEXT DEFAULT '',
            employe_matricule TEXT DEFAULT '',
            employe_nom TEXT DEFAULT '',
            site_affectation TEXT DEFAULT 'BASE DE VIE HMD',
            designation TEXT NOT NULL,
            nb_repas INTEGER DEFAULT 1,
            montant REAL NOT NULL DEFAULT 0,
            ref_justif TEXT DEFAULT '',
            observation TEXT DEFAULT '',
            created_at TEXT DEFAULT ''
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS caisse_base_vie_ops (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date_op TEXT NOT NULL,
            type_op TEXT NOT NULL DEFAULT 'VENTE_REBUT',
            categorie_materiau TEXT DEFAULT 'FERRAILLE / ACIER',
            designation TEXT NOT NULL,
            tiers_nom TEXT DEFAULT '',
            recette REAL NOT NULL DEFAULT 0,
            depense REAL NOT NULL DEFAULT 0,
            ref_doc TEXT DEFAULT '',
            observation TEXT DEFAULT '',
            created_at TEXT DEFAULT ''
        )
    """)

def _compute_base_vie_balance(conn):
    try:
        r = conn.execute("SELECT COALESCE(SUM(recette),0) AS rec, COALESCE(SUM(depense),0) AS dep FROM caisse_base_vie_ops").fetchone()
        return round(float(r["rec"] or 0) - float(r["dep"] or 0), 2)
    except Exception:
        return 0.0

def _compute_restaurant_total(conn):
    try:
        r = conn.execute("SELECT COALESCE(SUM(montant),0) AS tot FROM compte_restaurant_ops").fetchone()
        return round(float(r["tot"] or 0), 2)
    except Exception:
        return 0.0

def _ensure_v191_avance_deduction_schema(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS paie_avance_deductions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            paie_key TEXT NOT NULL UNIQUE,
            avance_id INTEGER NOT NULL,
            montant_applique REAL NOT NULL DEFAULT 0,
            applied_at TEXT NOT NULL
        )
    """)

# === PHASE 2 : DÉDUCTION DES AVANCES SUR PAIE (idempotente, réversible, partagée PCPAIE / paie classique) ===
_MOIS_FR_NUM = {"JANVIER": 1, "FEVRIER": 2, "MARS": 3, "AVRIL": 4, "MAI": 5, "JUIN": 6, "JUILLET": 7,
                "AOUT": 8, "SEPTEMBRE": 9, "OCTOBRE": 10, "NOVEMBRE": 11, "DECEMBRE": 12}

def _strip_acc_up(v):
    t = unicodedata.normalize("NFD", str(v or ""))
    return re.sub(r"\s+", " ", "".join(ch for ch in t if unicodedata.category(ch) != "Mn")).upper().strip()

def _mois_key(raw):
    """« 2026-11 » et « NOVEMBRE 2026 » -> « 2026-11 » (clé de mois commune aux deux systèmes de paie)."""
    t = _strip_acc_up(raw)
    m = re.match(r"^(\d{4})-(\d{1,2})$", t)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}"
    m = re.match(r"^([A-Z]+) (\d{4})$", t)
    if m and m.group(1) in _MOIS_FR_NUM:
        return f"{int(m.group(2)):04d}-{_MOIS_FR_NUM[m.group(1)]:02d}"
    return t

def _avance_matches_emp(oa, mat, nom, prenom):
    oa_mat = str(oa["matricule"] or "").strip()
    mat = str(mat or "").strip()
    if mat and oa_mat:
        return mat == oa_mat
    oa_nom = _strip_acc_up(oa["nom_complet"])
    n, p = _strip_acc_up(nom), _strip_acc_up(prenom)
    return bool(oa_nom) and oa_nom in {f"{n} {p}".strip(), f"{p} {n}".strip()}

def _sync_avance_deductions(conn, mois_raw, mat, nom, prenom, av, dry_run=False):
    """Aligne les avances d'un employé sur le montant « avance » saisi dans la paie du mois.
    - Idempotent : la clé (mois, avance) est unique ; re-sauvegarder ne double jamais la déduction.
    - Réversible : réduire le montant saisi restitue la différence à l'avance.
    - Partagé : PCPAIE et paie classique utilisent la même clé, donc pas de double déduction.
    N'effectue aucun commit (l'appelant décide)."""
    _ensure_v191_avance_deduction_schema(conn)
    mk = _mois_key(mois_raw)
    target = round(max(0.0, flt(av)), 2)
    rows = [dict(r) for r in conn.execute("SELECT * FROM avances_employes ORDER BY id ASC").fetchall()
            if _avance_matches_emp(r, mat, nom, prenom)]
    remaining = target
    changes = []
    applied_before = 0.0
    for r in rows:
        key = f"{mk}|AV_{r['id']}"
        pr = conn.execute("SELECT montant_applique FROM paie_avance_deductions WHERE paie_key=?", (key,)).fetchone()
        total = flt(r["montant_total"])
        ded = flt(r["montant_deduit"])
        a = min(flt(pr["montant_applique"]) if pr else 0.0, ded)
        applied_before = round(applied_before + a, 2)
        if a <= 0 and up(r["statut"]) != "EN COURS":
            capacity = 0.0
        else:
            capacity = max(0.0, total - (ded - a))
        want = round(min(capacity, remaining), 2)
        remaining = round(remaining - want, 2)
        delta = round(want - a, 2)
        if abs(delta) < 0.005:
            continue
        new_ded = round(max(0.0, ded + delta), 2)
        new_st = "SOLDÉE" if new_ded >= total - 1e-6 else "EN COURS"
        changes.append({"avance_id": int(r["id"]), "delta": delta, "deduit_avant": ded, "deduit_apres": new_ded, "statut": new_st})
        if not dry_run:
            conn.execute("UPDATE avances_employes SET montant_deduit=?, statut=? WHERE id=?", (new_ded, new_st, r["id"]))
            conn.execute("""INSERT INTO paie_avance_deductions (paie_key, avance_id, montant_applique, applied_at)
                            VALUES (?,?,?,?)
                            ON CONFLICT(paie_key) DO UPDATE SET montant_applique=excluded.montant_applique, applied_at=excluded.applied_at""",
                         (key, int(r["id"]), want, now_str()))
    return {"mois": mk, "cible": target, "deja_applique": applied_before, "avances_trouvees": len(rows),
            "non_affecte": remaining, "changements": changes}

def _avance_reconcile_report(conn):
    """Compare l'« avance » saisie dans chaque paie (PCPAIE + paie classique) aux avances réellement déduites. Lecture seule."""
    entries = {}
    def _add(mois_raw, mat, nom, prenom, montant, source):
        if flt(montant) <= 0:
            return
        mk = _mois_key(mois_raw)
        nm = _strip_acc_up(f"{nom} {prenom}")
        e = entries.setdefault((mk, nm), {"mois": mk, "matricule": str(mat or "").strip(), "nom": up(nom), "prenom": up(prenom),
                                           "avance_saisie": 0.0, "sources": []})
        e["avance_saisie"] = max(e["avance_saisie"], flt(montant))
        if not e["matricule"] and mat:
            e["matricule"] = str(mat).strip()
        if source not in e["sources"]:
            e["sources"].append(source)
    for r in conn.execute("SELECT mois_code, matricule, nom, prenom, avance FROM pointage_paie_mensuel WHERE avance > 0").fetchall():
        _add(r["mois_code"], r["matricule"], r["nom"], r["prenom"], r["avance"], "PCPAIE")
    for r in conn.execute("SELECT mois, nom, prenom, avance FROM paie_mensuelle WHERE avance > 0").fetchall():
        _add(r["mois"], "", r["nom"], r["prenom"], r["avance"], "PAIE CLASSIQUE")
    out = []
    for (_mk, _nm), e in sorted(entries.items()):
        info = _sync_avance_deductions(conn, e["mois"], e["matricule"], e["nom"], e["prenom"], e["avance_saisie"], dry_run=True)
        if info["avances_trouvees"] == 0:
            statut = "SANS_AVANCE"
        elif info["changements"]:
            statut = "A_REGULARISER"
        else:
            continue
        out.append({**e, "statut": statut, "deja_applique": info["deja_applique"], "non_affecte": info["non_affecte"],
                    "a_deduire": round(sum(c["delta"] for c in info["changements"]), 2),
                    "avances": [c["avance_id"] for c in info["changements"]]})
    return out

def _compute_caisse_admin_balance(conn):
    try:
        r = conn.execute("SELECT COALESCE(SUM(recette), 0) AS rec, COALESCE(SUM(depense), 0) AS dep FROM caisse_admin").fetchone()
        return round(float(r["rec"] or 0) - float(r["dep"] or 0), 2)
    except Exception:
        return 0.0

def _ensure_v190_rh_cols(conn):
    for stmt in [
        "ALTER TABLE personnel_rh ADD COLUMN date_exp_permis TEXT DEFAULT ''",
        "ALTER TABLE personnel_rh ADD COLUMN date_exp_visite_med TEXT DEFAULT ''",
        "ALTER TABLE personnel_rh ADD COLUMN date_exp_habilit TEXT DEFAULT ''",
        "ALTER TABLE personnel_rh ADD COLUMN r685_montant REAL DEFAULT 0",
        "ALTER TABLE paie_mensuelle ADD COLUMN matricule TEXT DEFAULT ''",
        "ALTER TABLE paie_mensuelle ADD COLUMN r685 REAL DEFAULT 0",
        "ALTER TABLE paie_mensuelle ADD COLUMN heures_supp REAL DEFAULT 0",
    ]:
        try:
            conn.execute(stmt)
        except Exception:
            pass

def _ensure_v60_contrats_cols(conn):
    for stmt in [
        "ALTER TABLE contrats_clients ADD COLUMN materiels_json TEXT DEFAULT '[]'",
        "ALTER TABLE contrats_clients ADD COLUMN mode_tarif TEXT DEFAULT 'PAR_ENGIN'",
        "ALTER TABLE contrats_clients ADD COLUMN tarif_forfait REAL DEFAULT 0",
        "ALTER TABLE contrats_clients ADD COLUMN tarif_unitaire REAL DEFAULT 0",
        "ALTER TABLE contrats_clients ADD COLUMN duree_unites REAL DEFAULT 0",
        "ALTER TABLE contrats_clients ADD COLUMN montant_estime REAL DEFAULT 0",
    ]:
        try:
            conn.execute(stmt)
        except Exception:
            pass

def _next_contrat_code(conn):
    mx = 0
    try:
        for r in conn.execute("SELECT code FROM contrats_clients").fetchall():
            m = re.search(r'(\d+)', str(r["code"] or ""))
            if m:
                v = int(m.group(1))
                if v > mx: mx = v
    except Exception:
        pass
    return f"CTR-{mx + 1:03d}"

def _ensure_v58_flotte_cols(conn):
    for col_def in [
        "ALTER TABLE flotte ADD COLUMN lie_contrat INTEGER DEFAULT 0",
        "ALTER TABLE flotte ADD COLUMN num_contrat TEXT DEFAULT ''"
    ]:
        try:
            conn.execute(col_def)
        except Exception:
            pass

def _next_flotte_number(conn):
    mx = 0
    try:
        for r in conn.execute("SELECT code, marque FROM flotte").fetchall():
            c_str = str(r["code"] or "")
            m1 = re.search(r'(\d+)', c_str)
            if m1:
                v = int(m1.group(1))
                if v > mx: mx = v
            m_str = str(r["marque"] or "").strip()
            m2 = re.match(r'^(\d{1,4})\s*[-–/\s]', m_str)
            if m2:
                v2 = int(m2.group(1))
                if v2 > mx: mx = v2
    except Exception:
        pass
    return mx + 1

def _save_site_param(conn, site_name):
    s = up(site_name)
    if not s:
        return False
    try:
        ex = conn.execute("SELECT 1 FROM parametres WHERE type_param='SITE' AND UPPER(TRIM(valeur))=? LIMIT 1", (s,)).fetchone()
        if not ex:
            conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('SITE', ?)", (s,))
            return True
    except Exception:
        pass
    return False

def _apply_v57_finance_sync(conn, force=False):
    try:
        done = conn.execute("SELECT valeur FROM parametres WHERE type_param='V57_FINANCE_SYNC_DONE' LIMIT 1").fetchone()
        if done and not force:
            return {"ok": True, "already_done": True}
    except Exception:
        pass

    seed_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "v57_finance_sync_seed.json")
    if not os.path.exists(seed_file):
        return {"ok": False, "error": "Fichier v57_finance_sync_seed.json introuvable"}

    # Auto-backup DB before modifying finance tables
    try:
        if os.path.exists(DB_PATH):
            ts_b = datetime.datetime.now().strftime("%Y-%m-%d_%H%M%S")
            bkp_path = os.path.join(BACKUPS_DIR, f"auto_avant_v57_{ts_b}.db")
            import shutil as _sh
            _sh.copy2(DB_PATH, bkp_path)
    except Exception:
        pass

    with open(seed_file, "r", encoding="utf-8") as f:
        sd = json.load(f)

    stats = {
        "entp_client_updated": False,
        "entp_ops_inserted": 0,
        "factures_fixed": 0,
        "factures_added": 0,
        "factures_dedup_removed": 0,
        "traifi_updated": False,
        "traifi_ops_added": 0
    }

    # 1. Update ENTP in clients
    ec = sd.get("entp_client") or {}
    if ec:
        row = conn.execute("SELECT id, total_debit, total_credit FROM clients WHERE UPPER(TRIM(nom))='ENTP' LIMIT 1").fetchone()
        if row:
            conn.execute(
                "UPDATE clients SET total_debit=?, total_credit=?, observation=? WHERE id=?",
                (flt(ec["total_debit"]), flt(ec["total_credit"]), f"SYNC EXCEL 2026 ({today_str()})", row["id"])
            )
            stats["entp_client_updated"] = True

    # 2. Populate client_operations for ENTP if currently empty
    try:
        cnt_entp = conn.execute("SELECT COUNT(*) FROM client_operations WHERE UPPER(TRIM(client))='ENTP'").fetchone()[0]
        if cnt_entp == 0:
            for op in sd.get("entp_operations") or []:
                conn.execute(
                    "INSERT INTO client_operations (client, date_op, description, debit, credit, observation) VALUES (?,?,?,?,?,?)",
                    ("ENTP", op.get("date_op",""), op.get("description",""), flt(op.get("debit")), flt(op.get("credit")), op.get("observation",""))
                )
                stats["entp_ops_inserted"] += 1
    except Exception:
        pass

    # 3. Fix factures_clients amounts (e.g. ENTP 0432/2026 -> 848,445 DA)
    for fx in sd.get("factures_fixes") or []:
        nf = str(fx.get("num_facture") or "").strip().upper()
        rows = conn.execute(
            "SELECT id, montant_ht, net_a_payer FROM factures_clients WHERE UPPER(TRIM(num_facture))=? AND UPPER(TRIM(client))=?",
            (nf, up(fx.get("client")))
        ).fetchall()
        for r in rows:
            if abs(flt(r["montant_ht"]) - flt(fx["montant_ht"])) > 0.5 or abs(flt(r["net_a_payer"]) - flt(fx["net_a_payer"])) > 0.5:
                conn.execute(
                    "UPDATE factures_clients SET montant_ht=?, net_a_payer=? WHERE id=?",
                    (flt(fx["montant_ht"]), flt(fx["net_a_payer"]), r["id"])
                )
                stats["factures_fixed"] += 1

    # 4. Insert missing 2026 ENTP invoices if not present
    for mf in sd.get("factures_missing") or []:
        nf = str(mf.get("num_facture") or "").strip().upper()
        ex = conn.execute("SELECT id FROM factures_clients WHERE UPPER(TRIM(num_facture))=? LIMIT 1", (nf,)).fetchone()
        if not ex:
            conn.execute("""
                INSERT INTO factures_clients (num_facture, date_facture, client, num_contrat, lieu_site, designation, montant_ht, regime_tva, montant_tva, regime_rg, retenue_garantie, net_a_payer, statut, observation)
                VALUES (?,?,?,?,?,?,?,'EXONÉRÉ',0,'0%',0,?,'EN ATTENTE','SYNC EXCEL 2026')
            """, (
                nf, mf.get("date_facture","16/11/2026"), mf.get("client","ENTP"),
                mf.get("num_contrat",""), mf.get("lieu_site",""), mf.get("designation","LOCATION GRUE 50T A 60T"),
                flt(mf.get("montant_ht")), flt(mf.get("net_a_payer"))
            ))
            stats["factures_added"] += 1

    # 5. Deduplicate the verified 14 duplicate 2026 invoice pairs safely
    for dr in sd.get("dedup_2026_invoices") or []:
        nf = str(dr.get("num_facture") or "").strip().upper()
        pref = up(dr.get("prefer_client"))
        rows = [dict(r) for r in conn.execute("SELECT id, client, montant_ht, net_a_payer FROM factures_clients WHERE UPPER(TRIM(num_facture))=? ORDER BY id ASC", (nf,)).fetchall()]
        if len(rows) > 1:
            # Pick best row to keep: non-zero montant_ht, prefer matching client name
            keep = None
            for r in rows:
                if flt(r["montant_ht"]) > 0 and up(r["client"]) == pref:
                    keep = r; break
            if not keep:
                non_z = [r for r in rows if flt(r["montant_ht"]) > 0]
                keep = non_z[0] if non_z else rows[0]
            for r in rows:
                if r["id"] != keep["id"]:
                    conn.execute("DELETE FROM factures_clients WHERE id=?", (r["id"],))
                    stats["factures_dedup_removed"] += 1

    # 6. Fix TRAIFI MOHAMED in sous_traitants (+14,900 DA -> total_reglements = 2,079,360 DA)
    for stf in sd.get("sous_traitants_fixes") or []:
        nm = up(stf.get("nom"))
        row = conn.execute("SELECT id, total_reglements FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (nm,)).fetchone()
        if row and flt(row["total_reglements"]) < flt(stf["total_reglements"]):
            conn.execute(
                "UPDATE sous_traitants SET total_reglements=?, observation=? WHERE id=?",
                (flt(stf["total_reglements"]), f"SYNC EXCEL 2026 ({today_str()})", row["id"])
            )
            stats["traifi_updated"] = True
        try:
            for op in stf.get("add_ops") or []:
                ex = conn.execute(
                    "SELECT id FROM soustraitant_operations WHERE UPPER(TRIM(sous_traitant))=? AND date_op=? AND ABS(reglement-?)<1 LIMIT 1",
                    (nm, op["date_op"], flt(op["reglement"]))
                ).fetchone()
                if not ex:
                    conn.execute(
                        "INSERT INTO soustraitant_operations (sous_traitant, date_op, description, montant, reglement, observation) VALUES (?,?,?,0,?,?)",
                        (nm, op["date_op"], op["description"], flt(op["reglement"]), "SYNC EXCEL 2026")
                    )
                    stats["traifi_ops_added"] += 1
        except Exception:
            pass

    try:
        conn.execute("DELETE FROM parametres WHERE type_param='V57_FINANCE_SYNC_DONE'")
        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('V57_FINANCE_SYNC_DONE', ?)", (today_str(),))
    except Exception:
        pass
    conn.commit()
    return {"ok": True, "already_done": False, "stats": stats}

def _ensure_v55_tp_zones(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS tp_zones (
        site_tp TEXT PRIMARY KEY,
        zone INTEGER DEFAULT 1,
        delai_jours INTEGER DEFAULT 1,
        region_label TEXT DEFAULT '',
        updated_at TEXT DEFAULT ''
    )""")
    if conn.execute("SELECT COUNT(*) FROM tp_zones").fetchone()[0] == 0:
        defaults = [
            ("TP 203", 1, 1, "Hassi Messaoud & Nord (24h)"),
            ("TP 137", 1, 1, "Hassi Messaoud & Nord (24h)"),
            ("TP 235", 1, 1, "Hassi Messaoud & Nord (24h)"),
            ("TP 226", 1, 1, "Hassi Messaoud & Nord (24h)"),
            ("TP 218", 2, 2, "Rhourde Nouss / Gassi Touil / TFT / Berkine (48h)"),
            ("TP 210", 2, 2, "Rhourde Nouss / Gassi Touil / TFT / Berkine (48h)"),
            ("TP 228", 2, 2, "Rhourde Nouss / Gassi Touil / TFT / Berkine (48h)"),
            ("TP 220", 2, 2, "Rhourde Nouss / Gassi Touil / TFT / Berkine (48h)"),
            ("TP 128", 3, 3, "In Salah / In Amenas / Illizi / Sud-Ouest (72h)"),
            ("TP 216", 3, 3, "In Salah / In Amenas / Illizi / Sud-Ouest (72h)"),
            ("TP 198", 3, 3, "In Salah / In Amenas / Illizi / Sud-Ouest (72h)"),
        ]
        ts = today_str()
        for st, zn, dl, lbl in defaults:
            conn.execute(
                "INSERT OR IGNORE INTO tp_zones (site_tp, zone, delai_jours, region_label, updated_at) VALUES (?,?,?,?,?)",
                (st, zn, dl, lbl, ts)
            )
        conn.commit()

def _ensure_v51_releves_equipes(conn):
    _auto_import_v49_seed(conn)
    conn.execute("""CREATE TABLE IF NOT EXISTS releves_equipes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        site_tp TEXT UNIQUE NOT NULL,
        client_nom TEXT DEFAULT 'ENTP',
        client_tel TEXT DEFAULT '',
        actif1 TEXT DEFAULT '',
        actif1_tel TEXT DEFAULT '',
        actif2 TEXT DEFAULT '',
        actif2_tel TEXT DEFAULT '',
        conge1 TEXT DEFAULT '',
        conge1_tel TEXT DEFAULT '',
        conge2 TEXT DEFAULT '',
        conge2_tel TEXT DEFAULT '',
        last_releve_date TEXT DEFAULT '',
        next_releve_date TEXT DEFAULT '',
        notes TEXT DEFAULT ''
    )""")
    if conn.execute("SELECT COUNT(*) FROM releves_equipes").fetchone()[0] == 0:
        lookup = _build_phone_lookup(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM releves_grutiers ORDER BY id ASC")]
        by_site = {}
        for r in rows:
            st = up(r.get("site_tp"))
            if not st: continue
            dt = str(r.get("date_releve") or "").strip()
            if st not in by_site:
                by_site[st] = {"date": dt, "entries": [r]}
            else:
                if dt and dt != by_site[st]["date"]:
                    by_site[st] = {"date": dt, "entries": [r]}
                else:
                    by_site[st]["entries"].append(r)
        for st, info in sorted(by_site.items()):
            ents = info["entries"]
            dt = info["date"] or today_str()
            nxt = _add_days_ddmmyyyy(dt, 28)
            a1 = up(ents[0].get("entrant")) if len(ents) > 0 else ""
            c1 = up(ents[0].get("sortant")) if len(ents) > 0 else ""
            a2 = up(ents[1].get("entrant")) if len(ents) > 1 else ""
            c2 = up(ents[1].get("sortant")) if len(ents) > 1 else ""
            conn.execute("""
                INSERT OR IGNORE INTO releves_equipes
                (site_tp, client_nom, client_tel, actif1, actif1_tel, actif2, actif2_tel, conge1, conge1_tel, conge2, conge2_tel, last_releve_date, next_releve_date, notes)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, (
                st, "ENTP", "",
                a1, _find_phone(a1, lookup),
                a2, _find_phone(a2, lookup),
                c1, _find_phone(c1, lookup),
                c2, _find_phone(c2, lookup),
                dt, nxt, ""
            ))
        conn.commit()

def _ensure_v50_badges_tables(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS badges_rh (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        birth TEXT DEFAULT '',
        blood TEXT DEFAULT '',
        job TEXT DEFAULT '',
        num TEXT DEFAULT '',
        expiry TEXT DEFAULT '',
        photo TEXT DEFAULT '',
        zm REAL DEFAULT 1,
        px REAL DEFAULT 50,
        py REAL DEFAULT 30,
        print_count INTEGER DEFAULT 0,
        last_printed_at TEXT DEFAULT '',
        print_notes TEXT DEFAULT '',
        created INTEGER DEFAULT 0,
        updated INTEGER DEFAULT 0
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS badges_settings (
        id INTEGER PRIMARY KEY CHECK (id=1),
        logo TEXT DEFAULT '',
        stamp TEXT DEFAULT '',
        expiry TEXT DEFAULT '2027-12-31',
        suffix TEXT DEFAULT 'LOG'
    )""")
    # Auto-seed once from static/badges-backup.json if badges_rh is empty
    if conn.execute("SELECT COUNT(*) FROM badges_rh").fetchone()[0] == 0:
        bfile = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "badges-backup.json")
        if os.path.exists(bfile):
            try:
                with open(bfile, "r", encoding="utf-8") as f:
                    bdata = json.load(f)
                st = bdata.get("settings") or {}
                if st:
                    conn.execute(
                        "INSERT OR REPLACE INTO badges_settings (id, logo, stamp, expiry, suffix) VALUES (1,?,?,?,?)",
                        (st.get("logo",""), st.get("stamp",""), st.get("expiry","2027-12-31"), st.get("suffix","LOG"))
                    )
                for b in bdata.get("badges") or []:
                    conn.execute("""
                        INSERT INTO badges_rh (name, birth, blood, job, num, expiry, photo, zm, px, py, print_count, last_printed_at, print_notes, created, updated)
                        VALUES (?,?,?,?,?,?,?,?,?,?,1,'أرشيف 2026','[أرشيف] بادج مستورد من النسخة الاحتياطية',?,?)
                    """, (
                        b.get("name",""), b.get("birth",""), b.get("blood",""), b.get("job",""),
                        b.get("num",""), b.get("expiry",""), b.get("photo",""),
                        flt(b.get("zm", 1)), flt(b.get("px", 50)), flt(b.get("py", 30)),
                        int(b.get("created") or 0), int(b.get("updated") or 0)
                    ))
                conn.commit()
            except Exception:
                pass

def _ensure_v49_tables(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS tenues_securite (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mois TEXT, nom_prenom TEXT, fonction TEXT, affectation TEXT,
        date_enlevement TEXT, type_tenue TEXT, montant REAL DEFAULT 0
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS caisse_admin (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date_op TEXT, designation TEXT, depense REAL DEFAULT 0,
        recette REAL DEFAULT 0, observation TEXT DEFAULT ''
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS releves_grutiers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mois TEXT, site_tp TEXT, jour TEXT, date_releve TEXT,
        entrant TEXT, sortant TEXT
    )""")

def _auto_import_v49_seed(conn):
    _ensure_v49_tables(conn)
    seed_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "v49_rh_admin_seed.json")
    if not os.path.exists(seed_file):
        return {"ok": False, "error": "Fichier v49_rh_admin_seed.json introuvable"}
    with open(seed_file, "r", encoding="utf-8") as f:
        seed = json.load(f)
    stats = {"phones_updated": 0, "contrats_added": 0, "tenues_added": 0, "caisse_added": 0, "releves_added": 0}

    # 1. Enrich personnel_rh phones & assignments (NEVER deletes or alters stock/bons/factures)
    emps = conn.execute("SELECT id, nom, prenom, telephone, site_actuel FROM personnel_rh").fetchall()
    for p in seed.get("phones", []):
        nc = up(p.get("nom_complet"))
        tel = str(p.get("telephone") or "").strip()
        aff = up(p.get("affectation"))
        if not nc: continue
        for e in emps:
            full1 = up(f"{e['nom']} {e['prenom']}")
            full2 = up(f"{e['prenom']} {e['nom']}")
            if nc == full1 or nc == full2 or (len(nc) >= 6 and (nc in full1 or full1 in nc)):
                new_tel = tel if (tel and not str(e["telephone"] or "").strip()) else (e["telephone"] or "")
                new_aff = aff if (aff and not str(e["site_actuel"] or "").strip()) else (e["site_actuel"] or "")
                if new_tel != (e["telephone"] or "") or new_aff != (e["site_actuel"] or ""):
                    conn.execute("UPDATE personnel_rh SET telephone=?, site_actuel=? WHERE id=?", (new_tel, new_aff, e["id"]))
                    stats["phones_updated"] += 1
                break

    # 2. Import Tenues de sécurité (only if table is empty)
    if conn.execute("SELECT COUNT(*) FROM tenues_securite").fetchone()[0] == 0:
        for t in seed.get("tenues", []):
            conn.execute(
                "INSERT INTO tenues_securite (mois, nom_prenom, fonction, affectation, date_enlevement, type_tenue, montant) VALUES (?,?,?,?,?,?,?)",
                (t.get("mois",""), t.get("nom_prenom",""), t.get("fonction",""), t.get("affectation",""), t.get("date_enlevement",""), t.get("type_tenue",""), flt(t.get("montant")))
            )
            stats["tenues_added"] += 1

    # 3. Import Caisse Admin 2026 (only if table is empty)
    if conn.execute("SELECT COUNT(*) FROM caisse_admin").fetchone()[0] == 0:
        for c in seed.get("caisse", []):
            conn.execute(
                "INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                (c.get("date_op",""), c.get("designation",""), flt(c.get("depense")), flt(c.get("recette")), c.get("observation",""))
            )
            stats["caisse_added"] += 1

    # 4. Import Relèves Grutiers 2026 (only if table is empty)
    if conn.execute("SELECT COUNT(*) FROM releves_grutiers").fetchone()[0] == 0:
        for r in seed.get("releves", []):
            conn.execute(
                "INSERT INTO releves_grutiers (mois, site_tp, jour, date_releve, entrant, sortant) VALUES (?,?,?,?,?,?)",
                (r.get("mois",""), r.get("site_tp",""), r.get("jour",""), r.get("date_releve",""), r.get("entrant",""), r.get("sortant",""))
            )
            stats["releves_added"] += 1

    conn.commit()
    return {"ok": True, "stats": stats}

def _ensure_pointage_v46_cols(conn):
    cols = {r[1] for r in conn.execute("PRAGMA table_info(pointage_clients)").fetchall()}
    for cn, cd in [
        ("client", "TEXT DEFAULT 'ENTP'"),
        ("pen_mode", "TEXT DEFAULT 'DA'"),
        ("pen_val", "REAL DEFAULT 0"),
        ("standby_jours", "REAL DEFAULT 0"),
        ("standby_taux", "REAL DEFAULT 40"),
        ("standby_montant", "REAL DEFAULT 0"),
        ("net_ht_reel", "REAL DEFAULT 0"),
        ("remarque", "TEXT DEFAULT ''"),
    ]:
        if cn not in cols:
            conn.execute(f"ALTER TABLE pointage_clients ADD COLUMN {cn} {cd}")

def _calc_pointage_entp(nbr_jours, tarif_jour, pen_mode, pen_val, standby_jours, standby_taux):
    j = flt(nbr_jours)
    t = flt(tarif_jour)
    pm = up(pen_mode) or "DA"
    pv = flt(pen_val)
    sb_j = flt(standby_jours)
    sb_tx = flt(standby_taux) if standby_taux not in (None, "") else 40.0
    sb_mnt = round(sb_j * t * (sb_tx / 100.0), 2)
    if pm == "JOURS_100":
        pen_da = round(pv * t, 2)
    elif pm == "JOURS_40":
        pen_da = round(pv * t * (sb_tx / 100.0), 2)
    else:
        pen_da = round(pv, 2)
    net_ht = round(j * t + sb_mnt - pen_da, 2)
    return pen_da, sb_mnt, net_ht

def _ensure_br_v44_cols(conn):
    cols = {r[1] for r in conn.execute("PRAGMA table_info(br_reception)").fetchall()}
    for cname, cdef in [
        ("type_ligne", "TEXT DEFAULT 'PIÈCE'"),
        ("mode_paiement_note", "TEXT DEFAULT ''")
    ]:
        if cname not in cols:
            conn.execute(f"ALTER TABLE br_reception ADD COLUMN {cname} {cdef}")

def _ensure_bc_v40_cols(conn):
    cols = {r[1] for r in conn.execute("PRAGMA table_info(bc_commandes)").fetchall()}
    for cname, cdef in [
        ("type_ligne", "TEXT DEFAULT 'PIÈCE'"),
        ("pu_ht", "REAL DEFAULT 0"),
        ("montant_ht", "REAL DEFAULT 0"),
        ("mode_paiement_note", "TEXT DEFAULT ''"),
        ("prestataire_libre", "INTEGER DEFAULT 0")
    ]:
        if cname not in cols:
            conn.execute(f"ALTER TABLE bc_commandes ADD COLUMN {cname} {cdef}")

def _ensure_pointage_paie_table(conn):
    conn.execute("""
    CREATE TABLE IF NOT EXISTS pointage_paie_mensuel (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mois_code TEXT NOT NULL,
        mois_label TEXT,
        emp_id INTEGER,
        matricule TEXT,
        nom TEXT,
        prenom TEXT,
        num_cnas TEXT,
        compte_cnas TEXT,
        rib_ccp TEXT,
        departement TEXT,
        poste TEXT,
        site_affectation TEXT,
        engin_affecte TEXT,
        systeme_travail TEXT,
        grid_json TEXT,
        jours_p REAL DEFAULT 30,
        jours_cr REAL DEFAULT 0,
        jours_a REAL DEFAULT 0,
        jours_m REAL DEFAULT 0,
        salaire_base REAL DEFAULT 0,
        r685_prime REAL DEFAULT 0,
        heures_supp_da REAL DEFAULT 0,
        frais_voyage REAL DEFAULT 0,
        retenue_abs REAL DEFAULT 0,
        avance REAL DEFAULT 0,
        autre_retenue REAL DEFAULT 0,
        ss_9 REAL DEFAULT 0,
        irg_da REAL DEFAULT 0,
        net_a_payer REAL DEFAULT 0,
        mode_paiement TEXT DEFAULT 'CCP',
        statut_paiement TEXT DEFAULT 'EN PRÉPARATION',
        date_paiement TEXT DEFAULT '',
        ref_paiement TEXT DEFAULT '',
        remarque TEXT DEFAULT '',
        UNIQUE(mois_code, emp_id)
    )
    """)

def _calc_paie_row(salaire_base, grid, r685_prime, hs_da, frais_voyage, avance, autre_retenue, ss_9, irg_da):
    jp = sum(1 for x in grid if x in ("P", "F"))
    jcr = sum(1 for x in grid if x == "CR")
    ja = sum(1 for x in grid if x == "A")
    jm = sum(1 for x in grid if x == "M")
    sb = float(salaire_base or 0)
    ret_abs = round((sb / 30.0) * ja, 2) if ja > 0 and sb > 0 else 0.0
    net = round(
        sb - ret_abs + float(r685_prime or 0) + float(hs_da or 0) + float(frais_voyage or 0)
        - float(avance or 0) - float(autre_retenue or 0) - float(ss_9 or 0) - float(irg_da or 0),
        2
    )
    return float(jp), float(jcr), float(ja), float(jm), ret_abs, max(0.0, net)

def build_styled_xlsx(sheets):
    def col_letter(idx):
        res = ""
        idx += 1
        while idx > 0:
            idx, rem = divmod(idx - 1, 26)
            res = chr(65 + rem) + res
        return res

    styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FF1E3A5F"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F0FE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""

    def make_cell(ref, val, style_idx):
        if val is None:
            val = ""
        if isinstance(val, str) and val.startswith("="):
            return f'<c r="{ref}" s="{style_idx}"><f>{_xml_escape(val[1:])}</f></c>'
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return f'<c r="{ref}" s="{style_idx}"><v>{val}</v></c>'
        s = _xml_escape(str(val))
        return f'<c r="{ref}" s="{style_idx}" t="inlineStr"><is><t>{s}</t></is></c>'

    buf = io.BytesIO()
    with _zipfile.ZipFile(buf, "w", _zipfile.ZIP_DEFLATED) as zf:
        sheet_defs, rel_defs, ct_defs = [], [], []
        for s_idx, sh in enumerate(sheets, 1):
            sname = re.sub(r'[\\/*?:\[\]]', '_', str(sh.get("name") or f"Feuille{s_idx}"))[:31]
            headers = sh.get("headers") or []
            rows = sh.get("rows") or []
            num_cols = set(sh.get("num_cols") or [])
            ncols = max(len(headers), max((len(r) for r in rows), default=1), 4)

            widths = [12.0] * ncols
            for ci, h in enumerate(headers):
                widths[ci] = max(widths[ci], min(42.0, len(str(h)) + 5))
            for r in rows[:250]:
                for ci, v in enumerate(r):
                    if ci < ncols:
                        widths[ci] = max(widths[ci], min(45.0, len(str(v or "")) + 3))

            cols_xml = "<cols>" + "".join(
                f'<col min="{i+1}" max="{i+1}" width="{widths[i]:.1f}" customWidth="1"/>' for i in range(ncols)
            ) + "</cols>"

            merges, row_xmls = [], []
            rnum = 1
            if sh.get("title"):
                last_c = col_letter(ncols - 1)
                cells = [make_cell(f"A{rnum}", sh["title"], 1)] + [make_cell(f"{col_letter(c)}{rnum}", "", 1) for c in range(1, ncols)]
                row_xmls.append(f'<row r="{rnum}" ht="28" customHeight="1">{"".join(cells)}</row>')
                merges.append(f"A{rnum}:{last_c}{rnum}")
                rnum += 1
            if sh.get("subtitle"):
                last_c = col_letter(ncols - 1)
                cells = [make_cell(f"A{rnum}", sh["subtitle"], 2)] + [make_cell(f"{col_letter(c)}{rnum}", "", 2) for c in range(1, ncols)]
                row_xmls.append(f'<row r="{rnum}" ht="20" customHeight="1">{"".join(cells)}</row>')
                merges.append(f"A{rnum}:{last_c}{rnum}")
                rnum += 1
            for mrow in (sh.get("meta") or []):
                cells = [make_cell(f"{col_letter(ci)}{rnum}", v, 10 if ci % 2 == 0 else 11) for ci, v in enumerate(mrow)]
                row_xmls.append(f'<row r="{rnum}" ht="19" customHeight="1">{"".join(cells)}</row>')
                rnum += 1
            if sh.get("meta"):
                rnum += 1
            if headers:
                cells = [make_cell(f"{col_letter(ci)}{rnum}", h, 3) for ci, h in enumerate(headers)]
                row_xmls.append(f'<row r="{rnum}" ht="24" customHeight="1">{"".join(cells)}</row>')
                header_rnum = rnum
                rnum += 1
            else:
                header_rnum = rnum
            for ri, r in enumerate(rows):
                odd = (ri % 2 == 1)
                cells = []
                for ci in range(len(headers) if headers else len(r)):
                    v = r[ci] if ci < len(r) else ""
                    if ci in num_cols and isinstance(v, (int, float)):
                        st_i = 7 if odd else 6
                    else:
                        st_i = 5 if odd else 4
                    cells.append(make_cell(f"{col_letter(ci)}{rnum}", v, st_i))
                row_xmls.append(f'<row r="{rnum}" ht="19" customHeight="1">{"".join(cells)}</row>')
                rnum += 1
            for trow in (sh.get("total_rows") or ([sh["total_row"]] if sh.get("total_row") else [])):
                cells = []
                for ci, v in enumerate(trow):
                    is_num = (ci in num_cols) or (isinstance(v, str) and v.startswith("=")) or isinstance(v, (int, float))
                    cells.append(make_cell(f"{col_letter(ci)}{rnum}", v, 9 if is_num else 8))
                row_xmls.append(f'<row r="{rnum}" ht="22" customHeight="1">{"".join(cells)}</row>')
                rnum += 1

            merge_xml = f'<mergeCells count="{len(merges)}">' + "".join(f'<mergeCell ref="{m}"/>' for m in merges) + "</mergeCells>" if merges else ""
            ws_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="{header_rnum}" topLeftCell="A{header_rnum+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  {cols_xml}
  <sheetData>{"".join(row_xmls)}</sheetData>
  {merge_xml}
</worksheet>"""
            zf.writestr(f"xl/worksheets/sheet{s_idx}.xml", ws_xml)
            sheet_defs.append(f'<sheet name="{_xml_escape(sname)}" sheetId="{s_idx}" r:id="rId{s_idx}"/>')
            rel_defs.append(f'<Relationship Id="rId{s_idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{s_idx}.xml"/>')
            ct_defs.append(f'<Override PartName="/xl/worksheets/sheet{s_idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')

        zf.writestr("xl/styles.xml", styles_xml)
        rel_defs.append(f'<Relationship Id="rId{len(sheets)+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>')
        zf.writestr("xl/workbook.xml", f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>{"".join(sheet_defs)}</sheets>
</workbook>""")
        zf.writestr("xl/_rels/workbook.xml.rels", f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{"".join(rel_defs)}</Relationships>""")
        zf.writestr("_rels/.rels", """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>""")
        zf.writestr("[Content_Types].xml", f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  {"".join(ct_defs)}
</Types>""")
    return buf.getvalue()




# === V196 ENGINE: RELEVÉ PÉRIODE (DU ... AU ...) POUR CLIENTS & FOURNISSEURS ===
def _compute_client_period_statement(conn, cli_id=None, cli_nom="", scope="SINGLE", targets_str="", mode="ALL", du_s="", au_s=""):
    sc = up(scope) or "SINGLE"
    md = up(mode) or "ALL"
    d_du = parse_date_fr(du_s) if (md in ("FROM", "RANGE") and du_s) else None
    d_au = parse_date_fr(au_s) if (md == "RANGE" and au_s) else None

    all_clients = [dict(r) for r in conn.execute("SELECT * FROM clients ORDER BY nom ASC").fetchall()]
    by_id = {int(c["id"]): c for c in all_clients}
    by_nom = {up(c["nom"]): c for c in all_clients if up(c["nom"])}

    selected_clients = []
    if sc == "SINGLE":
        c_obj = None
        if cli_id and str(cli_id).isdigit() and int(cli_id) in by_id:
            c_obj = by_id[int(cli_id)]
        elif up(cli_nom) in by_nom:
            c_obj = by_nom[up(cli_nom)]
        elif up(cli_nom):
            for k, v in by_nom.items():
                if up(cli_nom) in k or k in up(cli_nom):
                    c_obj = v
                    break
        if c_obj:
            selected_clients = [c_obj]
    elif sc == "MULTI":
        parts = [up(x) for x in re.split(r'[;,|]+', str(targets_str or "")) if up(x)]
        seen = set()
        for p in parts:
            matched = by_nom.get(p)
            if not matched:
                for k, v in by_nom.items():
                    if p == k or p in k:
                        matched = v
                        break
            if matched and matched["id"] not in seen:
                seen.add(matched["id"])
                selected_clients.append(matched)
    else:
        selected_clients = all_clients

    if not selected_clients:
        return None

    all_ops = [dict(r) for r in conn.execute("SELECT * FROM client_operations ORDER BY id ASC").fetchall()]
    all_facs = [dict(r) for r in conn.execute("SELECT * FROM factures_clients ORDER BY id ASC").fetchall()]

    summary_items = []
    merged_ops = []
    tot_ouv = 0.0
    tot_deb = 0.0
    tot_cred = 0.0
    tot_fin = 0.0

    for c in selected_clients:
        cnm = up(c["nom"])
        c_ops = [o for o in all_ops if up(o.get("client")) == cnm or (len(cnm) >= 3 and cnm in up(o.get("client")))]

        ops_blob = " ".join(up(o.get("description")) + " " + up(o.get("observation")) for o in c_ops)
        synthetic_ops = []
        for f in all_facs:
            fnm = up(f.get("client"))
            if fnm != cnm and not (len(cnm) >= 3 and cnm in fnm):
                continue
            nf = up(f.get("num_facture"))
            if nf and nf not in ops_blob:
                net_v = flt(f.get("net_a_payer") or f.get("montant_ht"))
                if net_v > 0:
                    synthetic_ops.append({
                        "id": 9000000 + int(f.get("id") or 0),
                        "client": cnm,
                        "date_op": str(f.get("date_facture") or "").strip(),
                        "description": f"FACTURE N° {nf}" + (f" ({f.get('lieu_site')})" if f.get("lieu_site") else ""),
                        "debit": net_v,
                        "credit": 0.0,
                        "observation": str(f.get("statut") or "").strip()
                    })

        combined = c_ops + synthetic_ops
        combined.sort(key=lambda x: (parse_date_fr(x.get("date_op")) or datetime.date(2000, 1, 1), int(x.get("id") or 0)))

        ops_tot_d = sum(flt(o.get("debit")) for o in combined)
        ops_tot_c = sum(flt(o.get("credit")) for o in combined)
        db_tot_d = flt(c.get("total_debit"))
        db_tot_c = flt(c.get("total_credit"))
        base_untracked = round((db_tot_d - db_tot_c) - (ops_tot_d - ops_tot_c), 2)
        if abs(base_untracked) < 1.0:
            base_untracked = 0.0

        solde_ouv = base_untracked
        p_deb = 0.0
        p_cred = 0.0

        # Correctif période : une opération sans date valide ne peut pas être placée dans
        # une période -> elle va dans le solde d'ouverture dès qu'un « Du » est fixé.
        in_period_ops = []
        for o in combined:
            dt = parse_date_fr(o.get("date_op"))
            dv = flt(o.get("debit"))
            cv = flt(o.get("credit"))
            if d_du and (dt is None or dt < d_du):
                solde_ouv += (dv - cv)
                continue
            if d_au and dt and dt > d_au:
                continue
            in_period_ops.append(o)
        running = solde_ouv

        for o in in_period_ops:
            dv = flt(o.get("debit"))
            cv = flt(o.get("credit"))
            p_deb += dv
            p_cred += cv
            running += (dv - cv)
            oc = dict(o)
            oc["client_nom"] = cnm
            oc["solde_cumule"] = round(running, 2)
            merged_ops.append(oc)

        summary_items.append({
            "id": c["id"],
            "code": c.get("code") or "",
            "client": cnm,
            "solde_ouverture": round(solde_ouv, 2),
            "factures_periode": round(p_deb, 2),
            "encaissements_periode": round(p_cred, 2),
            "solde_periode": round(p_deb - p_cred, 2),
            "solde_final": round(running, 2),
            "global_debit": round(db_tot_d, 2),
            "global_credit": round(db_tot_c, 2),
            "global_solde": round(db_tot_d - db_tot_c, 2)
        })
        tot_ouv += solde_ouv
        tot_deb += p_deb
        tot_cred += p_cred
        tot_fin += running

    merged_ops.sort(key=lambda x: (parse_date_fr(x.get("date_op")) or datetime.date(2000, 1, 1), int(x.get("id") or 0)))

    return {
        "scope": sc,
        "mode": md,
        "du": du_s,
        "au": au_s,
        "client": selected_clients[0] if len(selected_clients) == 1 else None,
        "solde_ouverture": round(tot_ouv, 2),
        "periode_debit": round(tot_deb, 2),
        "periode_credit": round(tot_cred, 2),
        "periode_net": round(tot_deb - tot_cred, 2),
        "solde_final": round(tot_fin, 2),
        "items": summary_items,
        "operations": merged_ops
    }


def _compute_supplier_period_statement(conn, frn_id=None, frn_nom="", scope="SINGLE", targets_str="", mode="ALL", du_s="", au_s=""):
    _apply_v95_fournisseurs_sync(conn)
    _ensure_v80_factures_fourn_table(conn)
    sc = up(scope) or "SINGLE"
    md = up(mode) or "ALL"
    d_du = parse_date_fr(du_s) if (md in ("FROM", "RANGE") and du_s) else None
    d_au = parse_date_fr(au_s) if (md == "RANGE" and au_s) else None

    all_frns = [dict(r) for r in conn.execute("SELECT * FROM fournisseurs ORDER BY nom ASC").fetchall()]
    by_id = {int(f["id"]): f for f in all_frns}
    by_nom = {up(f["nom"]): f for f in all_frns if up(f["nom"])}

    selected_frns = []
    if sc == "SINGLE":
        f_obj = None
        if frn_id and str(frn_id).isdigit() and int(frn_id) in by_id:
            f_obj = by_id[int(frn_id)]
        elif up(frn_nom) in by_nom:
            f_obj = by_nom[up(frn_nom)]
        elif up(frn_nom):
            for k, v in by_nom.items():
                if up(frn_nom) in k or k in up(frn_nom):
                    f_obj = v
                    break
        if f_obj:
            selected_frns = [f_obj]
    elif sc == "MULTI":
        parts = [up(x) for x in re.split(r'[;,|]+', str(targets_str or "")) if up(x)]
        seen = set()
        for p in parts:
            matched = by_nom.get(p)
            if not matched:
                for k, v in by_nom.items():
                    if p == k or p in k:
                        matched = v
                        break
            if matched and matched["id"] not in seen:
                seen.add(matched["id"])
                selected_frns.append(matched)
    else:
        selected_frns = all_frns

    if not selected_frns:
        return None

    all_fops = [dict(r) for r in conn.execute("SELECT * FROM fournisseur_operations ORDER BY id ASC").fetchall()]
    all_brs = [dict(r) for r in conn.execute("SELECT num_br, fournisseur, date_br, num_bl, SUM(montant_ht) AS ht, SUM(montant_tva) AS tva, SUM(montant_ttc) AS ttc, mode_paiement, statut_validation, statut_paiement, ref_paiement, MIN(id) AS min_id FROM br_reception WHERE COALESCE(stock_archived,0)=0 GROUP BY num_br, fournisseur ORDER BY min_id ASC").fetchall()]
    all_pays = [dict(r) for r in conn.execute("SELECT * FROM paiements_fournisseurs ORDER BY id ASC").fetchall()]
    all_ff = [dict(r) for r in conn.execute("SELECT * FROM factures_fournisseurs ORDER BY id ASC").fetchall()]

    summary_items = []
    merged_ops = []
    tot_ouv = 0.0
    tot_ach = 0.0
    tot_reg = 0.0
    tot_fin = 0.0

    for f in selected_frns:
        fnm = up(f["nom"])
        init_ach = flt(f.get("total_achats_init"))
        init_pay = flt(f.get("total_paye_init"))

        f_ops = [o for o in all_fops if up(o.get("fournisseur")) == fnm or (len(fnm) >= 4 and fnm in up(o.get("fournisseur")))]
        f_brs = [b for b in all_brs if up(b.get("fournisseur")) == fnm]
        f_pays = [p for p in all_pays if up(p.get("fournisseur")) == fnm]
        f_ff = [iv for iv in all_ff if up(iv.get("fournisseur")) == fnm]

        unified = []
        for idx_o, o in enumerate(f_ops):
            dt_op = str(o.get("date_op") or "").strip()
            dt_rg = str(o.get("date_reglement") or "").strip()
            eff_dt = dt_op if parse_date_fr(dt_op) else (dt_rg if parse_date_fr(dt_rg) else "")
            unified.append({
                "sort_dt": parse_date_fr(eff_dt) or datetime.date(2000, 1, 1),
                "sort_seq": 100000 + int(o.get("id") or idx_o),
                "fournisseur": fnm,
                "date_op": dt_op or "-",
                "num_piece": str(o.get("num_fact") or "-").strip(),
                "montant_ht": round(flt(o.get("montant_ht")), 2),
                "tva": round(flt(o.get("tva")), 2),
                "achats_ttc": round(flt(o.get("montant_ttc")), 2),
                "reglement": round(flt(o.get("reglement")), 2),
                "date_reglement": dt_rg or "-",
                "mode": str(o.get("nature") or "-").strip(),
                "observation": str(o.get("observation") or "").strip()
            })

        for b in f_brs:
            dt_b = str(b.get("date_br") or "").strip()
            unified.append({
                "sort_dt": parse_date_fr(dt_b) or datetime.date(2000, 1, 1),
                "sort_seq": 200000 + int(b.get("min_id") or 0),
                "fournisseur": fnm,
                "date_op": dt_b or "-",
                "num_piece": f"{b.get('num_br') or ''} {b.get('num_bl') or ''}".strip(),
                "montant_ht": round(flt(b.get("ht")), 2),
                "tva": round(flt(b.get("tva")), 2),
                "achats_ttc": round(flt(b.get("ttc")), 2),
                "reglement": 0.0,
                "date_reglement": "-",
                "mode": str(b.get("mode_paiement") or "-").strip(),
                "observation": f"{b.get('statut_validation') or ''} | {b.get('statut_paiement') or ''}".strip(" |")
            })

        for iv in f_ff:
            dt_iv = str(iv.get("date_facture") or "").strip()
            unified.append({
                "sort_dt": parse_date_fr(dt_iv) or datetime.date(2000, 1, 1),
                "sort_seq": 250000 + int(iv.get("id") or 0),
                "fournisseur": fnm,
                "date_op": dt_iv or "-",
                "num_piece": str(iv.get("num_facture") or "-").strip(),
                "montant_ht": round(flt(iv.get("montant_ht")), 2),
                "tva": round(flt(iv.get("montant_tva")), 2),
                "achats_ttc": round(flt(iv.get("montant_ttc")), 2),
                "reglement": 0.0,
                "date_reglement": str(iv.get("date_paiement") or "-").strip(),
                "mode": str(iv.get("categorie") or "FACTURE").strip(),
                "observation": f"{iv.get('statut_reglement') or ''} {iv.get('observation') or ''}".strip()
            })

        for p in f_pays:
            dt_p = str(p.get("date_paiement") or "").strip()
            unified.append({
                "sort_dt": parse_date_fr(dt_p) or datetime.date(2000, 1, 1),
                "sort_seq": 300000 + int(p.get("id") or 0),
                "fournisseur": fnm,
                "date_op": dt_p or "-",
                "num_piece": str(p.get("num_paiement") or "-").strip(),
                "montant_ht": 0.0,
                "tva": 0.0,
                "achats_ttc": 0.0,
                "reglement": round(flt(p.get("montant")), 2),
                "date_reglement": dt_p or "-",
                "mode": str(p.get("mode_paiement") or "-").strip(),
                "observation": f"{p.get('ref_paiement') or ''} {p.get('br_couverts') or ''}".strip()
            })

        unified.sort(key=lambda x: (x["sort_dt"], x["sort_seq"]))

        br_ach = sum(flt(b.get("ttc")) for b in f_brs)
        ff_unpaid = sum(flt(iv.get("montant_ttc")) for iv in f_ff if up(iv.get("statut_reglement")) != "PAYÉE")
        new_pay = sum(flt(p.get("montant")) for p in f_pays)
        global_ach = round((init_ach if (init_ach > 0 or init_pay > 0) else br_ach) + ff_unpaid, 2)
        global_pay = round(init_pay + new_pay, 2)

        uni_ach = sum(u["achats_ttc"] for u in unified)
        uni_reg = sum(u["reglement"] for u in unified)
        base_untracked = round((global_ach - global_pay) - (uni_ach - uni_reg), 2)
        if abs(base_untracked) < 1.0:
            base_untracked = 0.0

        solde_ouv = base_untracked
        p_ach = 0.0
        p_reg = 0.0

        # Correctif période : opération sans date valide -> solde d'ouverture dès qu'un « Du » est fixé.
        in_period_ops = []
        for u in unified:
            dt = u["sort_dt"] if u["sort_dt"].year > 2000 else None
            av = u["achats_ttc"]
            rv = u["reglement"]
            if d_du and (dt is None or dt < d_du):
                solde_ouv += (av - rv)
                continue
            if d_au and dt and dt > d_au:
                continue
            in_period_ops.append(u)
        running = solde_ouv

        for u in in_period_ops:
            av = u["achats_ttc"]
            rv = u["reglement"]
            p_ach += av
            p_reg += rv
            running += (av - rv)
            uc = dict(u)
            uc.pop("sort_dt", None)
            uc.pop("sort_seq", None)
            uc["solde_cumule"] = round(running, 2)
            merged_ops.append(uc)

        summary_items.append({
            "id": f["id"],
            "code": f.get("code_prefixe") or "",
            "fournisseur": fnm,
            "solde_ouverture": round(solde_ouv, 2),
            "achats_periode": round(p_ach, 2),
            "reglements_periode": round(p_reg, 2),
            "solde_periode": round(p_ach - p_reg, 2),
            "solde_final": round(running, 2),
            "global_achats": global_ach,
            "global_paye": global_pay,
            "global_solde": round(global_ach - global_pay, 2)
        })
        tot_ouv += solde_ouv
        tot_ach += p_ach
        tot_reg += p_reg
        tot_fin += running

    return {
        "scope": sc,
        "mode": md,
        "du": du_s,
        "au": au_s,
        "fournisseur": selected_frns[0] if len(selected_frns) == 1 else None,
        "solde_ouverture": round(tot_ouv, 2),
        "periode_achats": round(tot_ach, 2),
        "periode_reglements": round(tot_reg, 2),
        "periode_net": round(tot_ach - tot_reg, 2),
        "solde_final": round(tot_fin, 2),
        "items": summary_items,
        "operations": merged_ops
    }




# === V197 ENGINE: RAPPORTS PÉRIODIQUES UNIFIÉS (CLIENTS / FOURNISSEURS / SOUS-TRAITANTS / ENGINS) ===
def _render_engin_activity_print(rep, targs, sc, du_s, au_s):
    per_lbl = f"Du {du_s} au {au_s}" if (du_s and au_s) else (f"À partir du {du_s}" if du_s else (f"Jusqu'au {au_s}" if au_s else "Tout l'historique"))
    cible = targs if sc == "SINGLE" else (f"Sélection multiple ({len(rep['summary'])})" if sc == "MULTI" else "Tout le parc matériel")
    def n2(v): return f"{flt(v):,.2f}".replace(",", " ")
    def n1(v): return f"{flt(v):g}"
    sum_rows = "".join(
        f"<tr><td><b>{esc(x['engin'])}</b></td><td>{esc(x['proprietaire'])}</td><td class='c'>{x['nb_mois']}</td><td class='n'>{n1(x['jours'])}</td>"
        f"<td class='n'>{n1(x['standby_jours'])}</td><td class='n'>{n2(x['penalite'])}</td><td class='n'>{n2(x['gasoil'])}</td><td class='n'><b>{n2(x['ca_ht'])}</b></td></tr>"
        for x in rep["summary"]) or "<tr><td colspan='8' class='c'>Aucune activité sur la période</td></tr>"
    det_rows = "".join(
        f"<tr><td class='c'>{esc(l['mois'])}</td><td>{esc(l['engin'])}</td><td class='c'>{esc(l['client'])}</td><td>{esc(l['site'])}</td>"
        f"<td class='c'>{esc(l['num_facture'])}</td><td class='n'>{n1(l['jours'])}</td><td class='n'>{n2(l['tarif_jour'])}</td>"
        f"<td class='n'>{n1(l['standby_jours'])}</td><td class='n'>{n2(l['ca_ht'])}</td></tr>" for l in rep["lignes"])
    note = esc(rep.get("note") or "")
    if rep.get("lignes_sans_mois_ignorees"):
        note += f" {rep['lignes_sans_mois_ignorees']} pointage(s) sans mois lisible exclu(s)."
    return f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>ACTIVITÉ PAR ENGIN — {esc(cible)}</title>
<style>
  @page {{ size: A4 landscape; margin: 9mm; }}
  body {{ font-family: Arial, 'Segoe UI', sans-serif; color: #111; margin: 0; padding: 12px; background: #f3f4f6; }}
  .sheet {{ background: #fff; max-width: 297mm; margin: 0 auto; padding: 9mm 11mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }}
  .no-print {{ text-align: center; margin-bottom: 12px; }}
  .no-print button {{ background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13px; font-weight: 700; cursor: pointer; margin: 0 5px; }}
  .st-hdr {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
  .st-center {{ flex: 1; text-align: center; }}
  .st-center h1 {{ margin: 0; font-size: 23px; letter-spacing: 1px; font-family: 'Times New Roman', serif; }}
  .st-center .sub {{ font-size: 10px; font-weight: 700; color: #333; margin-top: 2px; }}
  .old-logo img {{ height: 74px; width: auto; object-fit: contain; }}
  .st-meta {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12.5px; font-weight: 700; }}
  .yr-box {{ background: #d9d9d9; border: 1.5px solid #333; padding: 3px 18px; font-size: 13px; }}
  table.old-tbl {{ width: 100%; border-collapse: collapse; font-size: 10.4px; margin-bottom: 12px; }}
  table.old-tbl th {{ background: #d9d9d9; border: 1.5px solid #333; padding: 5px; text-align: center; font-weight: 700; }}
  table.old-tbl td {{ border: 1px solid #444; padding: 4px 6px; }}
  td.c {{ text-align: center; }} td.n {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
  .tot-row td {{ background: #d9d9d9; border: 1.5px solid #333 !important; font-weight: 800; font-size: 11px; padding: 6px; }}
  .note {{ font-size: 10px; color: #444; margin-bottom: 8px; }}
  .sigs {{ display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; }}
  .sig {{ flex: 1; border: 1px solid #666; min-height: 52px; text-align: center; font-size: 10.5px; font-weight: 700; }}
  .sig div {{ background: #e5e7eb; padding: 4px; border-bottom: 1px solid #666; }}
  @media print {{ body {{ background:#fff; padding:0; }} .sheet {{ box-shadow:none; padding:0; max-width:100%; }} .no-print {{ display:none; }} }}
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF (A4 PAYSAGE)</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="st-hdr">
      <div style="width:110px"></div>
      <div class="st-center"><h1>SARL EL HOUDA TRANS</h1><div class="sub">LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION<br>TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div></div>
      <div class="old-logo"><img src="/static/logo.png" alt="Logo SARL EL HOUDA TRANS"></div>
    </div>
    <div class="st-meta"><div>ACTIVITÉ PAR ENGIN : <span style="text-decoration:underline">{esc(cible)}</span></div><div class="yr-box">Période : {esc(per_lbl)}</div><div style="font-size:11.5px">Édité le : {today_str()}</div></div>
    <div class="note">{note}</div>
    <table class="old-tbl">
      <thead><tr><th>Engin / Immatriculation</th><th>Propriétaire</th><th>Mois</th><th>Jours facturés</th><th>Jours stand-by</th><th>Pénalités (DA)</th><th>Gasoil (DA)</th><th>CA net HT (DA)</th></tr></thead>
      <tbody>{sum_rows}</tbody>
      <tfoot><tr class="tot-row"><td colspan="3" class="c">TOTAUX</td><td class="n">{n1(rep['total_jours'])}</td><td class="n">{n1(rep['total_standby_jours'])}</td><td class="n">{n2(rep['total_penalite'])}</td><td class="n">{n2(rep['total_gasoil'])}</td><td class="n">{n2(rep['total_ca_ht'])} DA</td></tr></tfoot>
    </table>
    <table class="old-tbl">
      <thead><tr><th>Mois</th><th>Engin</th><th>Client</th><th>Site</th><th>N° Facture</th><th>Jours</th><th>Tarif/jour (DA)</th><th>Stand-by (j)</th><th>CA net HT (DA)</th></tr></thead>
      <tbody>{det_rows}</tbody>
    </table>
    <div class="sigs"><div class="sig"><div>CHEF DE PARC / LOGISTIQUE</div></div><div class="sig"><div>SERVICE FINANCE</div></div><div class="sig"><div>LA DIRECTION</div></div></div>
  </div>
</body></html>"""

def _month_bounds(mois_raw):
    """« FÉVRIER 2025 » / « 2025-02 » -> (1er jour, dernier jour) ou None si le mois est illisible."""
    m = re.match(r"^(\d{4})-(\d{2})$", _mois_key(mois_raw))
    if not m:
        return None
    y, mo = int(m.group(1)), int(m.group(2))
    if not 1 <= mo <= 12:
        return None
    first = datetime.date(y, mo, 1)
    last = (datetime.date(y + (1 if mo == 12 else 0), 1 if mo == 12 else mo + 1, 1) - datetime.timedelta(days=1))
    return first, last

def _compute_engin_activity_report(conn, scope="ALL", targets_str="", du_s="", au_s=""):
    """Activité par engin (jours facturés, stand-by, pénalités, gasoil, CA net HT) d'après les pointages clients.
    Les pointages sont mensuels : tout mois qui chevauche la période est compté en entier (jamais proratisé)."""
    sc = up(scope) or "ALL"
    d_du = parse_date_fr(du_s) if du_s else None
    d_au = parse_date_fr(au_s) if au_s else None
    has_period = bool(d_du or d_au)

    all_fl = [dict(r) for r in conn.execute("SELECT * FROM flotte ORDER BY id ASC").fetchall() if "INFRA" not in up(r["propriete"])]
    fl_by_norm, fl_label_map, fl_owner = {}, {}, {}
    for f in all_fl:
        imm = up(f.get("immatriculation") or f.get("code"))
        nk = norm_imm(imm)
        cap = f" ({f['capacite']})" if str(f.get("capacite") or "").strip() else ""
        if nk:
            fl_by_norm[nk] = imm
            fl_label_map[imm] = f"{imm} — {f.get('marque') or ''}{cap}".strip()
            fl_owner[imm] = up(f.get("proprietaire_nom") or f.get("propriete"))

    if sc == "SINGLE":
        raw_t = [up(targets_str)] if up(targets_str) else []
    elif sc == "MULTI":
        raw_t = [up(x) for x in re.split(r"[;,|]+", str(targets_str or "")) if up(x)]
    else:
        raw_t = []
    target_norms = {norm_imm(t) for t in raw_t if norm_imm(t)}

    def _new(canon, owner=""):
        return {"engin": fl_label_map.get(canon, canon), "immatriculation": canon, "proprietaire": owner or fl_owner.get(canon, ""),
                "mois": set(), "jours": 0.0, "standby_jours": 0.0, "standby_da": 0.0, "penalite": 0.0, "gasoil": 0.0,
                "ca_ht": 0.0, "clients": set()}

    summary_map = {}
    for t in raw_t:
        canon = fl_by_norm.get(norm_imm(t), t)
        summary_map[canon] = _new(canon)

    lignes = []
    ignores = 0
    for r in conn.execute("SELECT * FROM pointage_clients ORDER BY id ASC").fetchall():
        imm_raw = up(r["immatriculation"])
        nk = norm_imm(imm_raw)
        if not nk:
            continue
        if sc != "ALL" and nk not in target_norms:
            continue
        mb = _month_bounds(r["mois"])
        if has_period:
            if mb is None:
                ignores += 1
                continue
            if d_du and mb[1] < d_du:
                continue
            if d_au and mb[0] > d_au:
                continue
        canon = fl_by_norm.get(nk, imm_raw)
        e = summary_map.setdefault(canon, _new(canon, up(r["proprietaire"])))
        jours, sb_j, sb_da = flt(r["nbr_jours"]), flt(r["standby_jours"]), flt(r["standby_montant"])
        pen, gas, ca = flt(r["penalite"]), flt(r["gasoil"]), flt(r["net_ht_reel"])
        e["jours"] += jours; e["standby_jours"] += sb_j; e["standby_da"] += sb_da
        e["penalite"] += pen; e["gasoil"] += gas; e["ca_ht"] += ca
        if mb:
            e["mois"].add(mb[0].strftime("%Y-%m"))
        if up(r["client"]):
            e["clients"].add(up(r["client"]))
        lignes.append({"mois": up(r["mois"]), "mois_key": mb[0].strftime("%Y-%m") if mb else "", "engin": e["engin"], "immatriculation": canon,
                       "client": up(r["client"]), "site": str(r["site_tp"] or "").strip(), "num_bc": str(r["num_bc"] or "").strip(),
                       "num_facture": str(r["num_facture"] or "").strip(), "etat_facture": up(r["etat_facture"]),
                       "jours": jours, "tarif_jour": flt(r["tarif_jour"]), "standby_jours": sb_j, "standby_da": sb_da,
                       "penalite": pen, "gasoil": gas, "ca_ht": ca})
    lignes.sort(key=lambda x: (x["mois_key"], x["engin"]))

    summary = []
    for e in summary_map.values():
        if sc == "ALL" and not e["jours"] and not e["ca_ht"] and not e["standby_jours"]:
            continue
        summary.append({"engin": e["engin"], "immatriculation": e["immatriculation"], "proprietaire": e["proprietaire"],
                        "nb_mois": len(e["mois"]), "jours": round(e["jours"], 2), "standby_jours": round(e["standby_jours"], 2),
                        "standby_da": round(e["standby_da"], 2), "penalite": round(e["penalite"], 2), "gasoil": round(e["gasoil"], 2),
                        "ca_ht": round(e["ca_ht"], 2), "clients": sorted(e["clients"])})
    summary.sort(key=lambda x: (-x["ca_ht"], x["engin"]))
    return {
        "report_type": "ENGIN_ACTIVITE", "scope": sc, "du": du_s, "au": au_s,
        "total_jours": round(sum(x["jours"] for x in summary), 2),
        "total_standby_jours": round(sum(x["standby_jours"] for x in summary), 2),
        "total_penalite": round(sum(x["penalite"] for x in summary), 2),
        "total_gasoil": round(sum(x["gasoil"] for x in summary), 2),
        "total_ca_ht": round(sum(x["ca_ht"] for x in summary), 2),
        "lignes_sans_mois_ignorees": ignores,
        "note": "Pointages mensuels : tout mois qui chevauche la période est compté en entier." if has_period else "",
        "summary": summary, "lignes": lignes,
    }

def _compute_unified_period_report(conn, report_type="ENGIN_CONSO", scope="ALL", targets_str="", du_s="", au_s=""):
    rtype = up(report_type) or "ENGIN_CONSO"
    sc = up(scope) or "ALL"
    md = "RANGE" if (du_s and au_s) else ("FROM" if du_s else ("RANGE" if au_s else "ALL"))
    d_du = parse_date_fr(du_s) if du_s else None
    d_au = parse_date_fr(au_s) if au_s else None

    if rtype == "ENGIN_ACTIVITE":
        return _compute_engin_activity_report(conn, sc, targets_str, du_s, au_s)

    if rtype == "CLIENTS_FIN":
        st = _compute_client_period_statement(conn, None, targets_str if sc == "SINGLE" else "", sc, targets_str, md, du_s, au_s)
        if not st:
            return {
                "report_type": rtype, "scope": sc, "du": du_s, "au": au_s,
                "total_ouverture": 0.0, "total_periode_debit": 0.0, "total_periode_credit": 0.0,
                "periode_net": 0.0, "solde_final": 0.0, "items": [], "operations": []
            }
        return {
            "report_type": rtype,
            "scope": sc,
            "du": du_s,
            "au": au_s,
            "total_ouverture": st["solde_ouverture"],
            "total_periode_debit": st["periode_debit"],
            "total_periode_credit": st["periode_credit"],
            "periode_net": st["periode_net"],
            "solde_final": st["solde_final"],
            "items": st["items"],
            "operations": st["operations"]
        }

    elif rtype == "SUPPLIERS_FIN":
        st = _compute_supplier_period_statement(conn, None, targets_str if sc == "SINGLE" else "", sc, targets_str, md, du_s, au_s)
        if not st:
            return {
                "report_type": rtype, "scope": sc, "du": du_s, "au": au_s,
                "total_ouverture": 0.0, "total_periode_debit": 0.0, "total_periode_credit": 0.0,
                "periode_net": 0.0, "solde_final": 0.0, "items": [], "operations": []
            }
        return {
            "report_type": rtype,
            "scope": sc,
            "du": du_s,
            "au": au_s,
            "total_ouverture": st["solde_ouverture"],
            "total_periode_debit": st["periode_achats"],
            "total_periode_credit": st["periode_reglements"],
            "periode_net": st["periode_net"],
            "solde_final": st["solde_final"],
            "items": st["items"],
            "operations": st["operations"]
        }

    elif rtype == "ST_CONSO":
        all_sts = [up(r["nom"]) for r in conn.execute("SELECT nom FROM sous_traitants ORDER BY nom ASC").fetchall() if up(r["nom"])]
        if sc == "SINGLE":
            t_list = [up(targets_str)] if up(targets_str) else []
        elif sc == "MULTI":
            parts = [up(x) for x in re.split(r'[;,|]+', str(targets_str or "")) if up(x)]
            t_list = []
            for p in parts:
                matched = [s for s in all_sts if s == p or p in s or s in p]
                t_list.extend(matched or [p])
            t_list = list(dict.fromkeys(t_list))
        else:
            t_list = all_sts

        pu_map = get_piece_pu_map(conn)
        fl_lk = get_flotte_lookup(conn)
        summary_map = {k: {"sous_traitant": k, "nb_ops": 0, "qte_net": 0.0, "valeur_da": 0.0} for k in t_list}
        lignes = []
        tot_qte = 0.0
        tot_val = 0.0

        for r in conn.execute("SELECT * FROM sorties_atelier ORDER BY id DESC").fetchall():
            imm = up(r["immatriculation"])
            fi = fl_lk.get(norm_imm(imm))
            owner_u = up((fi or {}).get("owner_label") or "")
            if not owner_u or "EL HOUDA" in owner_u or "PROPRE" in owner_u:
                continue
            st_res = resolve_sous_traitant(conn, owner_u)
            st_canon = up(st_res["nom"]) if st_res else owner_u
            if sc != "ALL":
                matched_key = None
                for k in t_list:
                    if st_canon == k or owner_u == k or (len(k) >= 3 and (k in st_canon or k in owner_u)):
                        matched_key = k
                        break
                if not matched_key:
                    continue
            else:
                matched_key = st_canon
                if matched_key not in summary_map:
                    summary_map[matched_key] = {"sous_traitant": matched_key, "nb_ops": 0, "qte_net": 0.0, "valeur_da": 0.0}

            dt = parse_date_fr(r["date_bs"])
            if d_du and dt and dt < d_du:
                continue
            if d_au and dt and dt > d_au:
                continue

            q = flt(r["quantite"])
            is_ret = (up(r["type_mvt"]) == "RETOUR")
            q_net = -q if is_ret else q
            pu = flt(r["pu_da"]) or pu_map.get(up(r["designation"]), 0.0)
            val = round(q_net * pu, 2)

            summary_map[matched_key]["nb_ops"] += 1
            summary_map[matched_key]["qte_net"] = round(summary_map[matched_key]["qte_net"] + q_net, 2)
            summary_map[matched_key]["valeur_da"] = round(summary_map[matched_key]["valeur_da"] + val, 2)
            tot_qte = round(tot_qte + q_net, 2)
            tot_val = round(tot_val + val, 2)

            lignes.append({
                "date_op": str(r["date_bs"] or "-").strip(),
                "ref_doc": str(r["num_bs"] or "-").strip(),
                "sous_traitant": matched_key,
                "immatriculation": imm,
                "designation": str(r["designation"] or "").strip(),
                "site": str(r["site"] or "").strip(),
                "quantite": q_net,
                "pu_da": pu,
                "valeur_da": val
            })

        summary_list = [v for v in summary_map.values() if sc != "ALL" or v["nb_ops"] > 0]
        summary_list.sort(key=lambda x: (-x["valeur_da"], x["sous_traitant"]))
        return {
            "report_type": rtype,
            "scope": sc,
            "du": du_s,
            "au": au_s,
            "total_qte": tot_qte,
            "total_valeur_da": tot_val,
            "summary": summary_list,
            "lignes": lignes
        }

    else:
        # ENGIN_CONSO
        all_fl = [dict(r) for r in conn.execute("SELECT * FROM flotte ORDER BY id ASC").fetchall() if "INFRA" not in up(r["propriete"])]
        fl_by_norm = {}
        fl_label_map = {}
        for f in all_fl:
            imm = up(f.get("immatriculation") or f.get("code"))
            nk = norm_imm(imm)
            cap = f" ({f['capacite']})" if str(f.get("capacite") or "").strip() else ""
            lbl = f"{imm} — {f.get('marque') or ''}{cap}".strip()
            if nk:
                fl_by_norm[nk] = imm
                fl_label_map[imm] = lbl

        if sc == "SINGLE":
            raw_t = [up(targets_str)] if up(targets_str) else []
        elif sc == "MULTI":
            raw_t = [up(x) for x in re.split(r'[;,|]+', str(targets_str or "")) if up(x)]
        else:
            raw_t = list(fl_label_map.keys())

        target_norms = set()
        summary_map = {}
        for t in raw_t:
            nk = norm_imm(t)
            canon_imm = fl_by_norm.get(nk, t)
            if nk:
                target_norms.add(nk)
            summary_map[canon_imm] = {"engin": fl_label_map.get(canon_imm, canon_imm), "immatriculation": canon_imm, "nb_ops": 0, "qte_net": 0.0, "valeur_da": 0.0}

        pu_map = get_piece_pu_map(conn)
        lignes = []
        tot_qte = 0.0
        tot_val = 0.0

        for r in conn.execute("SELECT * FROM sorties_atelier ORDER BY id DESC").fetchall():
            imm_raw = up(r["immatriculation"])
            nk = norm_imm(imm_raw)
            if not nk:
                continue
            if sc != "ALL" and nk not in target_norms:
                continue
            canon_imm = fl_by_norm.get(nk, imm_raw)
            if canon_imm not in summary_map:
                summary_map[canon_imm] = {"engin": fl_label_map.get(canon_imm, canon_imm), "immatriculation": canon_imm, "nb_ops": 0, "qte_net": 0.0, "valeur_da": 0.0}

            dt = parse_date_fr(r["date_bs"])
            if d_du and dt and dt < d_du:
                continue
            if d_au and dt and dt > d_au:
                continue

            q = flt(r["quantite"])
            is_ret = (up(r["type_mvt"]) == "RETOUR")
            q_net = -q if is_ret else q
            pu = flt(r["pu_da"]) or pu_map.get(up(r["designation"]), 0.0)
            val = round(q_net * pu, 2)

            summary_map[canon_imm]["nb_ops"] += 1
            summary_map[canon_imm]["qte_net"] = round(summary_map[canon_imm]["qte_net"] + q_net, 2)
            summary_map[canon_imm]["valeur_da"] = round(summary_map[canon_imm]["valeur_da"] + val, 2)
            tot_qte = round(tot_qte + q_net, 2)
            tot_val = round(tot_val + val, 2)

            lignes.append({
                "date_op": str(r["date_bs"] or "-").strip(),
                "ref_doc": str(r["num_bs"] or "-").strip(),
                "engin": fl_label_map.get(canon_imm, canon_imm),
                "immatriculation": canon_imm,
                "designation": str(r["designation"] or "").strip(),
                "site": str(r["site"] or "").strip(),
                "quantite": q_net,
                "pu_da": pu,
                "valeur_da": val
            })

        summary_list = [v for v in summary_map.values() if sc != "ALL" or v["nb_ops"] > 0]
        summary_list.sort(key=lambda x: (-x["valeur_da"], x["engin"]))
        return {
            "report_type": rtype,
            "scope": sc,
            "du": du_s,
            "au": au_s,
            "total_qte": tot_qte,
            "total_valeur_da": tot_val,
            "summary": summary_list,
            "lignes": lignes
        }


class ERPHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send_json(self, obj, status=200, extra_headers=None):
        import math as _math
        def _clean_json_val(v):
            if isinstance(v, float):
                return 0.0 if (_math.isnan(v) or _math.isinf(v)) else v
            if isinstance(v, dict):
                return {k: _clean_json_val(val) for k, val in v.items()}
            if isinstance(v, (list, tuple)):
                return [_clean_json_val(x) for x in v]
            return v
        body = json.dumps(_clean_json_val(obj), ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for hk, hv in extra_headers:
                self.send_header(hk, hv)
        self.end_headers()
        self.wfile.write(body)

    def _send_html(self, html, status=200):
        body = html.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def _send_xlsx(self, filename, xlsx_bytes):
        safe_fn = re.sub(r'[^A-Za-z0-9._-]', '_', filename)
        if not safe_fn.lower().endswith(".xlsx"):
            safe_fn += ".xlsx"
        self.send_response(200)
        self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        self.send_header("Content-Disposition", f'attachment; filename="{safe_fn}"')
        self.send_header("Content-Length", str(len(xlsx_bytes)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(xlsx_bytes)

    def _send_csv(self, filename, headers, rows):
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";")
        w.writerow(headers)
        for r in rows:
            w.writerow(r)
        data = ("\ufeff" + buf.getvalue()).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self):
        ln = int(self.headers.get("Content-Length", "0"))
        if ln <= 0:
            return {}
        raw = self.rfile.read(ln).decode("utf-8")
        return json.loads(raw)

    def _extract_token(self):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return auth[7:].strip()
        ck = self.headers.get("Cookie", "")
        if ck:
            try:
                c = SimpleCookie()
                c.load(ck)
                if "eht_session" in c:
                    return c["eht_session"].value.strip()
            except Exception:
                pass
        return ""

    def _require_auth(self, conn):
        tok = self._extract_token()
        if not tok:
            return None
        row = conn.execute("SELECT utilisateur, role, expires_at FROM sessions WHERE token=?", (tok,)).fetchone()
        if not row:
            return None
        if float(row["expires_at"]) < time.time():
            conn.execute("DELETE FROM sessions WHERE token=?", (tok,))
            conn.commit()
            return None
        return (row["utilisateur"], row["role"], self.client_address[0], tok)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        # Static files
        if path in ("/", "/index.html"):
            with open(os.path.join(STATIC_DIR, "index.html"), "r", encoding="utf-8") as f:
                return self._send_html(f.read())
        if path.startswith("/static/"):
            fpath = safe_join(STATIC_DIR, path[len("/static/"):])
            if fpath and os.path.isfile(fpath):
                if fpath.endswith(".js"):
                    ctype = "application/javascript; charset=utf-8"
                elif fpath.endswith(".css"):
                    ctype = "text/css; charset=utf-8"
                elif fpath.endswith(".json"):
                    ctype = "application/json; charset=utf-8"
                elif fpath.endswith(".png"):
                    ctype = "image/png"
                elif fpath.endswith((".jpg", ".jpeg")):
                    ctype = "image/jpeg"
                else:
                    ctype = "application/octet-stream"
                with open(fpath, "rb") as f:
                    data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            self.send_error(404)
            return
        if path.startswith("/uploads/"):
            fpath = safe_join(UPLOADS_DIR, path[len("/uploads/"):])
            if fpath and os.path.isfile(fpath):
                ext = os.path.splitext(fpath)[1].lower()
                ctype = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".pdf": "application/pdf"}.get(ext, "application/octet-stream")
                with open(fpath, "rb") as f:
                    data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            self.send_error(404)
            return

        # Health check (public)
        if path == "/api/login-users":
            c_lu = get_db()
            try:
                _ensure_v72_users_schema(c_lu)
                rows = [dict(r) for r in c_lu.execute("SELECT utilisateur, role, metier FROM utilisateurs WHERE statut='ACTIF' ORDER BY CASE WHEN UPPER(utilisateur)='DIRECTEUR' THEN 0 ELSE 1 END, id ASC").fetchall()]
                return self._send_json(rows)
            finally:
                c_lu.close()
        if path == "/api/health":
            return self._send_json({"ok": True, "app": "EL_HOUDA_TRANS_ERP", "port": ACTIVE_PORT})

        # Print endpoints (authenticated via session cookie)
        if path.startswith("/api/print/"):
            parts = path.split("/")
            if len(parts) >= 5:
                doc_type = parts[3].upper()
                doc_id = unquote("/".join(parts[4:]))
                conn = get_db()
                try:
                    if not self._require_auth(conn):
                        return self._send_html("<h2>🔒 Session expirée ou non autorisée. Veuillez vous reconnecter.</h2>", 401)
                    html = render_print_html(doc_type, doc_id, conn)
                finally:
                    conn.close()
                return self._send_html(html)

        # Export CSV endpoints (authenticated)

        # === V39: STYLED XLSX EXPORTS (FACTURES, PCPAIE, ALL MODULES) ===
        if path.startswith("/api/export-xlsx/"):
            parts = [p for p in path.split("/") if p]
            etype = parts[2].lower() if len(parts) > 2 else ""
            conn = get_db()
            try:
                if not self._require_auth(conn):
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)

                if etype == "facture" and len(parts) > 3:
                    fid = parts[3]
                    fac = conn.execute("SELECT * FROM factures_clients WHERE id=?", (fid,)).fetchone()
                    if not fac:
                        fac = conn.execute("SELECT * FROM factures_clients WHERE UPPER(num_facture)=?", (up(fid),)).fetchone()
                    if not fac:
                        return self._send_json({"error": "Facture introuvable"}, 404)
                    f = dict(fac)
                    try:
                        lignes = json.loads(f.get("lignes_json") or "[]")
                    except Exception:
                        lignes = []
                    if not lignes:
                        lignes = [{"description": f.get("designation") or "", "quantite": 1, "unite": "Forfait", "pu_ht": float(f.get("montant_ht") or 0), "montant_ht": float(f.get("montant_ht") or 0)}]
                    rows = []
                    for i, ln in enumerate(lignes, 1):
                        q = float(ln.get("quantite") or 1)
                        pu = float(ln.get("pu_ht") or 0)
                        mht = float(ln.get("montant_ht") or (q * pu))
                        rows.append([i, ln.get("description") or "", q, ln.get("unite") or "Jour", pu, mht])
                    start_r = 10
                    end_r = start_r + len(rows) - 1
                    total_rows = [
                        ["", "", "", "", "TOTAL HT (DA)", f"=SUM(F{start_r}:F{end_r})"],
                        ["", "", "", "", f"TVA ({f.get('regime_tva') or 'EXO'})", float(f.get("montant_tva") or 0)],
                        ["", "", "", "", f"RETENUE GARANTIE ({f.get('regime_rg') or '0%'})", float(f.get("retenue_garantie") or 0)],
                        ["", "", "", "", "NET À PAYER (DA)", float(f.get("net_a_payer") or 0)]
                    ]
                    xlsx = build_styled_xlsx([{
                        "name": f"Facture_{str(f.get('num_facture','')).replace('/','_')}",
                        "title": f"SARL EL HOUDA TRANS — FACTURE N° {f.get('num_facture')}",
                        "subtitle": "Location d'Engins, Transport & Travaux Pétroliers • Zone Industrielle Hassi Messaoud",
                        "meta": [
                            ("CLIENT :", f.get("client_complet") or f.get("client") or "", "DATE FACTURE :", f.get("date_facture") or ""),
                            ("N° CONTRAT / BC :", f.get("num_contrat") or "-", "PROJET / SITE :", f.get("lieu_site") or "-"),
                            ("MODE PAIEMENT :", f.get("mode_paiement") or "CHÈQUE OU VIREMENT", "STATUT :", f.get("statut") or "EN ATTENTE"),
                            ("COMPTE BANCAIRE :", f.get("bank_cb") or "-", "EXPORTÉ LE :", today_str()),
                        ],
                        "headers": ["N°", "DÉSIGNATION / DESCRIPTION", "QTÉ", "UNITÉ", "P.U HT (DA)", "MONTANT HT (DA)"],
                        "rows": rows,
                        "num_cols": [2, 4, 5],
                        "total_rows": total_rows
                    }])
                    return self._send_xlsx(f"Facture_{str(f.get('num_facture','')).replace('/','_')}.xlsx", xlsx)

                elif etype == "paie-pcpaie":
                    _ensure_pointage_paie_table(conn)
                    mois = (qs.get("mois", [""])[0] or "").strip()
                    if not mois:
                        r0 = conn.execute("SELECT mois_code FROM pointage_paie_mensuel ORDER BY mois_code DESC LIMIT 1").fetchone()
                        mois = r0["mois_code"] if r0 else "2026-11"
                    rows_db = [dict(r) for r in conn.execute("SELECT * FROM pointage_paie_mensuel WHERE mois_code=? ORDER BY site_affectation, nom, prenom", (mois,)).fetchall()]
                    mlab = _mois_label(mois)
                    # Sheet 1: IMPORT_PCPAIE
                    s1_headers = ["MATRICULE", "NOM", "PRÉNOM", "N° CNAS", "COMPTE CNAS", "POSTE", "SITE / CHANTIER", "ENGIN", "SALAIRE BASE", "J. PRÉSENT (P)", "J. CONGÉ (CR)", "J. ABSENCE (A)", "RET. ABSENCE", "R685 / PRIME", "HS / RELIQUAT", "FRAIS VOYAGE", "AVANCE", "AUTRE RET.", "SS 9%", "IRG", "NET À PAYER (DA)", "MODE PAIEMENT", "RIB / CCP", "STATUT"]
                    s1_rows = [[
                        r["matricule"], r["nom"], r["prenom"], r["num_cnas"], r["compte_cnas"], r["poste"], r["site_affectation"], r["engin_affecte"],
                        float(r["salaire_base"] or 0), float(r["jours_p"] or 0), float(r["jours_cr"] or 0), float(r["jours_a"] or 0),
                        float(r["retenue_abs"] or 0), float(r["r685_prime"] or 0), float(r["heures_supp_da"] or 0), float(r["frais_voyage"] or 0),
                        float(r["avance"] or 0), float(r["autre_retenue"] or 0), float(r["ss_9"] or 0), float(r["irg_da"] or 0),
                        float(r["net_a_payer"] or 0), r["mode_paiement"], r["rib_ccp"], r["statut_paiement"]
                    ] for r in rows_db]
                    er1 = 4 + len(s1_rows) - 1
                    s1_tot = ["TOTAL", f"{len(s1_rows)} employés", "", "", "", "", "", "",
                              f"=SUM(I4:I{er1})" if s1_rows else 0, "", "", "",
                              f"=SUM(M4:M{er1})" if s1_rows else 0, f"=SUM(N4:N{er1})" if s1_rows else 0,
                              f"=SUM(O4:O{er1})" if s1_rows else 0, f"=SUM(P4:P{er1})" if s1_rows else 0,
                              f"=SUM(Q4:Q{er1})" if s1_rows else 0, f"=SUM(R4:R{er1})" if s1_rows else 0,
                              f"=SUM(S4:S{er1})" if s1_rows else 0, f"=SUM(T4:T{er1})" if s1_rows else 0,
                              f"=SUM(U4:U{er1})" if s1_rows else 0, "", "", ""]
                    # Sheet 2: POINTAGE_31J
                    s2_headers = ["MATRICULE", "NOM & PRÉNOM", "SITE", "ENGIN"] + [f"J{i}" for i in range(1, 32)] + ["P", "CR", "A", "M"]
                    s2_rows = []
                    for r in rows_db:
                        try: g = json.loads(r.get("grid_json") or "[]")
                        except Exception: g = []
                        g = (g + [""] * 31)[:31]
                        s2_rows.append([r["matricule"], f"{r['nom']} {r['prenom']}", r["site_affectation"], r["engin_affecte"]] + g + [float(r["jours_p"] or 0), float(r["jours_cr"] or 0), float(r["jours_a"] or 0), float(r["jours_m"] or 0)])
                    # Sheet 3: VIREMENT_CCP_BANQUE
                    s3_headers = ["N°", "MATRICULE", "NOM", "PRÉNOM", "SITE", "COMPTE CNAS", "MODE", "NUMÉRO RIB / CCP", "NET À PAYER (DA)", "STATUT"]
                    s3_rows = [[i, r["matricule"], r["nom"], r["prenom"], r["site_affectation"], r["compte_cnas"], r["mode_paiement"], r["rib_ccp"], float(r["net_a_payer"] or 0), r["statut_paiement"]] for i, r in enumerate(rows_db, 1)]
                    er3 = 4 + len(s3_rows) - 1
                    s3_tot = ["", "TOTAL VIREMENTS", "", "", "", "", "", "", f"=SUM(I4:I{er3})" if s3_rows else 0, ""]
                    xlsx = build_styled_xlsx([
                        {"name": "IMPORT_PCPAIE", "title": f"SARL EL HOUDA TRANS — PAIE MENSUELLE PCPAIE ({mlab})", "subtitle": f"Compatible DLG PCPAIE • Généré le {today_str()}", "headers": s1_headers, "rows": s1_rows, "num_cols": [8,9,10,11,12,13,14,15,16,17,18,19,20], "total_row": s1_tot},
                        {"name": "POINTAGE_31J", "title": f"FEUILLE DE POINTAGE JOURNALIER ({mlab})", "subtitle": "P = Présent • CR = Congé/Récup 4x4 • A = Absence • M = Maladie • F = Férié", "headers": s2_headers, "rows": s2_rows, "num_cols": [35,36,37,38]},
                        {"name": "VIREMENT_CCP_BANQUE", "title": f"ÉTAT DES VIREMENTS CCP / BANQUE ({mlab})", "subtitle": f"Total employés: {len(s3_rows)} • Date: {today_str()}", "headers": s3_headers, "rows": s3_rows, "num_cols": [8], "total_row": s3_tot}
                    ])
                    return self._send_xlsx(f"EL_HOUDA_PAIE_PCPAIE_{mois}.xlsx", xlsx)

                else:
                    # Generic formatted XLSX for all modules
                    mod_map = {
                        "factures": ("FACTURATION CLIENTS", "SELECT num_facture,date_facture,client,num_contrat,lieu_site,designation,montant_ht,montant_tva,retenue_garantie,net_a_payer,statut,mode_paiement FROM factures_clients ORDER BY id DESC", ["N° Facture","Date","Client","N° Contrat","Site / Destination","Désignation","Montant HT","TVA","Retenue Gar.","Net à Payer (DA)","Statut","Mode Paiement"], [6,7,8,9]),
                        "stock": ("INVENTAIRE STOCK MAGASIN", "SELECT code,designation,categorie,engin,zone,stock_initial,stock_min,pu_da,(COALESCE(stock_initial,0)*COALESCE(pu_da,0)) as val_tot,site,remarque FROM stock_pieces ORDER BY categorie,designation", ["Code","Désignation","Catégorie","Engin","Zone","Stock Init.","Stock Min","P.U (DA)","Valeur (DA)","Site","Remarque"], [5,6,7,8]),
                        "br": ("BONS DE RÉCEPTION (BR)", "SELECT num_br,date_br,fournisseur,num_bc,num_bl,designation,quantite,pu_ht,montant_ht,montant_tva,montant_ttc,mode_paiement,statut_validation FROM br_reception ORDER BY id DESC", ["N° BR","Date BR","Fournisseur","N° BC","N° BL","Désignation","Qté","P.U HT","Montant HT","TVA","Total TTC (DA)","Paiement","Statut"], [6,7,8,9,10]),
                        "bc": ("BONS DE COMMANDE (BC)", "SELECT num_bc,date_bc,fournisseur,designation,quantite,pu_ht,montant_ht,statut FROM bc_commandes ORDER BY id DESC", ["N° BC","Date BC","Fournisseur","Désignation","Qté","P.U HT","Montant HT (DA)","Statut"], [4,5,6]),
                        "bs": ("BONS DE SORTIE ATELIER (BS)", "SELECT num_bs,date_bs,num_om,type_mvt,designation,quantite,pu_da,beneficiaire,immatriculation,site,remarque FROM sorties_atelier ORDER BY id DESC", ["N° BS","Date","N° OM","Type","Désignation","Qté","P.U (DA)","Bénéficiaire","Matricule","Site","Remarque"], [5,6]),
                        "flotte": ("PARC FLOTTE & MATÉRIEL", "SELECT categorie,immatriculation,type_engin,capacite,proprietaire,site_actuel,date_scanner,date_assurance,date_certificat,statut FROM flotte ORDER BY categorie,type_engin", ["Catégorie","Immatriculation","Type Engin","Capacité","Propriétaire","Site Actuel","Scanner","Assurance","Certificat Levage","Statut"], []),
                        "clients": ("SUIVI CLIENTS & CRÉANCES", "SELECT nom,telephone,nif,rc,total_debit,total_credit,(COALESCE(total_debit,0)-COALESCE(total_credit,0)) as solde FROM clients ORDER BY solde DESC", ["Client","Téléphone","NIF","RC","Total Débit (DA)","Total Crédit (DA)","Solde Restant (DA)"], [4,5,6]),
                        "fournisseurs": ("FOURNISSEURS", "SELECT nom,telephone,specialite,total_debit,total_credit,(COALESCE(total_debit,0)-COALESCE(total_credit,0)) as solde FROM fournisseurs ORDER BY nom", ["Fournisseur","Téléphone","Spécialité","Débit (DA)","Crédit (DA)","Solde (DA)"], [3,4,5]),
                        "soustraitants": ("SOUS-TRAITANTS", "SELECT nom,telephone,total_debit,total_credit,(COALESCE(total_debit,0)-COALESCE(total_credit,0)) as solde FROM sous_traitants ORDER BY solde DESC", ["Sous-Traitant","Téléphone","Débit (DA)","Crédit (DA)","Solde Restant (DA)"], [2,3,4]),
                        "om": ("ORDRES DE MISSION (OM)", "SELECT num_om,date_le,nom_prenom,profession,destination,objet,date_depart,date_retour,moyen_transport,matricule,num_bs_lie FROM ordres_mission ORDER BY id DESC", ["N° OM","Date","Nom & Prénom","Fonction","Destination","Objet","Départ","Retour","Moyen","Matricule","BS Lié"], []),
                        "pointage": ("POINTAGE CLIENTS (ENTP)", "SELECT num_bc,mois,site_tp,num_facture,etat_facture,immatriculation,proprietaire,nbr_jours,tarif_jour,standby_montant,penalite,net_ht_reel,gasoil,remarque FROM pointage_clients ORDER BY id DESC", ["N° BC","Mois","Site TP","N° Facture","État","Matricule","Propriétaire","Jours","Tarif/Jour","Stand-by (+40%)","Pénalité (DA)","Total Net HT (DA)","Gasoil (DA)","Remarque"], [7,8,9,10,11,12]),
                        "rh": ("PERSONNEL RH (PCPAIE)", "SELECT matricule,nom,prenom,num_cnas,compte_cnas,departement,poste,site_actuel,engin_affecte,systeme_travail,salaire_base,rib_ccp,statut FROM personnel_rh ORDER BY site_actuel,nom", ["Matricule","Nom","Prénom","N° CNAS","Compte CNAS","Département","Poste","Site Actuel","Engin","Système","Salaire Base","RIB / CCP","Statut"], [10]),
                        "pcpaie": ("EXPORT COMPLET PCPAIE (DLG)", "SELECT matricule,nom,prenom,date_naissance,lieu_naissance,num_cnas,situation_fam,nb_enfants,adresse,telephone,rib_ccp,date_entree,contrat,departement,poste,salaire_base,site_actuel,compte_cnas,statut FROM personnel_rh ORDER BY matricule", ["MATRICULE","NOM","PRENOM","DATE_NAISS","LIEU_NAISS","NUM_CNAS","SIT_FAM","NB_ENF","ADRESSE","TEL","RIB_CCP","DATE_ENTREE","CONTRAT","DEPT","POSTE","SALAIRE_BASE","SITE","COMPTE_CNAS","STATUT"], [7,15]),
                        "paie": ("HISTORIQUE PAIE MENSUELLE", "SELECT mois,categorie,nom,prenom,fonction,sal_mensuel,jours_p,jours_cr,jours_a,frais_voyage,retenue,avance,net_a_payer,rib_ccp,compte_cnas FROM paie_mensuelle ORDER BY mois,categorie,nom", ["Mois","Catégorie","Nom","Prénom","Site / Fonction","Sal. Mensuel","J. P","J. CR","J. A","Voyage","Retenue","Avance","Net à Payer (DA)","RIB / CCP","CNAS"], [5,6,7,8,9,10,11,12]),
                    }
                    if etype not in mod_map:
                        return self._send_json({"error": f"Export XLSX inconnu: {etype}"}, 404)
                    title_s, sql_q, hdrs, ncols_i = mod_map[etype]
                    raw_rows = conn.execute(sql_q).fetchall()
                    out_rows = [[(float(v) if ci in ncols_i and v not in (None,"") else ("" if v is None else v)) for ci, v in enumerate(r)] for r in raw_rows]
                    tot_row = None
                    if out_rows and ncols_i:
                        tot_row = ["TOTAL" if i == 0 else (f"{len(out_rows)} lignes" if i == 1 else "") for i in range(len(hdrs))]
                        er = 4 + len(out_rows) - 1
                        for ci in ncols_i:
                            col_l = chr(65 + ci) if ci < 26 else ""
                            if col_l:
                                tot_row[ci] = f"=SUM({col_l}4:{col_l}{er})"
                    xlsx = build_styled_xlsx([{
                        "name": etype.upper()[:31],
                        "title": f"SARL EL HOUDA TRANS — {title_s}",
                        "subtitle": f"Hassi Messaoud • Export Excel Formaté (.xlsx) • {len(out_rows)} enregistrements • {today_str()}",
                        "headers": hdrs,
                        "rows": out_rows,
                        "num_cols": ncols_i,
                        "total_row": tot_row
                    }])
                    return self._send_xlsx(f"EL_HOUDA_{etype.upper()}_{today_str().replace('/','-')}.xlsx", xlsx)
            finally:
                conn.close()

        if path.startswith("/api/export/"):
            etype = path.split("/")[3].lower()
            conn = get_db()
            try:
                if not self._require_auth(conn):
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)
                if etype == "pcpaie":
                    rows = conn.execute("SELECT matricule,nom,prenom,date_naissance,lieu_naissance,num_cnas,cin_permis,situation_fam,nb_enfants,adresse,telephone,rib_ccp,date_entree,contrat,departement,poste,salaire_base,systeme_travail,compte_cnas,statut FROM personnel_rh ORDER BY matricule").fetchall()
                    return self._send_csv("Export_PCPAIE_EL_HOUDA_TRANS.csv",
                                          ["MATRICULE","NOM","PRENOM","DATE_NAISSANCE","LIEU_NAISSANCE","NUM_CNAS","CIN_PERMIS","SITUATION_FAM","NB_ENFANTS","ADRESSE","TELEPHONE","RIB_CCP","DATE_ENTREE","CONTRAT","DEPARTEMENT","FONCTION","SALAIRE_BASE","SYSTEME_TRAVAIL","COMPTE_CNAS","STATUT"],
                                          [list(r) for r in rows])
                elif etype == "virements_ccp":
                    rows = conn.execute("SELECT mois,categorie,nom,prenom,fonction,rib_ccp,compte_cnas,net_a_payer FROM paie_mensuelle WHERE net_a_payer>0 ORDER BY categorie,nom").fetchall()
                    return self._send_csv("Virements_CCP_Banque_EL_HOUDA.csv",
                                          ["MOIS","CATEGORIE","NOM","PRENOM","FONCTION","RIB_CCP","COMPTE_CNAS","NET_A_PAYER_DA"],
                                          [list(r) for r in rows])
                elif etype == "stock_archive":
                    rows = conn.execute("SELECT code,designation,categorie,engin,zone,stock_initial,entrees,sorties,retours,stock_final,stock_min,pu_da,valeur_totale,alerte,date_cloture FROM stock_archive_2026 ORDER BY id ASC").fetchall()
                    return self._send_csv("Archive_Stock_2026_EL_HOUDA_TRANS.csv",
                                          ["CODE","DESIGNATION","CATEGORIE","ENGIN","ZONE","STOCK_INITIAL","ENTREES","SORTIES","RETOURS","STOCK_FINAL","STOCK_MIN","PU_DA","VALEUR_TOTALE","STATUT","DATE_CLOTURE"],
                                          [list(r) for r in rows])
                elif etype == "stock":
                    items = get_stock_rows(conn)
                    return self._send_csv("Stock_EL_HOUDA_TRANS.csv",
                                          ["CODE","DESIGNATION","CATEGORIE","ZONE","STOCK_INITIAL","ENTREES","SORTIES","RETOURS","STOCK_FINAL","STOCK_MIN","PU_DA","VALEUR_TOTALE","STATUT"],
                                          [[x["code"],x["designation"],x["categorie"],x["zone"],x["stock_initial"],x["entrees"],x["sorties"],x["retours"],x["stock_final"],x["stock_min"],x["pu_da"],x["valeur_totale"],x["alerte"]] for x in items])
                elif etype.startswith("inventaire_"):
                    inv_id = int(etype.split("_")[1])
                    rows = conn.execute("SELECT code_piece,designation,zone,pu_da,stock_theorique,stock_physique,ecart,valeur_ecart,observation FROM inventaire_lignes WHERE inventaire_id=? ORDER BY code_piece", (inv_id,)).fetchall()
                    return self._send_csv(f"Inventaire_{inv_id}_EL_HOUDA.csv",
                                          ["CODE","DESIGNATION","ZONE","PU_DA","STOCK_THEORIQUE","STOCK_PHYSIQUE","ECART","VALEUR_ECART_DA","OBSERVATION"],
                                          [list(r) for r in rows])
                elif etype == "factures":
                    rows = conn.execute("SELECT num_facture,date_facture,client,num_contrat,lieu_site,designation,montant_ht,regime_tva,montant_tva,regime_rg,retenue_garantie,net_a_payer,statut FROM factures_clients ORDER BY id DESC").fetchall()
                    return self._send_csv("Factures_Clients_2026_EL_HOUDA.csv",
                                          ["NUM_FACTURE","DATE","CLIENT","CONTRAT","SITE","DESIGNATION","MONTANT_HT","TVA_FLAG","MONTANT_TVA","RG_FLAG","RETENUE_GARANTIE","NET_A_PAYER","STATUT"],
                                          [list(r) for r in rows])
            finally:
                conn.close()

        conn = get_db()
        try:
            auth = self._require_auth(conn)
            if not auth:
                return self._send_json({"ok": False, "error": "Session expirée. Veuillez vous reconnecter."}, 401)
            user, role, ip, _tok = auth

            if path == "/api/server_info":
                lan = get_lan_ip()
                return self._send_json({"lan_ip": lan, "port": ACTIVE_PORT, "url": f"http://{lan}:{ACTIVE_PORT}", "local_url": f"http://localhost:{ACTIVE_PORT}"})

            elif path == "/api/dashboard/overview":
                try:
                    _ensure_iso_stock_cols(conn)
                    _ensure_br_v44_cols(conn)
                    stock_items = get_stock_rows(conn)

                    q_init = round(sum(flt(x.get("stock_initial")) for x in stock_items), 2)
                    q_ent = round(sum(flt(x.get("entrees")) for x in stock_items), 2)
                    q_ret = round(sum(flt(x.get("retours")) for x in stock_items), 2)
                    q_sor = round(sum(flt(x.get("sorties")) for x in stock_items), 2)
                    q_fin = round(sum(flt(x.get("stock_final")) for x in stock_items), 2)

                    v_init = round(sum(flt(x.get("stock_initial")) * flt(x.get("pu_initial")) for x in stock_items), 2)
                    v_fin = round(sum(flt(x.get("valeur_totale")) for x in stock_items), 2)

                    cump_map = compute_cump_map(conn)
                    v_sor = 0.0
                    v_ret = 0.0
                    for r in conn.execute("SELECT UPPER(TRIM(designation)) AS d, UPPER(TRIM(type_mvt)) AS t, quantite FROM sorties_atelier WHERE COALESCE(stock_archived, 0)=0"):
                        k = r["d"]
                        q = flt(r["quantite"])
                        pu = flt(cump_map.get(k, 0.0))
                        if r["t"] == "RETOUR":
                            v_ret += q * pu
                        else:
                            v_sor += q * pu
                    v_sor = round(v_sor, 2)
                    v_ret = round(v_ret, 2)

                    br_val_fv = 0.0
                    br_val_att = 0.0
                    for r in conn.execute("SELECT montant_ht, montant_ttc, statut_validation FROM br_reception WHERE COALESCE(stock_archived, 0)=0"):
                        sv = up(r["statut_validation"])
                        if sv in ("FEU VERT FINANCE", "VALIDÉ - DIRECTION"):
                            br_val_fv += flt(r["montant_ttc"] or r["montant_ht"])
                        else:
                            br_val_att += flt(r["montant_ht"] or r["montant_ttc"])
                    br_val_fv = round(br_val_fv, 2)
                    br_val_att = round(br_val_att, 2)

                    by_zone_map = {}
                    by_cat_map = {}
                    for x in stock_items:
                        z = up(x.get("zone")) or "MAGASIN"
                        c = up(x.get("categorie")) or "NON CLASSÉ"
                        bz = by_zone_map.setdefault(z, {"zone": z, "qty": 0.0, "val": 0.0, "count": 0})
                        bz["qty"] = round(bz["qty"] + flt(x.get("stock_final")), 2)
                        bz["val"] = round(bz["val"] + flt(x.get("valeur_totale")), 2)
                        bz["count"] += 1

                        bc = by_cat_map.setdefault(c, {"categorie": c, "qty": 0.0, "val": 0.0, "count": 0})
                        bc["qty"] = round(bc["qty"] + flt(x.get("stock_final")), 2)
                        bc["val"] = round(bc["val"] + flt(x.get("valeur_totale")), 2)
                        bc["count"] += 1

                    by_zone = sorted(by_zone_map.values(), key=lambda i: i["val"], reverse=True)
                    by_cat = sorted(by_cat_map.values(), key=lambda i: i["val"], reverse=True)[:12]

                    cli_row = conn.execute("SELECT COALESCE(SUM(total_debit),0) AS d, COALESCE(SUM(total_credit),0) AS c FROM clients").fetchone()
                    cli_debit = round(flt(cli_row["d"]), 2)
                    cli_credit = round(flt(cli_row["c"]), 2)
                    cli_solde = round(max(0.0, cli_debit - cli_credit), 2)

                    fac_tot_ht = round(flt(conn.execute("SELECT COALESCE(SUM(montant_ht),0) FROM factures_clients").fetchone()[0]), 2)
                    fac_tot_net = round(flt(conn.execute("SELECT COALESCE(SUM(net_a_payer),0) FROM factures_clients").fetchone()[0]), 2)
                    fac_enc = round(flt(conn.execute("SELECT COALESCE(SUM(net_a_payer),0) FROM factures_clients WHERE UPPER(TRIM(statut))='ENCAISSÉE'").fetchone()[0]), 2)
                    fac_att = round(max(0.0, fac_tot_net - fac_enc), 2)

                    frn_init = conn.execute("SELECT COALESCE(SUM(total_achats_init),0) AS a, COALESCE(SUM(total_paye_init),0) AS p FROM fournisseurs").fetchone()
                    frn_pays = round(flt(frn_init["p"]) + flt(conn.execute("SELECT COALESCE(SUM(montant),0) FROM paiements_fournisseurs").fetchone()[0]), 2)
                    _ensure_v80_factures_fourn_table(conn)
                    ff_unpaid = round(flt(conn.execute("SELECT COALESCE(SUM(montant_ttc),0) FROM factures_fournisseurs WHERE UPPER(TRIM(statut_reglement))!='PAYÉE'").fetchone()[0]), 2)
                    frn_ach_tot = round(flt(frn_init["a"]) + br_val_fv + ff_unpaid, 2)
                    frn_reste = round(max(0.0, frn_ach_tot - frn_pays), 2)

                    st_row = conn.execute("SELECT COALESCE(SUM(total_prestations),0) AS p, COALESCE(SUM(total_reglements),0) AS r FROM sous_traitants").fetchone()
                    st_prest = round(flt(st_row["p"]), 2)
                    st_reg = round(flt(st_row["r"]), 2)
                    st_reste = round(max(0.0, st_prest - st_reg), 2)

                    paie_net = round(flt(conn.execute("SELECT COALESCE(SUM(net_a_payer),0) FROM paie_mensuelle").fetchone()[0]), 2)
                    nb_emp = conn.execute("SELECT COUNT(*) FROM personnel_rh WHERE statut='ACTIF'").fetchone()[0]

                    _all_fl = conn.execute("SELECT * FROM flotte").fetchall()
                    fl_rows = [r for r in _all_fl if up(r["statut"]) != "INTERNE" and "INFRASTRUCTURE" not in up(r["propriete"]) and up(r["immatriculation"]) not in ("MAGASIN", "ATELIER", "CAISSE PERSONNELLE", "PARC AUTO", "PARC ENGINS", "ADMIN", "BASE HMD")]
                    fl_total = len(fl_rows)
                    fl_propre = sum(1 for r in fl_rows if "PROPRE" in up(r["propriete"]) and "VÉHICULE" not in up(r["propriete"]))
                    fl_veh = sum(1 for r in fl_rows if "VÉHICULE" in up(r["propriete"]))
                    fl_st = sum(1 for r in fl_rows if "SOUS-TRAITANT" in up(r["propriete"]))
                    fl_actif = sum(1 for r in fl_rows if up(r["statut"]) == "ACTIF")
                    fl_arret = sum(1 for r in fl_rows if up(r["statut"]).startswith("ARR"))
                    fl_maint = sum(1 for r in fl_rows if "MAINT" in up(r["statut"]))
                    fl_panne = sum(1 for r in fl_rows if "PANNE" in up(r["statut"]))

                    doc_conf = doc_bien = doc_exp = doc_inc = 0
                    for r in fl_rows:
                        st_a = eval_doc_status(r["date_assur"], required=True)["statut"]
                        st_c = eval_doc_status(r["date_ct"], required=bool(r["ct_requis"] if r["ct_requis"] is not None else 1))["statut"]
                        st_x = eval_doc_status(r["date_cabex"], required=("VÉHICULE" not in up(r["propriete"])))["statut"]
                        sts = [st_a, st_c, st_x]
                        if "EXPIRÉ" in sts:
                            doc_exp += 1
                        elif "BIENTÔT" in sts:
                            doc_bien += 1
                        elif "NON RENSEIGNÉ" in sts:
                            doc_inc += 1
                        else:
                            doc_conf += 1

                    nb_om = conn.execute("SELECT COUNT(*) FROM ordres_mission").fetchone()[0]
                    nb_bs = conn.execute("SELECT COUNT(DISTINCT num_bs) FROM sorties_atelier WHERE COALESCE(stock_archived,0)=0").fetchone()[0]
                    nb_br = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE COALESCE(stock_archived,0)=0").fetchone()[0]
                    br_att = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE statut_validation='EN ATTENTE'").fetchone()[0]
                    br_fv = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE statut_validation IN ('FEU VERT FINANCE','VALIDÉ - DIRECTION') AND statut_paiement='NON PAYÉ'").fetchone()[0]

                    return self._send_json({
                        "ok": True,
                        "sidebar_counts": {
                            "br_attente": br_att,
                            "br_feu_vert": br_fv
                        },
                        "stock": {
                            "nb_articles": len(stock_items),
                            "nb_ok": sum(1 for x in stock_items if x["alerte"] == "OK"),
                            "nb_bas": sum(1 for x in stock_items if x["alerte"] == "BAS"),
                            "nb_rupture": sum(1 for x in stock_items if x["alerte"] == "RUPTURE"),
                            "nb_quarantaine": sum(1 for x in stock_items if "QUARANTAINE" in up(x.get("statut_conformite")) or "NON-CONFORME" in up(x.get("statut_conformite"))),
                            "q_init": q_init, "q_entrees": q_ent, "q_retours": q_ret, "q_sorties": q_sor, "q_final": q_fin,
                            "v_init": v_init, "v_entrees_fv": br_val_fv, "v_entrees_attente": br_val_att,
                            "v_sorties": v_sor, "v_retours": v_ret, "v_final": v_fin,
                            "nb_br": nb_br, "nb_bs": nb_bs, "br_att": br_att, "br_fv": br_fv,
                            "by_zone": by_zone, "by_cat": by_cat
                        },
                        "finance": {
                            "cli_debit": cli_debit, "cli_credit": cli_credit, "cli_solde": cli_solde,
                            "fac_ht": fac_tot_ht, "fac_net": fac_tot_net, "fac_enc": fac_enc, "fac_att": fac_att,
                            "frn_achats": frn_ach_tot, "frn_paye": frn_pays, "frn_reste": frn_reste, "ff_unpaid": ff_unpaid,
                            "st_prest": st_prest, "st_reg": st_reg, "st_reste": st_reste,
                            "paie_net": paie_net, "nb_emp": nb_emp
                        },
                        "flotte": {
                            "total": fl_total, "propre": fl_propre, "vehicules": fl_veh, "sous_traitants": fl_st,
                            "actif": fl_actif, "arret": fl_arret, "maintenance": fl_maint, "panne": fl_panne,
                            "doc_conforme": doc_conf, "doc_bientot": doc_bien, "doc_expire": doc_exp, "doc_incomplet": doc_inc,
                            "nb_om": nb_om
                        }
                    })
                except Exception as _e_ov:
                    return self._send_json({"ok": False, "error": str(_e_ov)}, 500)
            elif path == "/api/bootstrap":
                params = {}
                for r in conn.execute("SELECT type_param, valeur FROM parametres ORDER BY valeur"):
                    params.setdefault(r["type_param"], []).append(r["valeur"])
                stock_items = get_stock_rows(conn)
                tot_stock_val = round(sum(x["valeur_totale"] for x in stock_items), 2)
                _s_an = _compute_sorties_analytics(conn, "2026-11-28", "", "month")
                tot_sorties_val = _s_an["total_val"]
                nb_sorties_new = _s_an["nb_lignes"]
                nb_bs_new = _s_an["nb_bs"]
                low_stock = sum(1 for x in stock_items if x["alerte"] in ("RUPTURE", "BAS"))
                nb_flotte = conn.execute("SELECT COUNT(*) FROM flotte").fetchone()[0]
                nb_emp = conn.execute("SELECT COUNT(*) FROM personnel_rh WHERE statut='ACTIF'").fetchone()[0]
                br_att = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE statut_validation='EN ATTENTE'").fetchone()[0]
                br_fv = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE statut_validation IN ('FEU VERT FINANCE','VALIDÉ - DIRECTION') AND statut_paiement='NON PAYÉ'").fetchone()[0]
                cli_solde = conn.execute("SELECT COALESCE(SUM(total_debit - total_credit),0) FROM clients").fetchone()[0]
                st_solde = conn.execute("SELECT COALESCE(SUM(MAX(0, total_prestations - total_reglements)),0) FROM sous_traitants").fetchone()[0]
                fac_total = conn.execute("SELECT COALESCE(SUM(net_a_payer),0) FROM factures_clients").fetchone()[0]
                paie_total = conn.execute("SELECT COALESCE(SUM(net_a_payer),0) FROM paie_mensuelle").fetchone()[0]
                nb_om = conn.execute("SELECT COUNT(*) FROM ordres_mission").fetchone()[0]
                nb_bs = conn.execute("SELECT COUNT(DISTINCT num_bs) FROM sorties_atelier").fetchone()[0]
                nb_inv = conn.execute("SELECT COUNT(*) FROM inventaires").fetchone()[0]
                zones_val = {}
                for x in stock_items:
                    z = x["zone"] or "MAGASIN"
                    zones_val[z] = round(zones_val.get(z, 0.0) + x["valeur_totale"], 2)
                return self._send_json({
                    "params": params,
                    "kpis": {
                        "nb_stock": len(stock_items),
                        "tot_stock_val": tot_stock_val, "tot_sorties_val": tot_sorties_val, "nb_sorties_new": nb_sorties_new, "nb_bs_new": nb_bs_new,
                        "low_stock": low_stock,
                        "nb_flotte": nb_flotte,
                        "nb_emp": nb_emp,
                        "br_attente": br_att,
                        "br_feu_vert": br_fv,
                        "cli_solde": round(cli_solde, 2),
                        "st_solde": round(st_solde, 2),
                        "fac_total": round(fac_total, 2),
                        "paie_total": round(paie_total, 2),
                        "nb_om": nb_om,
                        "nb_bs": nb_bs,
                        "nb_inv": nb_inv,
                        "flotte_expires": sum(1 for x in enrich_flotte_rows(conn) if x["alerte_globale"] == "EXPIRÉ"),
                        "flotte_bientot": sum(1 for x in enrich_flotte_rows(conn) if x["alerte_globale"] == "BIENTÔT"),
                        "zones_val": sorted(zones_val.items(), key=lambda kv: -kv[1])[:8]
                    }
                })

            elif path == "/api/stock":
                return self._send_json(get_stock_rows(conn))

            elif path == "/api/stock/iso-audit":
                _ensure_iso_stock_cols(conn)
                rows = get_stock_rows(conn)
                total = len(rows)
                nb_conf = sum(1 for x in rows if up(x.get("statut_conformite") or "CONFORME") == "CONFORME")
                nb_quar = sum(1 for x in rows if "QUARANTAINE" in up(x.get("statut_conformite") or "") or "NON-CONFORME" in up(x.get("statut_conformite") or ""))
                nb_no_loc = sum(1 for x in rows if not str(x.get("emplacement_iso") or "").strip())
                nb_rupt = sum(1 for x in rows if up(x.get("alerte") or "") == "RUPTURE")
                nb_bas = sum(1 for x in rows if up(x.get("alerte") or "") == "BAS")
                tot_val = round(sum(flt(x.get("valeur_totale")) for x in rows), 2)
                quar_val = round(sum(flt(x.get("valeur_totale")) for x in rows if "QUARANTAINE" in up(x.get("statut_conformite") or "") or "NON-CONFORME" in up(x.get("statut_conformite") or "")), 2)
                return self._send_json({
                    "ok": True,
                    "standard": "ISO 9001 §8.5.2 / §8.6 / §8.7 — Traçabilité & Maîtrise des Produits Non Conformes",
                    "summary": {
                        "total_articles": total,
                        "conformes": nb_conf,
                        "non_conformes_quarantaine": nb_quar,
                        "sans_emplacement_iso": nb_no_loc,
                        "rupture": nb_rupt,
                        "stock_bas": nb_bas,
                        "valeur_totale_da": tot_val,
                        "valeur_quarantaine_da": quar_val
                    },
                    "items": rows
                })
            elif path == "/api/stock_archive":
                rows = [dict(r) for r in conn.execute("SELECT * FROM stock_archive_2026 ORDER BY id ASC")]
                return self._send_json(rows)

            elif path == "/api/flotte":
                try:
                    _ensure_v58_flotte_cols(conn)
                except Exception:
                    pass
                return self._send_json(enrich_flotte_rows(conn))

            elif path == "/api/flotte/consommation":
                immat = qs.get("immat", [""])[0]
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                d_du = parse_date_fr(du_s) if du_s else None
                d_au = parse_date_fr(au_s) if au_s else None
                k_target = norm_imm(immat)
                pu_map = get_piece_pu_map(conn)
                fl_lk = get_flotte_lookup(conn)
                fi = fl_lk.get(k_target, {})
                lignes = []
                tot_val, tot_qte = 0.0, 0.0
                for r in conn.execute("SELECT * FROM sorties_atelier ORDER BY id DESC"):
                    if norm_imm(r["immatriculation"]) != k_target:
                        continue
                    dt = parse_date_fr(r["date_bs"])
                    if d_du and dt and dt < d_du:
                        continue
                    if d_au and dt and dt > d_au:
                        continue
                    q = float(r["quantite"] or 0)
                    is_ret = (up(r["type_mvt"]) == "RETOUR")
                    q_net = -q if is_ret else q
                    pu = pu_map.get(up(r["designation"]), 0.0)
                    val = round(q_net * pu, 2)
                    tot_val += val
                    tot_qte += q_net
                    lignes.append({
                        "num_bs": r["num_bs"], "date_bs": r["date_bs"], "type_mvt": r["type_mvt"],
                        "designation": r["designation"], "quantite": q_net, "pu_da": pu, "valeur_da": val,
                        "beneficiaire": r["beneficiaire"], "site": r["site"]
                    })
                return self._send_json({
                    "immatriculation": immat,
                    "engin_nom": fi.get("nom_complet", ""),
                    "propriete": fi.get("propriete", ""),
                    "proprietaire_nom": fi.get("owner_label", ""),
                    "du": du_s, "au": au_s,
                    "nb_lignes": len(lignes),
                    "total_qte": round(tot_qte, 2),
                    "total_valeur_da": round(tot_val, 2),
                    "lignes": lignes
                })

            elif path == "/api/flotte/conducteurs":
                fid_q = qs.get("flotte_id", [""])[0].strip()
                cond_q = up(qs.get("conducteur", [""])[0])
                stat_q = up(qs.get("statut", [""])[0])
                du_s = qs.get("du", [""])[0].strip()
                au_s = qs.get("au", [""])[0].strip()
                d_du = parse_date_fr(du_s) if du_s else None
                d_au = parse_date_fr(au_s) if au_s else None
                today_d = datetime.date.today()

                sql = "SELECT * FROM flotte_conducteurs WHERE 1=1"
                params_q = []
                if fid_q and fid_q.isdigit():
                    sql += " AND flotte_id=?"
                    params_q.append(int(fid_q))
                if stat_q and stat_q != "TOUS":
                    sql += " AND UPPER(statut)=?"
                    params_q.append(stat_q)
                sql += " ORDER BY CASE WHEN statut='EN COURS' THEN 0 ELSE 1 END, id DESC"
                out_c = []
                for r in conn.execute(sql, params_q).fetchall():
                    d = dict(r)
                    if cond_q and cond_q not in up(d["conducteur_nom"]):
                        continue
                    # Period overlap check: [date_debut, date_fin or today] overlaps [d_du, d_au]
                    if d_du or d_au:
                        ds = parse_date_fr(d["date_debut"]) or datetime.date(2000, 1, 1)
                        de = parse_date_fr(d["date_fin"]) if d["date_fin"] else today_d
                        if d_au and ds > d_au:
                            continue
                        if d_du and de < d_du:
                            continue
                    out_c.append(d)
                return self._send_json(out_c)

            elif path.startswith("/api/flotte/") and path.endswith("/docs"):
                fid = int(path.split("/")[3])
                docs = [dict(r) for r in conn.execute("SELECT * FROM flotte_documents WHERE flotte_id=? ORDER BY CASE WHEN COALESCE(statut,'ACTIF')='ACTIF' THEN 0 ELSE 1 END, id DESC", (fid,))]
                return self._send_json(docs)

            
            elif path == "/api/fournisseurs":
                _apply_v95_fournisseurs_sync(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM fournisseurs ORDER BY total_achats_init DESC, nom ASC")]
                for f in rows:
                    nm = up(f["nom"])
                    init_ach = float(f.get("total_achats_init") or 0)
                    init_pay = float(f.get("total_paye_init") or 0)
                    br_ach = conn.execute("SELECT COALESCE(SUM(montant_ttc),0) FROM br_reception WHERE UPPER(fournisseur)=?", (nm,)).fetchone()[0]
                    new_pay = conn.execute("SELECT COALESCE(SUM(montant),0) FROM paiements_fournisseurs WHERE UPPER(fournisseur)=?", (nm,)).fetchone()[0]
                    nb_unp = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE UPPER(fournisseur)=? AND statut_paiement='NON PAYÉ'", (nm,)).fetchone()[0]
                    tot_ach = init_ach if (init_ach > 0 or init_pay > 0) else br_ach
                    tot_pay = init_pay + new_pay
                    f["total_achats"] = round(tot_ach, 2)
                    f["total_paye"] = round(tot_pay, 2)
                    f["reste_a_payer"] = round(max(0.0, tot_ach - tot_pay), 2)
                    f["avoir"] = round(max(0.0, tot_pay - tot_ach), 2)
                    f["br_non_payes"] = nb_unp
                _ensure_v80_factures_fourn_table(conn)
                for r in rows:
                    fnm = up(r.get("nom"))
                    if fnm:
                        ff_unpaid = conn.execute(
                            "SELECT COALESCE(SUM(montant_ttc),0) FROM factures_fournisseurs WHERE UPPER(TRIM(fournisseur))=? AND UPPER(COALESCE(statut_reglement,'NON PAYÉE'))!='PAYÉE'",
                            (fnm,)
                        ).fetchone()[0]
                        if float(ff_unpaid or 0) > 0:
                            r["total_achats"] = round(float(r.get("total_achats") or 0) + float(ff_unpaid), 2)
                            r["reste_a_payer"] = round(float(r.get("reste_a_payer") or 0) + float(ff_unpaid), 2)
                return self._send_json(rows)

            
            elif path == "/api/fournisseurs/factures":
                _ensure_v80_factures_fourn_table(conn)
                fourn = up(qs.get("nom", [""])[0])
                if fourn:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM factures_fournisseurs WHERE UPPER(TRIM(fournisseur))=? ORDER BY id DESC", (fourn,)).fetchall()]
                    if not rows:
                        rows = [dict(r) for r in conn.execute("SELECT * FROM factures_fournisseurs WHERE UPPER(TRIM(fournisseur)) LIKE ? ORDER BY id DESC", (f"%{fourn}%",)).fetchall()]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM factures_fournisseurs ORDER BY id DESC").fetchall()]
                return self._send_json(rows)

            elif path == "/api/etat_fournisseur":
                fourn = up(qs.get("nom", [""])[0])
                brs = {}
                for r in conn.execute("SELECT * FROM br_reception WHERE UPPER(fournisseur)=? ORDER BY id DESC", (fourn,)):
                    k = r["num_br"]
                    if k not in brs:
                        brs[k] = {"num_br": k, "date_br": r["date_br"], "num_bl": r["num_bl"], "mode_paiement": r["mode_paiement"],
                                  "statut_validation": r["statut_validation"], "statut_paiement": r["statut_paiement"], "ref_paiement": r["ref_paiement"], "total_ttc": 0.0, "nb_lignes": 0}
                    brs[k]["total_ttc"] = round(brs[k]["total_ttc"] + float(r["montant_ttc"] or 0), 2)
                    brs[k]["nb_lignes"] += 1
                pays = [dict(r) for r in conn.execute("SELECT * FROM paiements_fournisseurs WHERE UPPER(fournisseur)=? ORDER BY id DESC", (fourn,))]
                f_row = conn.execute("SELECT total_achats_init, total_paye_init FROM fournisseurs WHERE UPPER(TRIM(nom))=? LIMIT 1", (fourn,)).fetchone()
                init_ach = float(f_row["total_achats_init"] or 0) if f_row else 0.0
                init_pay = float(f_row["total_paye_init"] or 0) if f_row else 0.0
                br_ach = round(sum(b["total_ttc"] for b in brs.values()), 2)
                tot_ach = round(init_ach if (init_ach > 0 or init_pay > 0) else br_ach, 2)
                tot_pay = round(init_pay + sum(float(p["montant"] or 0) for p in pays), 2)
                _ensure_v80_factures_fourn_table(conn)
                ff_rows = [dict(r) for r in conn.execute("SELECT * FROM factures_fournisseurs WHERE UPPER(TRIM(fournisseur))=? ORDER BY id DESC", (fourn,)).fetchall()]
                ff_non_paye = round(sum(flt(x.get("montant_ttc")) for x in ff_rows if up(x.get("statut_reglement")) != "PAYÉE"), 2)
                tot_ach_with_ff = round(tot_ach + ff_non_paye, 2)
                return self._send_json({
                    "fournisseur": fourn,
                    "factures_fournisseur": ff_rows,
                    "total_achats": tot_ach_with_ff,
                    "total_paye": tot_pay,
                    "reste_a_payer": round(max(0.0, tot_ach_with_ff - tot_pay), 2),
                    "avoir": round(max(0.0, tot_pay - tot_ach), 2),
                    "brs": list(brs.values()),
                    "paiements": pays
                })

            elif path == "/api/bc/next":
                fourn = up(qs.get("fournisseur", [""])[0])
                if not fourn:
                    return self._send_json({"next_bc": ""})
                return self._send_json({"next_bc": next_bc_number(conn, fourn)})

            elif path == "/api/bc":
                _ensure_bc_v40_cols(conn)
                docs = {}
                for r in conn.execute("SELECT * FROM bc_commandes ORDER BY id DESC"):
                    rd = dict(r)
                    k = rd["num_bc"]
                    if k not in docs:
                        docs[k] = {
                            "num_bc": k, "date_bc": rd["date_bc"], "fournisseur": rd["fournisseur"],
                            "demandeur": rd["demandeur"], "objet": rd["objet"], "statut": rd["statut"],
                            "mode_paiement_note": rd.get("mode_paiement_note") or "",
                            "prestataire_libre": int(rd.get("prestataire_libre") or 0),
                            "is_service_bc": 1 if (int(rd.get("prestataire_libre") or 0) == 1 or "SERVICE" in up(rd.get("type_ligne"))) else 0,
                            "total_ht": 0.0, "lignes": []
                        }
                    q = flt(rd.get("quantite"))
                    pu = flt(rd.get("pu_ht"))
                    mht = flt(rd.get("montant_ht")) or round(q * pu, 2)
                    docs[k]["total_ht"] = round(docs[k]["total_ht"] + mht, 2)
                    docs[k]["lignes"].append({
                        "type_ligne": rd.get("type_ligne") or "PIÈCE",
                        "designation": rd["designation"], "quantite": q,
                        "pu_ht": pu, "montant_ht": mht, "remarque": rd["remarque"]
                    })
                return self._send_json(list(docs.values()))

            elif path == "/api/br":
                _ensure_br_v44_cols(conn)
                docs = {}
                for r in conn.execute("SELECT * FROM br_reception ORDER BY id DESC"):
                    rd = dict(r)
                    k = rd["num_br"]
                    if k not in docs:
                        docs[k] = {"num_br": k, "date_br": rd["date_br"], "fournisseur": rd["fournisseur"], "num_bc": rd["num_bc"],
                                   "num_bl": rd["num_bl"], "mode_paiement": rd["mode_paiement"], "tva_19": rd["tva_19"],
                                   "mode_paiement_note": rd.get("mode_paiement_note") or "",
                                   "is_service_br": 1 if "SERVICE" in up(rd.get("type_ligne")) else 0,
                                   "statut_validation": rd["statut_validation"], "statut_paiement": rd["statut_paiement"],
                                   "ref_paiement": rd["ref_paiement"], "total_ttc": 0.0, "lignes": []}
                    docs[k]["total_ttc"] = round(docs[k]["total_ttc"] + float(rd["montant_ttc"] or 0), 2)
                    docs[k]["lignes"].append({
                        "type_ligne": rd.get("type_ligne") or "PIÈCE",
                        "designation": rd["designation"], "quantite": rd["quantite"],
                        "pu_ht": rd["pu_ht"], "montant_ttc": rd["montant_ttc"]
                    })
                return self._send_json(list(docs.values()))

            elif path == "/api/bs":
                fl_lk = get_flotte_lookup(conn)
                docs = {}
                for r in conn.execute("SELECT * FROM sorties_atelier ORDER BY id DESC"):
                    k = r["num_bs"]
                    if k not in docs:
                        docs[k] = {"num_bs": k, "date_bs": r["date_bs"], "num_om": r["num_om"], "type_mvt": r["type_mvt"],
                                   "beneficiaire": r["beneficiaire"],
                                   "frais_mo": float(r["frais_mo"] or 0), "frais_transport": float(r["frais_transport"] or 0),
                                   "frais_autres": float(r["frais_autres"] or 0), "lignes": []}
                    fi = fl_lk.get(norm_imm(r["immatriculation"]))
                    docs[k]["lignes"].append({
                        "designation": r["designation"], "quantite": r["quantite"], "pu_da": float(r["pu_da"] or 0),
                        "immatriculation": r["immatriculation"],
                        "engin_nom": fi["nom_complet"] if fi else "",
                        "engin_proprietaire": fi["owner_label"] if fi else "",
                        "site": r["site"], "remarque": r["remarque"]
                    })
                return self._send_json(list(docs.values()))

            elif path == "/api/om":
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM ordres_mission ORDER BY id DESC")])

            elif path == "/api/sous_traitants":
                try:
                    _sync_v62_flotte_sous_traitants(conn)
                except Exception:
                    pass
                rows = [dict(r) for r in conn.execute("SELECT * FROM sous_traitants ORDER BY nom ASC")]
                for r in rows:
                    p, rg = float(r["total_prestations"] or 0), float(r["total_reglements"] or 0)
                    r["reste_a_payer"] = round(max(0.0, p - rg), 2)
                    r["avoir"] = round(max(0.0, rg - p), 2)
                    r["statut"] = "À PAYER" if r["reste_a_payer"] > 0 else ("AVANCE" if r["avoir"] > 0 else "SOLDÉ")
                st_flotte_map = _get_st_flotte_links(conn)
                for r in rows:
                    sn = up(r.get("nom"))
                    engs = list(st_flotte_map.get(sn, []))
                    if not engs and len(sn) >= 3:
                        for ok_k, ok_list in st_flotte_map.items():
                            if ok_k != sn and (sn in ok_k or ok_k in sn):
                                engs.extend(ok_list)
                    r["engins_lies"] = engs
                    r["nb_engins"] = len(engs)
                return self._send_json(rows)

            elif path == "/api/clients":
                try:
                    _apply_v57_finance_sync(conn, force=False)
                except Exception:
                    pass
                rows = [dict(r) for r in conn.execute("SELECT * FROM clients ORDER BY nom ASC")]
                for r in rows:
                    d, cr = float(r["total_debit"] or 0), float(r["total_credit"] or 0)
                    r["solde"] = round(d - cr, 2)
                    r["taux"] = round((cr / d * 100.0) if d > 0 else 0.0, 1)
                    r["statut"] = "SOLDÉ" if r["solde"] <= 0 else "À ENCAISSER"
                return self._send_json(rows)


            elif path.startswith("/api/factures/") and path.endswith("/links"):
                fid_str = path[len("/api/factures/"):-len("/links")].strip("/")
                conn.execute("""CREATE TABLE IF NOT EXISTS facture_documents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, facture_id INTEGER, num_facture TEXT,
                    doc_type TEXT, ref_doc TEXT, date_doc TEXT, montant REAL DEFAULT 0,
                    notes TEXT, filename TEXT, data_b64 TEXT, created_at TEXT)""")
                fac = conn.execute("SELECT * FROM factures_clients WHERE id=?", (fid_str,)).fetchone()
                if not fac:
                    fac = conn.execute("SELECT * FROM factures_clients WHERE UPPER(num_facture)=?", (up(fid_str),)).fetchone()
                if not fac:
                    return self._send_json({"error": "Facture introuvable"}, 404)
                fac_d = dict(fac)
                nf = up(fac_d.get("num_facture"))
                nf_short = nf.split("/")[0].lstrip("0") if "/" in nf else nf
                cli = up(fac_d.get("client"))
                site = up(fac_d.get("lieu_site"))
                des = up(fac_d.get("designation")) + " " + up(fac_d.get("lignes_json"))

                # 1. Cheques & Paiements from client_operations
                cheques = []
                if nf:
                    ops_rows = conn.execute(
                        "SELECT * FROM client_operations WHERE UPPER(description) LIKE ? OR UPPER(observation) LIKE ? ORDER BY id DESC",
                        (f"%{nf}%", f"%{nf}%")
                    ).fetchall()
                    cheques = [dict(r) for r in ops_rows]
                if not cheques and cli:
                    # Also check recent credit/cheque ops for this client mentioning short number
                    ops_rows = conn.execute(
                        "SELECT * FROM client_operations WHERE UPPER(client) LIKE ? AND (COALESCE(credit,0) > 0 OR UPPER(description) LIKE '%CHEQ%' OR UPPER(description) LIKE '%VIR%' OR UPPER(observation) LIKE '%CHEQ%') ORDER BY id DESC LIMIT 15",
                        (f"%{cli[:12]}%",)
                    ).fetchall()
                    for r in ops_rows:
                        rd = dict(r)
                        blob = up(rd.get("description")) + " " + up(rd.get("observation"))
                        if nf in blob or (nf_short and len(nf_short) >= 2 and nf_short in blob):
                            cheques.append(rd)

                # 2. Pointages Clients
                pointages = [dict(r) for r in conn.execute(
                    "SELECT * FROM pointage_clients WHERE UPPER(num_facture)=? OR UPPER(num_facture) LIKE ? ORDER BY id DESC",
                    (nf, f"%{nf}%")
                ).fetchall()]

                # Extract possible matricules from designation/lignes/pointages
                mats = set(re.findall(r'\d{3,6}-\d{3}-\d{2}', des))
                for pt in pointages:
                    if pt.get("immatriculation"):
                        mats.add(up(pt["immatriculation"]))

                # 3. BS (Sorties Atelier) matching site or matricule
                bs_list = []
                seen_bs = set()
                for mat in list(mats)[:5]:
                    for r in conn.execute("SELECT id, num_bs, date_bs, num_om, designation, quantite, beneficiaire, immatriculation, site FROM sorties_atelier WHERE UPPER(immatriculation) LIKE ? ORDER BY id DESC LIMIT 15", (f"%{mat}%",)).fetchall():
                        if r["id"] not in seen_bs:
                            seen_bs.add(r["id"]); bs_list.append(dict(r))
                if site and len(site) >= 3:
                    for r in conn.execute("SELECT id, num_bs, date_bs, num_om, designation, quantite, beneficiaire, immatriculation, site FROM sorties_atelier WHERE UPPER(site) LIKE ? ORDER BY id DESC LIMIT 15", (f"%{site}%",)).fetchall():
                        if r["id"] not in seen_bs:
                            seen_bs.add(r["id"]); bs_list.append(dict(r))

                # 4. OM (Ordres de Mission) matching site or matricule
                om_list = []
                seen_om = set()
                for mat in list(mats)[:5]:
                    for r in conn.execute("SELECT id, num_om, date_le, nom_prenom, destination, matricule, num_bs_lie FROM ordres_mission WHERE UPPER(matricule) LIKE ? ORDER BY id DESC LIMIT 10", (f"%{mat}%",)).fetchall():
                        if r["id"] not in seen_om:
                            seen_om.add(r["id"]); om_list.append(dict(r))
                if site and len(site) >= 3:
                    for r in conn.execute("SELECT id, num_om, date_le, nom_prenom, destination, matricule, num_bs_lie FROM ordres_mission WHERE UPPER(destination) LIKE ? ORDER BY id DESC LIMIT 10", (f"%{site}%",)).fetchall():
                        if r["id"] not in seen_om:
                            seen_om.add(r["id"]); om_list.append(dict(r))

                # 5. Manual attached documents (Cheques, BS, Attachements, PDF...)
                docs = [dict(r) for r in conn.execute(
                    "SELECT * FROM facture_documents WHERE facture_id=? OR UPPER(num_facture)=? ORDER BY id DESC",
                    (fac_d["id"], nf)
                ).fetchall()]

                return self._send_json({
                    "facture": fac_d,
                    "cheques": cheques,
                    "pointages": pointages,
                    "bs": bs_list[:20],
                    "om": om_list[:15],
                    "docs": docs
                })

            elif path == "/api/factures":
                try:
                    _apply_v57_finance_sync(conn, force=False)
                except Exception:
                    pass
                def _fsk(d):
                    m = re.match(r'^(\d+)\s*/\s*(\d{2,4})(.*)$', up(d.get("num_facture")))
                    if m:
                        y = int(m.group(2))
                        if y < 100: y += 2000
                        return (y, int(m.group(1)), m.group(3))
                    return (0, 0, up(d.get("num_facture")))
                rows_f = [dict(r) for r in conn.execute("SELECT * FROM factures_clients")]
                rows_f.sort(key=_fsk, reverse=True)
                return self._send_json(rows_f)

            elif path == "/api/contrats":
                try:
                    _ensure_v60_contrats_cols(conn)
                    _ensure_v65_cols(conn)
                except Exception:
                    pass
                today = datetime.date.today()
                rows = [dict(r) for r in conn.execute("SELECT * FROM contrats_clients ORDER BY id ASC")]
                for r in rows:
                    d0 = parse_date_fr(r["date_debut"])
                    if d0:
                        df = d0 + datetime.timedelta(days=int(r["duree_jours"] or 0) + int(r["jours_supp"] or 0))
                        rem = (df - today).days
                        r["date_fin"] = df.strftime("%d/%m/%Y")
                        r["jours_restants"] = rem
                        if up(r["suivi"]) in ("RENOUVELÉ", "CLÔTURÉ"):
                            r["statut"] = up(r["suivi"])
                        elif rem < 0:
                            r["statut"] = "EXPIRÉ"
                        elif rem <= 15:
                            r["statut"] = "URGENT"
                        elif rem <= 60:
                            r["statut"] = "ÉCHÉANCE PROCHE"
                        else:
                            r["statut"] = "ACTIF"
                    else:
                        r["date_fin"] = "-"
                        r["jours_restants"] = 0
                        r["statut"] = "ACTIF"
                return self._send_json(rows)

            elif path == "/api/pointage":
                _ensure_pointage_v46_cols(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM pointage_clients ORDER BY id DESC")]
                for r in rows:
                    if float(r.get("net_ht_reel") or 0) > 0:
                        r["total_net_ht"] = round(float(r["net_ht_reel"]), 2)
                    else:
                        r["total_net_ht"] = round(float(r["nbr_jours"] or 0) * float(r["tarif_jour"] or 0) + float(r.get("standby_montant") or 0) - float(r["penalite"] or 0), 2)
                return self._send_json(rows)

            elif path == "/api/rh/import-bulk":
                _ensure_v190_rh_cols(conn)
                rows_in = data.get("rows") or []
                mode_dup = up(data.get("duplicate_mode")) or "UPDATE"
                if not isinstance(rows_in, list) or not rows_in:
                    return self._send_json({"ok": False, "error": "Aucune ligne valide à importer"}, 400)

                inserted, updated, skipped = 0, 0, 0
                for idx_r, r in enumerate(rows_in):
                    mat = str(r.get("matricule") or "").strip()
                    nom = up(r.get("nom"))
                    pre = up(r.get("prenom"))
                    if not nom or not pre:
                        skipped += 1
                        continue
                    existing = None
                    if mat:
                        existing = conn.execute("SELECT * FROM personnel_rh WHERE TRIM(matricule)=?", (mat,)).fetchone()
                    if not existing:
                        existing = conn.execute("SELECT * FROM personnel_rh WHERE UPPER(TRIM(nom))=? AND UPPER(TRIM(prenom))=?", (nom, pre)).fetchone()

                    poste_v = up(r.get("poste")) or "AGENT"
                    dept_v = up(r.get("departement")) or "EXPLOITATION"
                    site_v = up(r.get("site_actuel")) or "BASE HMD"
                    sys_v = up(r.get("systeme_travail")) or "4x4 (28J/28J)"
                    tel_v = str(r.get("telephone") or "").strip()
                    cnas_v = str(r.get("num_cnas") or "").strip()
                    cin_v = str(r.get("cin_permis") or "").strip()
                    rib_v = str(r.get("rib_ccp") or "").strip()
                    dt_ent = str(r.get("date_entree") or today_str()).strip()
                    sb_v = max(0.0, flt(r.get("salaire_base") or 24000))
                    exp_p = str(r.get("date_exp_permis") or "").strip()
                    exp_m = str(r.get("date_exp_visite_med") or "").strip()
                    exp_h = str(r.get("date_exp_habilit") or "").strip()
                    r685_v = max(0.0, flt(r.get("r685_montant") or 0))

                    if existing:
                        if mode_dup == "SKIP":
                            skipped += 1
                            continue
                        ex_d = dict(existing)
                        conn.execute("""UPDATE personnel_rh SET
                            matricule=COALESCE(NULLIF(?,''), matricule),
                            poste=COALESCE(NULLIF(?,''), poste),
                            departement=COALESCE(NULLIF(?,''), departement),
                            site_actuel=COALESCE(NULLIF(?,''), site_actuel),
                            systeme_travail=COALESCE(NULLIF(?,''), systeme_travail),
                            telephone=COALESCE(NULLIF(?,''), telephone),
                            num_cnas=COALESCE(NULLIF(?,''), num_cnas),
                            cin_permis=COALESCE(NULLIF(?,''), cin_permis),
                            rib_ccp=COALESCE(NULLIF(?,''), rib_ccp),
                            salaire_base=CASE WHEN ?>0 THEN ? ELSE salaire_base END,
                            date_exp_permis=COALESCE(NULLIF(?,''), date_exp_permis),
                            date_exp_visite_med=COALESCE(NULLIF(?,''), date_exp_visite_med),
                            date_exp_habilit=COALESCE(NULLIF(?,''), date_exp_habilit),
                            r685_montant=CASE WHEN ?>0 THEN ? ELSE r685_montant END
                            WHERE id=?""",
                            (mat, poste_v, dept_v, site_v, sys_v, tel_v, cnas_v, cin_v, rib_v, sb_v, sb_v, exp_p, exp_m, exp_h, r685_v, r685_v, ex_d["id"])
                        )
                        updated += 1
                    else:
                        if not mat:
                            cnt = conn.execute("SELECT COUNT(*) FROM personnel_rh").fetchone()[0] + 1
                            mat = f"EMP-{cnt:03d}"
                        conn.execute("""INSERT INTO personnel_rh
                            (matricule, nom, prenom, num_cnas, cin_permis, telephone, rib_ccp, date_entree, contrat, departement, poste, salaire_base, systeme_travail, engin_affecte, site_actuel, derniere_affectation, statut, compte_cnas, date_exp_permis, date_exp_visite_med, date_exp_habilit, r685_montant)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                            (mat, nom, pre, cnas_v, cin_v, tel_v, rib_v, dt_ent, "CDI", dept_v, poste_v, sb_v, sys_v, "AUCUN / FIXE", site_v, site_v, "ACTIF", "CNAS 67", exp_p, exp_m, exp_h, r685_v)
                        )
                        inserted += 1

                log_audit(conn, user, role, "IMPORT MASSE RH", "PERSONNEL_RH", f"+{inserted}/~{updated}", f"Import CSV/Excel : {inserted} ajoutés, {updated} mis à jour, {skipped} ignorés", ip)
                conn.commit()
                return self._send_json({"ok": True, "inserted": inserted, "updated": updated, "skipped": skipped})

            elif path == "/api/rh":
                _ensure_v190_rh_cols(conn)
                if qs.get("payroll_only", ["0"])[0] in ("1", "true", "True"):
                    return self._send_json(_get_payroll_rh_employees(conn))
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM personnel_rh ORDER BY nom ASC, prenom ASC")])

            elif path == "/api/rh/pcpaie/export":
                _ensure_v190_rh_cols(conn)
                mois_f = up(qs.get("mois", [""])[0])
                cat_f = up(qs.get("categorie", [""])[0])
                sql = "SELECT * FROM paie_mensuelle WHERE 1=1"
                params = []
                if mois_f:
                    sql += " AND UPPER(TRIM(mois))=?"
                    params.append(mois_f)
                if cat_f:
                    sql += " AND UPPER(TRIM(categorie))=?"
                    params.append(cat_f)
                sql += " ORDER BY nom ASC, prenom ASC"
                rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
                # Map matricules from personnel_rh if missing in paie_mensuelle
                emp_by_name = {}
                for er in conn.execute("SELECT matricule, nom, prenom, rib_ccp FROM personnel_rh").fetchall():
                    k = f"{up(er['nom'])}|{up(er['prenom'])}"
                    emp_by_name[k] = dict(er)

                lines_csv = [
                    "MATRICULE;NOM;PRENOM;FONCTION;CATEGORIE;MOIS;SALAIRE_BASE_R030;JOURS_TRAVAILLES;CONGE_RECUP;ABSENCES;HEURES_SUPP;RUBRIQUE_R685;RELIQUAT;FRAIS_VOYAGE;RETENUES;AVANCE;NET_A_PAYER;RIB_CCP;COMPTE_CNAS"
                ]
                for r in rows:
                    k = f"{up(r.get('nom'))}|{up(r.get('prenom'))}"
                    emp_ref = emp_by_name.get(k, {})
                    mat_str = str(r.get("matricule") or emp_ref.get("matricule") or "").strip()
                    rib_str = str(r.get("rib_ccp") or emp_ref.get("rib_ccp") or "").strip()
                    row_vals = [
                        mat_str,
                        str(r.get("nom") or ""),
                        str(r.get("prenom") or ""),
                        str(r.get("fonction") or ""),
                        str(r.get("categorie") or ""),
                        str(r.get("mois") or ""),
                        f"{flt(r.get('sal_mensuel')):.2f}",
                        f"{flt(r.get('jours_p')):.2f}",
                        f"{flt(r.get('jours_cr')):.2f}",
                        f"{flt(r.get('jours_a')):.2f}",
                        f"{flt(r.get('heures_supp')):.2f}",
                        f"{flt(r.get('r685')):.2f}",
                        f"{flt(r.get('reliquat')):.2f}",
                        f"{flt(r.get('frais_voyage')):.2f}",
                        f"{flt(r.get('retenue')):.2f}",
                        f"{flt(r.get('avance')):.2f}",
                        f"{flt(r.get('net_a_payer')):.2f}",
                        rib_str,
                        str(r.get("compte_cnas") or "")
                    ]
                    lines_csv.append(";".join(v.replace(";", ",") for v in row_vals))

                csv_bytes = ("\ufeff" + "\r\n".join(lines_csv)).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/csv; charset=utf-8")
                self.send_header("Content-Disposition", 'attachment; filename="export_pcpaie_alhoda.csv"')
                self.send_header("Content-Length", str(len(csv_bytes)))
                self.end_headers()
                self.wfile.write(csv_bytes)
                return

            elif path == "/api/period-reports/unified":
                rtype = qs.get("report_type", ["ENGIN_CONSO"])[0]
                sc = qs.get("scope", ["ALL"])[0]
                targs = qs.get("targets", [""])[0]
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                return self._send_json(_compute_unified_period_report(conn, rtype, sc, targs, du_s, au_s))

            elif path == "/api/period-reports/st-consumption":
                st_nm = qs.get("sous_traitant", [""])[0]
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                return self._send_json(_compute_st_period_consumption(conn, st_nm, du_s, au_s))

            elif path == "/api/period-reports/suppliers-finance":
                sc = qs.get("scope", ["SINGLE"])[0]
                nm = qs.get("nom", [""])[0]
                grp = qs.get("group", [""])[0]
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                return self._send_json(_compute_suppliers_period_finance(conn, sc, nm, grp, du_s, au_s))

            elif path == "/api/diagnostics/report":
                auth_info = self._require_auth(conn)
                if not auth_info:
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)
                cur_user, cur_role, _, _ = auth_info
                recent_audit = []
                try:
                    arows = conn.execute(
                        "SELECT id, date_heure, utilisateur, role, action, module, reference, details FROM journal_audit ORDER BY id DESC LIMIT 100"
                    ).fetchall()
                    recent_audit = [dict(x) for x in arows]
                except Exception:
                    recent_audit = []
                return self._send_json({
                    "ok": True,
                    "version": "v191",
                    "generated_at": now_str(),
                    "user": cur_user,
                    "role": cur_role,
                    "caisse_admin_solde": _compute_caisse_admin_balance(conn),
                    "audit_entries": recent_audit
                })

            elif path == "/api/rh/payroll-employees":
                return self._send_json(_get_payroll_rh_employees(conn))



            elif path == "/api/analytics/sorties":
                d_from = (qs.get("date_from", ["2026-11-28"])[0] or "").strip()
                d_to = (qs.get("date_to", [""])[0] or "").strip()
                grp = (qs.get("group", ["month"])[0] or "month").strip().lower()
                if grp not in ("week", "month", "year"):
                    grp = "month"
                return self._send_json(_compute_sorties_analytics(conn, d_from, d_to, grp))







            elif path == "/api/sites/add":
                s = up(data.get("site") or data.get("valeur"))
                if not s:
                    return self._send_json({"ok": False, "error": "Nom du site requis"}, 400)
                added = _save_site_param(conn, s)
                conn.commit()
                sites = [r["valeur"] for r in conn.execute("SELECT valeur FROM parametres WHERE type_param='SITE' ORDER BY valeur").fetchall()]
                return self._send_json({"ok": True, "added": added, "site": s, "sites": sites})

            elif path == "/api/finance/sync-v57":
                res = _apply_v57_finance_sync(conn, force=bool(data.get("force", True)))
                return self._send_json(res)

            elif path == "/api/rh/tp-zones/save":
                _ensure_v55_tp_zones(conn)
                st = up(data.get("site_tp"))
                if not st:
                    return self._send_json({"ok": False, "error": "Nom du TP requis"}, 400)
                zn = int(data.get("zone") or 1)
                dl = int(data.get("delai_jours") or zn)
                lbl = str(data.get("region_label") or "").strip()
                ts = today_str()
                conn.execute(
                    "INSERT OR REPLACE INTO tp_zones (site_tp, zone, delai_jours, region_label, updated_at) VALUES (?,?,?,?,?)",
                    (st, zn, dl, lbl, ts)
                )
                conn.commit()
                return self._send_json({"ok": True, "site_tp": st, "zone": zn, "delai_jours": dl, "region_label": lbl, "updated_at": ts})

            elif path == "/api/rh/releves/swap-pair":
                _ensure_v51_releves_equipes(conn)
                eq_id = int(data.get("id"))
                dt = str(data.get("date_releve") or today_str()).strip()
                motif = str(data.get("motif") or "Relève 2×2 normale").strip()
                row = conn.execute("SELECT * FROM releves_equipes WHERE id=?", (eq_id,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Site introuvable"}, 404)
                r = dict(row)
                # Swap: old conge -> new actif (entrants), old actif -> new conge (sortants)
                new_a1, new_a1_t = r["conge1"], r["conge1_tel"]
                new_a2, new_a2_t = r["conge2"], r["conge2_tel"]
                new_c1, new_c1_t = r["actif1"], r["actif1_tel"]
                new_c2, new_c2_t = r["actif2"], r["actif2_tel"]
                nxt = _add_days_ddmmyyyy(dt, 28)
                conn.execute("""
                    UPDATE releves_equipes
                    SET actif1=?, actif1_tel=?, actif2=?, actif2_tel=?,
                        conge1=?, conge1_tel=?, conge2=?, conge2_tel=?,
                        last_releve_date=?, next_releve_date=?, notes=?
                    WHERE id=?
                """, (new_a1, new_a1_t, new_a2, new_a2_t, new_c1, new_c1_t, new_c2, new_c2_t, dt, nxt, motif, eq_id))
                mois_lbl = _fr_month_label(dt)
                jour_lbl = _fr_day_name(dt)
                if new_a1 or new_c1:
                    conn.execute(
                        "INSERT INTO releves_grutiers (mois, site_tp, jour, date_releve, entrant, sortant) VALUES (?,?,?,?,?,?)",
                        (mois_lbl, r["site_tp"], jour_lbl, dt, new_a1, new_c1)
                    )
                if new_a2 or new_c2:
                    conn.execute(
                        "INSERT INTO releves_grutiers (mois, site_tp, jour, date_releve, entrant, sortant) VALUES (?,?,?,?,?,?)",
                        (mois_lbl, r["site_tp"], jour_lbl, dt, new_a2, new_c2)
                    )
                conn.commit()
                updated = dict(conn.execute("SELECT * FROM releves_equipes WHERE id=?", (eq_id,)).fetchone())
                return self._send_json({"ok": True, "equipe": updated})

            elif path == "/api/rh/releves/replace-driver":
                _ensure_v51_releves_equipes(conn)
                eq_id = int(data.get("id"))
                slot = str(data.get("slot") or "").strip()
                if slot not in ("actif1", "actif2", "conge1", "conge2"):
                    return self._send_json({"ok": False, "error": "Slot invalide"}, 400)
                new_name = up(data.get("new_name"))
                new_tel = str(data.get("new_tel") or "").strip()
                reason = str(data.get("reason") or "Remplacement").strip()
                dt = str(data.get("date_releve") or today_str()).strip()
                row = conn.execute("SELECT * FROM releves_equipes WHERE id=?", (eq_id,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Site introuvable"}, 404)
                r = dict(row)
                old_name = r[slot] or ""
                if not new_tel:
                    new_tel = _find_phone(new_name, _build_phone_lookup(conn))
                conn.execute(
                    f"UPDATE releves_equipes SET {slot}=?, {slot}_tel=?, notes=? WHERE id=?",
                    (new_name, new_tel, f"[{dt}] {old_name} -> {new_name} ({reason})", eq_id)
                )
                conn.execute(
                    "INSERT INTO releves_grutiers (mois, site_tp, jour, date_releve, entrant, sortant) VALUES (?,?,?,?,?,?)",
                    (_fr_month_label(dt), r["site_tp"], _fr_day_name(dt), dt, f"{new_name} [{reason}]", old_name)
                )
                conn.commit()
                updated = dict(conn.execute("SELECT * FROM releves_equipes WHERE id=?", (eq_id,)).fetchone())
                return self._send_json({"ok": True, "equipe": updated})

            elif path == "/api/rh/releves/equipes/save":
                _ensure_v51_releves_equipes(conn)
                eq_id = data.get("id")
                st = up(data.get("site_tp"))
                if not st:
                    return self._send_json({"ok": False, "error": "Nom du site requis"}, 400)
                dt = str(data.get("last_releve_date") or today_str()).strip()
                nxt = str(data.get("next_releve_date") or _add_days_ddmmyyyy(dt, 28)).strip()
                vals = (
                    st, up(data.get("client_nom") or "ENTP"), str(data.get("client_tel") or "").strip(),
                    up(data.get("actif1")), str(data.get("actif1_tel") or "").strip(),
                    up(data.get("actif2")), str(data.get("actif2_tel") or "").strip(),
                    up(data.get("conge1")), str(data.get("conge1_tel") or "").strip(),
                    up(data.get("conge2")), str(data.get("conge2_tel") or "").strip(),
                    dt, nxt, str(data.get("notes") or "").strip()
                )
                if eq_id:
                    conn.execute("""
                        UPDATE releves_equipes
                        SET site_tp=?, client_nom=?, client_tel=?,
                            actif1=?, actif1_tel=?, actif2=?, actif2_tel=?,
                            conge1=?, conge1_tel=?, conge2=?, conge2_tel=?,
                            last_releve_date=?, next_releve_date=?, notes=?
                        WHERE id=?
                    """, vals + (int(eq_id),))
                else:
                    conn.execute("""
                        INSERT OR REPLACE INTO releves_equipes
                        (site_tp, client_nom, client_tel, actif1, actif1_tel, actif2, actif2_tel, conge1, conge1_tel, conge2, conge2_tel, last_releve_date, next_releve_date, notes)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """, vals)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/badges":
                _ensure_v50_badges_tables(conn)
                st_row = conn.execute("SELECT logo, stamp, expiry, suffix FROM badges_settings WHERE id=1").fetchone()
                settings = dict(st_row) if st_row else None
                rows = [dict(r) for r in conn.execute("SELECT * FROM badges_rh ORDER BY updated DESC, id DESC")]
                return self._send_json({"settings": settings, "badges": rows})

            elif path == "/api/rh/tenues":
                _auto_import_v49_seed(conn)
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM tenues_securite ORDER BY id DESC")])

            elif path == "/api/admin/caisse":
                _auto_import_v49_seed(conn)
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM caisse_admin ORDER BY id DESC")])





            elif path == "/api/sous-traitants/statement":
                sid = qs.get("id", [""])[0]
                snom = qs.get("nom", [""])[0]
                mode = up(qs.get("mode", ["ALL"])[0]) or "ALL"
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                res = _compute_st_statement(conn, sid or None, snom, mode, du_s, au_s)
                if not res:
                    return self._send_json({"ok": False, "error": "Sous-traitant introuvable"}, 404)
                return self._send_json(res)

            elif path == "/api/sous-traitants/locations":
                _ensure_v63_st_tables(conn)
                snom = up(qs.get("nom", [""])[0])
                if snom:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM soustraitant_locations WHERE UPPER(TRIM(sous_traitant))=? ORDER BY id DESC", (snom,)).fetchall()]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM soustraitant_locations ORDER BY id DESC LIMIT 200").fetchall()]
                return self._send_json(rows)

            elif path == "/api/studio/badges":
                _ensure_v50_badges_tables(conn)
                rows = [dict(r) for r in conn.execute("SELECT id, num, name, job, blood, expiry, print_count, last_printed_at FROM badges_rh ORDER BY print_count DESC, name ASC").fetchall()]
                return self._send_json(rows)

            elif path == "/api/studio/releves-equipes":
                _ensure_v51_releves_equipes(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM releves_equipes ORDER BY site_tp ASC").fetchall()]
                return self._send_json(rows)


            elif path == "/api/rh/drivers-availability":
                _ensure_v51_releves_equipes(conn)
                emps = [dict(r) for r in conn.execute("SELECT * FROM personnel_rh ORDER BY nom ASC, prenom ASC").fetchall()]
                busy_sites = {}
                for eq in conn.execute("SELECT site_tp, actif1, actif2 FROM releves_equipes").fetchall():
                    for k in ("actif1", "actif2"):
                        nm_k = up(eq[k])
                        if nm_k:
                            busy_sites[nm_k] = f"SUR SITE ({eq['site_tp']})"
                for fc in conn.execute("SELECT conducteur_nom, immatriculation, poste_equipe FROM flotte_conducteurs WHERE statut='EN COURS'").fetchall():
                    nm_k = up(fc["conducteur_nom"])
                    if nm_k and nm_k not in busy_sites:
                        busy_sites[nm_k] = f"AFFECTÉ ({fc['immatriculation']})"

                out = []
                for e in emps:
                    full_nm = f"{up(e.get('nom'))} {up(e.get('prenom'))}".strip()
                    st_emp = up(e.get("statut") or "ACTIF")
                    poste = up(e.get("poste") or "")
                    reason = ""
                    available = True
                    if st_emp not in ("ACTIF", ""):
                        available = False
                        reason = f"STATUT : {st_emp}"
                    elif full_nm in busy_sites:
                        available = False
                        reason = busy_sites[full_nm]
                    else:
                        # Partial token match against busy_sites
                        for b_nm, b_rsn in busy_sites.items():
                            if len(full_nm) >= 5 and (full_nm in b_nm or b_nm in full_nm):
                                available = False
                                reason = b_rsn
                                break
                    out.append({
                        "id": e.get("id"),
                        "matricule": e.get("matricule") or "",
                        "nom_complet": full_nm,
                        "poste": poste,
                        "telephone": e.get("telephone") or "",
                        "statut_rh": st_emp or "ACTIF",
                        "available": available,
                        "reason": reason
                    })
                return self._send_json(out)


            elif path == "/api/coffre/personnes":
                _ensure_v74_coffre_tables(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM coffre_personnes ORDER BY CASE WHEN UPPER(type_compte)='MAGASINIER' THEN 0 ELSE 1 END, nom_complet ASC").fetchall()]
                for p in rows:
                    mvs = conn.execute("SELECT type_mvt, montant FROM coffre_mouvements WHERE personne_id=?", (p["id"],)).fetchall()
                    pris = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) == "SORTIE_COFFRE")
                    rendu = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) in ("RETOUR_ESPECES", "JUSTIFICATIF_MAGASIN"))
                    just = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) == "JUSTIFICATIF_MAGASIN")
                    ret_esp = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) == "RETOUR_ESPECES")
                    p["total_pris"] = round(pris, 2)
                    p["total_rendu"] = round(rendu, 2)
                    p["total_justificatifs"] = round(just, 2)
                    p["total_retour_especes"] = round(ret_esp, 2)
                    p["solde_en_cours"] = round(pris - rendu, 2)
                return self._send_json(rows)

            elif path == "/api/coffre/mouvements":
                _ensure_v74_coffre_tables(conn)
                pid = qs.get("personne_id", [""])[0]
                if pid:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM coffre_mouvements WHERE personne_id=? ORDER BY id DESC", (int(pid),)).fetchall()]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM coffre_mouvements ORDER BY id DESC LIMIT 200").fetchall()]
                return self._send_json(rows)

            elif path == "/api/avances_employes":
                _ensure_v159_caisse_tables(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM avances_employes ORDER BY id DESC").fetchall()]
                for r in rows:
                    r["reste_a_deduire"] = round(max(0.0, float(r.get("montant_total") or 0) - float(r.get("montant_deduit") or 0)), 2)
                return self._send_json(rows)

            elif path == "/api/caisses/overview":
                _ensure_v193_caisses_tables(conn)
                caisse_soc = [dict(r) for r in conn.execute("SELECT * FROM caisse_admin ORDER BY id DESC").fetchall()]
                avances = [dict(r) for r in conn.execute("SELECT * FROM avances_employes ORDER BY id DESC").fetchall()]
                for a in avances:
                    a["reste_a_deduire"] = round(max(0.0, float(a.get("montant_total") or 0) - float(a.get("montant_deduit") or 0)), 2)
                resto_ops = [dict(r) for r in conn.execute("SELECT * FROM compte_restaurant_ops ORDER BY id DESC").fetchall()]
                bv_ops = [dict(r) for r in conn.execute("SELECT * FROM caisse_base_vie_ops ORDER BY id DESC").fetchall()]
                mag_ops = [dict(r) for r in conn.execute("SELECT * FROM caisse_magasinier_ops ORDER BY id DESC").fetchall()]

                soc_rec = round(sum(flt(x.get("recette")) for x in caisse_soc), 2)
                soc_dep = round(sum(flt(x.get("depense")) for x in caisse_soc), 2)
                soc_solde = round(soc_rec - soc_dep, 2)

                bv_rec = round(sum(flt(x.get("recette")) for x in bv_ops), 2)
                bv_dep = round(sum(flt(x.get("depense")) for x in bv_ops), 2)
                bv_solde = round(bv_rec - bv_dep, 2)

                resto_tot = round(sum(flt(x.get("montant")) for x in resto_ops), 2)

                open_mag = [x for x in mag_ops if up(x.get("statut") or "OUVERT") == "OUVERT"]
                mag_remis = round(sum(flt(x.get("montant")) for x in open_mag if up(x.get("type_op")) == "FONDS_REMIS"), 2)
                mag_just = round(sum(flt(x.get("montant")) for x in open_mag if up(x.get("type_op")) == "DEPENSE_JUSTIF"), 2)
                mag_rendu = round(sum(flt(x.get("montant")) for x in open_mag if up(x.get("type_op")) == "ESPECES_RENDUES"), 2)
                mag_ecart = round(mag_remis - mag_just - mag_rendu, 2)
                active_cycle = next((x.get("cycle_id") for x in open_mag if x.get("cycle_id")), "CYCLE-001")

                return self._send_json({
                    "ok": True,
                    "caisse_societe": {"recettes": soc_rec, "depenses": soc_dep, "solde": soc_solde, "items": caisse_soc},
                    "avances_employes": {"reste_total": round(sum(x["reste_a_deduire"] for x in avances), 2), "items": avances},
                    "compte_restaurant": {"total": resto_tot, "items": resto_ops},
                    "caisse_base_vie": {"recettes": bv_rec, "depenses": bv_dep, "solde": bv_solde, "items": bv_ops},
                    "regie_magasinier": {
                        "cycle_actif": active_cycle,
                        "fonds_remis": mag_remis,
                        "justificatifs": mag_just,
                        "especes_rendues": mag_rendu,
                        "ecart_reliquat": mag_ecart,
                        "items": mag_ops
                    }
                })

            elif path == "/api/avances_employes/reconcile":
                _ensure_v193_caisses_tables(conn)
                rep = _avance_reconcile_report(conn)
                return self._send_json({"ok": True, "items": rep,
                                        "a_regulariser": sum(1 for x in rep if x["statut"] == "A_REGULARISER"),
                                        "sans_avance": sum(1 for x in rep if x["statut"] == "SANS_AVANCE")})

            elif path == "/api/avances_employes/mois-summary":
                _ensure_v193_caisses_tables(conn)
                open_avs = [dict(r) for r in conn.execute("SELECT * FROM avances_employes WHERE statut='EN COURS' ORDER BY id ASC").fetchall()]
                by_emp = {}
                for oa in open_avs:
                    mat = str(oa.get("matricule") or "").strip()
                    nom_c = up(oa.get("nom_complet"))
                    key = mat if mat else nom_c
                    reste = round(max(0.0, float(oa.get("montant_total") or 0) - float(oa.get("montant_deduit") or 0)), 2)
                    if reste <= 0.009:
                        continue
                    if key not in by_emp:
                        by_emp[key] = {"matricule": mat, "nom_complet": nom_c, "total_reste": 0.0, "avances": []}
                    by_emp[key]["total_reste"] = round(by_emp[key]["total_reste"] + reste, 2)
                    by_emp[key]["avances"].append({"id": oa["id"], "date_op": oa["date_op"], "reste": reste})
                return self._send_json({"ok": True, "summary": list(by_emp.values())})

            elif path == "/api/avances_employes/en_cours":
                _ensure_v159_caisse_tables(conn)
                nom_q = up(qs.get("nom", [""])[0])
                rows = [dict(r) for r in conn.execute("SELECT * FROM avances_employes WHERE statut='EN COURS' ORDER BY id ASC").fetchall()]
                if nom_q:
                    rows = [r for r in rows if up(r.get("nom_complet")) == nom_q or nom_q in up(r.get("nom_complet"))]
                tot_reste = round(sum(max(0.0, float(r.get("montant_total") or 0) - float(r.get("montant_deduit") or 0)) for r in rows), 2)
                return self._send_json({"ok": True, "reste_total": tot_reste, "items": rows})

            elif path == "/api/caisse_magasinier":
                _ensure_v159_caisse_tables(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM caisse_magasinier_ops ORDER BY id DESC").fetchall()]
                return self._send_json(rows)

            elif path == "/api/rh/tp-zones":
                _ensure_v55_tp_zones(conn)
                rows = [dict(r) for r in conn.execute("SELECT * FROM tp_zones ORDER BY site_tp ASC")]
                return self._send_json(rows)

            elif path == "/api/rh/releves/equipes":
                _ensure_v51_releves_equipes(conn)
                equipes = [dict(r) for r in conn.execute("SELECT * FROM releves_equipes ORDER BY site_tp ASC")]
                history = [dict(r) for r in conn.execute("SELECT * FROM releves_grutiers ORDER BY id DESC LIMIT 200")]
                lookup = _build_phone_lookup(conn)
                drivers = [{"nom": k, "tel": v} for k, v in sorted(lookup.items())]
                return self._send_json({"equipes": equipes, "history": history, "drivers": drivers})

            elif path == "/api/rh/releves":
                _auto_import_v49_seed(conn)
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM releves_grutiers ORDER BY id DESC")])

            elif path == "/api/pointage-paie":
                _ensure_pointage_paie_table(conn)
                mois = (qs.get("mois", [""])[0] or "").strip()
                months = [r["mois_code"] for r in conn.execute("SELECT DISTINCT mois_code FROM pointage_paie_mensuel ORDER BY mois_code DESC").fetchall()]
                if not mois:
                    mois = months[0] if months else "2026-11"
                rows = [dict(r) for r in conn.execute("SELECT * FROM pointage_paie_mensuel WHERE mois_code=? ORDER BY site_affectation, nom, prenom", (mois,)).fetchall()]
                return self._send_json({"mois": mois, "mois_label": _mois_label(mois), "months": months, "rows": rows})

            elif path == "/api/paie":
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM paie_mensuelle ORDER BY categorie, nom ASC")])

            elif path == "/api/inventaires":
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM inventaires ORDER BY id DESC")])

            elif path.startswith("/api/inventaires/"):
                inv_id = int(path.split("/")[3])
                inv = dict(conn.execute("SELECT * FROM inventaires WHERE id=?", (inv_id,)).fetchone())
                lignes = [dict(r) for r in conn.execute("SELECT * FROM inventaire_lignes WHERE inventaire_id=? ORDER BY code_piece ASC", (inv_id,))]
                return self._send_json({"inventaire": inv, "lignes": lignes})

            elif path == "/api/audit":
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Accès réservé à la Direction"}, 403)
                return self._send_json([dict(r) for r in conn.execute("SELECT * FROM journal_audit ORDER BY id DESC LIMIT 250")])

            elif path == "/api/backups":
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Accès réservé à la Direction"}, 403)
                ensure_daily_backup()
                return self._send_json({"dir": BACKUPS_DIR, "backups": list_backups()})

            elif path.startswith("/api/backups/download/"):
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Accès réservé à la Direction"}, 403)
                fn = unquote(path[len("/api/backups/download/"):])
                fpath = safe_join(BACKUPS_DIR, fn)
                if fpath and os.path.isfile(fpath) and fpath.endswith(".db"):
                    with open(fpath, "rb") as bf:
                        bdata = bf.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/octet-stream")
                    self.send_header("Content-Disposition", f'attachment; filename="{os.path.basename(fpath)}"')
                    self.send_header("Content-Length", str(len(bdata)))
                    self.end_headers()
                    self.wfile.write(bdata)
                    return
                self.send_error(404)
                return

            elif path == "/api/utilisateurs":
                if role != "DIRECTEUR":
                    return self._send_json({"ok": False, "error": "Accès réservé au Directeur"}, 403)
                _ensure_v72_users_schema(conn)
                out_u = []
                for r in conn.execute("SELECT * FROM utilisateurs ORDER BY id ASC").fetchall():
                    d = dict(r)
                    d["modules"] = _resolve_user_modules_v72(conn, r)
                    out_u.append(d)
                return self._send_json(out_u)

            elif path == "/api/presets":
                scope = str(qs.get("scope", [""])[0]).strip()
                if scope:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM user_presets WHERE UPPER(utilisateur)=? AND scope=? ORDER BY is_default DESC, id DESC", (up(user), scope))]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM user_presets WHERE UPPER(utilisateur)=? ORDER BY scope, is_default DESC, id DESC", (up(user),))]
                for r in rows:
                    try: r["config"] = json.loads(r["config_json"])
                    except Exception: r["config"] = {}
                return self._send_json(rows)

            elif path == "/api/governance/settings":
                return self._send_json({"ok": True, "settings": _get_governance_settings(conn)})

            elif path == "/api/undo/last":
                row = conn.execute("SELECT id, date_heure, utilisateur, action_label, table_name, undo_type FROM undo_history WHERE undone=0 ORDER BY id DESC LIMIT 1").fetchone()
                return self._send_json({"has_undo": bool(row), "item": dict(row) if row else None})

            elif path == "/api/chat/messages":
                auth_info = self._require_auth(conn)
                if not auth_info:
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)
                cur_user, cur_role, _, _ = auth_info
                cur_u_up = up(cur_user)
                _ensure_v189_chat_schema(conn)
                _ensure_v72_users_schema(conn)

                since_id = int(flt(qs.get("since_id", ["0"])[0]))
                peer = up(qs.get("peer", ["TOUS"])[0]) or "TOUS"

                users_rows = conn.execute(
                    "SELECT utilisateur, role, metier FROM utilisateurs WHERE statut='ACTIF' ORDER BY utilisateur ASC"
                ).fetchall()
                active_users = [
                    {"utilisateur": r["utilisateur"], "role": r["role"] or "", "metier": r["metier"] or ""}
                    for r in users_rows
                ]

                rows = conn.execute(
                    "SELECT * FROM chat_messages WHERE id > ? ORDER BY id DESC LIMIT 120",
                    (since_id,)
                ).fetchall()
                rows = list(reversed(rows))

                all_recent = conn.execute(
                    "SELECT * FROM chat_messages ORDER BY id DESC LIMIT 150"
                ).fetchall()
                unread_count = 0
                for r in all_recent:
                    rd = dict(r)
                    s_up = up(rd.get("sender"))
                    rec_up = up(rd.get("recipient")) or "TOUS"
                    if s_up == cur_u_up:
                        continue
                    if rec_up != "TOUS" and rec_up != cur_u_up:
                        continue
                    try:
                        rlist = [up(x) for x in json.loads(rd.get("read_by_json") or "[]")]
                    except Exception:
                        rlist = []
                    if cur_u_up not in rlist:
                        unread_count += 1

                msgs_out = []
                for r in rows:
                    rd = dict(r)
                    s_up = up(rd.get("sender"))
                    rec_up = up(rd.get("recipient")) or "TOUS"
                    # Visible if broadcast (TOUS) or user is sender or user is recipient
                    if rec_up != "TOUS" and s_up != cur_u_up and rec_up != cur_u_up:
                        continue
                    if peer != "TOUS":
                        if not ((s_up == cur_u_up and rec_up == peer) or (s_up == peer and rec_up == cur_u_up)):
                            continue
                    else:
                        if rec_up != "TOUS":
                            continue
                    try:
                        rlist = [up(x) for x in json.loads(rd.get("read_by_json") or "[]")]
                    except Exception:
                        rlist = []
                    msgs_out.append({
                        "id": rd["id"],
                        "sender": rd["sender"],
                        "sender_role": rd.get("sender_role") or "",
                        "recipient": rd.get("recipient") or "TOUS",
                        "channel": rd.get("channel") or "GENERAL",
                        "message": rd.get("message") or "",
                        "ref_type": rd.get("ref_type") or "",
                        "ref_code": rd.get("ref_code") or "",
                        "created_at": rd.get("created_at") or "",
                        "is_read": (s_up == cur_u_up) or (cur_u_up in rlist)
                    })

                return self._send_json({
                    "ok": True,
                    "current_user": cur_user,
                    "current_role": cur_role,
                    "users": active_users,
                    "messages": msgs_out,
                    "unread_count": unread_count
                })

            elif path == "/api/undo/history":
                rows = [dict(r) for r in conn.execute("SELECT id, date_heure, utilisateur, action_label, table_name, undo_type FROM undo_history WHERE undone=0 ORDER BY id DESC LIMIT 25").fetchall()]
                return self._send_json({"ok": True, "items": rows})
            elif path == "/api/fournisseurs/ops":
                try:
                    _apply_v95_fournisseurs_sync(conn)
                except Exception:
                    pass
                fourn = up(qs.get("nom", [""])[0])
                v95_ops = []
                try:
                    sp95 = os.path.join(os.path.dirname(os.path.abspath(__file__)), "v95_fournisseurs_propre_v2.json")
                    if os.path.exists(sp95):
                        with open(sp95, "r", encoding="utf-8") as fp:
                            v95_ops = (json.load(fp) or {}).get("operations") or []
                except Exception:
                    v95_ops = []

                if fourn and v95_ops:
                    toks = [t for t in re.split(r'[^A-Z0-9]+', fourn) if len(t) >= 3 and t not in ("SARL", "EURL", "ETS", "SPA", "SNC", "HMD")]
                    matched_v95 = [dict(x) for x in v95_ops if up(x.get("fournisseur")) == fourn]
                    if not matched_v95 and toks:
                        matched_v95 = [dict(x) for x in v95_ops if any(t in up(x.get("fournisseur")) for t in toks)]
                    if matched_v95:
                        for r in matched_v95:
                            r["num_fact"] = str(r.get("num_fact") or "-").strip() or "-"
                            r["date_op"] = str(r.get("date_op") or "-").strip() or "-"
                            r["date_reglement"] = str(r.get("date_reglement") or "-").strip() or "-"
                            r["observation"] = str(r.get("observation") or "").strip()
                        return self._send_json(list(reversed(matched_v95))[:250])

                try:
                    if fourn:
                        rows = [dict(r) for r in conn.execute("SELECT * FROM fournisseur_operations WHERE UPPER(fournisseur) LIKE ? ORDER BY id DESC LIMIT 250", (f"%{fourn}%",))]
                    else:
                        rows = [dict(r) for r in conn.execute("SELECT * FROM fournisseur_operations ORDER BY id DESC LIMIT 300")]
                except Exception:
                    rows = []
                return self._send_json(rows)
            elif path == "/api/sous_traitants/ops":
                st_n = up(qs.get("nom", [""])[0])
                if st_n:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM soustraitant_operations WHERE UPPER(sous_traitant) LIKE ? ORDER BY id DESC LIMIT 250", (f"%{st_n}%",))]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM soustraitant_operations ORDER BY id DESC LIMIT 300")]
                return self._send_json(rows)

            elif path == "/api/clients/statement":
                cid = qs.get("id", [""])[0]
                cnom = qs.get("nom", [""])[0]
                sc = up(qs.get("scope", ["SINGLE"])[0]) or "SINGLE"
                targs = qs.get("targets", [""])[0]
                mode = up(qs.get("mode", ["ALL"])[0]) or "ALL"
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                res = _compute_client_period_statement(conn, cid or None, cnom, sc, targs, mode, du_s, au_s)
                if not res:
                    return self._send_json({"ok": False, "error": "Client introuvable"}, 404)
                return self._send_json(res)

            elif path == "/api/fournisseurs/statement":
                fid = qs.get("id", [""])[0]
                fnom = qs.get("nom", [""])[0]
                sc = up(qs.get("scope", ["SINGLE"])[0]) or "SINGLE"
                targs = qs.get("targets", [""])[0]
                mode = up(qs.get("mode", ["ALL"])[0]) or "ALL"
                du_s = qs.get("du", [""])[0]
                au_s = qs.get("au", [""])[0]
                res = _compute_supplier_period_statement(conn, fid or None, fnom, sc, targs, mode, du_s, au_s)
                if not res:
                    return self._send_json({"ok": False, "error": "Fournisseur introuvable"}, 404)
                return self._send_json(res)

            elif path == "/api/clients/ops":
                cli_n = up(qs.get("nom", [""])[0])
                if cli_n:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM client_operations WHERE UPPER(client) LIKE ? ORDER BY id DESC LIMIT 250", (f"%{cli_n}%",))]
                else:
                    rows = [dict(r) for r in conn.execute("SELECT * FROM client_operations ORDER BY id DESC LIMIT 300")]
                return self._send_json(rows)

            else:
                self.send_error(404)
        finally:
            conn.close()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self._read_json()
        ip = self.client_address[0]

        conn = get_db()
        try:
            if path == "/api/login":
                _ensure_v72_users_schema(conn)
                u = up(data.get("utilisateur"))
                p = str(data.get("mot_de_passe", "")).strip()
                row = conn.execute("SELECT * FROM utilisateurs WHERE UPPER(TRIM(utilisateur))=? AND mot_de_passe=? AND statut='ACTIF'", (u, p)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Identifiants incorrects ou compte désactivé"}, 401)
                rl = row["role"]
                mods = _resolve_user_modules_v72(conn, row)
                tok = secrets.token_hex(32)
                exp = time.time() + 86400  # 24h session
                conn.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))
                conn.execute("INSERT INTO sessions (token, utilisateur, role, created_at, expires_at) VALUES (?,?,?,?,?)",
                             (tok, row["utilisateur"], rl, now_str(), exp))
                log_audit(conn, u, rl, "CONNEXION", "SYSTÈME", rl, f"CONNEXION DEPUIS {ip}", ip)
                conn.commit()
                return self._send_json({
                    "ok": True,
                    "token": tok,
                    "utilisateur": row["utilisateur"],
                    "role": rl,
                    "metier": row["metier"] if "metier" in row.keys() else rl,
                    "perimetre": row["perimetre"],
                    "modules": mods
                }, extra_headers=[("Set-Cookie", f"eht_session={tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400")])

            if path == "/api/logout":
                tok = self._extract_token()
                if tok:
                    conn.execute("DELETE FROM sessions WHERE token=?", (tok,))
                    conn.commit()
                return self._send_json({"ok": True}, extra_headers=[("Set-Cookie", "eht_session=; Path=/; HttpOnly; Max-Age=0")])

            auth = self._require_auth(conn)
            if not auth:
                return self._send_json({"ok": False, "error": "Session expirée. Veuillez vous reconnecter."}, 401)
            user, role, ip, _tok = auth

            if path == "/api/noop":
                pass

            elif path == "/api/stock":
                pid = data.get("id")
                des = up(data.get("designation"))
                if not des:
                    return self._send_json({"ok": False, "error": "Désignation obligatoire"}, 400)
                des_k = norm_des_key(des)
                for ex_s in conn.execute("SELECT id, code, designation, zone FROM stock_pieces").fetchall():
                    if pid and int(ex_s["id"]) == int(pid):
                        continue
                    if norm_des_key(ex_s["designation"]) == des_k:
                        msg = (f"⚠️ DOUBLON INTERDIT (تكرار مرفوض) : L'article « {ex_s['designation']} » existe déjà "
                               f"(Code : {ex_s['code']} | Zone : {ex_s['zone']}).\n"
                               f"💡 SOLUTION (الحل) : Cherchez « {ex_s['code']} » dans le tableau ci-dessous puis cliquez sur « Éditer » pour le modifier, "
                               f"ou utilisez un Bon de Réception (BR) pour ajouter une nouvelle quantité.")
                        return self._send_json({"ok": False, "error": msg, "code": "DUPLICATE"}, 409)
                is_dir = (up(role) == "DIRECTEUR")
                req_init = flt(data.get("stock_initial"))
                req_pu = flt(data.get("pu_da"))
                if pid:
                    old_row = conn.execute("SELECT stock_initial, pu_da, designation FROM stock_pieces WHERE id=?", (int(pid),)).fetchone()
                    if not old_row:
                        return self._send_json({"ok": False, "error": "Article introuvable"}, 404)
                    old_init = float(old_row["stock_initial"] or 0)
                    old_pu = float(old_row["pu_da"] or 0)
                    if not is_dir:
                        if abs(req_init - old_init) > 1e-6:
                            return self._send_json({"ok": False, "error": "🔒 Accès refusé : seul le DIRECTEUR peut modifier la Quantité Initiale d'inventaire."}, 403)
                        req_init = old_init
                    else:
                        if abs(req_init - old_init) > 1e-6 or abs(req_pu - old_pu) > 1e-6:
                            push_undo(conn, user, f"Modif Stock Initial {old_row['designation']} ({old_init:g}->{req_init:g})", "stock_pieces", "UPDATE_ROW",
                                      {"id": int(pid), "data": {"stock_initial": old_init, "pu_da": old_pu}})
                    conn.execute("""UPDATE stock_pieces SET designation=?, categorie=?, engin=?, zone=?, stock_initial=?, stock_min=?, pu_da=?, beneficiaire=?, immatriculation=?, site=?, remarque=?
                                    WHERE id=?""",
                                 (des, up(data.get("categorie")), up(data.get("engin")), up(data.get("zone")) or "MAGASIN",
                                  req_init, flt(data.get("stock_min")), req_pu,
                                  up(data.get("beneficiaire")), up(data.get("immatriculation")), up(data.get("site")), up(data.get("remarque")), int(pid)))
                    det_s = f"{des} | INIT:{old_init:g}->{req_init:g} | PU:{old_pu:g}->{req_pu:g}" if (abs(req_init - old_init) > 1e-6 or abs(req_pu - old_pu) > 1e-6) else des
                    log_audit(conn, user, role, "MODIF ARTICLE", "STOCK", str(pid), det_s, ip)
                else:
                    if not is_dir and abs(req_init) > 1e-6:
                        return self._send_json({"ok": False, "error": "🔒 Accès refusé : seul le DIRECTEUR peut définir une Quantité Initiale d'inventaire. Les entrées doivent passer par un Bon de Réception (BR)."}, 403)
                    if not is_dir:
                        req_init = 0.0
                    cnt = conn.execute("SELECT COUNT(*) FROM stock_pieces").fetchone()[0] + 1
                    code = f"STK-{cnt:04d}"
                    while conn.execute("SELECT 1 FROM stock_pieces WHERE code=?", (code,)).fetchone():
                        cnt += 1
                        code = f"STK-{cnt:04d}"
                    conn.execute("""INSERT INTO stock_pieces (code, designation, categorie, engin, zone, stock_initial, stock_min, pu_da, beneficiaire, immatriculation, site, remarque)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (code, des, up(data.get("categorie")), up(data.get("engin")), up(data.get("zone")) or "MAGASIN",
                                  req_init, flt(data.get("stock_min")), req_pu,
                                  up(data.get("beneficiaire")), up(data.get("immatriculation")), up(data.get("site")), up(data.get("remarque"))))
                    log_audit(conn, user, role, "NOUVEL ARTICLE", "STOCK", code, f"{des} | INIT:{req_init:g} | PU:{req_pu:g}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/stock/iso-update":
                _ensure_iso_stock_cols(conn)
                pid = int(data.get("id") or 0)
                if not pid:
                    return self._send_json({"ok": False, "error": "Article introuvable"}, 400)
                ex = conn.execute("SELECT * FROM stock_pieces WHERE id=?", (pid,)).fetchone()
                if not ex:
                    return self._send_json({"ok": False, "error": "Article introuvable"}, 404)
                st_conf = up(data.get("statut_conformite")) or "CONFORME"
                emp_iso = up(data.get("emplacement_iso"))
                lot_r = up(data.get("lot_ref"))
                cq_st = up(data.get("controle_qualite")) or ("NON CONFORME" if "QUARANTAINE" in st_conf or "NON-CONFORME" in st_conf else "VÉRIFIÉ")
                obs_txt = str(data.get("remarque") if data.get("remarque") is not None else (ex["remarque"] or "")).strip()
                sync_z = 1 if str(data.get("sync_zone", "1")) in ("1", "True", "true") and emp_iso else 0
                if sync_z:
                    conn.execute(
                        "UPDATE stock_pieces SET zone=?, statut_conformite=?, emplacement_iso=?, lot_ref=?, controle_qualite=?, remarque=? WHERE id=?",
                        (emp_iso, st_conf, emp_iso, lot_r, cq_st, obs_txt, pid)
                    )
                else:
                    conn.execute(
                        "UPDATE stock_pieces SET statut_conformite=?, emplacement_iso=?, lot_ref=?, controle_qualite=?, remarque=? WHERE id=?",
                        (st_conf, emp_iso, lot_r, cq_st, obs_txt, pid)
                    )
                log_audit(conn, user, role, "CONTRÔLE ISO MAGASIN", "STOCK_PIECES", ex["code"], f"{ex['designation']} | {st_conf} | {emp_iso}", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": pid, "statut_conformite": st_conf, "emplacement_iso": emp_iso})
            elif path == "/api/stock/zones":
                action = up(data.get("action"))
                zone_name = up(data.get("zone"))
                target_zone = up(data.get("target_zone"))
                if action == "ADD":
                    if not zone_name:
                        return self._send_json({"ok": False, "error": "Nom du magasin obligatoire"}, 400)
                    conn.execute("DELETE FROM parametres WHERE type_param='ZONE_DELETED' AND UPPER(TRIM(valeur))=?", (zone_name,))
                    ex = conn.execute("SELECT 1 FROM parametres WHERE type_param='ZONE' AND UPPER(TRIM(valeur))=? LIMIT 1", (zone_name,)).fetchone()
                    if not ex:
                        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('ZONE', ?)", (zone_name,))
                    log_audit(conn, user, role, "AJOUT MAGASIN / ZONE", "STOCK_PIECES", zone_name, f"Nouveau magasin ajouté : {zone_name}", ip)
                    conn.commit()
                elif action == "MIGRATE_DELETE":
                    if not zone_name or not target_zone or zone_name == target_zone:
                        return self._send_json({"ok": False, "error": "Choisissez un magasin source et un magasin cible différents"}, 400)
                    conn.execute("DELETE FROM parametres WHERE type_param='ZONE_DELETED' AND UPPER(TRIM(valeur))=?", (target_zone,))
                    ex_t = conn.execute("SELECT 1 FROM parametres WHERE type_param='ZONE' AND UPPER(TRIM(valeur))=? LIMIT 1", (target_zone,)).fetchone()
                    if not ex_t:
                        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('ZONE', ?)", (target_zone,))
                    cnt_moved = conn.execute("SELECT COUNT(*) FROM stock_pieces WHERE UPPER(TRIM(zone))=? OR UPPER(TRIM(emplacement_iso))=?", (zone_name, zone_name)).fetchone()[0]
                    conn.execute("UPDATE stock_pieces SET zone=? WHERE UPPER(TRIM(zone))=?", (target_zone, zone_name))
                    conn.execute("UPDATE stock_pieces SET emplacement_iso=? WHERE UPPER(TRIM(emplacement_iso))=?", (target_zone, zone_name))
                    conn.execute("DELETE FROM parametres WHERE type_param='ZONE' AND UPPER(TRIM(valeur))=?", (zone_name,))
                    if not conn.execute("SELECT 1 FROM parametres WHERE type_param='ZONE_DELETED' AND UPPER(TRIM(valeur))=? LIMIT 1", (zone_name,)).fetchone():
                        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('ZONE_DELETED', ?)", (zone_name,))
                    log_audit(conn, user, role, "TRANSFERT & SUPPRESSION MAGASIN", "STOCK_PIECES", zone_name, f"{cnt_moved} articles transférés vers {target_zone} puis {zone_name} supprimé", ip)
                    conn.commit()
                elif action == "DELETE":
                    if not zone_name:
                        return self._send_json({"ok": False, "error": "Magasin obligatoire"}, 400)
                    cnt_used = conn.execute("SELECT COUNT(*) FROM stock_pieces WHERE UPPER(TRIM(zone))=? OR UPPER(TRIM(emplacement_iso))=?", (zone_name, zone_name)).fetchone()[0]
                    if cnt_used > 0:
                        return self._send_json({"ok": False, "error": f"Impossible de supprimer {zone_name} : {cnt_used} article(s) y sont encore affectés. Transférez-les d'abord."}, 400)
                    conn.execute("DELETE FROM parametres WHERE type_param='ZONE' AND UPPER(TRIM(valeur))=?", (zone_name,))
                    if not conn.execute("SELECT 1 FROM parametres WHERE type_param='ZONE_DELETED' AND UPPER(TRIM(valeur))=? LIMIT 1", (zone_name,)).fetchone():
                        conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('ZONE_DELETED', ?)", (zone_name,))
                    log_audit(conn, user, role, "SUPPRESSION MAGASIN", "STOCK_PIECES", zone_name, f"Magasin vide supprimé : {zone_name}", ip)
                    conn.commit()
                else:
                    return self._send_json({"ok": False, "error": "Action magasin invalide"}, 400)
                deleted_set = {up(r["valeur"]) for r in conn.execute("SELECT valeur FROM parametres WHERE type_param='ZONE_DELETED'").fetchall() if up(r["valeur"])}
                zones_out = sorted({up(r["valeur"]) for r in conn.execute("SELECT valeur FROM parametres WHERE type_param='ZONE'").fetchall() if up(r["valeur"]) and up(r["valeur"]) not in deleted_set} |
                                   {up(r["zone"]) for r in conn.execute("SELECT DISTINCT zone FROM stock_pieces").fetchall() if up(r["zone"]) and up(r["zone"]) not in deleted_set})
                return self._send_json({"ok": True, "zones": zones_out, "deleted_zones": sorted(deleted_set)})
            elif path == "/api/inventaires":
                lib = up(data.get("libelle")) or f"INVENTAIRE ANNUEL {datetime.date.today().year + 1}"
                zone_f = up(data.get("zone")) or "TOUTES"
                yr_i = datetime.date.today().year
                cnt = conn.execute("SELECT COUNT(*) FROM inventaires WHERE code_inv LIKE ?", (f"INV-{yr_i}-%",)).fetchone()[0] + 1
                code_inv = f"INV-{yr_i}-{cnt:03d}"
                stock_items = get_stock_rows(conn)
                if zone_f != "TOUTES":
                    stock_items = [x for x in stock_items if up(x["zone"]) == zone_f]
                cur = conn.execute("""INSERT INTO inventaires (code_inv, libelle, date_creation, zone_filtre, statut, utilisateur, total_articles, total_ecart_val)
                                      VALUES (?,?,?,?,?,?,?,0)""",
                                   (code_inv, lib, today_str(), zone_f, "EN COURS", user, len(stock_items)))
                inv_id = cur.lastrowid
                for it in stock_items:
                    conn.execute("""INSERT INTO inventaire_lignes (inventaire_id, piece_id, code_piece, designation, zone, pu_da, stock_theorique, stock_physique, ecart, valeur_ecart)
                                    VALUES (?,?,?,?,?,?,?,?,0,0)""",
                                 (inv_id, it["id"], it["code"], it["designation"], it["zone"], it["pu_da"], it["stock_final"], it["stock_final"]))
                log_audit(conn, user, role, "DÉMARRAGE INVENTAIRE", "INVENTAIRE", code_inv, f"{lib} ({len(stock_items)} ARTICLES)", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": inv_id, "code_inv": code_inv})

            elif path.endswith("/ligne") and path.startswith("/api/inventaires/"):
                inv_id = int(path.split("/")[3])
                lignes = data.get("lignes", [data])
                for lg in lignes:
                    lid = int(lg["id"])
                    phys = flt(lg["stock_physique"])
                    obs = str(lg.get("observation", "") or "").strip()
                    row = conn.execute("SELECT stock_theorique, pu_da FROM inventaire_lignes WHERE id=? AND inventaire_id=?", (lid, inv_id)).fetchone()
                    if row:
                        ec = round(phys - float(row["stock_theorique"] or 0), 2)
                        ve = round(ec * float(row["pu_da"] or 0), 2)
                        conn.execute("UPDATE inventaire_lignes SET stock_physique=?, ecart=?, valeur_ecart=?, observation=? WHERE id=?",
                                     (phys, ec, ve, obs, lid))
                tot_ev = conn.execute("SELECT COALESCE(SUM(valeur_ecart),0) FROM inventaire_lignes WHERE inventaire_id=?", (inv_id,)).fetchone()[0]
                conn.execute("UPDATE inventaires SET total_ecart_val=? WHERE id=?", (round(tot_ev, 2), inv_id))
                conn.commit()
                return self._send_json({"ok": True, "total_ecart_val": round(tot_ev, 2)})

            elif path.endswith("/cloturer") and path.startswith("/api/inventaires/"):
                if up(role) != "DIRECTEUR":
                    return self._send_json({"ok": False, "error": "🔒 Accès refusé : seul le DIRECTEUR peut clôturer un inventaire et modifier le Stock Initial."}, 403)
                inv_id = int(path.split("/")[3])
                inv = conn.execute("SELECT * FROM inventaires WHERE id=?", (inv_id,)).fetchone()
                if not inv:
                    return self._send_json({"ok": False, "error": "Inventaire introuvable"}, 404)
                if inv["statut"] != "EN COURS":
                    return self._send_json({"ok": False, "error": "Inventaire déjà clôturé"}, 400)
                lignes = conn.execute("SELECT * FROM inventaire_lignes WHERE inventaire_id=?", (inv_id,)).fetchall()
                adjusted = 0
                for lg in lignes:
                    ec = float(lg["ecart"] or 0)
                    if abs(ec) > 1e-6:
                        conn.execute("UPDATE stock_pieces SET stock_initial = stock_initial + ? WHERE id=?", (ec, lg["piece_id"]))
                        adjusted += 1
                tot_ev = conn.execute("SELECT COALESCE(SUM(valeur_ecart),0) FROM inventaire_lignes WHERE inventaire_id=?", (inv_id,)).fetchone()[0]
                conn.execute("UPDATE inventaires SET statut='CLÔTURÉ (REPORT NOUVEL AN)', date_cloture=?, total_ecart_val=? WHERE id=?",
                             (today_str(), round(tot_ev, 2), inv_id))
                log_audit(conn, user, role, "CLÔTURE INVENTAIRE", "INVENTAIRE", inv["code_inv"], f"REPORT NOUVEL AN | {adjusted} AJUSTEMENTS | ÉCART: {tot_ev:+,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "adjusted": adjusted, "total_ecart_val": round(tot_ev, 2)})

            elif path == "/api/bc":
                _ensure_bc_v40_cols(conn)
                fourn = up(data.get("fournisseur"))
                lignes = data.get("lignes", [])
                if not fourn or not lignes:
                    return self._send_json({"ok": False, "error": "Fournisseur/Prestataire et au moins une ligne requis"}, 400)
                is_service_bc = bool(data.get("is_service_bc")) or all("SERVICE" in up(lg.get("type_ligne")) for lg in lignes)
                in_main_fourn = conn.execute("SELECT 1 FROM fournisseurs WHERE UPPER(nom)=? LIMIT 1", (fourn,)).fetchone() is not None
                prestataire_libre = 0
                if not in_main_fourn:
                    if is_service_bc:
                        prestataire_libre = 1
                    else:
                        return self._send_json({
                            "ok": False,
                            "error": f"Le fournisseur '{fourn}' n'existe pas dans la liste principale. Pour un prestataire hors liste, activez le mode 'BC Service / Réparation'."
                        }, 400)
                num_bc = up(data.get("num_bc"))
                if num_bc:
                    conn.execute("DELETE FROM bc_commandes WHERE UPPER(num_bc)=?", (num_bc,))
                else:
                    num_bc = next_bc_number(conn, fourn)
                _ensure_bc_v40_cols(conn)
                mp_note = str(data.get("mode_paiement_note") or "").strip()
                for lg in lignes:
                    q = flt(lg.get("quantite"))
                    pu = flt(lg.get("pu_ht"))
                    mht = round(q * pu, 2)
                    t_lg = up(lg.get("type_ligne")) or "PIÈCE"
                    conn.execute("""INSERT INTO bc_commandes (num_bc, date_bc, fournisseur, designation, quantite, demandeur, objet, statut, remarque, type_ligne, pu_ht, montant_ht, mode_paiement_note, prestataire_libre)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (num_bc, data.get("date_bc") or today_str(), fourn, up(lg["designation"]), q,
                                  up(data.get("demandeur")) or "CHEF ATELIER", up(data.get("objet")), up(data.get("statut")) or "EN ATTENTE",
                                  up(lg.get("remarque")), t_lg, pu, mht, mp_note, prestataire_libre))
                log_audit(conn, user, role, "SAUVEGARDE BC", "BC_COMMANDES", num_bc, f"{fourn} ({len(lignes)} LIGNES)", ip)
                conn.commit()
                return self._send_json({"ok": True, "num_bc": num_bc})


            elif path == "/api/bs/delete":
                try:
                    num_bs = up(data.get("num_bs") or data.get("id"))
                    if not num_bs:
                        return self._send_json({"ok": False, "error": "Numéro de BS manquant."}, 400)
                    old_rows = [dict(r) for r in conn.execute("SELECT * FROM sorties_atelier WHERE UPPER(TRIM(num_bs))=?", (num_bs,)).fetchall()]
                    if not old_rows:
                        return self._send_json({"ok": False, "error": "BS introuvable."}, 404)
                    # Reverse any auto-imputation on sous_traitants linked to this BS
                    prev_ops = conn.execute("SELECT id, sous_traitant, reglement FROM soustraitant_operations WHERE UPPER(TRIM(ref_bs))=?", (num_bs,)).fetchall()
                    for po in prev_ops:
                        conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements - ? WHERE UPPER(TRIM(nom))=?", (float(po["reglement"] or 0), up(po["sous_traitant"])))
                        conn.execute("DELETE FROM soustraitant_operations WHERE id=?", (po["id"],))
                    push_undo(conn, user, f"Suppression BS {num_bs}", "sorties_atelier", "INSERT_BS_ROWS", old_rows)
                    conn.execute("DELETE FROM sorties_atelier WHERE UPPER(TRIM(num_bs))=?", (num_bs,))
                    log_audit(conn, user, role, "SUPPRESSION BS", "BS", num_bs, f"SUPPRESSION BS {num_bs} ({len(old_rows)} lignes)", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "num_bs": num_bs})
                except Exception as _e_bsd:
                    return self._send_json({"ok": False, "error": str(_e_bsd)}, 500)

            elif path == "/api/om/delete":
                try:
                    om_id = int(data.get("id") or 0)
                    num_om = up(data.get("num_om"))
                    row = conn.execute("SELECT * FROM ordres_mission WHERE id=?", (om_id,)).fetchone() if om_id else conn.execute("SELECT * FROM ordres_mission WHERE UPPER(TRIM(num_om))=?", (num_om,)).fetchone()
                    if not row:
                        return self._send_json({"ok": False, "error": "Ordre de Mission introuvable."}, 404)
                    rd = dict(row)
                    push_undo(conn, user, f"Suppression OM {rd.get('num_om','')}", "ordres_mission", "INSERT_OM_ROW", rd)
                    conn.execute("DELETE FROM ordres_mission WHERE id=?", (rd["id"],))
                    log_audit(conn, user, role, "SUPPRESSION OM", "OM", str(rd.get("num_om","")), f"SUPPRESSION OM {rd.get('num_om','')}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "num_om": rd.get("num_om", "")})
                except Exception as _e_omd:
                    return self._send_json({"ok": False, "error": str(_e_omd)}, 500)

            elif path == "/api/br/delete":
                try:
                    num_br = up(data.get("num_br") or data.get("id"))
                    if not num_br:
                        return self._send_json({"ok": False, "error": "Numéro de BR manquant."}, 400)
                    old_rows = [dict(r) for r in conn.execute("SELECT * FROM br_reception WHERE UPPER(TRIM(num_br))=?", (num_br,)).fetchall()]
                    if not old_rows:
                        return self._send_json({"ok": False, "error": "BR introuvable."}, 404)
                    push_undo(conn, user, f"Suppression BR {num_br}", "br_reception", "INSERT_BR_ROWS", old_rows)
                    conn.execute("DELETE FROM br_reception WHERE UPPER(TRIM(num_br))=?", (num_br,))
                    log_audit(conn, user, role, "SUPPRESSION BR", "BR", num_br, f"SUPPRESSION BR {num_br} ({len(old_rows)} lignes)", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "num_br": num_br})
                except Exception as _e_brd:
                    return self._send_json({"ok": False, "error": str(_e_brd)}, 500)

            elif path == "/api/bc/delete":
                try:
                    num_bc = up(data.get("num_bc") or data.get("id"))
                    if not num_bc:
                        return self._send_json({"ok": False, "error": "Numéro de BC manquant."}, 400)
                    conn.execute("DELETE FROM bc_commandes WHERE UPPER(TRIM(num_bc))=?", (num_bc,))
                    log_audit(conn, user, role, "SUPPRESSION BC", "BC", num_bc, f"SUPPRESSION BC {num_bc}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "num_bc": num_bc})
                except Exception as _e_bcd:
                    return self._send_json({"ok": False, "error": str(_e_bcd)}, 500)
            elif path == "/api/br":
                fourn = up(data.get("fournisseur"))
                lignes = data.get("lignes", [])
                if not fourn or not lignes:
                    return self._send_json({"ok": False, "error": "Fournisseur et au moins une pièce requis"}, 400)
                mode = up(data.get("mode_paiement")) or "FACTURE"
                tva_f = "OUI" if (up(data.get("tva_19")) == "OUI" and up(data.get("statut_validation")) == "FEU VERT FINANCE" and mode != "ESPÈCES") else "NON"
                num_br = up(data.get("num_br"))
                is_edit = bool(num_br)
                arch_flag = 0
                if is_edit:
                    old_af = conn.execute("SELECT COALESCE(stock_archived,0) FROM br_reception WHERE UPPER(num_br)=? LIMIT 1", (num_br,)).fetchone()
                    arch_flag = int(old_af[0]) if old_af else 0
                    conn.execute("DELETE FROM br_reception WHERE UPPER(num_br)=?", (num_br,))
                else:
                    _ensure_br_v44_cols(conn)
                    pref_r = conn.execute("SELECT code_prefixe FROM fournisseurs WHERE UPPER(nom)=?", (fourn,)).fetchone()
                    pref = pref_r["code_prefixe"] if pref_r else (re.sub(r'[^A-Z0-9]', '', fourn)[:3] or "SRV")
                    yr_br = datetime.date.today().year
                    if yr_br >= 2027:
                        cnt = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception WHERE num_br LIKE ?", (f"%/{yr_br}",)).fetchone()[0] + 1
                        num_br = f"{pref}-BR-{cnt:03d}/{yr_br}"
                        while conn.execute("SELECT 1 FROM br_reception WHERE num_br=?", (num_br,)).fetchone():
                            cnt += 1
                            num_br = f"{pref}-BR-{cnt:03d}/{yr_br}"
                    else:
                        cnt = conn.execute("SELECT COUNT(DISTINCT num_br) FROM br_reception").fetchone()[0] + 1
                        num_br = f"{pref}-BR-{cnt:03d}"
                        while conn.execute("SELECT 1 FROM br_reception WHERE num_br=?", (num_br,)).fetchone():
                            cnt += 1
                            num_br = f"{pref}-BR-{cnt:03d}"
                tot_cash = 0.0
                for lg in lignes:
                    qte, pu = flt(lg["quantite"]), flt(lg["pu_ht"])
                    mht = round(qte * pu, 2)
                    mtva = round(mht * 0.19, 2) if (tva_f == "OUI" and mode != "ESPÈCES") else 0.0
                    mttc = round(mht + mtva, 2)
                    if mode == "ESPÈCES":
                        tot_cash += mttc
                    _ensure_br_v44_cols(conn)
                    t_lg = up(lg.get("type_ligne")) or "PIÈCE"
                    mp_note = str(data.get("mode_paiement_note") or "").strip()
                    conn.execute("""INSERT INTO br_reception (num_br, date_br, fournisseur, num_bc, num_bl, designation, quantite, pu_ht, tva_19, montant_ht, montant_tva, montant_ttc, mode_paiement, statut_validation, statut_paiement, ref_paiement, stock_archived, type_ligne, mode_paiement_note)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (num_br, data.get("date_br") or today_str(), fourn, up(data.get("num_bc")), up(data.get("num_bl")),
                                  up(lg["designation"]), qte, pu, tva_f, mht, mtva, mttc, mode,
                                  "FEU VERT FINANCE" if mode == "ESPÈCES" else "EN ATTENTE",
                                  "PAYÉ" if mode == "ESPÈCES" else "NON PAYÉ",
                                  f"ESPÈCES - {today_str()}" if mode == "ESPÈCES" else "", arch_flag, t_lg, mp_note))
                    if pu > 0 and "SERVICE" not in t_lg:
                        conn.execute("UPDATE stock_pieces SET pu_da=? WHERE UPPER(TRIM(designation))=? AND COALESCE(pu_da,0)=0", (pu, up(lg["designation"])))
                if mode == "ESPÈCES" and tot_cash > 0 and not is_edit:
                    pcnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs").fetchone()[0] + 1
                    conn.execute("""INSERT INTO paiements_fournisseurs (num_paiement, date_paiement, fournisseur, montant, mode_paiement, ref_paiement, br_couverts, utilisateur, observation)
                                    VALUES (?,?,?,?,?,?,?,?,?)""",
                                 (f"PAY-{pcnt:04d}", today_str(), fourn, round(tot_cash, 2), "ESPÈCES", "CAISSE", num_br, user, "RÈGLEMENT ESPÈCES SUR BR"))
                num_bc_ref = up(data.get("num_bc"))
                bc_new_statut = ""
                if num_bc_ref:
                    bc_rows = conn.execute("SELECT UPPER(TRIM(designation)) AS d, SUM(quantite) AS q FROM bc_commandes WHERE UPPER(num_bc)=? GROUP BY UPPER(TRIM(designation))", (num_bc_ref,)).fetchall()
                    if bc_rows:
                        rec_rows = conn.execute("SELECT UPPER(TRIM(designation)) AS d, SUM(quantite) AS q FROM br_reception WHERE UPPER(num_bc)=? GROUP BY UPPER(TRIM(designation))", (num_bc_ref,)).fetchall()
                        rec_map = {r["d"]: float(r["q"] or 0) for r in rec_rows}
                        all_full = all(rec_map.get(r["d"], 0.0) >= float(r["q"] or 0) for r in bc_rows)
                        bc_new_statut = "REÇU" if all_full else "REÇU PARTIEL"
                        conn.execute("UPDATE bc_commandes SET statut=? WHERE UPPER(num_bc)=?", (bc_new_statut, num_bc_ref))
                log_audit(conn, user, role, "SAUVEGARDE BR", "BR_RECEPTION", num_br, f"{fourn} | {mode} | TVA:{tva_f}" + (f" | BC:{num_bc_ref}->{bc_new_statut}" if bc_new_statut else ""), ip)
                conn.commit()
                return self._send_json({"ok": True, "num_br": num_br, "bc_statut": bc_new_statut})

            elif path == "/api/br/valider":
                num_br = up(data.get("num_br"))
                statut = up(data.get("statut")) or "FEU VERT FINANCE"
                num_bl = up(data.get("num_bl"))
                obs = up(data.get("observation"))
                tva_req = up(data.get("tva_19"))
                prev_br = conn.execute("SELECT statut_validation, num_bl, ref_paiement, tva_19, mode_paiement FROM br_reception WHERE UPPER(num_br)=? LIMIT 1", (num_br,)).fetchone()
                if prev_br:
                    push_undo(conn, user, f"Validation BR {num_br} ({statut})", "br_reception", "RESTORE_BR_VAL",
                              {"num_br": num_br, "statut_validation": prev_br["statut_validation"], "num_bl": prev_br["num_bl"], "ref_paiement": prev_br["ref_paiement"]})
                conn.execute("UPDATE br_reception SET statut_validation=?, num_bl=CASE WHEN ?!='' THEN ? ELSE num_bl END, ref_paiement=CASE WHEN ?!='' THEN ? ELSE ref_paiement END WHERE UPPER(num_br)=?",
                             (statut, num_bl, num_bl, obs, obs, num_br))
                if statut == "FEU VERT FINANCE":
                    final_tva = tva_req if tva_req in ("OUI", "NON") else ("NON" if prev_br and up(prev_br["mode_paiement"]) == "ESPÈCES" else "OUI")
                    br_lines = conn.execute("SELECT id, montant_ht FROM br_reception WHERE UPPER(num_br)=?", (num_br,)).fetchall()
                    for bl_r in br_lines:
                        mht = round(flt(bl_r["montant_ht"]), 2)
                        mtva = round(mht * 0.19, 2) if final_tva == "OUI" else 0.0
                        mttc = round(mht + mtva, 2)
                        conn.execute("UPDATE br_reception SET tva_19=?, montant_tva=?, montant_ttc=? WHERE id=?", (final_tva, mtva, mttc, bl_r["id"]))
                else:
                    br_lines = conn.execute("SELECT id, montant_ht FROM br_reception WHERE UPPER(num_br)=?", (num_br,)).fetchall()
                    for bl_r in br_lines:
                        mht = round(flt(bl_r["montant_ht"]), 2)
                        conn.execute("UPDATE br_reception SET tva_19='NON', montant_tva=0, montant_ttc=? WHERE id=?", (mht, bl_r["id"]))
                log_audit(conn, user, role, "FEU VERT MAGASIN", "BR_RECEPTION", num_br, f"{statut} (BL/FACT: {num_bl} | TVA:{tva_req or 'AUTO'})", ip)
                conn.commit()
                return self._send_json({"ok": True})
            elif path == "/api/bs":
                ben = up(data.get("beneficiaire"))
                lignes = data.get("lignes", [])
                if not ben or not lignes:
                    return self._send_json({"ok": False, "error": "Bénéficiaire et au moins une pièce requis"}, 400)
                num_bs = up(data.get("num_bs"))
                type_mvt = up(data.get("type_mvt")) or "SORTIE"
                retour_type = up(data.get("retour_type")) or ""
                ref_doc_lie = up(data.get("ref_doc_lie")) or ""
                try:
                    conn.execute("ALTER TABLE sorties_atelier ADD COLUMN retour_type TEXT DEFAULT ''")
                except Exception:
                    pass
                try:
                    conn.execute("ALTER TABLE sorties_atelier ADD COLUMN ref_doc_lie TEXT DEFAULT ''")
                except Exception:
                    pass

                # Build live stock map + quantities already on this BS if editing
                prev_bs_qty = {}
                if num_bs:
                    for pr in conn.execute("SELECT UPPER(TRIM(designation)) AS d, UPPER(TRIM(type_mvt)) AS t, quantite FROM sorties_atelier WHERE UPPER(TRIM(num_bs))=?", (num_bs,)):
                        if pr["t"] != "RETOUR":
                            prev_bs_qty[pr["d"]] = prev_bs_qty.get(pr["d"], 0.0) + float(pr["quantite"] or 0)

                if type_mvt != "RETOUR":
                    stk_map = {up(it["designation"]): float(it.get("stock_final") or 0) for it in get_stock_rows(conn)}
                    req_by_des = {}
                    for lg in lignes:
                        des_k = up(lg.get("designation"))
                        req_by_des[des_k] = req_by_des.get(des_k, 0.0) + flt(lg.get("quantite"))
                    for des_k, q_req in req_by_des.items():
                        avail = stk_map.get(des_k, 0.0) + prev_bs_qty.get(des_k, 0.0)
                        if q_req > avail + 1e-6:
                            return self._send_json({"ok": False, "error": f"Stock insuffisant pour '{des_k}' : demandé {q_req:g}, disponible en magasin {max(0.0, avail):g}."}, 400)

                arch_flag = 0
                if num_bs:
                    old_af = conn.execute("SELECT COALESCE(stock_archived,0) FROM sorties_atelier WHERE UPPER(num_bs)=? LIMIT 1", (num_bs,)).fetchone()
                    arch_flag = int(old_af[0]) if old_af else 0
                    # Reverse any previous auto-imputation for this BS before re-applying
                    prev_ops = conn.execute("SELECT id, sous_traitant, reglement FROM soustraitant_operations WHERE UPPER(ref_bs)=?", (num_bs,)).fetchall()
                    for po in prev_ops:
                        conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements - ? WHERE UPPER(TRIM(nom))=?", (float(po["reglement"] or 0), up(po["sous_traitant"])))
                        conn.execute("DELETE FROM soustraitant_operations WHERE id=?", (po["id"],))
                    conn.execute("DELETE FROM sorties_atelier WHERE UPPER(num_bs)=?", (num_bs,))
                else:
                    yr_bs = datetime.date.today().year
                    if yr_bs >= 2027:
                        cnt = conn.execute("SELECT COUNT(DISTINCT num_bs) FROM sorties_atelier WHERE num_bs LIKE ?", (f"BS-%/{yr_bs}",)).fetchone()[0] + 1
                        num_bs = f"BS-{cnt:03d}/{yr_bs}"
                        while conn.execute("SELECT 1 FROM sorties_atelier WHERE num_bs=?", (num_bs,)).fetchone():
                            cnt += 1
                            num_bs = f"BS-{cnt:03d}/{yr_bs}"
                    else:
                        cnt = conn.execute("SELECT COUNT(DISTINCT num_bs) FROM sorties_atelier").fetchone()[0] + 1
                        num_bs = f"BS-{cnt:03d}"
                        while conn.execute("SELECT 1 FROM sorties_atelier WHERE num_bs=?", (num_bs,)).fetchone():
                            cnt += 1
                            num_bs = f"BS-{cnt:03d}"

                frais_mo = round(flt(data.get("frais_mo")), 2)
                frais_tr = round(flt(data.get("frais_transport")), 2)
                frais_au = round(flt(data.get("frais_autres")), 2)
                pu_map = get_piece_pu_map(conn)
                fl_lk = get_flotte_lookup(conn)
                st_totals = {}  # st_nom -> {st_row, pieces_val, imms, pieces_list}

                for idx_l, lg in enumerate(lignes):
                    des = up(lg["designation"])
                    qte = flt(lg["quantite"])
                    imm = up(lg.get("immatriculation"))
                    if type_mvt == "RETOUR" and retour_type == "RETOUR_OCCASION_OM":
                        pu_l = 0.0
                    else:
                        pu_l = flt(lg.get("pu_da")) if lg.get("pu_da") is not None else (pu_map.get(des, 0.0))
                        if pu_l == 0.0 and not (type_mvt == "RETOUR" and retour_type == "RETOUR_OCCASION_OM"):
                            pu_l = pu_map.get(des, 0.0)
                    rem_txt = str(lg.get("remarque") or "").strip()
                    if type_mvt == "RETOUR" and retour_type:
                        tag = f"[{retour_type}{(' - Réf: ' + ref_doc_lie) if ref_doc_lie else ''}]"
                        if tag not in rem_txt:
                            rem_txt = f"{tag} {rem_txt}".strip()
                    l_mo = frais_mo if idx_l == 0 else 0.0
                    l_tr = frais_tr if idx_l == 0 else 0.0
                    l_au = frais_au if idx_l == 0 else 0.0
                    conn.execute("""INSERT INTO sorties_atelier (num_bs, date_bs, num_om, type_mvt, designation, quantite, pu_da, beneficiaire, immatriculation, site, remarque, frais_mo, frais_transport, frais_autres, stock_archived, retour_type, ref_doc_lie)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (num_bs, data.get("date_bs") or today_str(), up(data.get("num_om")) or "-", type_mvt,
                                  des, qte, pu_l, ben, imm, up(lg.get("site")), rem_txt, l_mo, l_tr, l_au, arch_flag, retour_type, ref_doc_lie))
                    fi = fl_lk.get(norm_imm(imm))
                    if fi and "SOUS" in up(fi.get("propriete")):
                        st_row = resolve_sous_traitant(conn, fi.get("owner_label"))
                        if st_row:
                            st_nm = st_row["nom"]
                            if st_nm not in st_totals:
                                st_totals[st_nm] = {"id": st_row["id"], "pieces_val": 0.0, "imms": set(), "items": []}
                            sign = -1.0 if type_mvt == "RETOUR" else 1.0
                            st_totals[st_nm]["pieces_val"] += sign * qte * pu_l
                            st_totals[st_nm]["imms"].add(imm)
                            st_totals[st_nm]["items"].append(f"{des}×{qte:g}")

                # Apply automatic imputation to each subcontractor involved in this BS
                st_imputations = []
                if st_totals:
                    nb_st = len(st_totals)
                    for st_nm, info in st_totals.items():
                        sh_mo = round(frais_mo / nb_st, 2)
                        sh_tr = round(frais_tr / nb_st, 2)
                        sh_au = round(frais_au / nb_st, 2)
                        tot_rec = round(info["pieces_val"] + sh_mo + sh_tr + sh_au, 2)
                        if abs(tot_rec) > 0.001:
                            parts_obs = [f"AUTO {num_bs}"]
                            if abs(info["pieces_val"]) > 0.001: parts_obs.append(f"PIÈCES:{info['pieces_val']:,.0f}")
                            if sh_mo > 0: parts_obs.append(f"M.O:{sh_mo:,.0f}")
                            if sh_tr > 0: parts_obs.append(f"TRANSP:{sh_tr:,.0f}")
                            if sh_au > 0: parts_obs.append(f"AUTRES:{sh_au:,.0f}")
                            obs_txt = " | ".join(parts_obs) + f" ({', '.join(info['items'][:3])})"
                            imm_s = "/".join(sorted(info["imms"]))
                            conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ?, observation=? WHERE id=?",
                                         (tot_rec, obs_txt[:180], info["id"]))
                            conn.execute("""INSERT INTO soustraitant_operations
                                            (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation, ref_bs)
                                            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                                         (st_nm, today_str()[3:], 0, 0, 0, today_str(), today_str(), imm_s, tot_rec, today_str(), obs_txt[:220], num_bs))
                            st_imputations.append({"sous_traitant": st_nm, "montant": tot_rec, "imms": imm_s})

                log_audit(conn, user, role, "SAUVEGARDE BS", "SORTIES_ATELIER", num_bs, f"{ben} ({len(lignes)} LIGNES)" + (f" | AUTO S-T: {st_imputations}" if st_imputations else ""), ip)
                conn.commit()
                return self._send_json({"ok": True, "num_bs": num_bs, "st_imputations": st_imputations})

            elif path == "/api/om":
                nom = up(data.get("nom_prenom"))
                dest = up(data.get("destination"))
                if not nom or not dest:
                    return self._send_json({"ok": False, "error": "Nom & Prénom et Destination obligatoires"}, 400)
                oid = data.get("id")
                if oid:
                    num_om = up(data.get("num_om"))
                    conn.execute("""UPDATE ordres_mission SET nom_prenom=?, profession=?, destination=?, accompagne=?, objet=?, date_depart=?, date_retour=?, moyen_transport=?, matricule=?, mobile=?, num_bs_lie=?
                                    WHERE id=?""",
                                 (nom, up(data.get("profession")), dest, up(data.get("accompagne")) or "-", up(data.get("objet")) or "TRAVAIL",
                                  data.get("date_depart") or today_str(), up(data.get("date_retour")) or "FIN DE MISSION",
                                  up(data.get("moyen_transport")), up(data.get("matricule")), up(data.get("mobile")), up(data.get("num_bs_lie")) or "-", int(oid)))
                    log_audit(conn, user, role, "MODIF OM", "ORDRES_MISSION", num_om, f"{nom} -> {dest}", ip)
                else:
                    yr_om = datetime.date.today().year
                    max_n = 0
                    for r in conn.execute("SELECT num_om FROM ordres_mission WHERE num_om LIKE ?", (f"%/{yr_om}",)):
                        try:
                            max_n = max(max_n, int(str(r["num_om"]).split("/")[0]))
                        except Exception:
                            pass
                    num_om = f"{max_n + 1:04d}/{yr_om}"
                    conn.execute("""INSERT INTO ordres_mission (num_om, date_le, nom_prenom, profession, destination, accompagne, objet, date_depart, date_retour, moyen_transport, matricule, mobile, num_bs_lie)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (num_om, today_str(), nom, up(data.get("profession")), dest, up(data.get("accompagne")) or "-", up(data.get("objet")) or "TRAVAIL",
                                  data.get("date_depart") or today_str(), up(data.get("date_retour")) or "FIN DE MISSION",
                                  up(data.get("moyen_transport")), up(data.get("matricule")), up(data.get("mobile")), up(data.get("num_bs_lie")) or "-"))
                    log_audit(conn, user, role, "NOUVEL OM", "ORDRES_MISSION", num_om, f"{nom} -> {dest}", ip)
                bs_ref = up(data.get("num_bs_lie"))
                if bs_ref and bs_ref != "-":
                    bs_code = bs_ref.split("—")[0].split("|")[0].strip()
                    conn.execute("UPDATE ordres_mission SET num_bs_lie=? WHERE UPPER(num_om)=?", (bs_code, num_om))
                    conn.execute("UPDATE sorties_atelier SET num_om=? WHERE UPPER(num_bs)=? AND (num_om IS NULL OR TRIM(num_om)='' OR TRIM(num_om)='-')", (num_om, bs_code))
                conn.commit()
                return self._send_json({"ok": True, "num_om": num_om})

            elif path == "/api/flotte":
                _ensure_v58_flotte_cols(conn)
                fid = data.get("id")
                imm = up(data.get("immatriculation"))
                if not imm:
                    return self._send_json({"ok": False, "error": "Immatriculation obligatoire"}, 400)
                imm_k = norm_imm(imm)
                imm_k0 = norm_imm_strict(imm)
                for ex_f in conn.execute("SELECT id, code, immatriculation, marque, site_actuel FROM flotte").fetchall():
                    if fid and int(ex_f["id"]) == int(fid):
                        continue
                    if norm_imm(ex_f["immatriculation"]) == imm_k or (len(imm_k0) >= 4 and norm_imm_strict(ex_f["immatriculation"]) == imm_k0):
                        msg = (f"⚠️ DOUBLON INTERDIT (تكرار مرفوض) : L'engin/véhicule avec l'immatriculation « {ex_f['immatriculation']} » existe déjà "
                               f"(Code : {ex_f['code']} | {ex_f['marque']} | Site : {ex_f['site_actuel']}).\n"
                               f"💡 SOLUTION (الحل) : Cherchez « {ex_f['immatriculation']} » dans le tableau Flotte puis cliquez sur « Éditer » pour mettre à jour ses documents ou son site.")
                        return self._send_json({"ok": False, "error": msg, "code": "DUPLICATE"}, 409)
                prop = up(data.get("propriete")) or "PROPRE À LA SOCIÉTÉ"
                pnom = up(data.get("proprietaire_nom")) or ("EL HOUDA TRANS" if "PROPRE" in prop else "SOUS-TRAITANT")
                ct_req = 1 if str(data.get("ct_requis", "1")) in ("1", "True", "true", "OUI") else 0
                if fid:
                    old = conn.execute("SELECT site_actuel FROM flotte WHERE id=?", (int(fid),)).fetchone()
                    old_s = old["site_actuel"] if old else ""
                    new_s = up(data.get("site_actuel")) or "BASE HMD"
                    lie_ctr = 1 if str(data.get("lie_contrat", "0")) in ("1", "True", "true", "OUI") else 0
                    num_ctr = up(data.get("num_contrat")) if lie_ctr else ""
                    _save_site_param(conn, new_s)
                    conn.execute("""UPDATE flotte SET propriete=?, proprietaire_nom=?, immatriculation=?, marque=?, capacite=?,
                                    derniere_affectation=CASE WHEN ?!=? THEN ? ELSE derniere_affectation END,
                                    site_actuel=?, statut=?, ct_requis=?, date_ct=?, num_ct=?, date_assur=?, num_assurance=?, compagnie_assur=?, date_cabex=?, num_cabex=?, observation=?, lie_contrat=?, num_contrat=?
                                    WHERE id=?""",
                                 (prop, pnom, imm, up(data.get("marque")), up(data.get("capacite")),
                                  old_s, new_s, old_s, new_s, up(data.get("statut")) or "ACTIF",
                                  ct_req, data.get("date_ct") or "", up(data.get("num_ct")),
                                  data.get("date_assur") or "", up(data.get("num_assurance")), up(data.get("compagnie_assur")),
                                  data.get("date_cabex") or "", up(data.get("num_cabex")), up(data.get("observation")), lie_ctr, num_ctr, int(fid)))
                    if prop == "SOUS-TRAITANT":
                        _ensure_st_account(conn, pnom, source="FLOTTE")
                    log_audit(conn, user, role, "MAJ / TRANSFERT ENGIN", "FLOTTE", imm, f"{old_s} -> {new_s} | CT:{ct_req}", ip)
                else:
                    next_n = _next_flotte_number(conn)
                    code = f"EHT-{next_n:03d}"
                    new_s = up(data.get("site_actuel")) or "BASE HMD"
                    lie_ctr = 1 if str(data.get("lie_contrat", "0")) in ("1", "True", "true", "OUI") else 0
                    num_ctr = up(data.get("num_contrat")) if lie_ctr else ""
                    _save_site_param(conn, new_s)
                    conn.execute("""INSERT INTO flotte (code, propriete, proprietaire_nom, immatriculation, marque, capacite, site_actuel, derniere_affectation, statut, ct_requis, date_ct, num_ct, date_assur, num_assurance, compagnie_assur, date_cabex, num_cabex, observation, lie_contrat, num_contrat)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (code, prop, pnom, imm, up(data.get("marque")), up(data.get("capacite")),
                                  new_s, new_s, up(data.get("statut")) or "ACTIF",
                                  ct_req, data.get("date_ct") or "", up(data.get("num_ct")),
                                  data.get("date_assur") or "", up(data.get("num_assurance")), up(data.get("compagnie_assur")),
                                  data.get("date_cabex") or "", up(data.get("num_cabex")), up(data.get("observation")), lie_ctr, num_ctr))
                    if prop == "SOUS-TRAITANT":
                        _ensure_st_account(conn, pnom, source="FLOTTE")
                    log_audit(conn, user, role, "NOUVEL ENGIN", "FLOTTE", code, imm, ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path.startswith("/api/flotte/") and path.endswith("/docs"):
                fid = int(path.split("/")[3])
                b64 = str(data.get("file_base64", ""))
                orig_name = str(data.get("filename", "document.jpg"))
                type_doc = up(data.get("type_doc")) or "AUTRE"
                titre = up(data.get("titre")) or type_doc
                if not b64:
                    return self._send_json({"ok": False, "error": "Fichier vide"}, 400)
                if "," in b64:
                    b64 = b64.split(",", 1)[1]
                raw_bytes = base64.b64decode(b64)
                if len(raw_bytes) > 30 * 1024 * 1024:
                    return self._send_json({"ok": False, "error": "Fichier trop volumineux (max 30 Mo)"}, 413)
                ext = os.path.splitext(orig_name)[1].lower()
                if ext not in (".png", ".jpg", ".jpeg", ".webp", ".pdf"):
                    ext = ".jpg"
                safe_fn = f"engin_{fid}_{int(datetime.datetime.now().timestamp())}{ext}"
                eng_dir = os.path.join(UPLOADS_DIR, "flotte", str(fid))
                os.makedirs(eng_dir, exist_ok=True)
                with open(os.path.join(eng_dir, safe_fn), "wb") as out_f:
                    out_f.write(raw_bytes)
                rel_url = f"/uploads/flotte/{fid}/{safe_fn}"
                size_kb = round(len(raw_bytes) / 1024.0, 1)
                dt_deb = str(data.get("date_debut") or "").strip()
                dt_exp = str(data.get("date_expiration") or "").strip()
                num_doc = up(data.get("num_doc"))
                comp = up(data.get("compagnie"))
                obs = up(data.get("observation"))
                auto_upd = bool(data.get("auto_update_flotte", True))

                # Archive previous active document of the same type (keeps full history on server!)
                if auto_upd and type_doc in ("ASSURANCE", "CONTRÔLE TECHNIQUE", "CERTIFICAT CAB-EX", "CARTE GRISE"):
                    conn.execute("UPDATE flotte_documents SET statut='ARCHIVÉ' WHERE flotte_id=? AND UPPER(type_doc)=? AND COALESCE(statut,'ACTIF')='ACTIF'", (fid, type_doc))

                conn.execute("""INSERT INTO flotte_documents (flotte_id, type_doc, titre, nom_fichier, date_upload, date_debut, date_expiration, taille_ko, statut, num_doc, compagnie, observation)
                                VALUES (?,?,?,?,?,?,?,?,'ACTIF',?,?,?)""",
                             (fid, type_doc, titre, rel_url, today_str(), dt_deb, dt_exp, size_kb, num_doc, comp, obs))

                # Auto-update flotte expiration dates & numbers
                if auto_upd:
                    if type_doc == "ASSURANCE":
                        conn.execute("UPDATE flotte SET date_assur=CASE WHEN ?!='' THEN ? ELSE date_assur END, num_assurance=CASE WHEN ?!='' THEN ? ELSE num_assurance END, compagnie_assur=CASE WHEN ?!='' THEN ? ELSE compagnie_assur END WHERE id=?",
                                     (dt_exp, dt_exp, num_doc, num_doc, comp, comp, fid))
                    elif type_doc == "CONTRÔLE TECHNIQUE":
                        conn.execute("UPDATE flotte SET ct_requis=1, date_ct=CASE WHEN ?!='' THEN ? ELSE date_ct END, num_ct=CASE WHEN ?!='' THEN ? ELSE num_ct END WHERE id=?",
                                     (dt_exp, dt_exp, num_doc, num_doc, fid))
                    elif type_doc == "CERTIFICAT CAB-EX":
                        conn.execute("UPDATE flotte SET date_cabex=CASE WHEN ?!='' THEN ? ELSE date_cabex END, num_cabex=CASE WHEN ?!='' THEN ? ELSE num_cabex END WHERE id=?",
                                     (dt_exp, dt_exp, num_doc, num_doc, fid))

                log_audit(conn, user, role, "MAJ DOC ENGIN", "FLOTTE", f"ENGIN #{fid}", f"{type_doc} | EXP:{dt_exp or '-'} ({size_kb} Ko)", ip)
                conn.commit()
                return self._send_json({"ok": True, "url": rel_url})

            elif path.startswith("/api/flotte/docs/") and path.endswith("/delete"):
                did = int(path.split("/")[4])
                row = conn.execute("SELECT * FROM flotte_documents WHERE id=?", (did,)).fetchone()
                if row:
                    rel = str(row["nom_fichier"]).lstrip("/")
                    fpath = os.path.join(BASE_DIR, rel)
                    if os.path.isfile(fpath):
                        try: os.remove(fpath)
                        except Exception: pass
                    conn.execute("DELETE FROM flotte_documents WHERE id=?", (did,))
                    log_audit(conn, user, role, "SUPPR DOC ENGIN", "FLOTTE", f"DOC #{did}", row["type_doc"], ip)
                    conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/flotte/conducteurs/affecter":
                fid = int(data.get("flotte_id") or 0)
                cnom = up(data.get("conducteur_nom"))
                poste_eq = up(data.get("poste_equipe")) or "TITULAIRE"
                dt_deb = str(data.get("date_debut") or today_str()).strip()
                motif = up(data.get("motif")) or "AFFECTATION"
                obs = up(data.get("observation"))
                if not fid or not cnom:
                    return self._send_json({"ok": False, "error": "Engin et nom du conducteur obligatoires"}, 400)
                fl = conn.execute("SELECT id, immatriculation, marque, capacite, site_actuel FROM flotte WHERE id=?", (fid,)).fetchone()
                if not fl:
                    return self._send_json({"ok": False, "error": "Engin introuvable"}, 404)
                emp = conn.execute("SELECT id FROM personnel_rh WHERE UPPER(TRIM(nom || ' ' || prenom))=? OR UPPER(TRIM(prenom || ' ' || nom))=? LIMIT 1", (cnom, cnom)).fetchone()
                emp_id = emp["id"] if emp else 0
                enom = f"{fl['marque']} ({fl['capacite']})".strip() if fl["capacite"] else fl["marque"]
                conn.execute("""INSERT INTO flotte_conducteurs (flotte_id, immatriculation, engin_nom, employe_id, conducteur_nom, poste_equipe, date_debut, date_fin, motif, statut, observation, utilisateur, created_at)
                                VALUES (?,?,?,?,?,?,?,'',?,'EN COURS',?,?,?)""",
                             (fid, fl["immatriculation"], enom, emp_id, cnom, poste_eq, dt_deb, motif, obs, user, now_str()))
                if emp_id and "RÉCUP" not in poste_eq:
                    conn.execute("UPDATE personnel_rh SET engin_affecte=?, site_actuel=? WHERE id=?", (fl["immatriculation"], fl["site_actuel"], emp_id))
                log_audit(conn, user, role, "AFFECTATION CONDUCTEUR", "FLOTTE", fl["immatriculation"], f"{cnom} ({poste_eq}) | {motif}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/flotte/conducteurs/cloturer":
                aid = int(data.get("id") or 0)
                dt_fin = str(data.get("date_fin") or today_str()).strip()
                motif_f = up(data.get("motif_fin")) or "FIN D'AFFECTATION"
                row = conn.execute("SELECT * FROM flotte_conducteurs WHERE id=?", (aid,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Affectation introuvable"}, 404)
                new_obs = f"{row['observation']} | FIN: {motif_f}".strip(" |")
                conn.execute("UPDATE flotte_conducteurs SET statut='TERMINÉ', date_fin=?, observation=? WHERE id=?", (dt_fin, new_obs, aid))
                log_audit(conn, user, role, "FIN AFFECTATION", "FLOTTE", row["immatriculation"], f"{row['conducteur_nom']} | {motif_f} ({dt_fin})", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/flotte/conducteurs/remplacer":
                aid = int(data.get("assignment_id") or 0)
                new_cond = up(data.get("nouveau_conducteur"))
                dt_eff = str(data.get("date_effet") or today_str()).strip()
                motif = up(data.get("motif")) or "RELÈVE"
                obs = up(data.get("observation"))
                if not aid or not new_cond:
                    return self._send_json({"ok": False, "error": "Affectation sortante et nouveau conducteur requis"}, 400)
                old_r = conn.execute("SELECT * FROM flotte_conducteurs WHERE id=?", (aid,)).fetchone()
                if not old_r:
                    return self._send_json({"ok": False, "error": "Affectation sortante introuvable"}, 404)
                # Close outgoing driver
                old_obs = f"{old_r['observation']} | REMPLACÉ PAR {new_cond} ({motif})".strip(" |")
                conn.execute("UPDATE flotte_conducteurs SET statut='TERMINÉ', date_fin=?, observation=? WHERE id=?", (dt_eff, old_obs, aid))
                # Open incoming driver on same machine & shift
                emp = conn.execute("SELECT id FROM personnel_rh WHERE UPPER(TRIM(nom || ' ' || prenom))=? OR UPPER(TRIM(prenom || ' ' || nom))=? LIMIT 1", (new_cond, new_cond)).fetchone()
                emp_id = emp["id"] if emp else 0
                conn.execute("""INSERT INTO flotte_conducteurs (flotte_id, immatriculation, engin_nom, employe_id, conducteur_nom, poste_equipe, date_debut, date_fin, motif, statut, observation, utilisateur, created_at)
                                VALUES (?,?,?,?,?,?,?,'',?,'EN COURS',?,?,?)""",
                             (old_r["flotte_id"], old_r["immatriculation"], old_r["engin_nom"], emp_id, new_cond, old_r["poste_equipe"], dt_eff, motif, f"REMPLACE {old_r['conducteur_nom']} {obs}".strip(), user, now_str()))
                if emp_id:
                    fl = conn.execute("SELECT site_actuel FROM flotte WHERE id=?", (old_r["flotte_id"],)).fetchone()
                    conn.execute("UPDATE personnel_rh SET engin_affecte=?, site_actuel=? WHERE id=?", (old_r["immatriculation"], fl["site_actuel"] if fl else "BASE HMD", emp_id))
                log_audit(conn, user, role, f"REMPLACEMENT ({motif})", "FLOTTE", old_r["immatriculation"], f"{old_r['conducteur_nom']} -> {new_cond} ({dt_eff})", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/flotte/conducteurs/echanger":
                id1 = int(data.get("id_1") or 0)
                id2 = int(data.get("id_2") or 0)
                dt_eff = str(data.get("date_effet") or today_str()).strip()
                motif = up(data.get("motif")) or "PERMUTATION / ÉCHANGE"
                if not id1 or not id2 or id1 == id2:
                    return self._send_json({"ok": False, "error": "Sélectionnez deux affectations actives différentes à échanger"}, 400)
                r1 = conn.execute("SELECT * FROM flotte_conducteurs WHERE id=? AND statut='EN COURS'", (id1,)).fetchone()
                r2 = conn.execute("SELECT * FROM flotte_conducteurs WHERE id=? AND statut='EN COURS'", (id2,)).fetchone()
                if not r1 or not r2:
                    return self._send_json({"ok": False, "error": "Les deux affectations doivent être EN COURS"}, 400)
                # Close both
                conn.execute("UPDATE flotte_conducteurs SET statut='TERMINÉ', date_fin=?, observation=? WHERE id=?",
                             (dt_eff, f"{r1['observation']} | ÉCHANGE AVEC {r2['conducteur_nom']} ({r2['immatriculation']})".strip(" |"), id1))
                conn.execute("UPDATE flotte_conducteurs SET statut='TERMINÉ', date_fin=?, observation=? WHERE id=?",
                             (dt_eff, f"{r2['observation']} | ÉCHANGE AVEC {r1['conducteur_nom']} ({r1['immatriculation']})".strip(" |"), id2))
                # Open swapped assignments
                conn.execute("""INSERT INTO flotte_conducteurs (flotte_id, immatriculation, engin_nom, employe_id, conducteur_nom, poste_equipe, date_debut, date_fin, motif, statut, observation, utilisateur, created_at)
                                VALUES (?,?,?,?,?,?,?,'',?,'EN COURS',?,?,?)""",
                             (r2["flotte_id"], r2["immatriculation"], r2["engin_nom"], r1["employe_id"], r1["conducteur_nom"], r2["poste_equipe"], dt_eff, motif, f"PERMUTATION AVEC {r2['conducteur_nom']}", user, now_str()))
                conn.execute("""INSERT INTO flotte_conducteurs (flotte_id, immatriculation, engin_nom, employe_id, conducteur_nom, poste_equipe, date_debut, date_fin, motif, statut, observation, utilisateur, created_at)
                                VALUES (?,?,?,?,?,?,?,'',?,'EN COURS',?,?,?)""",
                             (r1["flotte_id"], r1["immatriculation"], r1["engin_nom"], r2["employe_id"], r2["conducteur_nom"], r1["poste_equipe"], dt_eff, motif, f"PERMUTATION AVEC {r1['conducteur_nom']}", user, now_str()))
                if r1["employe_id"]:
                    conn.execute("UPDATE personnel_rh SET engin_affecte=? WHERE id=?", (r2["immatriculation"], r1["employe_id"]))
                if r2["employe_id"]:
                    conn.execute("UPDATE personnel_rh SET engin_affecte=? WHERE id=?", (r1["immatriculation"], r2["employe_id"]))
                log_audit(conn, user, role, "ÉCHANGE CONDUCTEURS", "FLOTTE", f"{r1['immatriculation']}<->{r2['immatriculation']}", f"{r1['conducteur_nom']} <-> {r2['conducteur_nom']}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/flotte/delete":
                fid = int(data.get("id") or 0)
                row = conn.execute("SELECT * FROM flotte WHERE id=?", (fid,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Engin introuvable"}, 404)
                rd = dict(row)
                push_undo(conn, user, f"Suppression Engin {rd['immatriculation']} ({rd['marque']})", "flotte", "INSERT_FLOTTE", rd)
                conn.execute("DELETE FROM flotte_documents WHERE flotte_id=?", (fid,))
                conn.execute("DELETE FROM flotte WHERE id=?", (fid,))
                log_audit(conn, user, role, "SUPPR ENGIN", "FLOTTE", rd["code"], f"{rd['immatriculation']} | {rd['marque']} | {rd['proprietaire_nom']}", ip)
                conn.commit()
                return self._send_json({"ok": True, "deleted": rd["immatriculation"]})

            elif path == "/api/flotte/imputer_st":
                imm = up(data.get("immatriculation"))
                st_nom = up(data.get("proprietaire_nom"))
                mnt = round(flt(data.get("montant")), 2)
                du_s = str(data.get("du") or "").strip()
                au_s = str(data.get("au") or "").strip()
                if not st_nom or mnt <= 0:
                    return self._send_json({"ok": False, "error": "Sous-traitant et montant > 0 requis"}, 400)
                st_row = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (st_nom,)).fetchone()
                if not st_row:
                    first_w = st_nom.split()[0]
                    if len(first_w) >= 3:
                        st_row = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(nom) LIKE ? LIMIT 1", (f"%{first_w}%",)).fetchone()
                if not st_row:
                    return self._send_json({"ok": False, "error": f"Sous-traitant '{st_nom}' introuvable dans la liste Sous-Traitants"}, 404)
                per_txt = f" ({du_s or 'DÉBUT'} -> {au_s or today_str()})"
                obs = f"CONSOMMATION PIÈCES {imm}{per_txt}"
                push_undo(conn, user, f"Imputation Conso {st_row['nom']} ({mnt:,.0f} DA)", "sous_traitants", "UPDATE_ROW",
                          {"id": st_row["id"], "data": {"total_reglements": st_row["total_reglements"], "observation": st_row["observation"]}})
                conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ?, observation=? WHERE id=?",
                             (mnt, obs, st_row["id"]))
                conn.execute("""INSERT INTO soustraitant_operations
                                (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                             (st_row["nom"], today_str()[3:], 0, 0, 0, du_s, au_s, imm, mnt, today_str(), obs))
                log_audit(conn, user, role, "IMPUTATION CONSO S-T", "SOUS_TRAITANTS", st_row["nom"], f"{imm} | -{mnt:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "sous_traitant": st_row["nom"], "montant": mnt})


            elif path == "/api/fournisseurs/factures":
                _ensure_v80_factures_fourn_table(conn)
                fourn = up(data.get("fournisseur"))
                num_f = up(data.get("num_facture"))
                if not fourn or not num_f:
                    return self._send_json({"ok": False, "error": "Fournisseur et N° Facture obligatoires"}, 400)
                dt_f = str(data.get("date_facture") or today_str()).strip()
                cat_f = up(data.get("categorie") or "GASOIL")
                m_ht = round(flt(data.get("montant_ht")), 2)
                tva_on = 1 if str(data.get("tva_actif", "0")) in ("1", "True", "true", "OUI") else 0
                tva_r = round(flt(data.get("tva_taux") or 19), 2) if tva_on else 0.0
                m_tva = round(m_ht * (tva_r / 100.0), 2) if tva_on else 0.0
                m_ttc = round(flt(data.get("montant_ttc")) or (m_ht + m_tva), 2)
                if m_ttc <= 0:
                    return self._send_json({"ok": False, "error": "Montant facture invalide (> 0)"}, 400)
                if m_ht <= 0:
                    m_ht = m_ttc
                obs_f = str(data.get("observation") or "").strip()

                ex_f = conn.execute("SELECT id FROM fournisseurs WHERE UPPER(TRIM(nom))=? LIMIT 1", (fourn,)).fetchone()
                if not ex_f:
                    conn.execute("INSERT INTO fournisseurs (nom, code_prefixe, observation) VALUES (?,?,?)", (fourn, fourn[:4], "CRÉÉ AUTO"))

                conn.execute("""INSERT INTO factures_fournisseurs
                                (fournisseur, num_facture, date_facture, categorie, montant_ht, tva_taux, montant_tva, montant_ttc, statut_reglement, observation, created_at)
                                VALUES (?,?,?,?,?,?,?,?,'NON PAYÉE',?,?)""",
                             (fourn, num_f, dt_f, cat_f, m_ht, tva_r, m_tva, m_ttc, obs_f, now_str()))
                log_audit(conn, user, role, "FACTURE FOURNISSEUR (À PAYER)", "FOURNISSEURS", num_f, f"{fourn} | {cat_f} | TTC:{m_ttc:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "num_facture": num_f, "montant_ttc": m_ttc})
            elif path == "/api/fournisseurs/factures/regler-lot":
                _ensure_v80_factures_fourn_table(conn)
                fourn = up(data.get("fournisseur"))
                ids = data.get("ids") or []
                if not fourn or not isinstance(ids, list) or len(ids) == 0:
                    return self._send_json({"ok": False, "error": "Sélectionnez au moins une facture à régler"}, 400)
                dt_p = str(data.get("date_paiement") or today_str()).strip()
                mode_p = up(data.get("mode_paiement") or "VIREMENT BANCAIRE")
                ref_p = str(data.get("ref_paiement") or "-").strip().upper()
                obs_p = str(data.get("observation") or "").strip()

                placeholders = ",".join("?" for _ in ids)
                rows = conn.execute(f"SELECT * FROM factures_fournisseurs WHERE id IN ({placeholders}) AND UPPER(TRIM(fournisseur))=? AND statut_reglement!='PAYÉE'", list(ids) + [fourn]).fetchall()
                if not rows:
                    return self._send_json({"ok": False, "error": "Aucune facture non payée correspondante"}, 400)

                tot_ttc = round(sum(flt(r["montant_ttc"]) for r in rows), 2)
                tot_ht = round(sum(flt(r["montant_ht"]) for r in rows), 2)
                tot_tva = round(sum(flt(r["montant_tva"]) for r in rows), 2)
                nums = ", ".join(str(r["num_facture"]) for r in rows)

                yr_p = datetime.date.today().year
                if yr_p >= 2027:
                    cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs WHERE num_paiement LIKE ?", (f"PAY-%/{yr_p}",)).fetchone()[0] + 1
                    num_pay = f"PAY-{cnt:04d}/{yr_p}"
                else:
                    cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs").fetchone()[0] + 1
                    num_pay = f"PAY-{cnt:04d}"

                conn.execute("""INSERT INTO paiements_fournisseurs
                                (num_paiement, date_paiement, fournisseur, montant, mode_paiement, ref_paiement, br_couverts, utilisateur, observation, montant_ht, tva_taux, montant_tva, type_reglement)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'GROUPÉ')""",
                             (num_pay, dt_p, fourn, tot_ttc, mode_p, ref_p, f"FACTURES: {nums}"[:220], user, obs_p or f"Règlement groupé factures {nums}", tot_ht, 0.0, tot_tva))

                for r in rows:
                    conn.execute("UPDATE factures_fournisseurs SET statut_reglement='PAYÉE', ref_paiement=?, date_paiement=? WHERE id=?",
                                 (ref_p, dt_p, r["id"]))

                log_audit(conn, user, role, "PAIEMENT GROUPÉ FACTURES FRN", "FOURNISSEURS", fourn, f"{len(rows)} fact. ({nums}) | {tot_ttc:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "num_paiement": num_pay, "montant_ttc": tot_ttc, "nb_factures": len(rows)})

            elif path == "/api/fournisseurs/factures/update":
                _ensure_v80_factures_fourn_table(conn)
                fid = int(data.get("id") or 0)
                row = conn.execute("SELECT * FROM factures_fournisseurs WHERE id=?", (fid,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Facture introuvable"}, 404)
                num_f = up(data.get("num_facture") or row["num_facture"])
                dt_f = str(data.get("date_facture") or row["date_facture"] or today_str()).strip()
                cat_f = up(data.get("categorie") or row["categorie"] or "GASOIL")
                m_ht = round(flt(data.get("montant_ht") if data.get("montant_ht") is not None else row["montant_ht"]), 2)
                tva_on = 1 if str(data.get("tva_actif", "0")) in ("1", "True", "true", "OUI") else 0
                tva_r = round(flt(data.get("tva_taux") or 19), 2) if tva_on else 0.0
                m_tva = round(m_ht * (tva_r / 100.0), 2) if tva_on else 0.0
                m_ttc = round(flt(data.get("montant_ttc")) or (m_ht + m_tva), 2)
                if m_ttc <= 0:
                    return self._send_json({"ok": False, "error": "Montant facture invalide (> 0)"}, 400)
                if m_ht <= 0:
                    m_ht = m_ttc
                obs_f = str(data.get("observation") if data.get("observation") is not None else row["observation"] or "").strip()
                conn.execute("""UPDATE factures_fournisseurs
                                SET num_facture=?, date_facture=?, categorie=?, montant_ht=?, tva_taux=?, montant_tva=?, montant_ttc=?, observation=?
                                WHERE id=?""",
                             (num_f, dt_f, cat_f, m_ht, tva_r, m_tva, m_ttc, obs_f, fid))
                log_audit(conn, user, role, "MODIF FACTURE FOURNISSEUR", "FOURNISSEURS", num_f, f"{row['fournisseur']} | TTC:{m_ttc:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": fid, "num_facture": num_f, "montant_ttc": m_ttc})

            elif path == "/api/fournisseurs/factures/delete":
                _ensure_v80_factures_fourn_table(conn)
                fid = int(data.get("id") or 0)
                row = conn.execute("SELECT * FROM factures_fournisseurs WHERE id=?", (fid,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Facture introuvable"}, 404)
                conn.execute("DELETE FROM factures_fournisseurs WHERE id=?", (fid,))
                log_audit(conn, user, role, "SUPPRESSION FACTURE FOURNISSEUR", "FOURNISSEURS", row["num_facture"], f"{row['fournisseur']} | {flt(row['montant_ttc']):,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": fid})

            elif path == "/api/fournisseurs":
                nom = up(data.get("nom"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Nom obligatoire"}, 400)
                pref = up(data.get("code_prefixe")) or nom[:3]
                conn.execute("INSERT OR REPLACE INTO fournisseurs (code_prefixe, nom, telephone, adresse, nif_rc) VALUES (?,?,?,?,?)",
                             (pref, nom, up(data.get("telephone")), up(data.get("adresse")) or "HASSI MESSAOUD", up(data.get("nif_rc"))))
                log_audit(conn, user, role, "MAJ FOURNISSEUR", "FOURNISSEURS", pref, nom, ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/paiements":
                fourn = up(data.get("fournisseur"))
                mnt = flt(data.get("montant"))
                if not fourn or mnt <= 0:
                    return self._send_json({"ok": False, "error": "Fournisseur et montant valide requis"}, 400)
                mode = up(data.get("mode_paiement")) or "CHÈQUE"
                ref = up(data.get("ref_paiement")) or "-"
                brs = up(data.get("br_couverts")) or "AVANCE SUR COMPTE"
                yr_p = datetime.date.today().year
                if yr_p >= 2027:
                    cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs WHERE num_paiement LIKE ?", (f"PAY-%/{yr_p}",)).fetchone()[0] + 1
                    num_p = f"PAY-{cnt:04d}/{yr_p}"
                else:
                    cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs").fetchone()[0] + 1
                    num_p = f"PAY-{cnt:04d}"
                conn.execute("""INSERT INTO paiements_fournisseurs (num_paiement, date_paiement, fournisseur, montant, mode_paiement, ref_paiement, br_couverts, utilisateur, observation)
                                VALUES (?,?,?,?,?,?,?,?,?)""",
                             (num_p, today_str(), fourn, mnt, mode, ref, brs, user, up(data.get("observation"))))
                for b in [x.strip() for x in brs.split(",") if x.strip() and x.strip() != "AVANCE SUR COMPTE"]:
                    conn.execute("UPDATE br_reception SET statut_paiement='PAYÉ', ref_paiement=? WHERE UPPER(num_br)=?", (f"{mode} ({ref}) - {today_str()}", b))
                log_audit(conn, user, role, "PAIEMENT FOURNISSEUR", "PAIEMENTS", num_p, f"{fourn} | {mnt:,.2f} DA ({mode})", ip)
                conn.commit()
                return self._send_json({"ok": True, "num_paiement": num_p})

            elif path == "/api/paiements/intelligent":
                fourn = up(data.get("fournisseur"))
                target = flt(data.get("montant"))
                if not fourn or target <= 0:
                    return self._send_json({"ok": False, "error": "Fournisseur et montant requis"}, 400)
                br_rows = conn.execute("""SELECT num_br, SUM(montant_ttc) AS tot FROM br_reception
                                          WHERE UPPER(fournisseur)=? AND statut_validation IN ('FEU VERT FINANCE','VALIDÉ - DIRECTION') AND statut_paiement='NON PAYÉ'
                                          GROUP BY num_br HAVING tot > 0""", (fourn,)).fetchall()
                if not br_rows:
                    return self._send_json({"ok": False, "error": "Aucun BR avec FEU VERT FINANCE non payé pour ce fournisseur."}, 400)
                items = [(r["num_br"], float(r["tot"])) for r in br_rows][:18]
                best_diff, best_sum, best_sel = 1e30, 0.0, []
                for mask in range(1, 1 << len(items)):
                    s = 0.0
                    sel = []
                    for i in range(len(items)):
                        if mask & (1 << i):
                            s += items[i][1]
                            sel.append(items[i][0])
                    if abs(target - s) < best_diff:
                        best_diff, best_sum, best_sel = abs(target - s), s, sel
                return self._send_json({"ok": True, "brs": best_sel, "total_selectionne": round(best_sum, 2), "ecart": round(target - best_sum, 2)})

            elif path == "/api/sous_traitants/reglement":
                sid = int(data["id"])
                mnt = flt(data.get("montant"))
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant invalide"}, 400)
                prev_s = conn.execute("SELECT nom, total_reglements, observation FROM sous_traitants WHERE id=?", (sid,)).fetchone()
                if prev_s:
                    push_undo(conn, user, f"Règlement S-T {prev_s['nom']} ({mnt:,.0f} DA)", "sous_traitants", "UPDATE_ROW",
                              {"id": sid, "data": {"total_reglements": prev_s["total_reglements"], "observation": prev_s["observation"]}})
                conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ?, observation=? WHERE id=?",
                             (mnt, f"RÈGLEMENT {today_str()} ({up(data.get('ref'))})", sid))
                log_audit(conn, user, role, "RÈGLEMENT S-T", "SOUS_TRAITANTS", str(sid), f"{mnt:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/clients/encaissement":
                cid = int(data["id"])
                mnt = flt(data.get("montant"))
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant invalide"}, 400)
                prev_c = conn.execute("SELECT nom, total_credit, observation FROM clients WHERE id=?", (cid,)).fetchone()
                if prev_c:
                    push_undo(conn, user, f"Encaissement {prev_c['nom']} ({mnt:,.0f} DA)", "clients", "UPDATE_ROW",
                              {"id": cid, "data": {"total_credit": prev_c["total_credit"], "observation": prev_c["observation"]}})
                conn.execute("UPDATE clients SET total_credit = total_credit + ?, observation=? WHERE id=?",
                             (mnt, f"ENCAISSÉ {today_str()} ({up(data.get('ref'))})", cid))
                log_audit(conn, user, role, "ENCAISSEMENT CLIENT", "CLIENTS", str(cid), f"{mnt:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True})



            elif path == "/api/export-xlsx/custom":
                title_s = str(data.get("title") or "SARL EL HOUDA TRANS — EXPORT TABLEAU").strip()
                fname = str(data.get("filename") or f"EL_HOUDA_EXPORT_{today_str().replace('/','-')}.xlsx").strip()
                hdrs = data.get("headers") or []
                raw_rows = data.get("rows") or []
                num_cols = []
                parsed_rows = []
                for r in raw_rows:
                    pr = []
                    for ci, v in enumerate(r):
                        s = str(v or "").strip()
                        s_num = re.sub(r'[\s\u00a0]', '', s).replace(',', '.').replace('DA', '').strip()
                        if s_num and re.match(r'^-?\d+(\.\d+)?$', s_num) and not re.match(r'^0\d{4,}', s_num):
                            pr.append(float(s_num))
                            if ci not in num_cols:
                                num_cols.append(ci)
                        else:
                            pr.append(s)
                    parsed_rows.append(pr)
                xlsx = build_styled_xlsx([{
                    "name": "EXPORT",
                    "title": f"SARL EL HOUDA TRANS — {title_s}",
                    "subtitle": f"Export Tableau Filtré (.xlsx) • {len(parsed_rows)} lignes • {today_str()}",
                    "headers": hdrs,
                    "rows": parsed_rows,
                    "num_cols": num_cols
                }])
                return self._send_xlsx(fname, xlsx)



            elif path == "/api/doc/delete":
                if up(role) not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Accès refusé : la suppression des bons est réservée au DIRECTEUR uniquement."}, 403)
                dtype = up(data.get("doc_type"))
                ref = str(data.get("ref") or "").strip()
                motif = str(data.get("motif") or "ERREUR DE SAISIE").strip()
                if not dtype or not ref:
                    return self._send_json({"ok": False, "error": "Type de document et référence requis"}, 400)

                if dtype == "BR":
                    _ensure_br_v44_cols(conn)
                    rows_br = conn.execute("SELECT * FROM br_reception WHERE UPPER(num_br)=?", (up(ref),)).fetchall()
                    if not rows_br:
                        return self._send_json({"ok": False, "error": f"BR '{ref}' introuvable"}, 404)
                    num_bc_ref = up(rows_br[0]["num_bc"])
                    fourn_ref = rows_br[0]["fournisseur"]
                    tot_ttc = round(sum(float(r["montant_ttc"] or 0) for r in rows_br), 2)
                    nb_l = len(rows_br)
                    conn.execute("DELETE FROM br_reception WHERE UPPER(num_br)=?", (up(ref),))
                    # Clean up any auto-created ESPÈCES payment linked exclusively to this BR
                    conn.execute("DELETE FROM paiements_fournisseurs WHERE UPPER(br_couverts)=? AND UPPER(mode_paiement)='ESPÈCES'", (up(ref),))
                    # Recompute linked BC status accurately
                    bc_new_statut = ""
                    if num_bc_ref:
                        bc_rows = conn.execute("SELECT UPPER(TRIM(designation)) AS d, SUM(quantite) AS q FROM bc_commandes WHERE UPPER(num_bc)=? GROUP BY UPPER(TRIM(designation))", (num_bc_ref,)).fetchall()
                        if bc_rows:
                            rec_rows = conn.execute("SELECT UPPER(TRIM(designation)) AS d, SUM(quantite) AS q FROM br_reception WHERE UPPER(num_bc)=? GROUP BY UPPER(TRIM(designation))", (num_bc_ref,)).fetchall()
                            rec_map = {r["d"]: float(r["q"] or 0) for r in rec_rows}
                            tot_rec = sum(rec_map.values())
                            all_ok = all(rec_map.get(r["d"], 0.0) >= float(r["q"] or 0) for r in bc_rows)
                            bc_new_statut = "REÇU TOTAL" if all_ok else ("REÇU PARTIEL" if tot_rec > 0 else "EN ATTENTE")
                            conn.execute("UPDATE bc_commandes SET statut=? WHERE UPPER(num_bc)=?", (bc_new_statut, num_bc_ref))
                    log_audit(conn, user, role, "SUPPRESSION BR (DIRECTEUR)", "BR_RECEPTION", up(ref), f"{fourn_ref} | {nb_l} lignes | {tot_ttc:,.2f} DA | BC:{num_bc_ref or '-'}->{bc_new_statut or '-'} | Motif: {motif}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "deleted": up(ref), "nb_lignes": nb_l, "bc_statut": bc_new_statut, "message": f"BR {up(ref)} supprimé. Le stock et le CUMP ont été recalculés automatiquement."})

                elif dtype == "BS":
                    rows_bs = conn.execute("SELECT * FROM sorties_atelier WHERE UPPER(num_bs)=?", (up(ref),)).fetchall()
                    if not rows_bs:
                        return self._send_json({"ok": False, "error": f"BS '{ref}' introuvable"}, 404)
                    nb_l = len(rows_bs)
                    ben = rows_bs[0]["beneficiaire"] or ""
                    site = rows_bs[0]["site"] or ""
                    conn.execute("DELETE FROM sorties_atelier WHERE UPPER(num_bs)=?", (up(ref),))
                    log_audit(conn, user, role, "SUPPRESSION BS (DIRECTEUR)", "SORTIES_ATELIER", up(ref), f"{ben} | {site} | {nb_l} lignes | Motif: {motif}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "deleted": up(ref), "nb_lignes": nb_l, "message": f"BS {up(ref)} supprimé. Les quantités ont été restituées au stock automatiquement."})

                elif dtype == "BC":
                    rows_bc = conn.execute("SELECT * FROM bc_commandes WHERE UPPER(num_bc)=?", (up(ref),)).fetchall()
                    if not rows_bc:
                        return self._send_json({"ok": False, "error": f"BC '{ref}' introuvable"}, 404)
                    nb_l = len(rows_bc)
                    fourn_ref = rows_bc[0]["fournisseur"] or ""
                    conn.execute("DELETE FROM bc_commandes WHERE UPPER(num_bc)=?", (up(ref),))
                    log_audit(conn, user, role, "SUPPRESSION BC (DIRECTEUR)", "BC_COMMANDES", up(ref), f"{fourn_ref} | {nb_l} lignes | Motif: {motif}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "deleted": up(ref), "nb_lignes": nb_l, "message": f"BC {up(ref)} supprimé avec succès."})

                elif dtype == "OM":
                    row_om = conn.execute("SELECT * FROM ordres_mission WHERE UPPER(num_om)=?", (up(ref),)).fetchone()
                    if not row_om:
                        return self._send_json({"ok": False, "error": f"OM '{ref}' introuvable"}, 404)
                    conn.execute("DELETE FROM ordres_mission WHERE UPPER(num_om)=?", (up(ref),))
                    log_audit(conn, user, role, "SUPPRESSION OM (DIRECTEUR)", "ORDRES_MISSION", up(ref), f"{row_om['nom_prenom']} | {row_om['destination']} | Motif: {motif}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "deleted": up(ref), "message": f"Ordre de Mission {up(ref)} supprimé."})

                elif dtype == "FACTURE":
                    fac = conn.execute("SELECT * FROM factures_clients WHERE id=?", (ref,)).fetchone()
                    if not fac:
                        fac = conn.execute("SELECT * FROM factures_clients WHERE UPPER(num_facture)=?", (up(ref),)).fetchone()
                    if not fac:
                        return self._send_json({"ok": False, "error": f"Facture '{ref}' introuvable"}, 404)
                    nf = up(fac["num_facture"])
                    cli = fac["client"] or ""
                    net = float(fac["net_a_payer"] or 0)
                    conn.execute("DELETE FROM factures_clients WHERE id=?", (fac["id"],))
                    conn.execute("UPDATE pointage_clients SET num_facture='', etat_facture='EN ATTENTE' WHERE UPPER(num_facture)=?", (nf,))
                    try:
                        conn.execute("DELETE FROM facture_documents WHERE facture_id=? OR UPPER(num_facture)=?", (fac["id"], nf))
                    except Exception:
                        pass
                    log_audit(conn, user, role, "SUPPRESSION FACTURE (DIRECTEUR)", "FACTURES_CLIENTS", nf, f"{cli} | {net:,.2f} DA | Motif: {motif}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "deleted": nf, "message": f"Facture {nf} supprimée et déliée du pointage."})

                else:
                    return self._send_json({"ok": False, "error": f"Type de document non supporté: {dtype}"}, 400)

            elif path == "/api/pointage":
                _ensure_pointage_v46_cols(conn)
                pid = data.get("id")
                client = up(data.get("client")) or "ENTP"
                num_bc = up(data.get("num_bc"))
                mois = up(data.get("mois"))
                site_tp = up(data.get("site_tp"))
                num_facture = up(data.get("num_facture"))
                etat_facture = up(data.get("etat_facture")) or ("FACTURÉ" if num_facture else "EN ATTENTE")
                date_reglement = str(data.get("date_reglement") or "").strip()
                immat = up(data.get("immatriculation"))
                prop = up(data.get("proprietaire")) or "EL HOUDA"
                nbr_jours = flt(data.get("nbr_jours"))
                tarif_jour = flt(data.get("tarif_jour"))
                pen_mode = up(data.get("pen_mode")) or "DA"
                pen_val = flt(data.get("pen_val") if data.get("pen_val") is not None else data.get("penalite"))
                sb_jours = flt(data.get("standby_jours"))
                sb_taux = flt(data.get("standby_taux")) if data.get("standby_taux") not in (None, "") else 40.0
                gasoil = flt(data.get("gasoil"))
                remarque = str(data.get("remarque") or "").strip()
                if not mois or not site_tp:
                    return self._send_json({"ok": False, "error": "Mois et Site / TP sont requis"}, 400)
                pen_da, sb_mnt, net_ht = _calc_pointage_entp(nbr_jours, tarif_jour, pen_mode, pen_val, sb_jours, sb_taux)
                if pid:
                    conn.execute("""
                        UPDATE pointage_clients
                        SET client=?, num_bc=?, mois=?, site_tp=?, num_facture=?, etat_facture=?, date_reglement=?,
                            immatriculation=?, proprietaire=?, nbr_jours=?, penalite=?, tarif_jour=?, gasoil=?,
                            pen_mode=?, pen_val=?, standby_jours=?, standby_taux=?, standby_montant=?, net_ht_reel=?, remarque=?
                        WHERE id=?
                    """, (client, num_bc, mois, site_tp, num_facture, etat_facture, date_reglement,
                          immat, prop, nbr_jours, pen_da, tarif_jour, gasoil,
                          pen_mode, pen_val, sb_jours, sb_taux, sb_mnt, net_ht, remarque, pid))
                    log_audit(conn, user, role, "MODIF POINTAGE CLIENT", "POINTAGE_CLIENTS", str(pid), f"{mois} | {site_tp} | {net_ht}", ip)
                    out_id = int(pid)
                else:
                    cur = conn.execute("""
                        INSERT INTO pointage_clients (
                            client, num_bc, mois, site_tp, num_facture, etat_facture, date_reglement,
                            immatriculation, proprietaire, nbr_jours, penalite, tarif_jour, gasoil,
                            pen_mode, pen_val, standby_jours, standby_taux, standby_montant, net_ht_reel, remarque
                        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """, (client, num_bc, mois, site_tp, num_facture, etat_facture, date_reglement,
                          immat, prop, nbr_jours, pen_da, tarif_jour, gasoil,
                          pen_mode, pen_val, sb_jours, sb_taux, sb_mnt, net_ht, remarque))
                    out_id = cur.lastrowid
                    log_audit(conn, user, role, "AJOUT POINTAGE CLIENT", "POINTAGE_CLIENTS", str(out_id), f"{mois} | {site_tp} | {net_ht}", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": out_id, "net_ht": net_ht, "penalite": pen_da, "standby_montant": sb_mnt})

            elif path == "/api/pointage/generer-mois":
                _ensure_pointage_v46_cols(conn)
                new_mois = up(data.get("mois"))
                src_mois = up(data.get("source_mois"))
                def_jours = flt(data.get("nbr_jours") or 30)
                if not new_mois:
                    return self._send_json({"ok": False, "error": "Mois cible requis (ex: NOVEMBRE 2026)"}, 400)
                if not src_mois:
                    r0 = conn.execute("SELECT mois FROM pointage_clients ORDER BY id DESC LIMIT 1").fetchone()
                    src_mois = r0["mois"] if r0 else ""
                if not src_mois:
                    return self._send_json({"ok": False, "error": "Aucun mois source trouvé"}, 400)
                src_rows = conn.execute("SELECT * FROM pointage_clients WHERE UPPER(mois)=? ORDER BY id ASC", (src_mois,)).fetchall()
                existing_keys = {
                    (up(r["site_tp"]), up(r["immatriculation"]))
                    for r in conn.execute("SELECT site_tp, immatriculation FROM pointage_clients WHERE UPPER(mois)=?", (new_mois,)).fetchall()
                }
                added = 0
                for r in src_rows:
                    key = (up(r["site_tp"]), up(r["immatriculation"]))
                    if key in existing_keys:
                        continue
                    tarif = float(r["tarif_jour"] or 29770)
                    net = round(def_jours * tarif, 2)
                    conn.execute("""
                        INSERT INTO pointage_clients (
                            client, num_bc, mois, site_tp, num_facture, etat_facture, date_reglement,
                            immatriculation, proprietaire, nbr_jours, penalite, tarif_jour, gasoil,
                            pen_mode, pen_val, standby_jours, standby_taux, standby_montant, net_ht_reel, remarque
                        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """, (
                        r["client"] or "ENTP", "", new_mois, r["site_tp"], "", "EN ATTENTE", "",
                        r["immatriculation"], r["proprietaire"], def_jours, 0.0, tarif, 0.0,
                        "DA", 0.0, 0.0, 40.0, 0.0, net, f"Généré depuis {src_mois}"
                    ))
                    existing_keys.add(key)
                    added += 1
                conn.commit()
                return self._send_json({"ok": True, "mois": new_mois, "source_mois": src_mois, "added": added})

            elif path == "/api/pointage/creer-facture":
                _ensure_pointage_v46_cols(conn)
                pid = data.get("id")
                r = conn.execute("SELECT * FROM pointage_clients WHERE id=?", (pid,)).fetchone()
                if not r:
                    return self._send_json({"ok": False, "error": "Ligne de pointage introuvable"}, 404)
                rd = dict(r)
                if rd.get("num_facture"):
                    return self._send_json({"ok": False, "error": f"Déjà facturée sous N° {rd['num_facture']}"}, 400)
                yr = datetime.date.today().year
                max_n = 0
                for fr in conn.execute("SELECT num_facture FROM factures_clients WHERE num_facture LIKE ?", (f"%/{yr}",)).fetchall():
                    m = re.match(r'^(\d+)/', str(fr[0] or ""))
                    if m:
                        max_n = max(max_n, int(m.group(1)))
                new_nf = f"{max_n + 1:04d}/{yr}"
                net_ht = float(rd.get("net_ht_reel") or (float(rd["nbr_jours"] or 0) * float(rd["tarif_jour"] or 0) + float(rd.get("standby_montant") or 0) - float(rd["penalite"] or 0)))
                des = f"LOCATION GRUE 50T À 60T — {rd['site_tp']} — IMM: {rd['immatriculation']} — {rd['mois']}"
                lignes = [{"description": des, "quantite": float(rd["nbr_jours"] or 0), "unite": "Jour", "pu_ht": float(rd["tarif_jour"] or 0), "montant_ht": round(float(rd["nbr_jours"] or 0) * float(rd["tarif_jour"] or 0), 2)}]
                if float(rd.get("standby_montant") or 0) > 0:
                    lignes.append({"description": f"STAND-BY / MOBILISATION ({rd.get('standby_jours',0):g}j à {rd.get('standby_taux',40):g}%)", "quantite": float(rd.get("standby_jours") or 0), "unite": "Jour", "pu_ht": round(float(rd["tarif_jour"] or 0)*float(rd.get("standby_taux") or 40)/100, 2), "montant_ht": float(rd["standby_montant"])})
                if float(rd.get("penalite") or 0) > 0:
                    lignes.append({"description": f"PÉNALITÉ DE RETARD / PANNE ({rd.get('pen_mode','DA')})", "quantite": 1.0, "unite": "Forfait", "pu_ht": -float(rd["penalite"]), "montant_ht": -float(rd["penalite"])})
                cur = conn.execute("""
                    INSERT INTO factures_clients (
                        num_facture, date_facture, client, num_contrat, lieu_site, designation,
                        montant_ht, regime_tva, montant_tva, regime_rg, retenue_garantie, net_a_payer,
                        statut, observation, nbr_jours, tarif_jour, pen_mode, pen_val, pen_montant,
                        lignes_json, mode_paiement, client_complet
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, (
                    new_nf, today_str(), rd.get("client") or "ENTP",
                    f"CONTRAT N° 1686/ENTP/PS/N/2024 (BC {rd.get('num_bc') or '-'})",
                    rd["site_tp"], des, round(net_ht, 2), "EXONÉRÉ", 0.0, "0%", 0.0, round(net_ht, 2),
                    "EN ATTENTE", f"Générée depuis Pointage ENTP ({rd['mois']})",
                    float(rd["nbr_jours"] or 0), float(rd["tarif_jour"] or 0),
                    rd.get("pen_mode") or "DA", float(rd.get("pen_val") or 0), float(rd.get("penalite") or 0),
                    json.dumps(lignes, ensure_ascii=False), "CHÈQUE OU VIREMENT", rd.get("client") or "ENTP"
                ))
                conn.execute("UPDATE pointage_clients SET num_facture=?, etat_facture='FACTURÉ' WHERE id=?", (new_nf, pid))
                conn.commit()
                return self._send_json({"ok": True, "num_facture": new_nf, "facture_id": cur.lastrowid})

            elif path == "/api/pointage/delete":
                pid = data.get("id")
                if not pid:
                    return self._send_json({"ok": False, "error": "ID requis"}, 400)
                conn.execute("DELETE FROM pointage_clients WHERE id=?", (pid,))
                log_audit(conn, user, role, "SUPPRESSION POINTAGE CLIENT", "POINTAGE_CLIENTS", str(pid), "SUPPRIMÉ", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/pointage-paie/generer":
                _ensure_pointage_paie_table(conn)
                mois = str(data.get("mois") or "2026-11").strip()
                mlab = _mois_label(mois)
                emps = conn.execute("SELECT * FROM personnel_rh WHERE UPPER(COALESCE(statut,'ACTIF'))='ACTIF' ORDER BY site_actuel, nom").fetchall()
                default_grid = json.dumps(["P"] * 30)
                added = 0
                updated_sites = 0
                for e in emps:
                    sb = float(e["salaire_base"] or 0)
                    rib = str(e["rib_ccp"] or "").strip()
                    mode = "CCP" if rib else "ESPÈCES"
                    ex = conn.execute("SELECT id, site_affectation, engin_affecte, salaire_base FROM pointage_paie_mensuel WHERE mois_code=? AND emp_id=?", (mois, e["id"])).fetchone()
                    if not ex:
                        conn.execute("""
                            INSERT INTO pointage_paie_mensuel (
                                mois_code, mois_label, emp_id, matricule, nom, prenom, num_cnas, compte_cnas, rib_ccp,
                                departement, poste, site_affectation, engin_affecte, systeme_travail, grid_json,
                                jours_p, jours_cr, jours_a, jours_m, salaire_base, net_a_payer, mode_paiement, statut_paiement
                            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                        """, (
                            mois, mlab, e["id"], e["matricule"], e["nom"], e["prenom"], e["num_cnas"], e["compte_cnas"], rib,
                            e["departement"], e["poste"], e["site_actuel"] or "BASE HMD", e["engin_affecte"] or "",
                            e["systeme_travail"] or "", default_grid, 30.0, 0.0, 0.0, 0.0, sb, sb, mode, "EN PRÉPARATION"
                        ))
                        added += 1
                    else:
                        # Sync current site/engin/rib from RH if not yet paid
                        conn.execute("""
                            UPDATE pointage_paie_mensuel SET site_affectation=?, engin_affecte=?, rib_ccp=?, num_cnas=?, compte_cnas=?
                            WHERE id=? AND statut_paiement != 'PAYÉ'
                        """, (e["site_actuel"] or "BASE HMD", e["engin_affecte"] or "", rib, e["num_cnas"], e["compte_cnas"], ex["id"]))
                        updated_sites += 1
                conn.commit()
                return self._send_json({"ok": True, "mois": mois, "added": added, "synced": updated_sites})

            elif path == "/api/pointage-paie/save":
                _ensure_pointage_paie_table(conn)
                rid = data.get("id")
                row = conn.execute("SELECT * FROM pointage_paie_mensuel WHERE id=?", (rid,)).fetchone()
                if not row:
                    return self._send_json({"error": "Ligne paie introuvable"}, 404)
                r = dict(row)
                grid = data.get("grid")
                if grid is None:
                    try: grid = json.loads(r.get("grid_json") or "[]")
                    except Exception: grid = ["P"] * 30
                grid = [str(x or "").upper() for x in grid][:31]
                sb = float(data.get("salaire_base") if data.get("salaire_base") is not None else r["salaire_base"] or 0)
                r685 = float(data.get("r685_prime") if data.get("r685_prime") is not None else r["r685_prime"] or 0)
                hs = float(data.get("heures_supp_da") if data.get("heures_supp_da") is not None else r["heures_supp_da"] or 0)
                voy = float(data.get("frais_voyage") if data.get("frais_voyage") is not None else r["frais_voyage"] or 0)
                av = float(data.get("avance") if data.get("avance") is not None else r["avance"] or 0)
                aret = float(data.get("autre_retenue") if data.get("autre_retenue") is not None else r["autre_retenue"] or 0)
                ss9 = float(data.get("ss_9") if data.get("ss_9") is not None else r["ss_9"] or 0)
                irg = float(data.get("irg_da") if data.get("irg_da") is not None else r["irg_da"] or 0)
                site = str(data.get("site_affectation") if data.get("site_affectation") is not None else r["site_affectation"] or "").strip()
                mode = str(data.get("mode_paiement") if data.get("mode_paiement") is not None else r["mode_paiement"] or "CCP").strip()
                statut = str(data.get("statut_paiement") if data.get("statut_paiement") is not None else r["statut_paiement"] or "EN PRÉPARATION").strip()
                dt_pay = str(data.get("date_paiement") if data.get("date_paiement") is not None else r["date_paiement"] or "").strip()
                ref_pay = str(data.get("ref_paiement") if data.get("ref_paiement") is not None else r["ref_paiement"] or "").strip()
                rem = str(data.get("remarque") if data.get("remarque") is not None else r["remarque"] or "").strip()
                if statut == "PAYÉ" and not dt_pay:
                    dt_pay = today_str()
                jp, jcr, ja, jm, ret_abs, net = _calc_paie_row(sb, grid, r685, hs, voy, av, aret, ss9, irg)
                conn.execute("""
                    UPDATE pointage_paie_mensuel SET
                        site_affectation=?, grid_json=?, jours_p=?, jours_cr=?, jours_a=?, jours_m=?,
                        salaire_base=?, r685_prime=?, heures_supp_da=?, frais_voyage=?, retenue_abs=?,
                        avance=?, autre_retenue=?, ss_9=?, irg_da=?, net_a_payer=?,
                        mode_paiement=?, statut_paiement=?, date_paiement=?, ref_paiement=?, remarque=?
                    WHERE id=?
                """, (
                    site, json.dumps(grid), jp, jcr, ja, jm, sb, r685, hs, voy, ret_abs,
                    av, aret, ss9, irg, net, mode, statut, dt_pay, ref_pay, rem, rid
                ))
                conn.commit()
                avance_info = None
                try:
                    conn.execute("SAVEPOINT av_sync")
                    avance_info = _sync_avance_deductions(conn, r.get("mois_code") or "2026-11", r.get("matricule"), r.get("nom"), r.get("prenom"), av)
                    conn.execute("RELEASE av_sync")
                    conn.commit()
                except Exception as e_av:
                    try:
                        conn.execute("ROLLBACK TO av_sync")
                        conn.execute("RELEASE av_sync")
                    except Exception:
                        pass
                    avance_info = {"erreur": str(e_av)}
                    try:
                        log_audit(conn, user, role, "ERREUR DÉDUCTION AVANCE", "PAIE", f"{r.get('nom')} {r.get('prenom')}", str(e_av)[:300], ip)
                        conn.commit()
                    except Exception:
                        pass
                updated = dict(conn.execute("SELECT * FROM pointage_paie_mensuel WHERE id=?", (rid,)).fetchone())
                resp1 = {"ok": True, "row": updated, "avance_sync": avance_info}
                if avance_info and avance_info.get("erreur"):
                    resp1["avance_warning"] = "Paie enregistrée, mais la déduction de l'avance a échoué : " + avance_info["erreur"]
                return self._send_json(resp1)


            elif path == "/api/pointage-paie/bulk-group":
                _ensure_pointage_paie_table(conn)
                mois = str(data.get("mois") or "2026-11").strip()
                f_poste = up(data.get("poste"))
                f_cnas = up(data.get("compte_cnas"))
                f_site = up(data.get("site_affectation"))
                f_dept = up(data.get("departement"))
                ids = data.get("ids") or []

                where_parts = ["mois_code=?"]
                params = [mois]
                if ids:
                    placeholders = ",".join("?" for _ in ids)
                    where_parts.append(f"id IN ({placeholders})")
                    params.extend(ids)
                else:
                    if f_poste:
                        where_parts.append("UPPER(TRIM(poste))=?"); params.append(f_poste)
                    if f_cnas:
                        where_parts.append("UPPER(TRIM(compte_cnas))=?"); params.append(f_cnas)
                    if f_site:
                        where_parts.append("UPPER(TRIM(site_affectation))=?"); params.append(f_site)
                    if f_dept:
                        where_parts.append("UPPER(TRIM(departement))=?"); params.append(f_dept)

                rows = conn.execute(f"SELECT * FROM pointage_paie_mensuel WHERE {' AND '.join(where_parts)}", params).fetchall()
                if not rows:
                    return self._send_json({"ok": False, "error": "Aucun employé ne correspond à ce groupe"}, 400)

                set_sb = data.get("salaire_base")
                set_r685 = data.get("r685_prime")
                set_voy = data.get("frais_voyage")
                set_mode = str(data.get("mode_paiement") or "").strip()
                set_stat = str(data.get("statut_paiement") or "").strip()
                set_grid_mode = str(data.get("grid_mode") or "").strip()
                sync_rh_sb = bool(data.get("sync_rh_base"))

                cnt = 0
                for row in rows:
                    r = dict(row)
                    try: grid = json.loads(r.get("grid_json") or "[]")
                    except Exception: grid = ["P"] * 30
                    if set_grid_mode == "30P":
                        grid = ["P"] * 30
                    elif set_grid_mode == "4x4":
                        grid = ["P"] * 15 + ["CR"] * 15
                    elif set_grid_mode == "26P4CR":
                        grid = ["P"] * 26 + ["CR"] * 4

                    sb = flt(set_sb) if (set_sb not in (None, "")) else flt(r["salaire_base"])
                    r685 = flt(set_r685) if (set_r685 not in (None, "")) else flt(r["r685_prime"])
                    voy = flt(set_voy) if (set_voy not in (None, "")) else flt(r["frais_voyage"])
                    mode = set_mode if set_mode else (r["mode_paiement"] or "CCP")
                    stat = set_stat if set_stat else (r["statut_paiement"] or "EN PRÉPARATION")
                    dt_pay = today_str() if (stat == "PAYÉ" and not r.get("date_paiement")) else (r.get("date_paiement") or "")

                    jp, jcr, ja, jm, ret_abs, net = _calc_paie_row(
                        sb, grid, r685, r["heures_supp_da"], voy, r["avance"], r["autre_retenue"], r["ss_9"], r["irg_da"]
                    )
                    conn.execute("""
                        UPDATE pointage_paie_mensuel
                        SET grid_json=?, jours_p=?, jours_cr=?, jours_a=?, jours_m=?,
                            salaire_base=?, r685_prime=?, frais_voyage=?, retenue_abs=?, net_a_payer=?,
                            mode_paiement=?, statut_paiement=?, date_paiement=?
                        WHERE id=?
                    """, (json.dumps(grid), jp, jcr, ja, jm, sb, r685, voy, ret_abs, net, mode, stat, dt_pay, r["id"]))
                    if sync_rh_sb and set_sb not in (None, "") and r.get("emp_id"):
                        conn.execute("UPDATE personnel_rh SET salaire_base=? WHERE id=?", (sb, r["emp_id"]))
                    cnt += 1
                conn.commit()
                return self._send_json({"ok": True, "count": cnt})


            elif path == "/api/rh/badges":
                _ensure_v50_badges_tables(conn)
                bid = data.get("id")
                now_ms = int(datetime.datetime.now().timestamp() * 1000)
                if bid:
                    conn.execute("""
                        UPDATE badges_rh
                        SET name=?, birth=?, blood=?, job=?, num=?, expiry=?, photo=?, zm=?, px=?, py=?, updated=?
                        WHERE id=?
                    """, (
                        str(data.get("name") or "").strip(), str(data.get("birth") or ""),
                        str(data.get("blood") or ""), str(data.get("job") or ""),
                        str(data.get("num") or ""), str(data.get("expiry") or ""),
                        str(data.get("photo") or ""), flt(data.get("zm", 1)),
                        flt(data.get("px", 50)), flt(data.get("py", 30)), now_ms, int(bid)
                    ))
                    conn.commit()
                    return self._send_json({"ok": True, "id": int(bid)})
                else:
                    cur = conn.execute("""
                        INSERT INTO badges_rh (name, birth, blood, job, num, expiry, photo, zm, px, py, print_count, last_printed_at, print_notes, created, updated)
                        VALUES (?,?,?,?,?,?,?,?,?,?,0,'','',?,?)
                    """, (
                        str(data.get("name") or "").strip(), str(data.get("birth") or ""),
                        str(data.get("blood") or ""), str(data.get("job") or ""),
                        str(data.get("num") or ""), str(data.get("expiry") or ""),
                        str(data.get("photo") or ""), flt(data.get("zm", 1)),
                        flt(data.get("px", 50)), flt(data.get("py", 30)), now_ms, now_ms
                    ))
                    conn.commit()
                    return self._send_json({"ok": True, "id": cur.lastrowid})

            elif path == "/api/rh/badges/delete":
                _ensure_v50_badges_tables(conn)
                conn.execute("DELETE FROM badges_rh WHERE id=?", (int(data.get("id")),))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/badges/settings":
                _ensure_v50_badges_tables(conn)
                conn.execute(
                    "INSERT OR REPLACE INTO badges_settings (id, logo, stamp, expiry, suffix) VALUES (1,?,?,?,?)",
                    (str(data.get("logo") or ""), str(data.get("stamp") or ""), str(data.get("expiry") or "2027-12-31"), str(data.get("suffix") or "LOG"))
                )
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/badges/record-print":
                _ensure_v50_badges_tables(conn)
                ids = data.get("ids") or []
                mode = str(data.get("mode") or "a4").upper()
                reason = str(data.get("reason") or "طباعة عادية").strip()
                ts = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
                entry = f"[{ts}] طباعة ({mode}) — {reason}"
                for bid in ids:
                    row = conn.execute("SELECT print_count, print_notes FROM badges_rh WHERE id=?", (int(bid),)).fetchone()
                    if row:
                        new_cnt = int(row["print_count"] or 0) + 1
                        prev_notes = str(row["print_notes"] or "").strip()
                        new_notes = (prev_notes + "\n" + entry).strip() if prev_notes else entry
                        conn.execute(
                            "UPDATE badges_rh SET print_count=?, last_printed_at=?, print_notes=? WHERE id=?",
                            (new_cnt, ts, new_notes, int(bid))
                        )
                conn.commit()
                return self._send_json({"ok": True, "count": len(ids), "timestamp": ts})

            elif path == "/api/rh/tenues":
                _ensure_v49_tables(conn)
                tid = data.get("id")
                vals = (up(data.get("mois") or _fr_month_label(today_str())), up(data.get("nom_prenom")), up(data.get("fonction") or "GRUTIER"), up(data.get("affectation")), str(data.get("date_enlevement") or today_str()), up(data.get("type_tenue") or "COMPLET"), flt(data.get("montant")))
                if tid:
                    conn.execute("UPDATE tenues_securite SET mois=?, nom_prenom=?, fonction=?, affectation=?, date_enlevement=?, type_tenue=?, montant=? WHERE id=?", vals + (int(tid),))
                else:
                    conn.execute("INSERT INTO tenues_securite (mois, nom_prenom, fonction, affectation, date_enlevement, type_tenue, montant) VALUES (?,?,?,?,?,?,?)", vals)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/tenues/delete":
                _ensure_v49_tables(conn)
                conn.execute("DELETE FROM tenues_securite WHERE id=?", (int(data.get("id")),))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/admin/caisse":
                _ensure_v49_tables(conn)
                cid = data.get("id")
                dt_op = str(data.get("date_op") or today_str()).strip()
                des_op = up(data.get("designation"))
                if not des_op:
                    return self._send_json({"ok": False, "error": "Désignation obligatoire"}, 400)
                dep_op = round(max(0.0, flt(data.get("depense"))), 2)
                rec_op = round(max(0.0, flt(data.get("recette"))), 2)
                obs_op = str(data.get("observation") or "").strip()

                if cid:
                    prev_row = conn.execute("SELECT * FROM caisse_admin WHERE id=?", (int(cid),)).fetchone()
                    if not prev_row:
                        return self._send_json({"ok": False, "error": "Mouvement de caisse introuvable"}, 404)
                    prev_d = dict(prev_row)
                    solde_sans_ligne = round(_compute_caisse_admin_balance(conn) - float(prev_d.get("recette") or 0) + float(prev_d.get("depense") or 0), 2)
                    if dep_op > 0 and round(solde_sans_ligne + rec_op - dep_op, 2) < -0.01:
                        return self._send_json({"ok": False, "error": f"Solde de caisse insuffisant (disponible : {max(0.0, solde_sans_ligne + rec_op):,.2f} DA)"}, 400)
                    push_undo(conn, user, f"Modif Caisse {des_op}", "caisse_admin", "UPDATE_CAISSE_ADMIN", prev_d)
                    conn.execute("UPDATE caisse_admin SET date_op=?, designation=?, depense=?, recette=?, observation=? WHERE id=?",
                                 (dt_op, des_op, dep_op, rec_op, obs_op, int(cid)))
                    log_audit(conn, user, role, "MODIF CAISSE ADMIN", "CAISSE_ADMIN", str(cid), f"{des_op} | Rec:{rec_op:,.2f} / Dep:{dep_op:,.2f}", ip)
                else:
                    solde_actuel = _compute_caisse_admin_balance(conn)
                    if dep_op > 0 and round(solde_actuel + rec_op - dep_op, 2) < -0.01:
                        return self._send_json({"ok": False, "error": f"Solde de caisse insuffisant (disponible : {max(0.0, solde_actuel + rec_op):,.2f} DA)"}, 400)
                    cat_op = up(data.get("categorie")) or "GENERAL"
                    ref_op = str(data.get("ref_doc") or "").strip()
                    cur = conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation, categorie, ref_doc) VALUES (?,?,?,?,?,?,?)",
                                       (dt_op, des_op, dep_op, rec_op, obs_op, cat_op, ref_op))
                    push_undo(conn, user, f"Mouvement Caisse {des_op}", "caisse_admin", "DELETE_CAISSE_ADMIN", {"id": cur.lastrowid})
                    log_audit(conn, user, role, "MOUVEMENT CAISSE ADMIN", "CAISSE_ADMIN", str(cur.lastrowid), f"{des_op} | Rec:{rec_op:,.2f} / Dep:{dep_op:,.2f}", ip)
                conn.commit()
                return self._send_json({"ok": True, "solde": _compute_caisse_admin_balance(conn)})


            elif path == "/api/coffre/personnes":
                _ensure_v74_coffre_tables(conn)
                pid = data.get("id")
                nom = up(data.get("nom_complet"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Nom complet obligatoire"}, 400)
                fonc = up(data.get("fonction"))
                tel = str(data.get("telephone") or "").strip()
                rib = str(data.get("rib_ccp") or "").strip().upper()
                tacc = up(data.get("type_compte") or "PERSONNE")
                obs = str(data.get("observation") or "").strip()
                if pid:
                    conn.execute("UPDATE coffre_personnes SET nom_complet=?, fonction=?, telephone=?, rib_ccp=?, type_compte=?, observation=? WHERE id=?",
                                 (nom, fonc, tel, rib, tacc, obs, int(pid)))
                    log_audit(conn, user, role, "MODIF COMPTE COFFRE", "CAISSE_ADMIN", nom, f"{tacc} | RIB/CCP:{rib}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "id": int(pid)})
                else:
                    cur = conn.execute("INSERT INTO coffre_personnes (nom_complet, fonction, telephone, rib_ccp, type_compte, observation, created_at) VALUES (?,?,?,?,?,?,?)",
                                       (nom, fonc, tel, rib, tacc, obs, today_str()))
                    log_audit(conn, user, role, "NOUVEAU COMPTE COFFRE", "CAISSE_ADMIN", nom, f"{tacc} | RIB/CCP:{rib}", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "id": cur.lastrowid})

            elif path == "/api/coffre/personnes/delete":
                _ensure_v74_coffre_tables(conn)
                pid = int(data.get("id"))
                row = conn.execute("SELECT nom_complet FROM coffre_personnes WHERE id=?", (pid,)).fetchone()
                conn.execute("DELETE FROM coffre_mouvements WHERE personne_id=?", (pid,))
                conn.execute("DELETE FROM coffre_personnes WHERE id=?", (pid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION COMPTE COFFRE", "CAISSE_ADMIN", row["nom_complet"], "COMPTE SUPPRIMÉ", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/coffre/mouvement":
                _ensure_v74_coffre_tables(conn)
                pid = int(data.get("personne_id") or 0)
                p_row = conn.execute("SELECT * FROM coffre_personnes WHERE id=?", (pid,)).fetchone()
                if not p_row:
                    return self._send_json({"ok": False, "error": "Compte introuvable"}, 404)
                mnt = flt(data.get("montant"))
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant invalide (> 0)"}, 400)
                tmvt = up(data.get("type_mvt") or "SORTIE_COFFRE")
                dt_op = str(data.get("date_op") or today_str()).strip()
                mode_op = up(data.get("mode_op") or "ESPÈCES")
                ref_op = str(data.get("ref_op") or "").strip().upper()
                motif = str(data.get("motif") or "").strip()
                just_ref = str(data.get("justificatif_ref") or "").strip().upper()
                obs = str(data.get("observation") or "").strip()
                sync_caisse = 1 if str(data.get("sync_caisse", "1")) in ("1", "True", "true", "OUI") else 0

                conn.execute("""INSERT INTO coffre_mouvements
                                (personne_id, nom_complet, type_mvt, date_op, montant, mode_op, ref_op, motif, justificatif_ref, observation, utilisateur, created_at)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                             (pid, p_row["nom_complet"], tmvt, dt_op, mnt, mode_op, ref_op, motif, just_ref, obs, user, now_str()))

                # Recalculate person balance
                mvs = conn.execute("SELECT type_mvt, montant FROM coffre_mouvements WHERE personne_id=?", (pid,)).fetchall()
                pris = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) == "SORTIE_COFFRE")
                rendu = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) in ("RETOUR_ESPECES", "JUSTIFICATIF_MAGASIN"))
                new_solde = round(pris - rendu, 2)
                conn.execute("UPDATE coffre_personnes SET solde_en_cours=? WHERE id=?", (new_solde, pid))

                # Sync with main caisse_admin ledger so Coffre & Caisse stay aligned
                if sync_caisse:
                    if tmvt == "SORTIE_COFFRE":
                        des_c = f"COFFRE → {p_row['nom_complet']} ({mode_op}{(' Réf:'+ref_op) if ref_op else ''}) — {motif or 'AVANCE / FONDS'}"
                        conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                                     (dt_op, des_c[:220], mnt, 0, obs or f"COFFRE {p_row['nom_complet']}"))
                    elif tmvt == "RETOUR_ESPECES":
                        des_c = f"RETOUR COFFRE ← {p_row['nom_complet']} ({mode_op}{(' Réf:'+ref_op) if ref_op else ''}) — {motif or 'REMBOURSEMENT'}"
                        conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                                     (dt_op, des_c[:220], 0, mnt, obs or f"RETOUR {p_row['nom_complet']}"))
                    elif tmvt == "JUSTIFICATIF_MAGASIN":
                        des_c = f"JUSTIFICATIF MAGASIN ({p_row['nom_complet']}) — {motif or 'PIÈCES / ACHATS'}{(' [SANS:'+just_ref+']') if just_ref else ''}"
                        conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                                     (dt_op, des_c[:220], 0, 0, f"JUSTIFIÉ SUR FONDS MAGASIN {just_ref} | {obs}"[:220]))

                log_audit(conn, user, role, f"COFFRE {tmvt}", "CAISSE_ADMIN", p_row["nom_complet"], f"{mnt:,.2f} DA | {motif}", ip)
                conn.commit()
                return self._send_json({"ok": True, "solde_en_cours": new_solde})

            elif path == "/api/coffre/mouvement/delete":
                _ensure_v74_coffre_tables(conn)
                mid = int(data.get("id"))
                mv = conn.execute("SELECT personne_id, nom_complet, montant FROM coffre_mouvements WHERE id=?", (mid,)).fetchone()
                if not mv:
                    return self._send_json({"ok": False, "error": "Mouvement introuvable"}, 404)
                pid = int(mv["personne_id"])
                conn.execute("DELETE FROM coffre_mouvements WHERE id=?", (mid,))
                mvs = conn.execute("SELECT type_mvt, montant FROM coffre_mouvements WHERE personne_id=?", (pid,)).fetchall()
                pris = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) == "SORTIE_COFFRE")
                rendu = sum(flt(m["montant"]) for m in mvs if up(m["type_mvt"]) in ("RETOUR_ESPECES", "JUSTIFICATIF_MAGASIN"))
                conn.execute("UPDATE coffre_personnes SET solde_en_cours=? WHERE id=?", (round(pris - rendu, 2), pid))
                log_audit(conn, user, role, "SUPPRESSION MVT COFFRE", "CAISSE_ADMIN", mv["nom_complet"], f"{flt(mv['montant']):,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/admin/caisse/delete":
                _ensure_v49_tables(conn)
                conn.execute("DELETE FROM caisse_admin WHERE id=?", (int(data.get("id")),))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/avances_employes":
                _ensure_v159_caisse_tables(conn)
                _ensure_v49_tables(conn)
                aid = data.get("id")
                nom = up(data.get("nom_complet"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Employé obligatoire"}, 400)
                mnt = round(flt(data.get("montant_total")), 2)
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant doit être supérieur à 0"}, 400)
                ded = round(min(mnt, max(0.0, flt(data.get("montant_deduit")))), 2)
                stat = "SOLDÉE" if ded >= mnt - 1e-6 else "EN COURS"
                obs = str(data.get("observation") or "").strip()
                mat_str = str(data.get("matricule") or "").strip()
                dt_op = str(data.get("date_op") or today_str()).strip()
                type_av = up(data.get("type_avantage")) or "AVANCE"
                debiter_caisse = bool(data.get("debiter_caisse", False))

                if aid:
                    prev_av = conn.execute("SELECT * FROM avances_employes WHERE id=?", (int(aid),)).fetchone()
                    if prev_av:
                        push_undo(conn, user, f"Modif Avance {nom}", "avances_employes", "UPDATE_AVANCE_EMP", dict(prev_av))
                    conn.execute("""UPDATE avances_employes SET emp_id=?, matricule=?, nom_complet=?, type_avantage=?, date_op=?, montant_total=?, montant_deduit=?, statut=?, observation=? WHERE id=?""",
                                 (int(data.get("emp_id") or 0), mat_str, nom, type_av, dt_op, mnt, ded, stat, obs, int(aid)))
                    log_audit(conn, user, role, "MODIF AVANCE", "AVANCES_EMPLOYÉS", str(aid), f"{nom} | {mnt:,.2f} DA (Déduit: {ded:,.2f})", ip)
                else:
                    if debiter_caisse:
                        solde_c = _compute_caisse_admin_balance(conn)
                        if round(solde_c - mnt, 2) < -0.01:
                            return self._send_json({"ok": False, "error": f"Solde de caisse insuffisant pour octroyer l'avance (disponible : {max(0.0, solde_c):,.2f} DA)"}, 400)
                    cur = conn.execute("""INSERT INTO avances_employes (emp_id, matricule, nom_complet, type_avantage, date_op, montant_total, montant_deduit, statut, observation, created_at)
                                          VALUES (?,?,?,?,?,?,?,?,?,?)""",
                                     (int(data.get("emp_id") or 0), mat_str, nom, type_av, dt_op, mnt, ded, stat, obs, now_str()))
                    aid = cur.lastrowid
                    push_undo(conn, user, f"Nouvelle Avance {nom}", "avances_employes", "DELETE_AVANCE_EMP", {"id": aid})
                    if debiter_caisse:
                        c_cur = conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                                           (dt_op, f"{type_av} — {nom}", mnt, 0.0, f"Réf. Avance #{aid} {obs}".strip()))
                        push_undo(conn, user, f"Débit Caisse Avance #{aid}", "caisse_admin", "DELETE_CAISSE_ADMIN", {"id": c_cur.lastrowid})
                    log_audit(conn, user, role, "NOUVELLE AVANCE", "AVANCES_EMPLOYÉS", str(aid), f"{nom} | {mnt:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": aid})

            elif path == "/api/avances_employes/reconcile/apply":
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"error": "Accès refusé"}, 403)
                _ensure_v193_caisses_tables(conn)
                f_mois = _mois_key(data.get("mois")) if data.get("mois") else ""
                f_mat = str(data.get("matricule") or "").strip()
                f_nom = _strip_acc_up(data.get("nom"))
                f_pre = _strip_acc_up(data.get("prenom"))
                done = []
                try:
                    conn.execute("SAVEPOINT av_reconcile")
                    for it in _avance_reconcile_report(conn):
                        if it["statut"] != "A_REGULARISER":
                            continue
                        if f_mois and it["mois"] != f_mois:
                            continue
                        if f_mat and it["matricule"] != f_mat:
                            continue
                        if f_nom and (_strip_acc_up(it["nom"]) != f_nom or _strip_acc_up(it["prenom"]) != f_pre):
                            continue
                        dry = _sync_avance_deductions(conn, it["mois"], it["matricule"], it["nom"], it["prenom"], it["avance_saisie"], dry_run=True)
                        for ch in dry["changements"]:
                            prev = conn.execute("SELECT * FROM avances_employes WHERE id=?", (ch["avance_id"],)).fetchone()
                            if prev:
                                push_undo(conn, user, f"Régularisation avance {it['nom']} {it['prenom']} ({it['mois']})", "avances_employes", "UPDATE_AVANCE_EMP", dict(prev))
                        res = _sync_avance_deductions(conn, it["mois"], it["matricule"], it["nom"], it["prenom"], it["avance_saisie"])
                        log_audit(conn, user, role, "RÉGULARISATION AVANCE", "AVANCES", f"{it['nom']} {it['prenom']} {it['mois']}",
                                  f"Déduit {sum(c['delta'] for c in res['changements']):,.2f} DA", ip)
                        done.append({"mois": it["mois"], "nom": it["nom"], "prenom": it["prenom"], "delta": round(sum(c["delta"] for c in res["changements"]), 2)})
                    conn.execute("RELEASE av_reconcile")
                    conn.commit()
                except Exception as e_rc:
                    try:
                        conn.execute("ROLLBACK TO av_reconcile")
                        conn.execute("RELEASE av_reconcile")
                    except Exception:
                        pass
                    return self._send_json({"ok": False, "error": "Régularisation annulée : " + str(e_rc)}, 500)
                return self._send_json({"ok": True, "regularises": done})

            elif path == "/api/avances_employes/delete":
                _ensure_v159_caisse_tables(conn)
                aid = int(data.get("id") or 0)
                row = conn.execute("SELECT * FROM avances_employes WHERE id=?", (aid,)).fetchone()
                if row:
                    push_undo(conn, user, f"Suppression Avance {row['nom_complet']}", "avances_employes", "INSERT_AVANCE_EMP", dict(row))
                    conn.execute("DELETE FROM avances_employes WHERE id=?", (aid,))
                    conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/caisse_magasinier":
                _ensure_v159_caisse_tables(conn)
                _ensure_v49_tables(conn)
                mid = data.get("id")
                t_op = up(data.get("type_op")) or "DEPENSE_JUSTIF"
                des = str(data.get("designation") or "").strip()
                if not des:
                    return self._send_json({"ok": False, "error": "Désignation obligatoire"}, 400)
                mnt = round(flt(data.get("montant")), 2)
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant doit être supérieur à 0"}, 400)
                obs = str(data.get("observation") or "").strip()
                dt_op = str(data.get("date_op") or today_str()).strip()
                per_lbl = up(data.get("periode_label"))
                ref_j = str(data.get("ref_justif") or "").strip()
                ben_e = str(data.get("beneficiaire_engin") or "").strip()
                debiter_caisse = bool(data.get("debiter_caisse", False))

                if mid:
                    prev_m = conn.execute("SELECT * FROM caisse_magasinier_ops WHERE id=?", (int(mid),)).fetchone()
                    if prev_m:
                        push_undo(conn, user, f"Modif Opération Caisse Magasinier #{mid}", "caisse_magasinier_ops", "UPDATE_MAG_OP", dict(prev_m))
                    conn.execute("""UPDATE caisse_magasinier_ops SET type_op=?, date_op=?, periode_label=?, designation=?, montant=?, ref_justif=?, beneficiaire_engin=?, observation=? WHERE id=?""",
                                 (t_op, dt_op, per_lbl, des, mnt, ref_j, ben_e, obs, int(mid)))
                    log_audit(conn, user, role, "MODIF CAISSE MAGASINIER", "CAISSE_MAGASINIER", str(mid), f"{t_op} | {des} | {mnt:,.2f} DA", ip)
                else:
                    if t_op == "FONDS_REMIS" and debiter_caisse:
                        solde_c = _compute_caisse_admin_balance(conn)
                        if round(solde_c - mnt, 2) < -0.01:
                            return self._send_json({"ok": False, "error": f"Solde de caisse insuffisant pour remettre les fonds (disponible : {max(0.0, solde_c):,.2f} DA)"}, 400)
                    cur = conn.execute("""INSERT INTO caisse_magasinier_ops (type_op, date_op, periode_label, designation, montant, ref_justif, beneficiaire_engin, observation, statut, created_at)
                                          VALUES (?,?,?,?,?,?,?,?,?,?)""",
                                       (t_op, dt_op, per_lbl, des, mnt, ref_j, ben_e, obs, "OUVERT", now_str()))
                    mid = cur.lastrowid
                    push_undo(conn, user, f"Opération Caisse Magasinier #{mid}", "caisse_magasinier_ops", "DELETE_MAG_OP", {"id": mid})
                    if t_op == "FONDS_REMIS" and debiter_caisse:
                        c_cur = conn.execute("INSERT INTO caisse_admin (date_op, designation, depense, recette, observation) VALUES (?,?,?,?,?)",
                                           (dt_op, f"FONDS REMIS MAGASINIER — {des}", mnt, 0.0, f"Réf. {ref_j} {obs}".strip()))
                        push_undo(conn, user, f"Débit Caisse Fonds Magasinier #{mid}", "caisse_admin", "DELETE_CAISSE_ADMIN", {"id": c_cur.lastrowid})
                    log_audit(conn, user, role, "OPÉRATION CAISSE MAGASINIER", "CAISSE_MAGASINIER", str(mid), f"{t_op} | {des} | {mnt:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": mid})

            elif path == "/api/caisse_magasinier/delete":
                _ensure_v159_caisse_tables(conn)
                mid = int(data.get("id") or 0)
                row = conn.execute("SELECT * FROM caisse_magasinier_ops WHERE id=?", (mid,)).fetchone()
                if row:
                    push_undo(conn, user, f"Suppression Régie Magasinier {row['designation']}", "caisse_magasinier_ops", "INSERT_MAG_OP", dict(row))
                    conn.execute("DELETE FROM caisse_magasinier_ops WHERE id=?", (mid,))
                    conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/caisses/restaurant":
                _ensure_v193_caisses_tables(conn)
                rid = data.get("id")
                dt_op = str(data.get("date_op") or today_str()).strip()
                mois_l = up(data.get("mois_label")) or _fr_month_label(dt_op)
                mat_s = str(data.get("employe_matricule") or "").strip()
                emp_n = up(data.get("employe_nom"))
                site_a = up(data.get("site_affectation")) or "BASE DE VIE HMD"
                des_r = str(data.get("designation") or "REPAS / RESTAURATION").strip()
                nb_r = max(1, int(flt(data.get("nb_repas") or 1)))
                mnt_r = round(max(0.0, flt(data.get("montant"))), 2)
                ref_j = str(data.get("ref_justif") or "").strip()
                obs_r = str(data.get("observation") or "").strip()
                if mnt_r <= 0:
                    return self._send_json({"ok": False, "error": "Le montant doit être supérieur à 0"}, 400)
                if rid:
                    prev = conn.execute("SELECT * FROM compte_restaurant_ops WHERE id=?", (int(rid),)).fetchone()
                    if prev:
                        push_undo(conn, user, f"Modif Restaurant #{rid}", "compte_restaurant_ops", "UPDATE_RESTO_OP", dict(prev))
                    conn.execute("""UPDATE compte_restaurant_ops SET date_op=?, mois_label=?, employe_matricule=?, employe_nom=?, site_affectation=?, designation=?, nb_repas=?, montant=?, ref_justif=?, observation=? WHERE id=?""",
                                 (dt_op, mois_l, mat_s, emp_n, site_a, des_r, nb_r, mnt_r, ref_j, obs_r, int(rid)))
                    log_audit(conn, user, role, "MODIF COMPTE RESTAURANT", "COMPTE_RESTAURANT", str(rid), f"{emp_n or site_a} | {mnt_r:,.2f} DA", ip)
                else:
                    cur = conn.execute("""INSERT INTO compte_restaurant_ops (date_op, mois_label, employe_matricule, employe_nom, site_affectation, designation, nb_repas, montant, ref_justif, observation, created_at)
                                          VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                                       (dt_op, mois_l, mat_s, emp_n, site_a, des_r, nb_r, mnt_r, ref_j, obs_r, now_str()))
                    rid = cur.lastrowid
                    push_undo(conn, user, f"Opération Restaurant #{rid}", "compte_restaurant_ops", "DELETE_RESTO_OP", {"id": rid})
                    log_audit(conn, user, role, "OPÉRATION COMPTE RESTAURANT", "COMPTE_RESTAURANT", str(rid), f"{emp_n or site_a} | {mnt_r:,.2f} DA", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": rid, "total_restaurant": _compute_restaurant_total(conn)})

            elif path == "/api/caisses/restaurant/delete":
                _ensure_v193_caisses_tables(conn)
                rid = int(data.get("id") or 0)
                prev = conn.execute("SELECT * FROM compte_restaurant_ops WHERE id=?", (rid,)).fetchone()
                if prev:
                    push_undo(conn, user, f"Suppression Restaurant #{rid}", "compte_restaurant_ops", "RESTORE_RESTO_OP", dict(prev))
                conn.execute("DELETE FROM compte_restaurant_ops WHERE id=?", (rid,))
                log_audit(conn, user, role, "SUPPRESSION COMPTE RESTAURANT", "COMPTE_RESTAURANT", str(rid), "Supprimé", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/caisses/base-vie":
                _ensure_v193_caisses_tables(conn)
                bid = data.get("id")
                dt_op = str(data.get("date_op") or today_str()).strip()
                t_op = up(data.get("type_op")) or "VENTE_REBUT"
                cat_m = up(data.get("categorie_materiau")) or "FERRAILLE / ACIER"
                des_b = str(data.get("designation") or "").strip()
                tiers_b = up(data.get("tiers_nom"))
                rec_b = round(max(0.0, flt(data.get("recette"))), 2)
                dep_b = round(max(0.0, flt(data.get("depense"))), 2)
                ref_d = str(data.get("ref_doc") or "").strip()
                obs_b = str(data.get("observation") or "").strip()
                if not des_b or (rec_b <= 0 and dep_b <= 0):
                    return self._send_json({"ok": False, "error": "Désignation et montant (recette ou dépense) obligatoires"}, 400)
                if bid:
                    prev = conn.execute("SELECT * FROM caisse_base_vie_ops WHERE id=?", (int(bid),)).fetchone()
                    if prev:
                        prev_d = dict(prev)
                        solde_sans = round(_compute_base_vie_balance(conn) - float(prev_d.get("recette") or 0) + float(prev_d.get("depense") or 0), 2)
                        if dep_b > 0 and round(solde_sans + rec_b - dep_b, 2) < -0.01:
                            return self._send_json({"ok": False, "error": f"Solde Caisse Base de Vie insuffisant (disponible : {max(0.0, solde_sans + rec_b):,.2f} DA)"}, 400)
                        push_undo(conn, user, f"Modif Caisse Base de Vie #{bid}", "caisse_base_vie_ops", "UPDATE_BV_OP", prev_d)
                    conn.execute("""UPDATE caisse_base_vie_ops SET date_op=?, type_op=?, categorie_materiau=?, designation=?, tiers_nom=?, recette=?, depense=?, ref_doc=?, observation=? WHERE id=?""",
                                 (dt_op, t_op, cat_m, des_b, tiers_b, rec_b, dep_b, ref_d, obs_b, int(bid)))
                    log_audit(conn, user, role, "MODIF CAISSE BASE DE VIE", "CAISSE_BASE_VIE", str(bid), f"{des_b} | Rec:{rec_b:,.2f} / Dep:{dep_b:,.2f}", ip)
                else:
                    solde_bv = _compute_base_vie_balance(conn)
                    if dep_b > 0 and round(solde_bv + rec_b - dep_b, 2) < -0.01:
                        return self._send_json({"ok": False, "error": f"Solde Caisse Base de Vie insuffisant (disponible : {max(0.0, solde_bv + rec_b):,.2f} DA)"}, 400)
                    cur = conn.execute("""INSERT INTO caisse_base_vie_ops (date_op, type_op, categorie_materiau, designation, tiers_nom, recette, depense, ref_doc, observation, created_at)
                                          VALUES (?,?,?,?,?,?,?,?,?,?)""",
                                       (dt_op, t_op, cat_m, des_b, tiers_b, rec_b, dep_b, ref_d, obs_b, now_str()))
                    bid = cur.lastrowid
                    push_undo(conn, user, f"Opération Base de Vie #{bid}", "caisse_base_vie_ops", "DELETE_BV_OP", {"id": bid})
                    log_audit(conn, user, role, "OPÉRATION CAISSE BASE DE VIE", "CAISSE_BASE_VIE", str(bid), f"{des_b} | Rec:{rec_b:,.2f} / Dep:{dep_b:,.2f}", ip)
                conn.commit()
                return self._send_json({"ok": True, "id": bid, "solde_base_vie": _compute_base_vie_balance(conn)})

            elif path == "/api/caisses/base-vie/delete":
                _ensure_v193_caisses_tables(conn)
                bid = int(data.get("id") or 0)
                prev = conn.execute("SELECT * FROM caisse_base_vie_ops WHERE id=?", (bid,)).fetchone()
                if prev:
                    push_undo(conn, user, f"Suppression Base de Vie #{bid}", "caisse_base_vie_ops", "RESTORE_BV_OP", dict(prev))
                conn.execute("DELETE FROM caisse_base_vie_ops WHERE id=?", (bid,))
                log_audit(conn, user, role, "SUPPRESSION CAISSE BASE DE VIE", "CAISSE_BASE_VIE", str(bid), "Supprimé", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/pointage-paie/charger-avances":
                _ensure_pointage_paie_table(conn)
                _ensure_v193_caisses_tables(conn)
                mois = str(data.get("mois") or "2026-11").strip()
                rows_pp = [dict(r) for r in conn.execute("SELECT * FROM pointage_paie_mensuel WHERE mois_code=? AND statut_paiement != 'PAYÉ'", (mois,)).fetchall()]
                open_avs = [dict(r) for r in conn.execute("SELECT * FROM avances_employes WHERE statut='EN COURS' ORDER BY id ASC").fetchall()]

                updated_cnt = 0
                for r in rows_pp:
                    mat_r = str(r.get("matricule") or "").strip()
                    nom_r = f"{up(r.get('nom'))} {up(r.get('prenom'))}".strip()
                    tot_av_emp = 0.0
                    for oa in open_avs:
                        oa_mat = str(oa.get("matricule") or "").strip()
                        oa_nom = up(oa.get("nom_complet"))
                        matched = (mat_r and oa_mat and mat_r == oa_mat) or (oa_nom == nom_r) or (nom_r and nom_r in oa_nom)
                        if matched:
                            reste = round(max(0.0, float(oa.get("montant_total") or 0) - float(oa.get("montant_deduit") or 0)), 2)
                            tot_av_emp = round(tot_av_emp + reste, 2)
                    if tot_av_emp > 0:
                        try: grid = json.loads(r.get("grid_json") or "[]")
                        except Exception: grid = ["P"] * 30
                        jp, jcr, ja, jm, ret_abs, net = _calc_paie_row(
                            r["salaire_base"], grid, r["r685_prime"], r["heures_supp_da"], r["frais_voyage"],
                            tot_av_emp, r["autre_retenue"], r["ss_9"], r["irg_da"]
                        )
                        conn.execute("UPDATE pointage_paie_mensuel SET avance=?, net_a_payer=? WHERE id=?", (tot_av_emp, net, r["id"]))
                        updated_cnt += 1
                log_audit(conn, user, role, "CHARGEMENT AVANCES SUR PAIE", "PAIE_MENSUELLE", mois, f"{updated_cnt} fiche(s) mises à jour avec les avances en cours", ip)
                conn.commit()
                return self._send_json({"ok": True, "mois": mois, "updated": updated_cnt})

            elif path == "/api/caisse_magasinier/cloturer":
                _ensure_v193_caisses_tables(conn)
                per = up(data.get("periode_label")) or today_str()
                nouveau_cycle = up(data.get("nouveau_cycle")) or f"CYCLE-{datetime.datetime.now().strftime('%Y%m%d-%H%M')}"
                open_rows = [dict(r) for r in conn.execute("SELECT * FROM caisse_magasinier_ops WHERE statut='OUVERT'").fetchall()]
                remis = round(sum(flt(x.get("montant")) for x in open_rows if up(x.get("type_op")) == "FONDS_REMIS"), 2)
                just = round(sum(flt(x.get("montant")) for x in open_rows if up(x.get("type_op")) == "DEPENSE_JUSTIF"), 2)
                rendu = round(sum(flt(x.get("montant")) for x in open_rows if up(x.get("type_op")) == "ESPECES_RENDUES"), 2)
                ecart = round(remis - just - rendu, 2)
                push_undo(conn, user, f"Clôture Régie Magasinier ({per})", "caisse_magasinier_ops", "REOPEN_MAG_CYCLE", {"ids": [x["id"] for x in open_rows]})
                conn.execute("UPDATE caisse_magasinier_ops SET statut='CLÔTURÉ', clture_date=?, periode_label=CASE WHEN periode_label='' THEN ? ELSE periode_label END WHERE statut='OUVERT'", (today_str(), per))
                log_audit(conn, user, role, "CLÔTURE & AUDIT RÉGIE MAGASINIER", "CAISSE_MAGASINIER", per, f"Remis:{remis:,.2f} | Justif:{just:,.2f} | Rendu:{rendu:,.2f} | Écart:{ecart:,.2f} DA -> Nouveau cycle: {nouveau_cycle}", ip)
                conn.commit()
                return self._send_json({"ok": True, "periode": per, "nouveau_cycle": nouveau_cycle, "remis": remis, "justificatifs": just, "rendu": rendu, "ecart": ecart})

            elif path == "/api/rh/releves/equipes/delete":
                _ensure_v51_releves_equipes(conn)
                conn.execute("DELETE FROM releves_equipes WHERE id=?", (int(data.get("id")),))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/releves/history/delete":
                _ensure_v49_tables(conn)
                conn.execute("DELETE FROM releves_grutiers WHERE id=?", (int(data.get("id")),))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/tp-zones/delete":
                _ensure_v55_tp_zones(conn)
                st = up(data.get("site_tp"))
                conn.execute("DELETE FROM tp_zones WHERE UPPER(TRIM(site_tp))=?", (st,))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/delete":
                _ensure_v190_rh_cols(conn)
                eid = int(data.get("id"))
                row = conn.execute("SELECT * FROM personnel_rh WHERE id=?", (eid,)).fetchone()
                if row:
                    push_undo(conn, user, f"Suppression Employé {row['nom']} {row['prenom']}", "personnel_rh", "RESTORE_RH_EMP", dict(row))
                conn.execute("DELETE FROM personnel_rh WHERE id=?", (eid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION EMPLOYÉ", "RH", str(eid), f"{row['nom']} {row['prenom']}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/clients/delete":
                cid = int(data.get("id"))
                row = conn.execute("SELECT nom FROM clients WHERE id=?", (cid,)).fetchone()
                conn.execute("DELETE FROM clients WHERE id=?", (cid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION CLIENT", "CLIENTS", str(cid), row["nom"], ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/fournisseurs/delete":
                fid = int(data.get("id"))
                row = conn.execute("SELECT nom FROM fournisseurs WHERE id=?", (fid,)).fetchone()
                conn.execute("DELETE FROM fournisseurs WHERE id=?", (fid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION FOURNISSEUR", "FOURNISSEURS", str(fid), row["nom"], ip)
                conn.commit()
                return self._send_json({"ok": True})



            elif path == "/api/reglement-unifie":
                _ensure_v63_st_tables(conn)
                _ensure_v65_cols(conn)
                party_type = up(data.get("party_type"))
                party_id = data.get("party_id")
                party_nom = up(data.get("party_nom"))
                pay_type = up(data.get("pay_type") or "UNIQUE")
                tva_on = 1 if str(data.get("tva_actif", "0")) in ("1", "True", "true", "OUI") else 0
                tva_rate = flt(data.get("tva_taux") or 19) if tva_on else 0.0
                obs_global = str(data.get("observation") or "").strip()

                tranches = data.get("tranches")
                if not isinstance(tranches, list) or len(tranches) == 0:
                    tranches = [{
                        "date": str(data.get("date_paiement") or today_str()).strip(),
                        "montant_base": flt(data.get("montant_base") or data.get("montant") or 0),
                        "mode": up(data.get("mode_paiement") or "CHÈQUE"),
                        "ref": up(data.get("ref_paiement") or "-"),
                        "note": ""
                    }]

                clean_tranches = []
                tot_ht = 0.0
                tot_tva = 0.0
                tot_ttc = 0.0
                for idx_t, tr in enumerate(tranches, 1):
                    m_base = round(flt(tr.get("montant_base") or tr.get("montant") or 0), 2)
                    if m_base <= 0:
                        continue
                    m_tva = round(m_base * (tva_rate / 100.0), 2) if tva_on else 0.0
                    m_ttc = round(m_base + m_tva, 2)
                    dt_t = str(tr.get("date") or today_str()).strip()
                    md_t = up(tr.get("mode") or "CHÈQUE")
                    rf_t = up(tr.get("ref") or "-")
                    nt_t = str(tr.get("note") or "").strip()
                    tot_ht = round(tot_ht + m_base, 2)
                    tot_tva = round(tot_tva + m_tva, 2)
                    tot_ttc = round(tot_ttc + m_ttc, 2)
                    clean_tranches.append({
                        "num": idx_t, "date": dt_t, "montant_ht": m_base,
                        "tva_taux": tva_rate, "montant_tva": m_tva, "montant_ttc": m_ttc,
                        "mode": md_t, "ref": rf_t, "note": nt_t
                    })

                if not clean_tranches or tot_ttc <= 0:
                    return self._send_json({"ok": False, "error": "Veuillez saisir au moins un montant valide (> 0 DA)"}, 400)

                if party_type == "ST":
                    st_r = None
                    if party_id:
                        st_r = conn.execute("SELECT * FROM sous_traitants WHERE id=?", (int(party_id),)).fetchone()
                    if not st_r and party_nom:
                        st_r = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (party_nom,)).fetchone()
                    if not st_r:
                        return self._send_json({"ok": False, "error": "Sous-traitant introuvable"}, 404)
                    sid = int(st_r["id"])
                    snom = up(st_r["nom"])

                    for tr in clean_tranches:
                        mois_lbl = tr["date"][3:] if len(tr["date"]) >= 10 else today_str()[3:]
                        tva_lbl = f" (HT: {tr['montant_ht']:,.0f} + TVA {tva_rate:g}%: {tr['montant_tva']:,.0f})" if tva_on else " (Sans TVA)"
                        tr_lbl = f"Versement {tr['num']}/{len(clean_tranches)} — " if len(clean_tranches) > 1 else ""
                        obs_line = f"{tr_lbl}{tr['mode']} Réf:{tr['ref']}{tva_lbl}"
                        if tr["note"]:
                            obs_line += f" | {tr['note']}"
                        if obs_global:
                            obs_line += f" | {obs_global}"
                        conn.execute("""INSERT INTO soustraitant_operations
                                        (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation, type_op, montant_base_reg, tva_taux, montant_tva_reg, mode_paiement, ref_paiement)
                                        VALUES (?,?,0,0,0,?,?,?, ?,?,?,?,?,?,?,?,?)""",
                                     (snom, mois_lbl, tr["date"], tr["date"], "-", tr["montant_ttc"], tr["date"], obs_line[:240],
                                      "REGLEMENT_TRANCHE" if len(clean_tranches) > 1 else "REGLEMENT_UNIQUE",
                                      tr["montant_ht"], tr["tva_taux"], tr["montant_tva"], tr["mode"], tr["ref"]))

                    last_tr = clean_tranches[-1]
                    summary_obs = f"RÈGLEMENT {today_str()} ({len(clean_tranches)} versement(s) | {last_tr['mode']} {last_tr['ref']})"
                    conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ?, observation=? WHERE id=?",
                                 (tot_ttc, summary_obs[:180], sid))
                    log_audit(conn, user, role, "RÈGLEMENT S-T", "SOUS_TRAITANTS", snom, f"{len(clean_tranches)} tranche(s) | TTC:{tot_ttc:,.2f} DA", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "party_nom": snom, "nb_tranches": len(clean_tranches), "total_ht": tot_ht, "total_tva": tot_tva, "total_ttc": tot_ttc})

                elif party_type == "FOURN":
                    f_r = None
                    if party_id:
                        f_r = conn.execute("SELECT * FROM fournisseurs WHERE id=?", (int(party_id),)).fetchone()
                    if not f_r and party_nom:
                        f_r = conn.execute("SELECT * FROM fournisseurs WHERE UPPER(TRIM(nom))=? LIMIT 1", (party_nom,)).fetchone()
                    if not f_r:
                        return self._send_json({"ok": False, "error": "Fournisseur introuvable"}, 404)
                    fnom = up(f_r["nom"])
                    brs = up(data.get("br_couverts")) or "AVANCE / RÈGLEMENT COMPTE"

                    yr_p = datetime.date.today().year
                    for tr in clean_tranches:
                        if yr_p >= 2027:
                            cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs WHERE num_paiement LIKE ?", (f"PAY-%/{yr_p}",)).fetchone()[0] + 1
                            num_p = f"PAY-{cnt:04d}/{yr_p}"
                        else:
                            cnt = conn.execute("SELECT COUNT(*) FROM paiements_fournisseurs").fetchone()[0] + 1
                            num_p = f"PAY-{cnt:04d}"
                        tva_lbl = f" (HT: {tr['montant_ht']:,.0f} + TVA {tva_rate:g}%: {tr['montant_tva']:,.0f})" if tva_on else " (Sans TVA)"
                        tr_lbl = f"Tranche {tr['num']}/{len(clean_tranches)} — " if len(clean_tranches) > 1 else ""
                        obs_line = f"{tr_lbl}{tva_lbl}"
                        if tr["note"]:
                            obs_line += f" | {tr['note']}"
                        if obs_global:
                            obs_line += f" | {obs_global}"
                        conn.execute("""INSERT INTO paiements_fournisseurs
                                        (num_paiement, date_paiement, fournisseur, montant, mode_paiement, ref_paiement, br_couverts, utilisateur, observation, montant_ht, tva_taux, montant_tva, type_reglement, echeancier_json)
                                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                     (num_p, tr["date"], fnom, tr["montant_ttc"], tr["mode"], tr["ref"], brs, user, obs_line[:240],
                                      tr["montant_ht"], tr["tva_taux"], tr["montant_tva"], pay_type, json.dumps(tr, ensure_ascii=False)))

                    for b in [x.strip() for x in brs.split(",") if x.strip() and "AVANCE" not in x.strip()]:
                        conn.execute("UPDATE br_reception SET statut_paiement='PAYÉ', ref_paiement=? WHERE UPPER(num_br)=?", (clean_tranches[-1]["ref"], b))

                    log_audit(conn, user, role, "PAIEMENT FOURNISSEUR", "FOURNISSEURS", fnom, f"{len(clean_tranches)} tranche(s) | TTC:{tot_ttc:,.2f} DA", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "party_nom": fnom, "nb_tranches": len(clean_tranches), "total_ht": tot_ht, "total_tva": tot_tva, "total_ttc": tot_ttc})

                return self._send_json({"ok": False, "error": "Type de bénéficiaire invalide"}, 400)

            elif path == "/api/sous-traitants/location-sans-contrat":
                _ensure_v63_st_tables(conn)
                sid = data.get("sous_traitant_id")
                snom = up(data.get("sous_traitant"))
                st_r = None
                if sid:
                    st_r = conn.execute("SELECT * FROM sous_traitants WHERE id=?", (int(sid),)).fetchone()
                if not st_r and snom:
                    st_r = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (snom,)).fetchone()
                if not st_r:
                    return self._send_json({"ok": False, "error": "Sous-traitant introuvable"}, 400)
                st_id = int(st_r["id"])
                st_name = up(st_r["nom"])

                imm = up(data.get("immatriculation"))
                eng_lbl = up(data.get("engin_label"))
                dt_deb = str(data.get("date_debut") or today_str()).strip()
                dt_fin = str(data.get("date_fin") or dt_deb).strip()
                mode_tarif = up(data.get("mode_tarif") or "JOUR")
                qte = flt(data.get("quantite") or 1)
                js_mois = flt(data.get("jours_supp_mois") or 0)
                pu = flt(data.get("tarif_unitaire") or 0)

                if mode_tarif == "MOIS":
                    montant_base = round((qte * pu) + ((pu / 30.0) * js_mois), 2)
                else:
                    montant_base = round(qte * pu, 2)

                hs_actif = 1 if str(data.get("hs_actif", "0")) in ("1", "True", "true", "OUI") else 0
                hs_mode = up(data.get("hs_mode") or "FIXE")
                hs_qty = flt(data.get("hs_qty") or 0)
                hs_val = flt(data.get("hs_val") or 0)
                montant_hs = 0.0
                if hs_actif and hs_qty > 0:
                    if hs_mode == "FIXE":
                        montant_hs = round(hs_qty * hs_val, 2)
                    elif hs_mode == "PCT_H":
                        montant_hs = round(hs_qty * pu * (hs_val / 100.0), 2)
                    elif hs_mode == "PCT_J":
                        montant_hs = round(hs_qty * (pu / 8.0) * (hs_val / 100.0), 2)

                brut_prestation = round(montant_base + montant_hs, 2)

                maint_charge = up(data.get("maint_charge") or "PROPRIETAIRE")
                maint_mnt = flt(data.get("maint_montant") or 0)
                ded_maint = round(maint_mnt, 2) if maint_charge == "NOUS_DEDUIT" else 0.0

                trans_charge = up(data.get("trans_charge") or "PROPRIETAIRE")
                trans_mnt = flt(data.get("trans_montant") or 0)
                ded_trans = round(trans_mnt, 2) if trans_charge == "NOUS_DEDUIT" else 0.0

                ch_mode = up(data.get("chauffeur_mode") or "SON_CHAUFFEUR_LUI_PAIE")
                ch_nom = up(data.get("chauffeur_nom"))
                ch_calc_mode = up(data.get("chauffeur_calc_mode") or "FORFAIT")
                ch_jours = flt(data.get("chauffeur_jours") or 0)
                ch_tj = flt(data.get("chauffeur_tarif_jour") or 0)
                ch_forf = flt(data.get("chauffeur_forfait") or 0)
                ch_mnt = round(ch_jours * ch_tj, 2) if ch_calc_mode == "JOUR" else round(ch_forf, 2)
                ded_ch = ch_mnt if ch_mode in ("NOTRE_CHAUFFEUR", "SON_CHAUFFEUR_NOUS_PAYONS") else 0.0

                total_ded = round(ded_maint + ded_trans + ded_ch, 2)
                net_a_payer = round(brut_prestation - total_ded, 2)
                obs_user = str(data.get("observation") or "").strip()

                cur = conn.execute("""INSERT INTO soustraitant_locations (
                    sous_traitant_id, sous_traitant, immatriculation, engin_label, type_location,
                    date_debut, date_fin, mode_tarif, quantite, jours_supp_mois, tarif_unitaire,
                    hs_actif, hs_mode, hs_qty, hs_val, montant_base, montant_hs, brut_prestation,
                    maint_charge, maint_montant, trans_charge, trans_montant,
                    chauffeur_mode, chauffeur_nom, chauffeur_calc_mode, chauffeur_jours, chauffeur_tarif_jour, chauffeur_montant,
                    total_deductions, net_a_payer, observation, created_at
                ) VALUES (?,?,?,?,'SANS_CONTRAT',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", (
                    st_id, st_name, imm, eng_lbl, dt_deb, dt_fin, mode_tarif, qte, js_mois, pu,
                    hs_actif, hs_mode, hs_qty, hs_val, montant_base, montant_hs, brut_prestation,
                    maint_charge, maint_mnt, trans_charge, trans_mnt,
                    ch_mode, ch_nom, ch_calc_mode, ch_jours, ch_tj, ch_mnt,
                    total_ded, net_a_payer, obs_user, today_str()
                ))
                loc_id = cur.lastrowid

                mois_lbl = dt_deb[3:] if len(dt_deb) >= 10 else today_str()[3:]
                unit_lbl = "H" if mode_tarif == "HEURE" else ("MOIS" if mode_tarif == "MOIS" else "J")
                hs_txt = f" + {hs_qty:g}H.S ({montant_hs:,.0f} DA)" if montant_hs > 0 else ""
                maint_lbl = "Maint: Nous" if "NOUS" in maint_charge else "Maint: Proprio"
                trans_lbl = "Transp: Nous" if "NOUS" in trans_charge else "Transp: Proprio"
                obs_prest = f"Loc. Sans Contrat ({qte:g} {unit_lbl}{hs_txt}) | {maint_lbl} | {trans_lbl}"
                if obs_user:
                    obs_prest += f" | {obs_user}"

                if brut_prestation > 0:
                    conn.execute("UPDATE sous_traitants SET total_prestations = total_prestations + ?, observation=? WHERE id=?",
                                 (brut_prestation, obs_prest[:180], st_id))
                    conn.execute("""INSERT INTO soustraitant_operations
                                    (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation, type_op, loc_id)
                                    VALUES (?,?,?,?,?,?,?,?,0,'',?,'LOCATION_SANS_CONTRAT',?)""",
                                 (st_name, mois_lbl, qte, pu, brut_prestation, dt_deb, dt_fin, imm or eng_lbl, obs_prest[:240], loc_id))

                if total_ded > 0:
                    ded_parts = []
                    if ded_ch > 0:
                        who_ch = "Notre chauffeur" if ch_mode == "NOTRE_CHAUFFEUR" else "Son chauffeur payé par nous"
                        ded_parts.append(f"Salaire {who_ch}{(' ('+ch_nom+')') if ch_nom else ''}: -{ded_ch:,.0f} DA")
                    if ded_maint > 0:
                        ded_parts.append(f"Maintenance déduite: -{ded_maint:,.0f} DA")
                    if ded_trans > 0:
                        ded_parts.append(f"Transport déduit: -{ded_trans:,.0f} DA")
                    obs_ded = "DÉDUCTION LOC. : " + " | ".join(ded_parts)
                    conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ? WHERE id=?",
                                 (total_ded, st_id))
                    conn.execute("""INSERT INTO soustraitant_operations
                                    (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation, type_op, loc_id)
                                    VALUES (?,?,0,0,0,?,?,?,?,?,?,'DEDUCTION_LOCATION',?)""",
                                 (st_name, mois_lbl, dt_deb, dt_fin, imm or eng_lbl, total_ded, dt_deb, obs_ded[:240], loc_id))

                log_audit(conn, user, role, "LOCATION S-T SANS CONTRAT", "SOUS_TRAITANTS", st_name, f"Brut:{brut_prestation:,.0f} | Ded:{total_ded:,.0f} | Net:{net_a_payer:,.0f}", ip)
                conn.commit()
                return self._send_json({
                    "ok": True, "loc_id": loc_id, "brut_prestation": brut_prestation,
                    "total_deductions": total_ded, "net_a_payer": net_a_payer
                })


            elif path == "/api/sous-traitants/imputation-charge":
                _ensure_v63_st_tables(conn)
                sid = data.get("sous_traitant_id")
                snom = up(data.get("sous_traitant"))
                st_r = None
                if sid:
                    st_r = conn.execute("SELECT * FROM sous_traitants WHERE id=?", (int(sid),)).fetchone()
                if not st_r and snom:
                    st_r = conn.execute("SELECT * FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (snom,)).fetchone()
                if not st_r:
                    return self._send_json({"ok": False, "error": "Sous-traitant introuvable"}, 404)
                mnt = round(flt(data.get("montant")), 2)
                if mnt <= 0:
                    return self._send_json({"ok": False, "error": "Montant invalide (> 0)"}, 400)
                cat_ch = up(data.get("categorie") or "MAINTENANCE")
                imm = up(data.get("immatriculation")) or "-"
                dt_op = str(data.get("date_op") or today_str()).strip()
                ref_op = str(data.get("ref_op") or "").strip().upper()
                motif = str(data.get("motif") or "").strip()
                obs_u = str(data.get("observation") or "").strip()
                mois_lbl = dt_op[3:] if len(dt_op) >= 10 else today_str()[3:]

                lbl_map = {
                    "MAINTENANCE": "Maintenance / Réparation",
                    "TRANSPORT": "Transport / Déplacement",
                    "CARBURANT": "Carburant / Gasoil",
                    "CHAUFFEUR": "Frais Chauffeur",
                    "AUTRE": "Autres frais / Charges"
                }
                cat_lbl = lbl_map.get(cat_ch, cat_ch)
                obs_full = f"IMPUTATION {cat_lbl}{(' [Réf:'+ref_op+']') if ref_op else ''}"
                if motif:
                    obs_full += f" — {motif}"
                if obs_u:
                    obs_full += f" | {obs_u}"

                conn.execute("UPDATE sous_traitants SET total_reglements = total_reglements + ?, observation=? WHERE id=?",
                             (mnt, obs_full[:180], int(st_r["id"])))
                conn.execute("""INSERT INTO soustraitant_operations
                                (sous_traitant, mois, nbr_jours, pu, montant_ht, du, au, immatriculation, reglement, date_reglement, observation, type_op)
                                VALUES (?,?,0,0,0,?,?,?, ?,?,?,'IMPUTATION_CHARGE')""",
                             (up(st_r["nom"]), mois_lbl, dt_op, dt_op, imm, mnt, dt_op, obs_full[:240]))
                log_audit(conn, user, role, f"IMPUTATION {cat_ch}", "SOUS_TRAITANTS", up(st_r["nom"]), f"{imm} | -{mnt:,.2f} DA | {motif}", ip)
                conn.commit()
                return self._send_json({"ok": True, "sous_traitant": up(st_r["nom"]), "montant": mnt})

            elif path == "/api/sous-traitants/ops/delete":
                op_id = int(data.get("id"))
                op = conn.execute("SELECT * FROM soustraitant_operations WHERE id=?", (op_id,)).fetchone()
                if not op:
                    return self._send_json({"ok": False, "error": "Opération introuvable"}, 404)
                st_nm = up(op["sous_traitant"])
                mht = flt(op["montant_ht"])
                reg = flt(op["reglement"])
                conn.execute("UPDATE sous_traitants SET total_prestations = MAX(0, total_prestations - ?), total_reglements = MAX(0, total_reglements - ?) WHERE UPPER(TRIM(nom))=?",
                             (mht, reg, st_nm))
                conn.execute("DELETE FROM soustraitant_operations WHERE id=?", (op_id,))
                log_audit(conn, user, role, "SUPPRESSION OP S-T", "SOUS_TRAITANTS", st_nm, f"HT:-{mht:,.0f} | Reg:-{reg:,.0f}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/sous-traitants/delete":
                sid = int(data.get("id"))
                row = conn.execute("SELECT nom FROM sous_traitants WHERE id=?", (sid,)).fetchone()
                conn.execute("DELETE FROM sous_traitants WHERE id=?", (sid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION SOUS-TRAITANT", "SOUS_TRAITANTS", str(sid), row["nom"], ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/stock/delete":
                pid = int(data.get("id"))
                row = conn.execute("SELECT code, designation FROM stock_pieces WHERE id=?", (pid,)).fetchone()
                conn.execute("DELETE FROM stock_pieces WHERE id=?", (pid,))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION ARTICLE STOCK", "STOCK", row["code"] or str(pid), row["designation"], ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/sync-v49":
                res = _auto_import_v49_seed(conn)
                return self._send_json(res)

            elif path == "/api/pointage-paie/bulk":
                _ensure_pointage_paie_table(conn)
                action = str(data.get("action") or "").strip()
                ids = data.get("ids") or []
                if not ids:
                    return self._send_json({"error": "Aucune ligne sélectionnée"}, 400)
                dt_pay = str(data.get("date_paiement") or today_str()).strip()
                ref_pay = str(data.get("ref_paiement") or "").strip()
                cnt = 0
                for rid in ids:
                    if action == "mark_paid":
                        conn.execute("UPDATE pointage_paie_mensuel SET statut_paiement='PAYÉ', date_paiement=?, ref_paiement=CASE WHEN ?<>'' THEN ? ELSE ref_paiement END WHERE id=?", (dt_pay, ref_pay, ref_pay, rid))
                        cnt += 1
                    elif action == "mark_validated":
                        conn.execute("UPDATE pointage_paie_mensuel SET statut_paiement='VALIDÉ' WHERE id=? AND statut_paiement!='PAYÉ'", (rid,))
                        cnt += 1
                conn.commit()
                return self._send_json({"ok": True, "count": cnt})

            elif path == "/api/factures/docs":
                conn.execute("""CREATE TABLE IF NOT EXISTS facture_documents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, facture_id INTEGER, num_facture TEXT,
                    doc_type TEXT, ref_doc TEXT, date_doc TEXT, montant REAL DEFAULT 0,
                    notes TEXT, filename TEXT, data_b64 TEXT, created_at TEXT)""")
                cur = conn.execute(
                    """INSERT INTO facture_documents (facture_id, num_facture, doc_type, ref_doc, date_doc, montant, notes, filename, data_b64, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        data.get("facture_id"),
                        up(data.get("num_facture")),
                        up(data.get("doc_type") or "DOCUMENT"),
                        str(data.get("ref_doc") or "").strip(),
                        str(data.get("date_doc") or today_str()).strip(),
                        float(data.get("montant") or 0),
                        str(data.get("notes") or "").strip(),
                        str(data.get("filename") or "").strip(),
                        str(data.get("data_b64") or ""),
                        now_str()
                    )
                )
                conn.commit()
                return self._send_json({"ok": True, "id": cur.lastrowid})

            elif path == "/api/factures/docs/delete":
                did = data.get("id")
                conn.execute("DELETE FROM facture_documents WHERE id=?", (did,))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/factures":
                cli = up(data.get("client"))
                lignes_in = data.get("lignes") or []
                lignes_clean = []
                for lg in lignes_in:
                    d_l = str(lg.get("description") or "").strip()
                    q_l = flt(lg.get("quantite"))
                    u_l = str(lg.get("unite") or "Jour").strip()
                    pu_l = flt(lg.get("pu_ht"))
                    mt_l = flt(lg.get("montant_ht"))
                    if mt_l <= 0 and q_l > 0 and pu_l > 0:
                        mt_l = round(q_l * pu_l, 2)
                    if d_l or mt_l > 0:
                        lignes_clean.append({"description": d_l, "quantite": q_l, "unite": u_l, "pu_ht": pu_l, "montant_ht": round(mt_l, 2)})

                nbr_j = flt(data.get("nbr_jours"))
                tarif_j = flt(data.get("tarif_jour"))
                ht = flt(data.get("montant_ht"))
                if lignes_clean:
                    ht = round(sum(x["montant_ht"] for x in lignes_clean), 2)
                elif ht <= 0 and nbr_j > 0 and tarif_j > 0:
                    ht = round(nbr_j * tarif_j, 2)
                if not cli or ht <= 0:
                    return self._send_json({"ok": False, "error": "Client et Montant HT (ou lignes) requis"}, 400)

                cols_cfg_dict = data.get("cols_config") if isinstance(data.get("cols_config"), dict) else {}
                base_ref_jour = tarif_j if tarif_j > 0 else (lignes_clean[0]["pu_ht"] if lignes_clean and lignes_clean[0]["pu_ht"] > 0 else ht)

                hs_mode = up(data.get("hs_mode")) or "AUCUN"
                hs_qty = flt(data.get("hs_qty"))
                hs_rate = flt(data.get("hs_rate"))
                if hs_mode == "FORFAIT":
                    hs_m = round(hs_rate, 2)
                elif hs_mode == "TARIF_HORAIRE":
                    hs_m = round(hs_qty * hs_rate, 2)
                elif hs_mode == "POURCENTAGE_JOUR":
                    hs_m = round(hs_qty * (base_ref_jour * hs_rate / 100.0), 2)
                elif hs_mode == "DIVISEUR_JOUR_MAJOR":
                    hs_div = flt(cols_cfg_dict.get("hs_div") or 8) or 8.0
                    hs_coef = flt(cols_cfg_dict.get("hs_coef") or 1.25) or 1.0
                    hs_m = round(hs_qty * (base_ref_jour / hs_div) * hs_coef, 2)
                elif hs_mode == "FORMULE_LIBRE":
                    hs_m = round(max(0.0, safe_eval_formula(cols_cfg_dict.get("hs_formula") or "")), 2)
                else:
                    hs_m = 0.0

                pen_mode = up(data.get("pen_mode")) or "AUCUN"
                pen_val = flt(data.get("pen_val"))
                pen_rate = flt(data.get("pen_rate"))
                if pen_mode == "FORFAIT":
                    pen_m = round(pen_val, 2)
                elif pen_mode == "POURCENTAGE_HT":
                    pen_m = round((ht + hs_m) * pen_val / 100.0, 2)
                elif pen_mode in ("PAR_JOUR", "PAR_HEURE"):
                    pen_m = round(pen_val * pen_rate, 2)
                elif pen_mode == "POURCENTAGE_JOUR":
                    pen_m = round(pen_val * (base_ref_jour * pen_rate / 100.0), 2)
                elif pen_mode == "FORMULE_LIBRE":
                    pen_m = round(max(0.0, safe_eval_formula(cols_cfg_dict.get("pen_formula") or "")), 2)
                else:
                    pen_m = 0.0

                ht_net = round(max(0.0, ht + hs_m - pen_m), 2)
                rtva = up(data.get("regime_tva")) or "EXONÉRÉ"
                rrg = up(data.get("regime_rg")) or "0%"
                rg_pct_val = flt(rrg.replace("%", ""))
                tva = round(ht_net * 0.19, 2) if rtva == "OUI" else 0.0
                rg = round(ht_net * (rg_pct_val / 100.0), 2) if rg_pct_val > 0 else 0.0
                net = round(ht_net + tva - rg, 2)

                cols_cfg = data.get("cols_config")
                cols_cfg = json.dumps(cols_cfg, ensure_ascii=False) if isinstance(cols_cfg, dict) else str(cols_cfg or "")
                lignes_str = json.dumps(lignes_clean, ensure_ascii=False) if lignes_clean else ""
                des_main = up(data.get("designation")) or (lignes_clean[0]["description"].replace("\n", " — ")[:150] if lignes_clean else "LOCATION MATÉRIEL")
                mode_p = up(data.get("mode_paiement")) or "CHÈQUE OU VIREMENT"
                bank_cb = str(data.get("bank_cb") or "004 00307 400 0027091-66 CPA BATNA").strip()

                fid = data.get("id")
                if fid:
                    old_f = conn.execute("SELECT client, net_a_payer FROM factures_clients WHERE id=?", (int(fid),)).fetchone()
                    nf = up(data.get("num_facture"))
                    conn.execute("""UPDATE factures_clients SET client=?, num_contrat=?, lieu_site=?, designation=?,
                                    nbr_jours=?, tarif_jour=?, montant_ht=?, hs_mode=?, hs_qty=?, hs_rate=?, hs_montant=?,
                                    pen_mode=?, pen_val=?, pen_rate=?, pen_montant=?, regime_tva=?, montant_tva=?,
                                    regime_rg=?, retenue_garantie=?, net_a_payer=?, statut=?, observation=?, cols_config=?,
                                    lignes_json=?, mode_paiement=?, bank_cb=? WHERE id=?""",
                                 (cli, up(data.get("num_contrat")), up(data.get("lieu_site")), des_main,
                                  nbr_j, tarif_j, ht, hs_mode, hs_qty, hs_rate, hs_m,
                                  pen_mode, pen_val, pen_rate, pen_m, rtva, tva,
                                  rrg, rg, net, up(data.get("statut")) or "EN ATTENTE", up(data.get("observation")), cols_cfg,
                                  lignes_str, mode_p, bank_cb, int(fid)))
                    if old_f:
                        old_cli = up(old_f["client"])
                        old_net = float(old_f["net_a_payer"] or 0)
                        if old_cli == cli:
                            diff = round(net - old_net, 2)
                            if abs(diff) > 0.001:
                                conn.execute("UPDATE clients SET total_debit = total_debit + ? WHERE UPPER(TRIM(nom))=?", (diff, cli))
                        else:
                            conn.execute("UPDATE clients SET total_debit = total_debit - ? WHERE UPPER(TRIM(nom))=?", (old_net, old_cli))
                            conn.execute("UPDATE clients SET total_debit = total_debit + ? WHERE UPPER(TRIM(nom))=?", (net, cli))
                    log_audit(conn, user, role, "MODIF FACTURE", "FACTURES", nf, f"{cli} | RG:{rrg} | NET:{net:,.2f} DA", ip)
                else:
                    yr_f = datetime.date.today().year
                    max_n = 0
                    for r in conn.execute("SELECT num_facture FROM factures_clients WHERE num_facture LIKE ?", (f"%/{yr_f}%",)):
                        m_f = re.match(r'^(\d+)\s*/\s*(\d{4})', str(r["num_facture"] or "").strip())
                        if m_f and int(m_f.group(2)) == yr_f:
                            max_n = max(max_n, int(m_f.group(1)))
                    seq_f = max_n + 1
                    nf = f"{seq_f:04d}/{yr_f}"
                    while conn.execute("SELECT 1 FROM factures_clients WHERE UPPER(num_facture)=?", (nf,)).fetchone():
                        seq_f += 1
                        nf = f"{seq_f:04d}/{yr_f}"
                    cur = conn.execute("""INSERT INTO factures_clients (num_facture, date_facture, client, num_contrat, lieu_site, designation,
                                    nbr_jours, tarif_jour, montant_ht, hs_mode, hs_qty, hs_rate, hs_montant,
                                    pen_mode, pen_val, pen_rate, pen_montant, regime_tva, montant_tva,
                                    regime_rg, retenue_garantie, net_a_payer, statut, observation, cols_config, lignes_json, mode_paiement, bank_cb)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (nf, today_str(), cli, up(data.get("num_contrat")), up(data.get("lieu_site")), des_main,
                                  nbr_j, tarif_j, ht, hs_mode, hs_qty, hs_rate, hs_m,
                                  pen_mode, pen_val, pen_rate, pen_m, rtva, tva,
                                  rrg, rg, net, up(data.get("statut")) or "EN ATTENTE", up(data.get("observation")), cols_cfg,
                                  lignes_str, mode_p, bank_cb))
                    fid = cur.lastrowid
                    conn.execute("UPDATE clients SET total_debit = total_debit + ? WHERE UPPER(nom)=?", (net, cli))
                    log_audit(conn, user, role, "NOUVELLE FACTURE", "FACTURES", nf, f"{cli} | RG:{rrg} | NET:{net:,.2f} DA", ip)
                if data.get("save_bank_default") and bank_cb:
                    conn.execute("UPDATE clients SET bank_cb_defaut=? WHERE UPPER(TRIM(nom))=?", (bank_cb, cli))
                conn.commit()
                return self._send_json({"ok": True, "id": fid, "num_facture": nf, "net_a_payer": net, "hs_montant": hs_m, "pen_montant": pen_m})

            elif path == "/api/contrats":
                _ensure_v60_contrats_cols(conn)
                _ensure_v65_cols(conn)
                cid = data.get("id")
                cli, num = up(data.get("client")), up(data.get("num_contrat"))
                if not cli or not num:
                    return self._send_json({"ok": False, "error": "Client et N° Contrat requis"}, 400)
                mode_tarif_v = up(data.get("mode_tarif")) or "PAR_ENGIN"
                if mode_tarif_v not in ("FORFAIT_GLOBAL", "PAR_ENGIN"):
                    mode_tarif_v = "PAR_ENGIN"
                tarif_forfait_v = round(max(0.0, flt(data.get("tarif_forfait"))), 2)
                tarif_unit_v = round(max(0.0, flt(data.get("tarif_unitaire"))), 2)
                duree_unites_v = round(max(0.0, flt(data.get("duree_unites"))), 2)

                mats = data.get("materiels")
                sum_mats_est = 0.0
                if isinstance(mats, list) and len(mats) > 0:
                    clean_mats = []
                    lbls = []
                    for m in mats:
                        if isinstance(m, dict):
                            lbl = up(m.get("label") or m.get("nom") or "")
                            qte = int(flt(m.get("qte") or 1)) or 1
                            m_unite = up(m.get("unite_tarif") or m.get("mode_tarif") or "JOUR")
                            if m_unite not in ("JOUR", "HEURE", "MOIS", "FORFAIT"):
                                m_unite = "JOUR"
                            m_pu = round(max(0.0, flt(m.get("tarif_unitaire") or m.get("pu_ht") or 0)), 2)
                            m_qty_u = round(max(0.0, flt(m.get("quantite_unites") or (1 if m_unite == "FORFAIT" else 0))), 2)
                            m_est = round(qte * m_pu * (1.0 if m_unite == "FORFAIT" else m_qty_u), 2)
                            sum_mats_est += m_est
                            if lbl:
                                clean_mats.append({
                                    "label": lbl,
                                    "code": up(m.get("code")),
                                    "immat": up(m.get("immat")),
                                    "qte": qte,
                                    "unite_tarif": m_unite,
                                    "tarif_unitaire": m_pu,
                                    "quantite_unites": m_qty_u,
                                    "montant_estime": m_est
                                })
                                lbls.append(f"{qte}× {lbl}" if qte > 1 else lbl)
                        elif str(m).strip():
                            lbl = up(m)
                            clean_mats.append({"label": lbl, "code": "", "immat": "", "qte": 1, "unite_tarif": "JOUR", "tarif_unitaire": 0.0, "quantite_unites": 0.0, "montant_estime": 0.0})
                            lbls.append(lbl)
                    mat_summary = " + ".join(lbls) if lbls else up(data.get("materiel"))
                    mats_json = json.dumps(clean_mats, ensure_ascii=False)
                else:
                    mat_summary = up(data.get("materiel"))
                    mats_json = json.dumps([{"label": mat_summary, "code": "", "immat": "", "qte": 1, "unite_tarif": "JOUR", "tarif_unitaire": 0.0, "quantite_unites": 0.0, "montant_estime": 0.0}], ensure_ascii=False) if mat_summary else "[]"

                if mode_tarif_v == "FORFAIT_GLOBAL":
                    montant_est_v = tarif_forfait_v
                else:
                    montant_est_v = round(max(0.0, flt(data.get("montant_estime")) or sum_mats_est), 2)

                site_v = up(data.get("site"))
                st_v = up(data.get("sous_traitant")) or "EL HOUDA TRANS"
                suivi_v = up(data.get("suivi")) or "EN COURS"
                obs_v = str(data.get("observation") or "").strip()
                dt_v = str(data.get("date_debut") or today_str()).strip()
                dur_v = int(flt(data.get("duree_jours") or 365))
                jsup_v = int(flt(data.get("jours_supp") or 0))
                if site_v:
                    _save_site_param(conn, site_v)

                br_obj = data.get("billing_rules")
                br_json = json.dumps(br_obj, ensure_ascii=False) if isinstance(br_obj, dict) else (str(br_obj or "").strip())
                if br_json:
                    try:
                        conn.execute("UPDATE clients SET facture_config_json=? WHERE UPPER(TRIM(nom))=?", (br_json, cli))
                    except Exception:
                        pass

                if cid:
                    prev_row = conn.execute("SELECT * FROM contrats_clients WHERE id=?", (int(cid),)).fetchone()
                    if prev_row:
                        push_undo(conn, user, f"Modif Contrat {prev_row['code']}", "contrats_clients", "UPDATE_CONTRAT", dict(prev_row))
                    conn.execute("""UPDATE contrats_clients
                                    SET client=?, materiel=?, materiels_json=?, num_contrat=?, date_debut=?, duree_jours=?, jours_supp=?, site=?, sous_traitant=?, suivi=?, observation=?, billing_rules_json=?, mode_tarif=?, tarif_forfait=?, tarif_unitaire=?, duree_unites=?, montant_estime=?
                                    WHERE id=?""",
                                 (cli, mat_summary, mats_json, num, dt_v, dur_v, jsup_v, site_v, st_v, suivi_v, obs_v, br_json, mode_tarif_v, tarif_forfait_v, tarif_unit_v, duree_unites_v, montant_est_v, int(cid)))
                    row = conn.execute("SELECT code FROM contrats_clients WHERE id=?", (int(cid),)).fetchone()
                    code = row["code"] if row else f"CTR-{int(cid):03d}"
                    log_audit(conn, user, role, "MAJ CONTRAT", "CONTRATS", code, f"{cli} | {num} | {mode_tarif_v} | {montant_est_v:.2f} DA", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "id": int(cid), "code": code})
                else:
                    code = _next_contrat_code(conn)
                    cur = conn.execute("""INSERT INTO contrats_clients (code, client, materiel, materiels_json, num_contrat, date_debut, duree_jours, jours_supp, site, sous_traitant, suivi, observation, billing_rules_json, mode_tarif, tarif_forfait, tarif_unitaire, duree_unites, montant_estime)
                                          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                       (code, cli, mat_summary, mats_json, num, dt_v, dur_v, jsup_v, site_v, st_v, suivi_v, obs_v, br_json, mode_tarif_v, tarif_forfait_v, tarif_unit_v, duree_unites_v, montant_est_v))
                    push_undo(conn, user, f"Nouveau Contrat {code}", "contrats_clients", "DELETE_CONTRAT", {"id": cur.lastrowid})
                    log_audit(conn, user, role, "NOUVEAU CONTRAT", "CONTRATS", code, f"{cli} | {num} | {mode_tarif_v} | {montant_est_v:.2f} DA", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "id": cur.lastrowid, "code": code})

            elif path == "/api/contrats/delete":
                _ensure_v60_contrats_cols(conn)
                cid = data.get("id")
                if not cid:
                    return self._send_json({"ok": False, "error": "ID contrat manquant"}, 400)
                row = conn.execute("SELECT * FROM contrats_clients WHERE id=?", (int(cid),)).fetchone()
                if row:
                    push_undo(conn, user, f"Suppression Contrat {row['code']}", "contrats_clients", "RESTORE_CONTRAT", dict(row))
                conn.execute("DELETE FROM contrats_clients WHERE id=?", (int(cid),))
                if row:
                    log_audit(conn, user, role, "SUPPRESSION CONTRAT", "CONTRATS", row["code"], f"{row['client']} | {row['num_contrat']}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/clients/quick-add":
                nom = up(data.get("nom"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Nom client requis"}, 400)
                ex = conn.execute("SELECT id, nom FROM clients WHERE UPPER(TRIM(nom))=? LIMIT 1", (nom,)).fetchone()
                if not ex:
                    cnt = conn.execute("SELECT COUNT(*) FROM clients").fetchone()[0] + 1
                    conn.execute("INSERT INTO clients (code, nom, total_debit, total_credit, observation) VALUES (?,?,0,0,'AJOUT RAPIDE')", (f"CLI-{cnt:03d}", nom))
                    conn.commit()
                rows = [dict(r) for r in conn.execute("SELECT id, nom FROM clients ORDER BY nom ASC").fetchall()]
                return self._send_json({"ok": True, "nom": nom, "clients": rows})

            elif path == "/api/sous-traitants/quick-add":
                nom = up(data.get("nom"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Nom sous-traitant requis"}, 400)
                ex = conn.execute("SELECT id, nom FROM sous_traitants WHERE UPPER(TRIM(nom))=? LIMIT 1", (nom,)).fetchone()
                if not ex:
                    code_st = _next_st_code(conn)
                    conn.execute("INSERT INTO sous_traitants (code, nom, total_prestations, total_reglements, observation) VALUES (?,?,0,0,'AJOUT RAPIDE')", (code_st, nom))
                    conn.commit()
                rows = [dict(r) for r in conn.execute("SELECT id, nom FROM sous_traitants ORDER BY nom ASC").fetchall()]
                return self._send_json({"ok": True, "nom": nom, "sous_traitants": rows})

            elif path == "/api/pointage":
                tp = up(data.get("site_tp"))
                if not tp:
                    return self._send_json({"ok": False, "error": "Site/TP requis"}, 400)
                conn.execute("""INSERT INTO pointage_clients (num_bc, mois, site_tp, num_facture, etat_facture, date_reglement, immatriculation, proprietaire, nbr_jours, penalite, tarif_jour, gasoil)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                             (up(data.get("num_bc")), up(data.get("mois")), tp, up(data.get("num_facture")), up(data.get("etat_facture")) or "EN ATTENTE",
                              data.get("date_reglement") or "", up(data.get("immatriculation")), up(data.get("proprietaire")) or "EL HOUDA",
                              flt(data.get("nbr_jours")), flt(data.get("penalite")), flt(data.get("tarif_jour")), flt(data.get("gasoil"))))
                log_audit(conn, user, role, "POINTAGE CLIENT", "POINTAGE", tp, f"{up(data.get('immatriculation'))} ({flt(data.get('nbr_jours'))} J)", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh":
                nom, pre = up(data.get("nom")), up(data.get("prenom"))
                cnas = up(data.get("num_cnas"))
                if not nom or not pre:
                    return self._send_json({"ok": False, "error": "Nom et Prénom obligatoires"}, 400)
                eid = data.get("id")
                dup = conn.execute("SELECT matricule FROM personnel_rh WHERE UPPER(nom)=? AND UPPER(prenom)=? AND id!=?", (nom, pre, int(eid or 0))).fetchone()
                if dup:
                    return self._send_json({"ok": False, "error": f"Doublon interdit : {nom} {pre} existe déjà ({dup['matricule']})"}, 400)
                if cnas:
                    dup_c = conn.execute("SELECT matricule, nom FROM personnel_rh WHERE UPPER(num_cnas)=? AND id!=?", (cnas, int(eid or 0))).fetchone()
                    if dup_c:
                        return self._send_json({"ok": False, "error": f"N° CNAS déjà utilisé par {dup_c['nom']} ({dup_c['matricule']})"}, 400)
                if eid:
                    prev_emp = conn.execute("SELECT * FROM personnel_rh WHERE id=?", (int(eid),)).fetchone()
                    if prev_emp:
                        push_undo(conn, user, f"Modif Employé {prev_emp['nom']} {prev_emp['prenom']}", "personnel_rh", "UPDATE_ROW", {"id": int(eid), "data": dict(prev_emp)})
                    conn.execute("""UPDATE personnel_rh SET nom=?, prenom=?, date_naissance=?, lieu_naissance=?, num_cnas=?, cin_permis=?, situation_fam=?, nb_enfants=?, adresse=?, telephone=?, rib_ccp=?, date_entree=?, contrat=?, departement=?, poste=?, salaire_base=?, systeme_travail=?, engin_affecte=?, site_actuel=?, statut=?, compte_cnas=?, date_exp_permis=?, date_exp_visite_med=?, date_exp_habilit=?, r685_montant=?
                                    WHERE id=?""",
                                 (nom, pre, data.get("date_naissance") or "", up(data.get("lieu_naissance")), cnas, up(data.get("cin_permis")),
                                  up(data.get("situation_fam")) or "CÉLIBATAIRE", int(flt(data.get("nb_enfants"))), up(data.get("adresse")),
                                  up(data.get("telephone")), up(data.get("rib_ccp")), data.get("date_entree") or "", up(data.get("contrat")) or "CDI",
                                  up(data.get("departement")), up(data.get("poste")), flt(data.get("salaire_base") or 24000),
                                  up(data.get("systeme_travail")), up(data.get("engin_affecte")) or "AUCUN / FIXE",
                                  up(data.get("site_actuel")) or "BASE HMD", up(data.get("statut")) or "ACTIF", up(data.get("compte_cnas")) or "CNAS 67",
                                  str(data.get("date_exp_permis") or "").strip(), str(data.get("date_exp_visite_med") or "").strip(), str(data.get("date_exp_habilit") or "").strip(), flt(data.get("r685_montant") or 0), int(eid)))
                    log_audit(conn, user, role, "MODIF EMPLOYÉ", "PERSONNEL_RH", str(eid), f"{nom} {pre}", ip)
                else:
                    cnt = conn.execute("SELECT COUNT(*) FROM personnel_rh").fetchone()[0] + 1
                    mat = f"EMP-{cnt:03d}"
                    conn.execute("""INSERT INTO personnel_rh (matricule, nom, prenom, date_naissance, lieu_naissance, num_cnas, cin_permis, situation_fam, nb_enfants, adresse, telephone, rib_ccp, date_entree, contrat, departement, poste, salaire_base, systeme_travail, engin_affecte, site_actuel, derniere_affectation, statut, compte_cnas)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (mat, nom, pre, data.get("date_naissance") or "", up(data.get("lieu_naissance")), cnas, up(data.get("cin_permis")),
                                  up(data.get("situation_fam")) or "CÉLIBATAIRE", int(flt(data.get("nb_enfants"))), up(data.get("adresse")),
                                  up(data.get("telephone")), up(data.get("rib_ccp")), data.get("date_entree") or today_str(), up(data.get("contrat")) or "CDI",
                                  up(data.get("departement")), up(data.get("poste")), flt(data.get("salaire_base") or 24000),
                                  up(data.get("systeme_travail")), up(data.get("engin_affecte")) or "AUCUN / FIXE",
                                  up(data.get("site_actuel")) or "BASE HMD", up(data.get("site_actuel")) or "BASE HMD",
                                  up(data.get("statut")) or "ACTIF", up(data.get("compte_cnas")) or "CNAS 67"))
                    log_audit(conn, user, role, "NOUVEL EMPLOYÉ", "PERSONNEL_RH", mat, f"{nom} {pre}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/rh/transfert":
                eid = int(data["id"])
                emp = conn.execute("SELECT * FROM personnel_rh WHERE id=?", (eid,)).fetchone()
                if not emp:
                    return self._send_json({"ok": False, "error": "Employé introuvable"}, 404)
                old_s, new_s = emp["site_actuel"], up(data.get("site_actuel")) or emp["site_actuel"]
                new_p = up(data.get("poste")) or emp["poste"]
                new_e = up(data.get("engin_affecte")) or emp["engin_affecte"]
                new_sys = up(data.get("systeme_travail")) or emp["systeme_travail"]
                new_st = up(data.get("statut")) or emp["statut"]
                push_undo(conn, user, f"Transfert RH ({emp['nom']} {emp['prenom']} : {old_s} -> {new_s})", "personnel_rh", "UPDATE_ROW",
                          {"id": eid, "data": {"site_actuel": emp["site_actuel"], "derniere_affectation": emp["derniere_affectation"], "poste": emp["poste"], "engin_affecte": emp["engin_affecte"], "systeme_travail": emp["systeme_travail"], "statut": emp["statut"]}})
                conn.execute("""UPDATE personnel_rh SET derniere_affectation=CASE WHEN ?!=? THEN ? ELSE derniere_affectation END,
                                site_actuel=?, poste=?, engin_affecte=?, systeme_travail=?, statut=? WHERE id=?""",
                             (old_s, new_s, old_s, new_s, new_p, new_e, new_sys, new_st, eid))
                log_audit(conn, user, role, "TRANSFERT RH", "PERSONNEL_RH", emp["matricule"], f"{emp['nom']} {emp['prenom']} : {old_s} -> {new_s} | {new_p}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/paie":
                nom = up(data.get("nom"))
                if not nom:
                    return self._send_json({"ok": False, "error": "Nom obligatoire"}, 400)
                sm = flt(data.get("sal_mensuel"))
                jt = sm / 30.0
                pj, crj, aj = flt(data.get("jours_p")), flt(data.get("jours_cr")), flt(data.get("jours_a"))
                relq, fr, ret, av = flt(data.get("reliquat")), flt(data.get("frais_voyage")), flt(data.get("retenue")), flt(data.get("avance"))
                net = round(pj * jt + crj * jt + relq + fr - ret - av, 2)
                pid = data.get("id")
                if pid:
                    conn.execute("""UPDATE paie_mensuelle SET mois=?, categorie=?, nom=?, prenom=?, fonction=?, sal_mensuel=?, jours_p=?, jours_cr=?, jours_a=?, reliquat=?, frais_voyage=?, retenue=?, avance=?, net_a_payer=?, rib_ccp=?, compte_cnas=?
                                    WHERE id=?""",
                                 (up(data.get("mois")), up(data.get("categorie")), nom, up(data.get("prenom")), up(data.get("fonction")),
                                  sm, pj, crj, aj, relq, fr, ret, av, net, up(data.get("rib_ccp")), up(data.get("compte_cnas")) or "CNAS 45", int(pid)))
                else:
                    conn.execute("""INSERT INTO paie_mensuelle (mois, categorie, nom, prenom, fonction, sal_mensuel, jours_p, jours_cr, jours_a, reliquat, frais_voyage, retenue, avance, net_a_payer, rib_ccp, compte_cnas)
                                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                 (up(data.get("mois")) or "NOVEMBRE 2026", up(data.get("categorie")) or "GRUTIERS / CHANTIER", nom, up(data.get("prenom")),
                                  up(data.get("fonction")), sm, pj, crj, aj, relq, fr, ret, av, net, up(data.get("rib_ccp")), up(data.get("compte_cnas")) or "CNAS 45"))
                log_audit(conn, user, role, "SAISIE PAIE", "PAIE_MENSUELLE", nom, f"NET: {net:,.2f} DA", ip)
                # Déduction d'avance : idempotente, réversible et partagée avec PCPAIE (clé mois + avance)
                avance_info = None
                try:
                    conn.execute("SAVEPOINT av_sync")
                    avance_info = _sync_avance_deductions(conn, data.get("mois") or "NOVEMBRE 2026", data.get("matricule"), nom, data.get("prenom"), av)
                    conn.execute("RELEASE av_sync")
                except Exception as e_av:
                    try:
                        conn.execute("ROLLBACK TO av_sync")
                        conn.execute("RELEASE av_sync")
                    except Exception:
                        pass
                    avance_info = {"erreur": str(e_av)}
                    try:
                        log_audit(conn, user, role, "ERREUR DÉDUCTION AVANCE", "PAIE_MENSUELLE", nom, str(e_av)[:300], ip)
                    except Exception:
                        pass
                conn.commit()
                resp2 = {"ok": True, "net_a_payer": net, "avance_sync": avance_info}
                if avance_info and avance_info.get("erreur"):
                    resp2["avance_warning"] = "Paie enregistrée, mais la déduction de l'avance a échoué : " + avance_info["erreur"]
                return self._send_json(resp2)

            elif path == "/api/parametres/banque":
                val = str(data.get("valeur") or "").strip().upper()
                if not val:
                    return self._send_json({"ok": False, "error": "Numéro de compte bancaire obligatoire"}, 400)
                if not conn.execute("SELECT 1 FROM parametres WHERE type_param='COMPTE_BANCAIRE' AND UPPER(valeur)=?", (val,)).fetchone():
                    conn.execute("INSERT INTO parametres (type_param, valeur) VALUES ('COMPTE_BANCAIRE', ?)", (val,))
                    log_audit(conn, user, role, "AJOUT COMPTE BANCAIRE", "PARAMÈTRES", "CB", val, ip)
                    conn.commit()
                banks = [r["valeur"] for r in conn.execute("SELECT valeur FROM parametres WHERE type_param='COMPTE_BANCAIRE' ORDER BY id ASC")]
                return self._send_json({"ok": True, "valeur": val, "banques": banks})

            elif path == "/api/utilisateurs":
                if role != "DIRECTEUR":
                    return self._send_json({"ok": False, "error": "Accès réservé au Directeur"}, 403)
                _ensure_v72_users_schema(conn)
                uid = data.get("id")
                u = up(data.get("utilisateur"))
                p = str(data.get("mot_de_passe", "")).strip()
                metier = up(data.get("metier") or data.get("role") or "EMPLOYÉ")
                rl = "DIRECTEUR" if u == "DIRECTEUR" else (up(data.get("role")) or "PERSONNALISE")
                statut_u = up(data.get("statut")) or "ACTIF"
                perim = up(data.get("perimetre"))
                emp_id = int(flt(data.get("employe_id") or 0))
                mods = data.get("modules")
                if u == "DIRECTEUR":
                    mods = list(ALL_MODULE_IDS_V72)
                elif isinstance(mods, list):
                    mods = [str(m).strip() for m in mods if str(m).strip() in ALL_MODULE_IDS_V72]
                    if "dashboard" not in mods:
                        mods.insert(0, "dashboard")
                else:
                    mods = ["dashboard"]
                mods_json = json.dumps(mods, ensure_ascii=False)

                if not u:
                    return self._send_json({"ok": False, "error": "Nom d'utilisateur obligatoire"}, 400)
                if uid:
                    if p:
                        conn.execute("""UPDATE utilisateurs SET utilisateur=?, mot_de_passe=?, role=?, statut=?, perimetre=?, metier=?, modules_json=?, employe_id=? WHERE id=?""",
                                     (u, p, rl, statut_u, perim, metier, mods_json, emp_id, int(uid)))
                    else:
                        conn.execute("""UPDATE utilisateurs SET utilisateur=?, role=?, statut=?, perimetre=?, metier=?, modules_json=?, employe_id=? WHERE id=?""",
                                     (u, rl, statut_u, perim, metier, mods_json, emp_id, int(uid)))
                else:
                    if not p:
                        return self._send_json({"ok": False, "error": "Mot de passe obligatoire pour un nouvel utilisateur"}, 400)
                    ex = conn.execute("SELECT id FROM utilisateurs WHERE UPPER(TRIM(utilisateur))=? LIMIT 1", (u,)).fetchone()
                    if ex:
                        conn.execute("""UPDATE utilisateurs SET mot_de_passe=?, role=?, statut=?, perimetre=?, metier=?, modules_json=?, employe_id=? WHERE id=?""",
                                     (p, rl, statut_u, perim, metier, mods_json, emp_id, ex["id"]))
                    else:
                        conn.execute("""INSERT INTO utilisateurs (utilisateur, mot_de_passe, role, statut, perimetre, metier, modules_json, employe_id, created_at)
                                        VALUES (?,?,?,?,?,?,?,?,?)""",
                                     (u, p, rl, statut_u, perim, metier, mods_json, emp_id, today_str()))
                log_audit(conn, user, role, "GESTION UTILISATEUR", "UTILISATEURS", u, f"{metier} ({len(mods)} pages)", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/utilisateurs/delete":
                if role != "DIRECTEUR":
                    return self._send_json({"ok": False, "error": "Accès réservé au Directeur"}, 403)
                uid = int(data.get("id"))
                row = conn.execute("SELECT utilisateur FROM utilisateurs WHERE id=?", (uid,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Utilisateur introuvable"}, 404)
                if up(row["utilisateur"]) == "DIRECTEUR":
                    return self._send_json({"ok": False, "error": "Impossible de supprimer le compte DIRECTEUR"}, 400)
                conn.execute("DELETE FROM sessions WHERE UPPER(TRIM(utilisateur))=?", (up(row["utilisateur"]),))
                conn.execute("DELETE FROM utilisateurs WHERE id=?", (uid,))
                log_audit(conn, user, role, "SUPPRESSION UTILISATEUR", "UTILISATEURS", row["utilisateur"], "COMPTE SUPPRIMÉ", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/utilisateurs/change-password":
                _ensure_v72_users_schema(conn)
                target_u = up(data.get("target_utilisateur") or user)
                old_p = str(data.get("ancien_mdp") or "").strip()
                new_p = str(data.get("nouveau_mdp") or "").strip()
                if len(new_p) < 4:
                    return self._send_json({"ok": False, "error": "Le nouveau mot de passe doit contenir au moins 4 caractères"}, 400)
                row = conn.execute("SELECT id, utilisateur, mot_de_passe FROM utilisateurs WHERE UPPER(TRIM(utilisateur))=? LIMIT 1", (target_u,)).fetchone()
                if not row:
                    return self._send_json({"ok": False, "error": "Compte introuvable"}, 404)
                # Non-director users can ONLY change their own password and must provide current password
                if role != "DIRECTEUR":
                    if target_u != up(user):
                        return self._send_json({"ok": False, "error": "Vous ne pouvez modifier que votre propre mot de passe"}, 403)
                    if str(row["mot_de_passe"] or "") != old_p:
                        return self._send_json({"ok": False, "error": "Ancien mot de passe incorrect"}, 400)
                conn.execute("UPDATE utilisateurs SET mot_de_passe=? WHERE id=?", (new_p, row["id"]))
                log_audit(conn, user, role, "CHANGEMENT MOT DE PASSE", "UTILISATEURS", row["utilisateur"], f"MODIFIÉ PAR {user}", ip)
                conn.commit()
                return self._send_json({"ok": True, "utilisateur": row["utilisateur"]})

            elif path == "/api/backups/create":
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Réservé à la Direction"}, 403)
                fname, sz = create_sqlite_backup("manuel")
                log_audit(conn, user, role, "SAUVEGARDE MANUELLE", "SAUVEGARDES", fname, f"TAILLE: {sz} Ko", ip)
                conn.commit()
                return self._send_json({"ok": True, "filename": fname, "taille_ko": sz})

            elif path == "/api/backups/restore":
                if role not in ("DIRECTEUR", "DIRECTION_GENERALE"):
                    return self._send_json({"ok": False, "error": "Réservé à la Direction"}, 403)
                fn = str(data.get("filename") or "").strip()
                fpath = safe_join(BACKUPS_DIR, fn)
                if not fpath or not os.path.isfile(fpath) or not fpath.endswith(".db"):
                    return self._send_json({"ok": False, "error": "Fichier de sauvegarde introuvable"}, 404)
                # Safety backup before restoring
                safe_fn, _ = create_sqlite_backup("avant_restauration")
                conn.close()
                src = sqlite3.connect(fpath, timeout=30)
                dst = sqlite3.connect(DB_PATH, timeout=30)
                try:
                    src.backup(dst)
                finally:
                    src.close()
                    dst.close()
                conn = get_db()
                log_audit(conn, user, role, "RESTAURATION BDD", "SAUVEGARDES", fn, f"PRÉ-SÉCURITÉ: {safe_fn}", ip)
                conn.commit()
                return self._send_json({"ok": True, "restored": fn, "safety_backup": safe_fn})

            elif path == "/api/presets":
                scope = str(data.get("scope") or "").strip()
                nom = str(data.get("nom") or "").strip()
                cfg_obj = data.get("config") if isinstance(data.get("config"), dict) else {}
                is_def = 1 if data.get("is_default") else 0
                pid = data.get("id")
                if not scope or not nom:
                    return self._send_json({"ok": False, "error": "Scope et nom du modèle obligatoires"}, 400)
                if is_def:
                    conn.execute("UPDATE user_presets SET is_default=0 WHERE UPPER(utilisateur)=? AND scope=?", (up(user), scope))
                if pid:
                    conn.execute("UPDATE user_presets SET nom=?, is_default=?, config_json=?, updated_at=? WHERE id=? AND UPPER(utilisateur)=?",
                                 (nom, is_def, json.dumps(cfg_obj, ensure_ascii=False), now_str(), int(pid), up(user)))
                    out_id = int(pid)
                else:
                    ex = conn.execute("SELECT id FROM user_presets WHERE UPPER(utilisateur)=? AND scope=? AND UPPER(nom)=?", (up(user), scope, up(nom))).fetchone()
                    if ex:
                        conn.execute("UPDATE user_presets SET is_default=?, config_json=?, updated_at=? WHERE id=?",
                                     (is_def, json.dumps(cfg_obj, ensure_ascii=False), now_str(), ex["id"]))
                        out_id = ex["id"]
                    else:
                        cur = conn.execute("INSERT INTO user_presets (utilisateur, scope, nom, is_default, config_json, updated_at) VALUES (?,?,?,?,?,?)",
                                           (up(user), scope, nom, is_def, json.dumps(cfg_obj, ensure_ascii=False), now_str()))
                        out_id = cur.lastrowid
                conn.commit()
                return self._send_json({"ok": True, "id": out_id, "nom": nom})

            elif path == "/api/presets/delete":
                pid = int(data.get("id") or 0)
                conn.execute("DELETE FROM user_presets WHERE id=? AND UPPER(utilisateur)=?", (pid, up(user)))
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/clients/facture_profile":
                cli = up(data.get("client"))
                prof = data.get("profile") if isinstance(data.get("profile"), dict) else {}
                if not cli:
                    return self._send_json({"ok": False, "error": "Client obligatoire"}, 400)
                conn.execute("UPDATE clients SET facture_config_json=? WHERE UPPER(TRIM(nom))=?", (json.dumps(prof, ensure_ascii=False), cli))
                if prof.get("bank_cb"):
                    conn.execute("UPDATE clients SET bank_cb_defaut=? WHERE UPPER(TRIM(nom))=?", (str(prof["bank_cb"]).strip(), cli))
                log_audit(conn, user, role, "PROFIL FACTURATION CLIENT", "CLIENTS", cli, f"HS:{prof.get('hs_mode','-')} | PEN:{prof.get('pen_mode','-')}", ip)
                conn.commit()
                return self._send_json({"ok": True})

            elif path == "/api/governance/settings":
                try:
                    prev_cfg = _get_governance_settings(conn)
                    new_cfg = data.get("settings") or {}
                    merged = _default_governance_settings()
                    for k in ("company", "logo", "stamp"):
                        if isinstance(prev_cfg.get(k), dict):
                            merged[k].update(prev_cfg[k])
                        if isinstance(new_cfg.get(k), dict):
                            merged[k].update(new_cfg[k])
                    if isinstance(prev_cfg.get("docs"), dict):
                        for dk, dv in prev_cfg["docs"].items():
                            merged["docs"][dk] = dict(dv)
                    if isinstance(new_cfg.get("docs"), dict):
                        for dk, dv in new_cfg["docs"].items():
                            if dk in merged["docs"]:
                                merged["docs"][dk].update(dv)
                            else:
                                merged["docs"][dk] = dict(dv)
                    conn.execute("""INSERT INTO app_governance_settings (cfg_key, value_json, updated_at, updated_by)
                                    VALUES ('MAIN', ?, ?, ?)
                                    ON CONFLICT(cfg_key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at, updated_by=excluded.updated_by""",
                                 (json.dumps(merged, ensure_ascii=False), now_str(), up(user) or "DIRECTEUR"))
                    push_undo(conn, user, "Modification Paramètres & Documents A4", "app_governance_settings", "UPDATE_GOV_SETTINGS", prev_cfg)
                    log_audit(conn, user, role, "MODIF PARAMÈTRES", "PARAMÈTRES", "MAIN", "MISE À JOUR CONFIGURATION SOCIÉTÉ / DOCUMENTS / VISAS", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "settings": merged})
                except Exception as _eg:
                    return self._send_json({"ok": False, "error": str(_eg)}, 500)

            elif path == "/api/governance/logo":
                try:
                    b64 = str(data.get("data_url") or "")
                    if not b64.startswith("data:image/"):
                        return self._send_json({"ok": False, "error": "Image invalide"}, 400)
                    _, enc = b64.split(",", 1)
                    raw_bytes = base64.b64decode(enc)
                    logo_file = os.path.join(STATIC_DIR, "logo.png")
                    if os.path.exists(logo_file):
                        shutil.copy2(logo_file, os.path.join(STATIC_DIR, "logo_backup.png"))
                    with open(logo_file, "wb") as lf:
                        lf.write(raw_bytes)
                    log_audit(conn, user, role, "CHANGEMENT LOGO", "PARAMÈTRES", "LOGO", "MISE À JOUR LOGO OFFICIEL", ip)
                    conn.commit()
                    return self._send_json({"ok": True, "url": f"/static/logo.png?v={int(time.time())}"})
                except Exception as _el:
                    return self._send_json({"ok": False, "error": str(_el)}, 500)

            elif path == "/api/chat/send":
                auth_info = self._require_auth(conn)
                if not auth_info:
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)
                cur_user, cur_role, _, _ = auth_info
                _ensure_v189_chat_schema(conn)

                msg_txt = _sanitize_chat_text(data.get("message"), 1500)
                if not msg_txt:
                    return self._send_json({"ok": False, "error": "Le message ne peut pas être vide"}, 400)

                recipient_v = up(data.get("recipient")) or "TOUS"
                channel_v = "GENERAL" if recipient_v == "TOUS" else "DIRECT"
                ref_type_v = _sanitize_chat_text(data.get("ref_type"), 40).upper()
                ref_code_v = _sanitize_chat_text(data.get("ref_code"), 80).upper()
                read_init = json.dumps([up(cur_user)], ensure_ascii=False)
                ts_now = now_str()

                cur = conn.execute(
                    """INSERT INTO chat_messages (sender, sender_role, recipient, channel, message, ref_type, ref_code, created_at, read_by_json)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (cur_user, cur_role or "", recipient_v, channel_v, msg_txt, ref_type_v, ref_code_v, ts_now, read_init)
                )
                conn.commit()
                return self._send_json({
                    "ok": True,
                    "id": cur.lastrowid,
                    "created_at": ts_now
                })

            elif path == "/api/chat/read":
                auth_info = self._require_auth(conn)
                if not auth_info:
                    return self._send_json({"ok": False, "error": "Authentification requise"}, 401)
                cur_user, _, _, _ = auth_info
                cur_u_up = up(cur_user)
                _ensure_v189_chat_schema(conn)

                peer = up(data.get("peer")) or "TOUS"
                rows = conn.execute("SELECT id, sender, recipient, read_by_json FROM chat_messages ORDER BY id DESC LIMIT 150").fetchall()
                updated = 0
                for r in rows:
                    rd = dict(r)
                    s_up = up(rd.get("sender"))
                    rec_up = up(rd.get("recipient")) or "TOUS"
                    if s_up == cur_u_up:
                        continue
                    if peer == "TOUS":
                        if rec_up != "TOUS":
                            continue
                    else:
                        if not (s_up == peer and rec_up == cur_u_up):
                            continue
                    try:
                        rlist = json.loads(rd.get("read_by_json") or "[]")
                    except Exception:
                        rlist = []
                    if cur_u_up not in [up(x) for x in rlist]:
                        rlist.append(cur_u_up)
                        conn.execute("UPDATE chat_messages SET read_by_json=? WHERE id=?", (json.dumps(rlist, ensure_ascii=False), rd["id"]))
                        updated += 1
                conn.commit()
                return self._send_json({"ok": True, "updated": updated})

            elif path == "/api/undo/batch":
                try:
                    raw_ids = data.get("ids") or []
                    cnt_req = int(data.get("count") or 0)
                    active_rows = conn.execute("SELECT * FROM undo_history WHERE undone=0 ORDER BY id DESC LIMIT 25").fetchall()
                    if not active_rows:
                        return self._send_json({"ok": False, "error": "Aucune action récente à annuler."}, 400)
                    if raw_ids:
                        target_id = int(raw_ids[-1])
                        idx_match = next((i for i, r in enumerate(active_rows) if int(r["id"]) == target_id), -1)
                        if idx_match == -1:
                            return self._send_json({"ok": False, "error": "Action introuvable ou déjà annulée."}, 400)
                        to_revert = active_rows[:idx_match + 1]
                    elif cnt_req > 0:
                        to_revert = active_rows[:min(cnt_req, len(active_rows))]
                    else:
                        to_revert = active_rows[:1]

                    reverted_labels = []
                    for row in to_revert:
                        payload = json.loads(row["payload_json"])
                        utype = row["undo_type"]
                        tbl = row["table_name"]
                        if utype == "UPDATE_ROW" and tbl in ("personnel_rh", "clients", "sous_traitants", "stock_pieces", "flotte"):
                            d_map = payload["data"]
                            safe_keys = [k for k in d_map.keys() if re.match(r"^[a-z_]+$", str(k))]
                            cols = ", ".join(f"{k}=?" for k in safe_keys)
                            vals = [d_map[k] for k in safe_keys] + [int(payload["id"])]
                            conn.execute(f"UPDATE {tbl} SET {cols} WHERE id=?", vals)
                        elif utype == "RESTORE_BR_VAL":
                            conn.execute("UPDATE br_reception SET statut_validation=?, num_bl=?, ref_paiement=? WHERE UPPER(num_br)=?",
                                         (payload["statut_validation"], payload["num_bl"], payload["ref_paiement"], payload["num_br"]))
                        elif utype == "UPDATE_GOV_SETTINGS":
                            conn.execute("""INSERT INTO app_governance_settings (cfg_key, value_json, updated_at, updated_by)
                                            VALUES ('MAIN', ?, ?, ?)
                                            ON CONFLICT(cfg_key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at, updated_by=excluded.updated_by""",
                                         (json.dumps(payload, ensure_ascii=False), now_str(), up(user) or "DIRECTEUR"))
                        elif utype == "INSERT_BS_ROWS" and isinstance(payload, list):
                            for r_item in payload:
                                safe_keys = [k for k in r_item.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                                cols = ", ".join(safe_keys)
                                qmarks = ", ".join("?" for _ in safe_keys)
                                conn.execute(f"INSERT INTO sorties_atelier ({cols}) VALUES ({qmarks})", [r_item[k] for k in safe_keys])
                        elif utype == "DELETE_CONTRAT" and isinstance(payload, dict):
                            conn.execute("DELETE FROM contrats_clients WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "UPDATE_CONTRAT" and isinstance(payload, dict):
                            _ensure_v60_contrats_cols(conn)
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            cols = ", ".join(f"{k}=?" for k in safe_keys)
                            conn.execute(f"UPDATE contrats_clients SET {cols} WHERE id=?", [payload[k] for k in safe_keys] + [int(payload.get("id") or 0)])
                        elif utype == "RESTORE_RH_EMP" and isinstance(payload, dict):
                            _ensure_v190_rh_cols(conn)
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO personnel_rh ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "RESTORE_CONTRAT" and isinstance(payload, dict):
                            _ensure_v60_contrats_cols(conn)
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO contrats_clients ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "DELETE_AVANCE_EMP" and isinstance(payload, dict):
                            conn.execute("DELETE FROM avances_employes WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "INSERT_AVANCE_EMP" and isinstance(payload, dict):
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO avances_employes ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "DELETE_MAG_OP" and isinstance(payload, dict):
                            conn.execute("DELETE FROM caisse_magasinier_ops WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "UPDATE_CAISSE_ADMIN" and isinstance(payload, dict):
                            conn.execute("UPDATE caisse_admin SET date_op=?, designation=?, depense=?, recette=?, observation=? WHERE id=?",
                                         (payload.get("date_op"), payload.get("designation"), payload.get("depense"), payload.get("recette"), payload.get("observation"), int(payload.get("id") or 0)))
                        elif utype == "DELETE_CAISSE_ADMIN" and isinstance(payload, dict):
                            conn.execute("DELETE FROM caisse_admin WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "UPDATE_AVANCE_EMP" and isinstance(payload, dict):
                            conn.execute("UPDATE avances_employes SET emp_id=?, matricule=?, nom_complet=?, type_avantage=?, date_op=?, montant_total=?, montant_deduit=?, statut=?, observation=? WHERE id=?",
                                         (payload.get("emp_id"), payload.get("matricule"), payload.get("nom_complet"), payload.get("type_avantage"), payload.get("date_op"), payload.get("montant_total"), payload.get("montant_deduit"), payload.get("statut"), payload.get("observation"), int(payload.get("id") or 0)))
                        elif utype == "UPDATE_MAG_OP" and isinstance(payload, dict):
                            conn.execute("UPDATE caisse_magasinier_ops SET type_op=?, date_op=?, periode_label=?, designation=?, montant=?, ref_justif=?, beneficiaire_engin=?, observation=?, statut=? WHERE id=?",
                                         (payload.get("type_op"), payload.get("date_op"), payload.get("periode_label"), payload.get("designation"), payload.get("montant"), payload.get("ref_justif"), payload.get("beneficiaire_engin"), payload.get("observation"), payload.get("statut"), int(payload.get("id") or 0)))
                        elif utype == "DELETE_RESTO_OP" and isinstance(payload, dict):
                            conn.execute("DELETE FROM compte_restaurant_ops WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "UPDATE_RESTO_OP" and isinstance(payload, dict):
                            conn.execute("UPDATE compte_restaurant_ops SET date_op=?, mois_label=?, employe_matricule=?, employe_nom=?, site_affectation=?, designation=?, nb_repas=?, montant=?, ref_justif=?, observation=? WHERE id=?",
                                         (payload.get("date_op"), payload.get("mois_label"), payload.get("employe_matricule"), payload.get("employe_nom"), payload.get("site_affectation"), payload.get("designation"), payload.get("nb_repas"), payload.get("montant"), payload.get("ref_justif"), payload.get("observation"), int(payload.get("id") or 0)))
                        elif utype == "RESTORE_RESTO_OP" and isinstance(payload, dict):
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO compte_restaurant_ops ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "DELETE_BV_OP" and isinstance(payload, dict):
                            conn.execute("DELETE FROM caisse_base_vie_ops WHERE id=?", (int(payload.get("id") or 0),))
                        elif utype == "UPDATE_BV_OP" and isinstance(payload, dict):
                            conn.execute("UPDATE caisse_base_vie_ops SET date_op=?, type_op=?, categorie_materiau=?, designation=?, tiers_nom=?, recette=?, depense=?, ref_doc=?, observation=? WHERE id=?",
                                         (payload.get("date_op"), payload.get("type_op"), payload.get("categorie_materiau"), payload.get("designation"), payload.get("tiers_nom"), payload.get("recette"), payload.get("depense"), payload.get("ref_doc"), payload.get("observation"), int(payload.get("id") or 0)))
                        elif utype == "RESTORE_BV_OP" and isinstance(payload, dict):
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO caisse_base_vie_ops ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "REOPEN_MAG_CYCLE" and isinstance(payload, dict):
                            for oid_m in (payload.get("ids") or []):
                                conn.execute("UPDATE caisse_magasinier_ops SET statut='OUVERT', clture_date='' WHERE id=?", (int(oid_m),))
                        elif utype == "INSERT_MAG_OP" and isinstance(payload, dict):
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            conn.execute(f"INSERT INTO caisse_magasinier_ops ({', '.join(safe_keys)}) VALUES ({', '.join('?' for _ in safe_keys)})", [payload[k] for k in safe_keys])
                        elif utype == "INSERT_OM_ROW" and isinstance(payload, dict):
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                            cols = ", ".join(safe_keys)
                            qmarks = ", ".join("?" for _ in safe_keys)
                            conn.execute(f"INSERT INTO ordres_mission ({cols}) VALUES ({qmarks})", [payload[k] for k in safe_keys])
                        elif utype == "INSERT_BR_ROWS" and isinstance(payload, list):
                            for r_item in payload:
                                safe_keys = [k for k in r_item.keys() if re.match(r"^[a-z0-9_]+$", str(k)) and k != "id"]
                                cols = ", ".join(safe_keys)
                                qmarks = ", ".join("?" for _ in safe_keys)
                                conn.execute(f"INSERT INTO br_reception ({cols}) VALUES ({qmarks})", [r_item[k] for k in safe_keys])
                        elif utype == "INSERT_FLOTTE":
                            safe_keys = [k for k in payload.keys() if re.match(r"^[a-z_]+$", str(k))]
                            cols = ", ".join(safe_keys)
                            qmarks = ", ".join("?" for _ in safe_keys)
                            conn.execute(f"INSERT OR REPLACE INTO flotte ({cols}) VALUES ({qmarks})", [payload[k] for k in safe_keys])
                        conn.execute("UPDATE undo_history SET undone=1 WHERE id=?", (row["id"],))
                        log_audit(conn, user, role, "ANNULATION (UNDO)", tbl.upper(), str(row["id"]), row["action_label"], ip)
                        reverted_labels.append(row["action_label"])

                    conn.commit()
                    return self._send_json({"ok": True, "reverted_count": len(reverted_labels), "reverted": " | ".join(reverted_labels), "labels": reverted_labels})
                except Exception as _e_ub:
                    return self._send_json({"ok": False, "error": str(_e_ub)}, 500)
            else:
                self.send_error(404)
        finally:
            conn.close()


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == "__main__":
    import traceback
    try:
        start_daily_backup_daemon()
        lan_ip = get_lan_ip()
        httpd = None
        active_port = PORT
        for p_try in range(PORT, PORT + 11):
            try:
                httpd = ThreadingHTTPServer(("0.0.0.0", p_try), ERPHandler)
                active_port = p_try
                ACTIVE_PORT = p_try
                break
            except OSError:
                continue
        if httpd is None:
            raise RuntimeError(f"Impossible de trouver un port libre entre {PORT} et {PORT+10}.")
        print("=" * 70)
        print("  SARL EL HOUDA TRANS - SERVEUR ERP RESEAU (APPLICATION FENETRE UNIQUE)")
        print("=" * 70)
        print(f"  Acces Local (ce PC)   : http://localhost:{active_port}")
        print(f"  Acces Reseau (LAN)    : http://{lan_ip}:{active_port}")
        print("  Gardez cette fenetre ouverte pendant l'utilisation.")
        print("=" * 70)
        if "--no-browser" not in sys.argv:
            threading.Timer(1.0, lambda: webbrowser.open(f"http://localhost:{active_port}")).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nArret du serveur EL HOUDA TRANS ERP.")
            httpd.server_close()
    except Exception:
        print("\n[ERREUR DEMARRAGE SERVEUR]")
        traceback.print_exc()
        sys.exit(1)


def get_hybrid_network_info():
    lan = get_lan_ip()
    return {
        "lan_ip": lan,
        "port": ACTIVE_PORT,
        "url": f"http://{lan}:{ACTIVE_PORT}",
        "local_url": f"http://localhost:{ACTIVE_PORT}",
        "mode": "LAN + Remote (VPN / Port Forwarding)"
    }
