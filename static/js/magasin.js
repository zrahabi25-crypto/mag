/* ============================================================================
   SARL EL HOUDA TRANS — ERP
   Module: static/js/magasin.js (Magasin & Inventaire : Stock, Archive 2026, Inventaire Annuel, Flotte)
   ============================================================================ */


// 2. STOCK & PIÈCES
// ============================================================================
let _stockList = [];
async function viewStock() {
  _stockList = await api('/api/stock');
  CACHE.stock = _stockList;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Stock &amp; Pièces de Rechange (${_stockList.length} articles)</h1><div class="sub">Stock calculé en temps réel : Initial + Entrées (BR) - Sorties (BS) + Retours</div></div>
      <div class="actions">
        <button class="btn btn-gold" onclick="navTo('inventaire')">📋 Inventaire Nouvel An</button>
        <a class="btn btn-success" href="/api/export/stock" download style="text-decoration:none">⬇️ Exporter Excel/CSV</a>
      </div>
    </div>
    <div class="card">
      <h3>Ajouter / Modifier un Article <button class="btn btn-ghost btn-sm" onclick="clearStkForm()">Nouveau</button></h3>
      <input type="hidden" id="stkId">
      <div class="form-grid">
        <div><label>DÉSIGNATION *</label><input type="text" id="stkDes"></div>
        <div><label>CATÉGORIE</label><input type="text" id="stkCat" list="dlCategories"></div>
        <div><label>ENGIN</label><input type="text" id="stkEng"></div>
        <div><label>ZONE STOCKAGE</label><input type="text" id="stkZone" list="dlZones" value="MAGASIN"></div>
        <div><label>STOCK INITIAL</label><input type="number" step="any" id="stkInit" value="0"></div>
        <div><label>STOCK MIN</label><input type="number" step="any" id="stkMin" value="1"></div>
        <div><label>P.U (DA)</label><input type="number" step="any" id="stkPU" value="0"></div>
        <div><label>REMARQUE</label><input type="text" id="stkRem"></div>
      </div>
      <button class="btn btn-primary" onclick="saveStk()">💾 Enregistrer Article</button>
    </div>
    <div class="card">
      <div class="search-bar">
        <input type="text" id="stkQ" placeholder="Recherche intelligente (ex: HUILLE, FILTRE XCMG, MAGASIN)..." oninput="renderStkTable()">
        <select id="stkZoneF" style="width:180px" onchange="renderStkTable()">
          <option value="">Toutes les zones</option>
          ${(BOOT.params.ZONE || []).map(z => `<option value="${z}">${z}</option>`).join('')}
        </select>
        <select id="stkAlF" style="width:160px" onchange="renderStkTable()">
          <option value="">Tous les statuts</option>
          <option value="RUPTURE">Rupture (<= 0)</option>
          <option value="BAS">Stock Bas</option>
          <option value="OK">Stock OK</option>
        </select>
      </div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Désignation</th><th>Catégorie / Engin</th><th>Zone</th><th class="num">Init</th><th class="num">Entr.</th><th class="num">Sort.</th><th class="ctr">Dern. Entrée</th><th class="ctr">Dern. Sortie</th><th class="num">Stock Final</th><th class="num">P.U (DA)</th><th class="num">Valeur (DA)</th><th>État</th><th>Action</th>
      </tr></thead><tbody id="stkBody"></tbody></table></div>
    </div>`;
  renderStkTable();
}

function renderStkTable() {
  const q = document.getElementById('stkQ').value;
  const zf = document.getElementById('stkZoneF').value;
  const af = document.getElementById('stkAlF').value;
  const rows = _stockList.filter(x =>
    (!zf || x.zone === zf) && (!af || x.alerte === af) &&
    smartMatch(`${x.code} ${x.designation} ${x.categorie} ${x.engin} ${x.zone}`, q)
  );
  document.getElementById('stkBody').innerHTML = rows.map(x => {
    const cls = x.alerte === 'OK' ? 'bdg-ok' : (x.alerte === 'BAS' ? 'bdg-warn' : 'bdg-err');
    return `<tr>
      <td><b>${x.code}</b></td><td>${x.designation}</td><td><span class='bdg bdg-info'>${x.categorie||'-'}</span> ${x.engin?`<div style='font-size:10.5px;color:var(--muted)'>${x.engin}</div>`:''}</td><td>${x.zone}</td>
      <td class="num">${x.stock_initial}</td><td class="num">${x.entrees}</td><td class="num">${x.sorties}</td>
      <td class="ctr">${x.derniere_entree_qte > 0 ? `<span class="bdg bdg-ok">+${x.derniere_entree_qte}</span><div style="font-size:10px;color:var(--muted)">${x.derniere_entree_date||''}</div>` : '-'}</td>
      <td class="ctr">${x.derniere_sortie_qte > 0 ? `<span class="bdg bdg-warn">-${x.derniere_sortie_qte}</span><div style="font-size:10px;color:var(--muted)">${x.derniere_sortie_date||''}</div>` : '-'}</td>
      <td class="num"><b>${x.stock_final}</b></td><td class="num">${fmt(x.pu_da)}</td><td class="num">${fmt(x.valeur_totale)}</td>
      <td><span class="bdg ${cls}">${x.alerte}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="editStk(${x.id})">Éditer</button></td>
    </tr>`;
  }).join('');
}

function editStk(id) {
  const x = _stockList.find(i => i.id === id);
  if (!x) return;
  document.getElementById('stkId').value = x.id;
  document.getElementById('stkDes').value = x.designation;
  document.getElementById('stkCat').value = x.categorie;
  document.getElementById('stkEng').value = x.engin;
  document.getElementById('stkZone').value = x.zone;
  document.getElementById('stkInit').value = x.stock_initial;
  document.getElementById('stkMin').value = x.stock_min;
  document.getElementById('stkPU').value = x.pu_da;
  document.getElementById('stkRem').value = x.remarque;
  document.getElementById('mainView').scrollTop = 0;
}
function clearStkForm() { ['stkId','stkDes','stkCat','stkEng','stkRem'].forEach(i => document.getElementById(i).value = ''); document.getElementById('stkInit').value=0; document.getElementById('stkMin').value=1; document.getElementById('stkPU').value=0; }
async function saveStk() {
  try {
    await api('/api/stock', 'POST', {
      id: document.getElementById('stkId').value || null,
      designation: document.getElementById('stkDes').value,
      categorie: document.getElementById('stkCat').value,
      engin: document.getElementById('stkEng').value,
      zone: document.getElementById('stkZone').value,
      stock_initial: document.getElementById('stkInit').value,
      stock_min: document.getElementById('stkMin').value,
      pu_da: document.getElementById('stkPU').value,
      remarque: document.getElementById('stkRem').value
    });
    toast('Article enregistré avec succès');
    await viewStock();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 3. INVENTAIRE ANNUEL / DÉBUT D'ANNÉE (NEW YEAR ROLLOVER!)
// ============================================================================
let _invActive = null, _invLines = [];
async function viewInventaire() {
  const list = await api('/api/inventaires');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Inventaire Annuel &amp; Report Nouvel An</h1><div class="sub">Comparez le Stock Théorique au Stock Physique Réel, générez le PV A4 et reportez au 01/01</div></div>
    </div>
    <div class="card">
      <h3>Démarrer une Nouvelle Session d'Inventaire</h3>
      <div class="form-grid">
        <div><label>LIBELLÉ DE L'INVENTAIRE *</label><input type="text" id="invLib" value="INVENTAIRE DÉBUT D'ANNÉE 2027"></div>
        <div><label>ZONE À INVENTORIER</label>
          <select id="invZone"><option value="TOUTES">TOUTES LES ZONES (COMPLET)</option>${(BOOT.params.ZONE || []).map(z => `<option value="${z}">${z}</option>`).join('')}</select>
        </div>
      </div>
      <button class="btn btn-primary" onclick="createInv()">➕ Démarrer l'Inventaire (Snapshot Stock Actuel)</button>
    </div>
    <div class="card">
      <h3>Sessions d'Inventaire Enregistrées</h3>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Libellé</th><th>Date</th><th>Zone</th><th>Articles</th><th class="num">Valeur Écart (DA)</th><th>Statut</th><th>Actions</th>
      </tr></thead><tbody>
        ${list.length ? list.map(i => `<tr>
          <td><b>${i.code_inv}</b></td><td>${i.libelle}</td><td>${i.date_creation}</td><td>${i.zone_filtre}</td>
          <td class="ctr">${i.total_articles}</td><td class="num"><b>${fmt(i.total_ecart_val)}</b></td>
          <td><span class="bdg ${i.statut==='EN COURS'?'bdg-warn':'bdg-ok'}">${i.statut}</span></td>
          <td>
            <button class="btn btn-primary btn-sm" onclick="openInv(${i.id})">Ouvrir / Compter</button>
            <button class="btn btn-gold btn-sm" onclick="printDoc('INV', ${i.id})">🖨️ PV A4</button>
            <a class="btn btn-ghost btn-sm" href="/api/export/inventaire_${i.id}" style="text-decoration:none">CSV</a>
          </td>
        </tr>`).join('') : '<tr><td colspan="8" class="ctr">Aucun inventaire encore démarré. Cliquez sur "Démarrer l\'Inventaire" ci-dessus.</td></tr>'}
      </tbody></table></div>
    </div>
    <div id="invDetailBox"></div>`;
}

async function createInv() {
  try {
    const res = await api('/api/inventaires', 'POST', { libelle: document.getElementById('invLib').value, zone: document.getElementById('invZone').value });
    toast(`Inventaire ${res.code_inv} créé !`);
    await viewInventaire();
    await openInv(res.id);
  } catch (e) { toast(e.message, true); }
}

async function openInv(id) {
  const res = await api(`/api/inventaires/${id}`);
  _invActive = res.inventaire;
  _invLines = res.lignes;
  const isClosed = _invActive.statut !== 'EN COURS';
  document.getElementById('invDetailBox').innerHTML = `
    <div class="card">
      <h3>Comptage : ${_invActive.code_inv} — ${_invActive.libelle}
        <div class="actions">
          <button class="btn btn-gold btn-sm" onclick="printDoc('INV', ${_invActive.id})">🖨️ Imprimer PV A4</button>
          ${!isClosed ? (SESSION.role==='DIRECTEUR' ? `<button class="btn btn-success btn-sm" onclick="closeInv(${_invActive.id})">✅ Valider &amp; Reporter au Nouvel An</button>` : `<span class="bdg bdg-warn">🔒 Clôture réservée au DIRECTEUR</span>`) : ''}
        </div>
      </h3>
      <div class="search-bar">
        <input type="text" id="invQ" placeholder="Rechercher un article dans l'inventaire..." oninput="renderInvLines()">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700"><input type="checkbox" id="invOnlyDiff" onchange="renderInvLines()"> Écarts uniquement</label>
      </div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Désignation</th><th>Zone</th><th class="num">Théorique</th><th class="num">Physique (Réel)</th><th class="num">Écart</th><th class="num">Val. Écart (DA)</th><th>Observation</th>
      </tr></thead><tbody id="invLinesBody"></tbody></table></div>
    </div>`;
  renderInvLines();
}

function renderInvLines() {
  const q = document.getElementById('invQ').value;
  const onlyDiff = document.getElementById('invOnlyDiff').checked;
  const isClosed = _invActive.statut !== 'EN COURS';
  const rows = _invLines.filter(l => (!onlyDiff || Math.abs(l.ecart) > 0.0001) && smartMatch(`${l.code_piece} ${l.designation} ${l.zone}`, q)).slice(0, 200);
  document.getElementById('invLinesBody').innerHTML = rows.map(l => {
    const cls = l.ecart === 0 ? 'bdg-ok' : (l.ecart < 0 ? 'bdg-err' : 'bdg-info');
    return `<tr>
      <td><b>${l.code_piece}</b></td><td>${l.designation}</td><td>${l.zone}</td>
      <td class="num">${l.stock_theorique}</td>
      <td class="num"><input type="number" step="any" style="width:85px;text-align:right" value="${l.stock_physique}" ${isClosed?'disabled':''} onchange="saveInvLine(${l.id}, this.value)"></td>
      <td class="num"><span class="bdg ${cls}">${l.ecart > 0 ? '+' : ''}${l.ecart}</span></td>
      <td class="num">${fmt(l.valeur_ecart)}</td>
      <td><input type="text" value="${l.observation || ''}" ${isClosed?'disabled':''} onchange="saveInvObs(${l.id}, this.value)"></td>
    </tr>`;
  }).join('');
}

async function saveInvLine(lid, val) {
  const lg = _invLines.find(x => x.id === lid);
  if (!lg) return;
  lg.stock_physique = Number(val || 0);
  lg.ecart = Number((lg.stock_physique - lg.stock_theorique).toFixed(2));
  lg.valeur_ecart = Number((lg.ecart * lg.pu_da).toFixed(2));
  await api(`/api/inventaires/${_invActive.id}/ligne`, 'POST', { id: lid, stock_physique: lg.stock_physique, observation: lg.observation });
  renderInvLines();
  toast('Quantité physique enregistrée');
}

async function saveInvObs(lid, obs) {
  const lg = _invLines.find(x => x.id === lid);
  if (!lg) return;
  lg.observation = obs;
  await api(`/api/inventaires/${_invActive.id}/ligne`, 'POST', { id: lid, stock_physique: lg.stock_physique, observation: obs });
}

async function closeInv(id) {
  if (!confirm("Confirmer la clôture de l'inventaire ?\nLes stocks finaux seront ajustés exactement sur le Stock Physique compté pour le report du Nouvel An.")) return;
  try {
    const res = await api(`/api/inventaires/${id}/cloturer`, 'POST', {});
    toast(`Inventaire clôturé ! ${res.adjusted} articles ajustés.`);
    await viewInventaire();
    await openInv(id);
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 4. FLOTTE MATÉRIEL
// ============================================================================
let _flList = [];
async function viewFlotte() {
  _flList = await api('/api/flotte');
  CACHE.flotte = _flList;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Flotte Matériel (${_flList.length} engins)</h1><div class="sub">Transfert site / atelier, suivi documents (CT, Assurance, CAB-EX)</div></div></div>
    <div class="card">
      <h3>Ajouter / Modifier / Transférer un Engin <button class="btn btn-ghost btn-sm" onclick="clearFlForm()">Nouveau</button></h3>
      <input type="hidden" id="flId">
      <div class="form-grid">
        <div><label>PROPRIÉTÉ</label><select id="flProp"><option>PROPRE À LA SOCIÉTÉ</option><option>SOUS-TRAITANT</option></select></div>
        <div><label>IMMATRICULATION *</label><input type="text" id="flImm"></div>
        <div><label>MARQUE / MODÈLE</label><input type="text" id="flMarq"></div>
        <div><label>CAPACITÉ</label><input type="text" id="flCap"></div>
        <div><label>SITE ACTUEL</label><input type="text" id="flSite" list="dlSites" value="BASE HMD"></div>
        <div><label>STATUT</label><select id="flStat"><option>ACTIF</option><option>EN MAINTENANCE</option><option>EN PANNE</option><option>ARRÊT</option></select></div>
        <div><label>FIN CT</label><input type="text" id="flCT" placeholder="JJ/MM/AAAA"></div>
        <div><label>FIN ASSURANCE</label><input type="text" id="flAss" placeholder="JJ/MM/AAAA"></div>
        <div><label>FIN CAB-EX</label><input type="text" id="flCab" placeholder="JJ/MM/AAAA"></div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" onclick="saveFl()">💾 Enregistrer / Transférer</button>
        <button class="btn btn-gold" onclick="document.getElementById('flSite').value='ATELIER DE MAINTENANCE';document.getElementById('flStat').value='EN MAINTENANCE';saveFl()">🔧 Envoyer à l'Atelier</button>
      </div>
    </div>
    <div class="card">
      <div class="search-bar"><input type="text" id="flQ" placeholder="Rechercher engin (code, immat, marque, site)..." oninput="renderFlTable()"></div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Propriétaire</th><th>Immatriculation</th><th>Marque</th><th>Tonnage</th><th>Site Actuel</th><th>Statut</th><th>Action</th>
      </tr></thead><tbody id="flBody"></tbody></table></div>
    </div>`;
  renderFlTable();
}
function renderFlTable() {
  const q = document.getElementById('flQ').value;
  const rows = _flList.filter(x => smartMatch(`${x.code} ${x.immatriculation} ${x.marque} ${x.site_actuel} ${x.statut}`, q));
  document.getElementById('flBody').innerHTML = rows.map(x => `<tr>
    <td><b>${x.code}</b></td><td><span class="bdg ${x.propriete==='SOUS-TRAITANT'?'bdg-warn':'bdg-info'}">${x.proprietaire_nom||x.propriete}</span></td><td><b>${x.immatriculation}</b></td><td>${x.marque}</td><td>${x.capacite}</td>
    <td><b>${x.site_actuel}</b></td>
    <td><span class="bdg ${x.statut==='ACTIF'?'bdg-ok':'bdg-warn'}">${x.statut}</span></td>
    <td><button class="btn btn-ghost btn-sm" onclick="editFl(${x.id})">Transférer / Éditer</button></td>
  </tr>`).join('');
}
function editFl(id) {
  const x = _flList.find(i => i.id === id); if (!x) return;
  document.getElementById('flId').value = x.id; document.getElementById('flProp').value = x.propriete;
  document.getElementById('flImm').value = x.immatriculation; document.getElementById('flMarq').value = x.marque;
  document.getElementById('flCap').value = x.capacite; document.getElementById('flSite').value = x.site_actuel;
  document.getElementById('flStat').value = x.statut; document.getElementById('flCT').value = x.date_ct;
  document.getElementById('flAss').value = x.date_assur; document.getElementById('flCab').value = x.date_cabex;
  document.getElementById('mainView').scrollTop = 0;
}
function clearFlForm() { ['flId','flImm','flMarq','flCap','flCT','flAss','flCab'].forEach(i => document.getElementById(i).value=''); }
async function saveFl() {
  try {
    await api('/api/flotte', 'POST', {
      id: document.getElementById('flId').value || null,
      propriete: document.getElementById('flProp').value, immatriculation: document.getElementById('flImm').value,
      marque: document.getElementById('flMarq').value, capacite: document.getElementById('flCap').value,
      site_actuel: document.getElementById('flSite').value, statut: document.getElementById('flStat').value,
      date_ct: document.getElementById('flCT').value, date_assur: document.getElementById('flAss').value, date_cabex: document.getElementById('flCab').value
    });
    toast('Engin mis à jour !'); await viewFlotte();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================

// === V17 ENGINE: ARCHIVE STOCK 2026 (LECTURE SEULE / CONTRÔLE UNIQUEMENT) ===
let _arcList = [];
async function viewArchiveStock() {
  _arcList = await api('/api/stock_archive');
  const totVal = _arcList.reduce((s, x) => s + Number(x.valeur_totale || 0), 0);
  const totQty = _arcList.reduce((s, x) => s + Number(x.stock_final || 0), 0);
  const zones = [...new Set(_arcList.map(x => x.zone).filter(Boolean))].sort();
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>🗄️ Archive Stock 2026 — Ancien Magasin (${_arcList.length} articles)</h1>
      <div class="sub">🔒 Archive clôturée au 28/11/2026 — Consultation et contrôle uniquement (non modifiable)</div></div>
      <div class="actions">
        <button class="btn btn-primary" onclick="navTo('stock')">📦 Retour au Nouveau Stock</button>
        <a class="btn btn-success" href="/api/export/stock_archive" download style="text-decoration:none">⬇️ Exporter Archive (CSV/Excel)</a>
      </div>
    </div>
    <div style="background:#FEF3C7;border:1.5px solid #D97706;border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:12.5px;font-weight:700;color:#92400E">
      🔒 MODE CONTRÔLE UNIQUEMENT : Cet onglet conserve l'état exact de l'ancien magasin avant le renouvellement du stock. Toutes les nouvelles opérations (BR / BS) s'appliquent uniquement sur le <b>Nouveau Stock (448 articles)</b>.
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Articles Archivés</div><div class="k-val">${_arcList.length}</div><div class="k-sub">Clôture au 28/11/2026</div></div>
      <div class="kpi gold"><div class="k-lbl">Quantité Finale Archivée</div><div class="k-val">${totQty.toLocaleString('fr-FR')}</div><div class="k-sub">Unités cumulées</div></div>
      <div class="kpi green"><div class="k-lbl">Valeur Totale Archivée</div><div class="k-val">${fmt(totVal)} DA</div><div class="k-sub">Stock final × P.U</div></div>
    </div>
    <div class="card">
      <div class="search-bar">
        <input type="text" id="arcQ" placeholder="Rechercher dans l'ancien stock (code, désignation, engin, zone)..." oninput="renderArcTable()">
        <select id="arcZoneF" style="width:190px" onchange="renderArcTable()">
          <option value="">Toutes les zones</option>
          ${zones.map(z => `<option value="${z}">${z}</option>`).join('')}
        </select>
        <select id="arcAlF" style="width:160px" onchange="renderArcTable()">
          <option value="">Tous les statuts</option>
          <option value="RUPTURE">Rupture (<= 0)</option>
          <option value="BAS">Stock Bas</option>
          <option value="OK">Stock OK</option>
        </select>
      </div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Désignation</th><th>Zone</th><th class="num">Init</th><th class="num">Entr.</th><th class="num">Sort.</th><th class="num">Stock Final</th><th class="num">P.U (DA)</th><th class="num">Valeur (DA)</th><th>État</th>
      </tr></thead><tbody id="arcBody"></tbody></table></div>
    </div>`;
  renderArcTable();
}

function renderArcTable() {
  const q = document.getElementById('arcQ')?.value || '';
  const zf = document.getElementById('arcZoneF')?.value || '';
  const af = document.getElementById('arcAlF')?.value || '';
  const rows = _arcList.filter(x =>
    (!zf || x.zone === zf) && (!af || x.alerte === af) &&
    smartMatch(`${x.code} ${x.designation} ${x.categorie} ${x.engin} ${x.zone}`, q)
  ).slice(0, 300);
  document.getElementById('arcBody').innerHTML = rows.map(x => {
    const cls = x.alerte === 'OK' ? 'bdg-ok' : (x.alerte === 'BAS' ? 'bdg-warn' : 'bdg-err');
    return `<tr>
      <td><b>${x.code}</b></td><td>${x.designation}</td><td>${x.zone}</td>
      <td class="num">${x.stock_initial}</td><td class="num">${x.entrees}</td><td class="num">${x.sorties}</td>
      <td class="num"><b>${x.stock_final}</b></td><td class="num">${fmt(x.pu_da)}</td><td class="num">${fmt(x.valeur_totale)}</td>
      <td><span class="bdg ${cls}">${x.alerte}</span></td>
    </tr>`;
  }).join('');
}



// === V21 ENGINE: MÉTHODE CUMP (MOYENNE PONDÉRÉE) + STOCK INITIAL VERROUILLÉ / PRIX OUVERT AU MAGASINIER ===
const _origViewStock_v20 = viewStock;
viewStock = async function() {
  await _origViewStock_v20();
  // Label P.U column header as P.U CUMP (DA)
  document.querySelectorAll('#mainView table.dt th').forEach(th => {
    if (th.textContent.trim().startsWith('P.U (DA)')) th.childNodes[0].textContent = 'P.U CUMP (DA)';
  });
  const firstCard = document.querySelector('#mainView .card');
  if (firstCard) {
    const note = document.createElement('div');
    note.style.cssText = 'background:#EEF2FF;border:1px solid #818CF8;border-radius:7px;padding:7px 11px;margin-bottom:10px;font-size:11.5px;font-weight:700;color:#1E3A8A';
    note.innerHTML = '📊 <b>Valorisation CUMP (Coût Unitaire Moyen Pondéré) :</b> le prix unitaire se recalcule automatiquement à chaque nouveau <b>BR</b>. ' +
      (SESSION.role !== 'DIRECTEUR'
        ? '🔒 La <b>Quantité Initiale d\'inventaire</b> est verrouillée (DIRECTEUR uniquement), tandis que vous pouvez renseigner le <b>Prix Unitaire (P.U)</b>.'
        : 'Vous êtes connecté en tant que <b>DIRECTEUR</b> (accès complet).');
    firstCard.insertBefore(note, firstCard.querySelector('.form-grid'));
  }
  if (SESSION.role !== 'DIRECTEUR') {
    const initInp = document.getElementById('stkInit');
    if (initInp) {
      initInp.readOnly = true;
      initInp.classList.add('ro');
      initInp.title = 'Verrouillé : seul le DIRECTEUR peut modifier la Quantité Initiale';
      const lbl = initInp.previousElementSibling;
      if (lbl) lbl.innerHTML = 'STOCK INITIAL 🔒 (DIRECTEUR)';
    }
  }
};



// === V29 ENGINE: ARCHIVAGE & RENOUVELLEMENT AUTO DOCS FLOTTE + SUIVI CONDUCTEURS / RELÈVES / ÉCHANGES / HISTORIQUE PÉRIODE ===

// 1. Upgrade Flotte Matériel header & rows to include Drivers button & Global Drivers Hub
const _origViewFlotte_v29 = viewFlotte;
viewFlotte = async function() {
  await _origViewFlotte_v29();
  const hdr = document.querySelector('#mainView .view-header');
  if (hdr) {
    let acts = hdr.querySelector('.actions');
    if (!acts) { acts = document.createElement('div'); acts.className = 'actions'; hdr.appendChild(acts); }
    acts.innerHTML = `<button class="btn btn-primary" onclick="openGlobalConducteursHub()">👷 Conducteurs, Relèves &amp; Échanges (Historique)</button>` + acts.innerHTML;
  }
  const flDocs = document.getElementById('flDocsPanel');
  if (flDocs && !document.getElementById('flCondPanel')) {
    const cp = document.createElement('div');
    cp.id = 'flCondPanel';
    flDocs.insertAdjacentElement('afterend', cp);
  }
};

const _origRenderFlTable_v29 = renderFlTable;
renderFlTable = function() {
  _origRenderFlTable_v29();
  // Inject 👷 button in Action column for each row
  const tbody = document.getElementById('flBody');
  if (!tbody) return;
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    const editBtn = tr.querySelector('button[onclick^="editFl("]');
    if (!editBtn) return;
    const m = editBtn.getAttribute('onclick').match(/editFl\((\d+)\)/);
    if (!m) return;
    const fid = Number(m[1]);
    const eng = _flList.find(x => x.id === fid);
    const nbC = (eng && eng.conducteurs_actifs) ? eng.conducteurs_actifs.length : 0;
    const cBtn = document.createElement('button');
    cBtn.className = 'btn btn-success btn-sm';
    cBtn.style.marginRight = '4px';
    cBtn.title = eng && eng.conducteurs_str && eng.conducteurs_str !== '-' ? `Conducteurs actifs : ${eng.conducteurs_str}` : 'Affecter / Suivre les conducteurs';
    cBtn.innerHTML = `👷 ${nbC}`;
    cBtn.onclick = () => openFlotteConducteurs(fid);
    editBtn.parentNode.insertBefore(cBtn, editBtn.parentNode.firstChild);
  });
};

// 2. Upgraded Document Manager with Auto-Renewal + Archive History
openFlotteDocs = async function(flotteId) {
  const eng = _flList.find(x => x.id === flotteId);
  if (!eng) return;
  const docs = await api(`/api/flotte/${flotteId}/docs`);
  const actifs = docs.filter(d => (d.statut || 'ACTIF') === 'ACTIF');
  const archives = docs.filter(d => (d.statut || 'ACTIF') !== 'ACTIF');
  const panel = document.getElementById('flDocsPanel');

  const renderCard = d => {
    const isPdf = d.nom_fichier.toLowerCase().endsWith('.pdf');
    const isArc = (d.statut || 'ACTIF') !== 'ACTIF';
    return `<div class="doc-card" style="${isArc ? 'opacity:0.78;border-style:dashed' : 'border-color:var(--navy)'}">
      <div class="doc-thumb" onclick="window.open('${d.nom_fichier}','_blank')">
        ${isPdf ? '<div style="font-size:34px">📄 PDF</div>' : `<img src="${d.nom_fichier}" alt="${d.titre}">`}
      </div>
      <div class="doc-meta">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
          <b>${d.type_doc}</b>
          <span class="bdg ${isArc?'bdg-muted':'bdg-ok'}">${d.statut || 'ACTIF'}</span>
        </div>
        <div>${d.titre || '-'}</div>
        ${d.num_doc ? `<div style="font-size:10.5px">N° : <b>${d.num_doc}</b> ${d.compagnie ? '('+d.compagnie+')' : ''}</div>` : ''}
        ${d.date_expiration ? `<div style="font-size:10.5px;color:var(--burgundy)">Exp : <b>${d.date_expiration}</b></div>` : ''}
        <div style="color:var(--muted);font-size:10px">Ajouté le ${d.date_upload} (${d.taille_ko} Ko)</div>
      </div>
      <div class="doc-act">
        <a class="btn btn-primary btn-sm" href="${d.nom_fichier}" target="_blank" style="text-decoration:none">👁️ Ouvrir</a>
        <a class="btn btn-ghost btn-sm" href="${d.nom_fichier}" download style="text-decoration:none">⬇️</a>
        <button class="btn btn-danger btn-sm" onclick="deleteFlotteDoc(${flotteId},${d.id})">🗑️</button>
      </div>
    </div>`;
  };

  panel.innerHTML = `
    <div class="card" style="border-left:4px solid var(--navy)">
      <h3>📎 Documents, Renouvellements &amp; Archives — ${eng.code} (${eng.immatriculation} • ${eng.nom_complet || eng.marque})
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('flDocsPanel').innerHTML=''">✕ Fermer</button>
      </h3>
      <div class="form-grid" style="background:#EEF2FF;padding:10px;border-radius:8px;border:1px solid #C7D2FE">
        <div><label>TYPE DE DOCUMENT *</label><select id="docType"><option>ASSURANCE</option><option>CONTRÔLE TECHNIQUE</option><option>CERTIFICAT CAB-EX</option><option>CARTE GRISE</option><option>PHOTO ENGIN</option><option>AUTRE DOCUMENT</option></select></div>
        <div><label>TITRE / RÉFÉRENCE</label><input type="text" id="docTitre" placeholder="Ex: Renouvellement 2026-2027"></div>
        <div><label>N° POLICE / CERTIFICAT</label><input type="text" id="docNum" placeholder="Optionnel"></div>
        <div><label>COMPAGNIE / ORGANISME</label><input type="text" id="docComp" placeholder="SAA, CAAR, CAB-EX..."></div>
        <div><label>DATE DÉBUT</label><input type="text" id="docDeb" placeholder="JJ/MM/AAAA"></div>
        <div><label>DATE EXPIRATION</label><input type="text" id="docExp" placeholder="JJ/MM/AAAA"></div>
        <div style="grid-column:span 2"><label>FICHIER (IMAGE / PDF — max 30 Mo) *</label><input type="file" id="docFile" accept="image/*,.pdf"></div>
        <div style="grid-column:span 2;display:flex;align-items:center;gap:8px">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;font-size:11.5px;color:#166534">
            <input type="checkbox" id="docAutoUpd" checked style="width:auto"> ✅ Mettre à jour automatiquement la fiche engin &amp; archiver l'ancienne copie
          </label>
        </div>
        <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="uploadFlotteDoc(${flotteId})">⬆️ Enregistrer &amp; Renouveler</button></div>
      </div>

      <h4 style="margin:12px 0 6px;font-size:13px;color:var(--emerald)">✅ Documents Actifs (${actifs.length})</h4>
      <div class="doc-grid">${actifs.length ? actifs.map(renderCard).join('') : '<div style="color:var(--muted);font-size:12px">Aucun document actif enregistré pour cet engin.</div>'}</div>

      ${archives.length ? `<h4 style="margin:14px 0 6px;font-size:13px;color:var(--muted)">🗄️ Historique / Copies Archivées (${archives.length})</h4>
      <div class="doc-grid">${archives.map(renderCard).join('')}</div>` : ''}
    </div>`;
  panel.scrollIntoView({ behavior: 'smooth' });
};

uploadFlotteDoc = function(flotteId) {
  const fInput = document.getElementById('docFile');
  if (!fInput || !fInput.files || !fInput.files[0]) return toast('Choisissez une image ou un fichier PDF', true);
  const file = fInput.files[0];
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api(`/api/flotte/${flotteId}/docs`, 'POST', {
        type_doc: document.getElementById('docType').value,
        titre: document.getElementById('docTitre').value,
        num_doc: document.getElementById('docNum').value,
        compagnie: document.getElementById('docComp').value,
        date_debut: document.getElementById('docDeb').value,
        date_expiration: document.getElementById('docExp').value,
        auto_update_flotte: !!document.getElementById('docAutoUpd')?.checked,
        filename: file.name,
        file_base64: reader.result
      });
      toast('Document enregistré & fiche engin mise à jour !');
      _flList = await api('/api/flotte');
      renderFlTable();
      await openFlotteDocs(flotteId);
    } catch (e) { toast(e.message, true); }
  };
  reader.readAsDataURL(file);
};

// 3. Per-Machine Drivers Panel (Multi-Drivers + Relève / Maladie Replacement + Period History)
async function openFlotteConducteurs(flotteId, duVal = '', auVal = '') {
  const eng = _flList.find(x => x.id === flotteId);
  if (!eng) return;
  const qs = `flotte_id=${flotteId}&du=${encodeURIComponent(duVal)}&au=${encodeURIComponent(auVal)}`;
  const rows = await api(`/api/flotte/conducteurs?${qs}`);
  const actifs = rows.filter(r => r.statut === 'EN COURS');
  const hist = rows.filter(r => r.statut !== 'EN COURS');
  const panel = document.getElementById('flCondPanel');
  if (!panel) return;

  panel.innerHTML = `
    <div class="card" style="border-left:4px solid var(--emerald)">
      <h3>👷 Conducteurs &amp; Relèves — ${eng.code} (${eng.immatriculation} • ${eng.nom_complet || eng.marque})
        <div class="actions">
          <button class="btn btn-primary btn-sm" onclick="openGlobalConducteursHub()">🔄 Échange entre 2 Engins / Recherche Globale</button>
          <button class="btn btn-ghost btn-sm" onclick="document.getElementById('flCondPanel').innerHTML=''">✕ Fermer</button>
        </div>
      </h3>

      <!-- Assign new driver -->
      <div class="form-grid" style="background:#F0FDF4;padding:10px;border-radius:8px;border:1px solid #86EFAC;margin-bottom:12px">
        <div style="grid-column:span 2"><label>CONDUCTEUR / OPÉRATEUR *</label><input type="text" id="fcNom" list="dlEmployes" placeholder="Choisir employé ou saisir conducteur..."></div>
        <div><label>POSTE / ÉQUIPE</label>
          <select id="fcPoste">
            <option>TITULAIRE</option>
            <option>POSTE JOUR (12H)</option>
            <option>POSTE NUIT (12H)</option>
            <option>REMPLAÇANT</option>
            <option>EN RÉCUPÉRATION (4X4)</option>
          </select>
        </div>
        <div><label>DATE DÉBUT</label><input type="text" id="fcDeb" value="${new Date().toLocaleDateString('fr-FR')}"></div>
        <div><label>MOTIF</label>
          <select id="fcMotif">
            <option>AFFECTATION INITIALE</option><option>RELÈVE (ROTATION)</option><option>REMPLACEMENT MALADIE</option><option>REMPLACEMENT CONGÉ</option><option>BESOIN CHANTIER</option>
          </select>
        </div>
        <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="assignDriverToEngin(${flotteId})">➕ Affecter Conducteur</button></div>
      </div>

      <!-- Active Drivers -->
      <h4 style="margin:0 0 6px;font-size:13px;color:var(--emerald)">🟢 Conducteurs Actuellement Affectés (${actifs.length})</h4>
      <div class="tbl-wrap" style="max-height:220px;margin-bottom:12px"><table class="dt"><thead><tr>
        <th>Conducteur</th><th>Poste / Équipe</th><th>Depuis le</th><th>Motif</th><th>Observation</th><th>Actions Rapides</th>
      </tr></thead><tbody>
        ${actifs.length ? actifs.map(r => `<tr>
          <td><b>${r.conducteur_nom}</b></td>
          <td><span class="bdg bdg-info">${r.poste_equipe}</span></td>
          <td>${r.date_debut}</td><td>${r.motif}</td><td style="font-size:11px">${r.observation || ''}</td>
          <td style="white-space:nowrap">
            <button class="btn btn-gold btn-sm" onclick="replaceDriverPrompt(${r.id}, ${flotteId}, '${r.conducteur_nom.replace(/'/g,"\\'")}')">🔄 Relève / Maladie</button>
            <button class="btn btn-danger btn-sm" onclick="closeDriverPrompt(${r.id}, ${flotteId}, '${r.conducteur_nom.replace(/'/g,"\\'")}')">⏹️ Fin</button>
          </td>
        </tr>`).join('') : '<tr><td colspan="6" class="ctr" style="color:var(--muted)">Aucun conducteur affecté actuellement. Ajoutez un ou plusieurs conducteurs ci-dessus.</td></tr>'}
      </tbody></table></div>

      <!-- Period Filter & History -->
      <div class="search-bar" style="margin-bottom:8px">
        <input type="text" id="fcDu" value="${duVal}" placeholder="Du (JJ/MM/AAAA)" style="max-width:160px">
        <input type="text" id="fcAu" value="${auVal}" placeholder="Au (JJ/MM/AAAA)" style="max-width:160px">
        <button class="btn btn-primary btn-sm" onclick="openFlotteConducteurs(${flotteId}, document.getElementById('fcDu').value, document.getElementById('fcAu').value)">🔍 Filtrer Période</button>
        <button class="btn btn-ghost btn-sm" onclick="openFlotteConducteurs(${flotteId}, '', '')">Tout l'historique</button>
      </div>
      <h4 style="margin:0 0 6px;font-size:13px;color:var(--navy)">📜 Historique Complet sur cette Période (${rows.length})</h4>
      <div class="tbl-wrap" style="max-height:240px"><table class="dt"><thead><tr>
        <th>Statut</th><th>Conducteur</th><th>Poste / Équipe</th><th>Du</th><th>Au</th><th>Motif</th><th>Observation</th>
      </tr></thead><tbody>
        ${rows.map(r => `<tr>
          <td><span class="bdg ${r.statut==='EN COURS'?'bdg-ok':'bdg-muted'}">${r.statut}</span></td>
          <td><b>${r.conducteur_nom}</b></td><td>${r.poste_equipe}</td><td>${r.date_debut}</td><td>${r.date_fin || 'En cours'}</td><td>${r.motif}</td><td style="font-size:11px">${r.observation || ''}</td>
        </tr>`).join('')}
      </tbody></table></div>
    </div>`;
  panel.scrollIntoView({ behavior: 'smooth' });
}

async function assignDriverToEngin(flotteId) {
  const nom = document.getElementById('fcNom')?.value?.trim();
  if (!nom) return toast('Choisissez ou saisissez un conducteur', true);
  try {
    await api('/api/flotte/conducteurs/affecter', 'POST', {
      flotte_id: flotteId,
      conducteur_nom: nom,
      poste_equipe: document.getElementById('fcPoste').value,
      date_debut: document.getElementById('fcDeb').value,
      motif: document.getElementById('fcMotif').value
    });
    toast(`Conducteur ${nom} affecté !`);
    _flList = await api('/api/flotte');
    renderFlTable();
    await openFlotteConducteurs(flotteId);
  } catch (e) { toast(e.message, true); }
}

async function replaceDriverPrompt(aid, flotteId, oldNom) {
  const newNom = prompt(`Remplacer ${oldNom} par quel conducteur ? (Saisissez Nom Prénom) :`);
  if (!newNom || !newNom.trim()) return;
  const motif = prompt('Motif du remplacement (RELÈVE / MALADIE / CONGÉ / URGENCE) :', 'RELÈVE') || 'RELÈVE';
  const dt = prompt('Date de prise de poste (JJ/MM/AAAA) :', new Date().toLocaleDateString('fr-FR')) || new Date().toLocaleDateString('fr-FR');
  try {
    await api('/api/flotte/conducteurs/remplacer', 'POST', { assignment_id: aid, nouveau_conducteur: newNom.trim(), motif, date_effet: dt });
    toast(`Remplacement effectué : ${oldNom} → ${newNom.trim()}`);
    _flList = await api('/api/flotte');
    renderFlTable();
    await openFlotteConducteurs(flotteId);
  } catch (e) { toast(e.message, true); }
}

async function closeDriverPrompt(aid, flotteId, oldNom) {
  const motif = prompt(`Motif de fin d'affectation pour ${oldNom} (FIN RELÈVE / MALADIE / CONGÉ / MUTATION) :`, 'FIN DE RELÈVE');
  if (!motif) return;
  const dt = prompt('Date de fin (JJ/MM/AAAA) :', new Date().toLocaleDateString('fr-FR')) || new Date().toLocaleDateString('fr-FR');
  await api('/api/flotte/conducteurs/cloturer', 'POST', { id: aid, date_fin: dt, motif_fin: motif });
  toast(`Affectation clôturée pour ${oldNom}`);
  _flList = await api('/api/flotte');
  renderFlTable();
  await openFlotteConducteurs(flotteId);
}

// 4. Global Driver-Machine Hub (Period Traceability + 1-Click Swap between 2 Drivers)
async function openGlobalConducteursHub(fEng = '', fCond = '', fDu = '', fAu = '') {
  const panel = document.getElementById('flCondPanel');
  if (!panel) return;
  const qs = `flotte_id=${encodeURIComponent(fEng)}&conducteur=${encodeURIComponent(fCond)}&du=${encodeURIComponent(fDu)}&au=${encodeURIComponent(fAu)}`;
  const [rows, allActifs] = await Promise.all([
    api(`/api/flotte/conducteurs?${qs}`),
    api('/api/flotte/conducteurs?statut=EN%20COURS')
  ]);

  const engOpts = '<option value="">-- Tous les engins --</option>' +
    (_flList || []).filter(f => !String(f.propriete||'').toUpperCase().includes('INFRA'))
      .map(f => `<option value="${f.id}" ${String(f.id)===String(fEng)?'selected':''}>${f.nom_complet || f.marque} — ${f.immatriculation}</option>`).join('');
  const actOpts = '<option value="">-- Choisir affectation active --</option>' +
    allActifs.map(a => `<option value="${a.id}">${a.conducteur_nom} ➔ ${a.immatriculation} (${a.poste_equipe})</option>`).join('');

  panel.innerHTML = `
    <div class="card" style="border:2px solid var(--navy)">
      <h3>👷 Centre de Gestion des Conducteurs, Échanges &amp; Traçabilité par Période
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('flCondPanel').innerHTML=''">✕ Fermer</button>
      </h3>

      <!-- 1-Click Swap Box -->
      <div style="background:#FEF3C7;border:1.5px solid #D97706;border-radius:8px;padding:10px 12px;margin-bottom:12px">
        <div style="font-size:11.5px;font-weight:800;color:#92400E;margin-bottom:6px">🔄 ÉCHANGE / PERMUTATION ENTRE 2 CONDUCTEURS (تبديل بين عاملين في عتادين مختلفين) :</div>
        <div class="form-grid" style="margin-bottom:0">
          <div style="grid-column:span 2"><label>CONDUCTEUR 1 (ACTIF)</label><select id="swId1">${actOpts}</select></div>
          <div style="grid-column:span 2"><label>CONDUCTEUR 2 (ACTIF)</label><select id="swId2">${actOpts}</select></div>
          <div><label>DATE D'ÉCHANGE</label><input type="text" id="swDate" value="${new Date().toLocaleDateString('fr-FR')}"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-burg" onclick="execDriverSwap()">🔄 Permuter Maintenant</button></div>
        </div>
      </div>

      <!-- Period Traceability Search -->
      <div style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:8px;padding:10px 12px;margin-bottom:10px">
        <div style="font-size:11.5px;font-weight:800;color:var(--navy);margin-bottom:6px">🔍 QUI A CONDUIT QUEL ENGIN SUR UNE PÉRIODE DONNÉE ?</div>
        <div class="form-grid" style="margin-bottom:0">
          <div style="grid-column:span 2"><label>ENGIN / VÉHICULE</label><select id="ghEng">${engOpts}</select></div>
          <div><label>CONDUCTEUR</label><input type="text" id="ghCond" list="dlEmployes" value="${fCond}" placeholder="Tous les conducteurs"></div>
          <div><label>DU (JJ/MM/AAAA)</label><input type="text" id="ghDu" value="${fDu}" placeholder="01/11/2026"></div>
          <div><label>AU (JJ/MM/AAAA)</label><input type="text" id="ghAu" value="${fAu}" placeholder="30/11/2026"></div>
          <div style="display:flex;align-items:end;gap:6px">
            <button class="btn btn-primary" onclick="openGlobalConducteursHub(document.getElementById('ghEng').value, document.getElementById('ghCond').value, document.getElementById('ghDu').value, document.getElementById('ghAu').value)">🔍 Rechercher</button>
            <button class="btn btn-ghost" onclick="openGlobalConducteursHub()">Tout</button>
          </div>
        </div>
      </div>

      <div class="tbl-wrap" style="max-height:300px"><table class="dt"><thead><tr>
        <th>Statut</th><th>Engin / Immatriculation</th><th>Conducteur</th><th>Poste / Équipe</th><th>Du</th><th>Au</th><th>Motif</th><th>Observation</th>
      </tr></thead><tbody>
        ${rows.length ? rows.map(r => `<tr>
          <td><span class="bdg ${r.statut==='EN COURS'?'bdg-ok':'bdg-muted'}">${r.statut}</span></td>
          <td><b>${r.immatriculation}</b><div style="font-size:10.5px;color:var(--muted)">${r.engin_nom || ''}</div></td>
          <td><b>${r.conducteur_nom}</b></td><td>${r.poste_equipe}</td><td>${r.date_debut}</td><td>${r.date_fin || 'En cours'}</td><td>${r.motif}</td><td style="font-size:11px">${r.observation || ''}</td>
        </tr>`).join('') : '<tr><td colspan="8" class="ctr" style="color:var(--muted)">Aucune affectation trouvée pour ces critères.</td></tr>'}
      </tbody></table></div>
    </div>`;
  panel.scrollIntoView({ behavior: 'smooth' });
}

async function execDriverSwap() {
  const id1 = document.getElementById('swId1')?.value;
  const id2 = document.getElementById('swId2')?.value;
  const dt = document.getElementById('swDate')?.value;
  if (!id1 || !id2 || id1 === id2) return toast('Choisissez deux conducteurs actifs différents', true);
  try {
    await api('/api/flotte/conducteurs/echanger', 'POST', { id_1: Number(id1), id_2: Number(id2), date_effet: dt, motif: 'PERMUTATION / ÉCHANGE' });
    toast('🔄 Échange effectué avec succès !');
    _flList = await api('/api/flotte');
    renderFlTable();
    await openGlobalConducteursHub();
  } catch (e) { toast(e.message, true); }
}



// === V120 ENGINE: UNIVERSAL SMART PIECE SEARCH (CODE / NOM / CATÉGORIE / ENGIN) FOR BR, BC, BS & ALL VOUCHERS ===
(function() {
  const st120 = document.createElement('style');
  st120.id = 'v120-smart-pieces-css';
  st120.textContent = `
    #v120UniversalPieceMenu {
      position: fixed;
      background: #FFFFFF;
      border: 1.5px solid #1B263B;
      border-radius: 9px;
      box-shadow: 0 14px 32px rgba(15, 23, 42, 0.24);
      max-height: 290px;
      overflow-y: auto;
      z-index: 11050;
      display: none;
    }
    .v120-sp-item {
      padding: 7px 11px;
      border-bottom: 1px solid #F1F5F9;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 12px;
    }
    .v120-sp-item:hover, .v120-sp-item.active {
      background: #EFF6FF;
    }
    .v120-sp-meta {
      font-size: 10.5px;
      color: #475569;
      margin-top: 2px;
    }
    .v120-sp-stock {
      font-size: 11px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
  `;
  document.head.appendChild(st120);

  let _v120Stock = [];
  let _v120ActiveInp = null;
  let _v120Matches = [];
  let _v120SelIdx = -1;

  async function _v120LoadStock() {
    if (Array.isArray(CACHE && CACHE.stock) && CACHE.stock.length > 0) {
      _v120Stock = CACHE.stock;
      return _v120Stock;
    }
    if (typeof _stockList !== 'undefined' && Array.isArray(_stockList) && _stockList.length > 0) {
      _v120Stock = _stockList;
      return _v120Stock;
    }
    try {
      const rows = await api('/api/stock');
      if (Array.isArray(rows)) {
        _v120Stock = rows;
        if (CACHE) CACHE.stock = rows;
      }
    } catch (e) {}
    return _v120Stock;
  }

  function _v120GetMenu() {
    let m = document.getElementById('v120UniversalPieceMenu');
    if (!m) {
      m = document.createElement('div');
      m.id = 'v120UniversalPieceMenu';
      document.body.appendChild(m);
    }
    return m;
  }

  function _v120PositionMenu(inp) {
    const m = _v120GetMenu();
    if (!m || !inp) return;
    const r = inp.getBoundingClientRect();
    m.style.left = r.left + 'px';
    m.style.width = Math.max(r.width, 360) + 'px';
    const below = window.innerHeight - r.bottom - 12;
    if (below < 190 && r.top > 220) {
      m.style.top = 'auto';
      m.style.bottom = (window.innerHeight - r.top + 3) + 'px';
      m.style.maxHeight = Math.min(290, r.top - 16) + 'px';
    } else {
      m.style.bottom = 'auto';
      m.style.top = (r.bottom + 3) + 'px';
      m.style.maxHeight = Math.min(290, Math.max(150, below)) + 'px';
    }
  }

  function _v120CloseMenu() {
    const m = _v120GetMenu();
    if (m) m.style.display = 'none';
    _v120ActiveInp = null;
    _v120Matches = [];
    _v120SelIdx = -1;
  }

  function _v120ScoreItem(it, tokens) {
    const code = String(it.code || '').toLowerCase();
    const des = String(it.designation || '').toLowerCase();
    const cat = String(it.categorie || '').toLowerCase();
    const eng = String(it.engin || '').toLowerCase();
    const zone = String(it.zone || '').toLowerCase();
    const hay = `${code} ${des} ${cat} ${eng} ${zone}`;
    for (const tk of tokens) {
      if (!hay.includes(tk)) return -1;
    }
    let sc = 0;
    const q = tokens.join(' ');
    if (code === q || des === q) sc += 120;
    if (code.startsWith(q) || des.startsWith(q)) sc += 60;
    if (cat.includes(q)) sc += 30;
    if (eng.includes(q)) sc += 20;
    if (Number(it.stock_final || 0) > 0) sc += 5;
    return sc;
  }

  function _v120ApplySelection(item) {
    if (!_v120ActiveInp || !item) return;
    const inp = _v120ActiveInp;
    inp.value = item.designation || '';
    _v120CloseMenu();

    // Auto-fill PU HT in BR if empty/zero
    if (inp.id === 'brPiece') {
      const puInp = document.getElementById('brPU');
      if (puInp && Number(puInp.value || 0) === 0 && Number(item.pu_da || 0) > 0) {
        puInp.value = item.pu_da;
      }
      document.getElementById('brQte')?.focus();
    } else if (inp.id === 'bcPiece') {
      const puInp = document.getElementById('bcPU');
      if (puInp && Number(puInp.value || 0) === 0 && Number(item.pu_da || 0) > 0) {
        puInp.value = item.pu_da;
      }
      document.getElementById('bcQte')?.focus();
    } else if (inp.id === 'bsPiece') {
      document.getElementById('bsQte')?.focus();
    }

    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function _v120RenderSuggestions(inp, rawQ) {
    // In BC service mode, do not force stock piece dropdown
    if (inp.id === 'bcPiece' && inp.dataset.v43IsSrv === '1') {
      _v120CloseMenu();
      return;
    }
    const m = _v120GetMenu();
    const q = String(rawQ || '').trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    const list = _v120Stock || [];
    if (!list.length) {
      m.style.display = 'none';
      return;
    }

    let scored = [];
    if (!tokens.length) {
      scored = list.slice(0, 40).map(it => ({ it, sc: 1 }));
    } else {
      for (const it of list) {
        const sc = _v120ScoreItem(it, tokens);
        if (sc >= 0) scored.push({ it, sc });
      }
      scored.sort((a, b) => b.sc - a.sc || String(a.it.designation).localeCompare(String(b.it.designation)));
      scored = scored.slice(0, 45);
    }

    _v120Matches = scored.map(x => x.it);
    _v120SelIdx = -1;

    if (!_v120Matches.length) {
      m.innerHTML = `<div style="padding:9px 12px;font-size:12px;color:#64748B">Aucune pièce trouvée dans le stock pour « ${String(rawQ||'').replace(/</g,'&lt;')} » (vous pouvez saisir un nouvel article librement)</div>`;
      _v120PositionMenu(inp);
      m.style.display = 'block';
      return;
    }

    m.innerHTML = _v120Matches.map((it, idx) => {
      const sf = Number(it.stock_final || 0);
      const stCss = sf <= 0 ? 'background:#FEE2E2;color:#991B1B' : (sf <= Number(it.stock_min || 0) ? 'background:#FEF3C7;color:#92400E' : 'background:#DCFCE7;color:#166534');
      return `
        <div class="v120-sp-item" data-idx="${idx}">
          <div>
            <div><b style="color:#1B263B">[${it.code || '-'}]</b> <b>${it.designation || ''}</b></div>
            <div class="v120-sp-meta">Catégorie : <b>${it.categorie || '-'}</b> &bull; Engin : ${it.engin || '-'} &bull; Zone : ${it.zone || '-'}</div>
          </div>
          <span class="v120-sp-stock" style="${stCss}">Stock : ${sf}</span>
        </div>
      `;
    }).join('');

    _v120PositionMenu(inp);
    m.style.display = 'block';

    m.querySelectorAll('.v120-sp-item').forEach(el => {
      el.addEventListener('mousedown', ev => {
        ev.preventDefault();
        const chosen = _v120Matches[Number(el.dataset.idx)];
        if (chosen) _v120ApplySelection(chosen);
      });
    });
  }

  function _v120BindPieceInputs() {
    // Hide the basic V6.1 plain-text dropdown whenever a piece input is focused so only our rich smart search shows
    const candidates = document.querySelectorAll('#brPiece, #bcPiece, #bsPiece, input[list="dlPieces"], input[data-smart-list="dlPieces"]');
    candidates.forEach(inp => {
      if (!inp || inp.dataset.v120Bound === '1') return;
      inp.dataset.v120Bound = '1';
      inp.removeAttribute('list');
      delete inp.dataset.smartList;
      inp.setAttribute('autocomplete', 'off');
      inp.placeholder = 'Recherche intelligente : Nom pièce, Code (STK-...), Catégorie (PNEUX, FILTRE, HUILE)...';

      inp.addEventListener('focus', async () => {
        const plainMenu = document.getElementById('smartDropMenu');
        if (plainMenu) plainMenu.style.display = 'none';
        _v120ActiveInp = inp;
        await _v120LoadStock();
        _v120RenderSuggestions(inp, inp.value);
      });

      inp.addEventListener('click', async () => {
        const plainMenu = document.getElementById('smartDropMenu');
        if (plainMenu) plainMenu.style.display = 'none';
        _v120ActiveInp = inp;
        await _v120LoadStock();
        _v120RenderSuggestions(inp, inp.value);
      });

      inp.addEventListener('input', async e => {
        if (!e.isTrusted) return;
        const plainMenu = document.getElementById('smartDropMenu');
        if (plainMenu) plainMenu.style.display = 'none';
        _v120ActiveInp = inp;
        if (!_v120Stock.length) await _v120LoadStock();
        _v120RenderSuggestions(inp, inp.value);
      });

      inp.addEventListener('keydown', e => {
        const m = _v120GetMenu();
        if (!m || m.style.display === 'none' || !_v120Matches.length) return;
        const items = m.querySelectorAll('.v120-sp-item');
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          _v120SelIdx = (_v120SelIdx + 1) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === _v120SelIdx));
          items[_v120SelIdx]?.scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          _v120SelIdx = (_v120SelIdx - 1 + items.length) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === _v120SelIdx));
          items[_v120SelIdx]?.scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter' && _v120SelIdx >= 0 && _v120Matches[_v120SelIdx]) {
          e.preventDefault();
          _v120ApplySelection(_v120Matches[_v120SelIdx]);
        } else if (e.key === 'Escape') {
          _v120CloseMenu();
        }
      });

      inp.addEventListener('blur', () => {
        setTimeout(() => {
          if (_v120ActiveInp === inp) _v120CloseMenu();
        }, 170);
      });
    });
  }

  // Hook into V119's unified observer via focusin capture + view render check (zero extra MutationObserver bloat!)
  document.addEventListener('focusin', e => {
    const t = e.target;
    if (t && (t.id === 'brPiece' || t.id === 'bcPiece' || t.id === 'bsPiece' || t.getAttribute('list') === 'dlPieces' || t.dataset.smartList === 'dlPieces')) {
      _v120BindPieceInputs();
      const plainMenu = document.getElementById('smartDropMenu');
      if (plainMenu) plainMenu.style.display = 'none';
      _v120ActiveInp = t;
      _v120LoadStock().then(() => _v120RenderSuggestions(t, t.value));
    }
  }, true);

  window.addEventListener('resize', () => { if (_v120ActiveInp) _v120PositionMenu(_v120ActiveInp); });
  document.addEventListener('scroll', e => {
    const m = _v120GetMenu();
    if (_v120ActiveInp && m && e.target !== m && !m.contains(e.target)) {
      _v120PositionMenu(_v120ActiveInp);
    }
  }, true);
})();



// === V141 ENGINE: INVENTAIRE ANNUEL (FILTRES MULTI-CHOIX, RECHERCHE INTELLIGENTE, AUTO-REMPLISSAGE, LIGNE FIXE, COLONNES & IMPRESSION/CACHET) ===
(function() {
  const st141 = document.createElement('style');
  st141.id = 'v141-inv-css';
  st141.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v141-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 8px 10px; margin-bottom: 10px;
    }
    .v141-smart-bar input[type="text"] {
      flex: 1; min-width: 230px; padding: 6px 10px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 12px; background: #FFFFFF;
    }
    .v141-toggle {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 11.8px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v141-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v141-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 8px 10px; margin-bottom: 10px;
    }
    .v141-col-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .v141-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11.5px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v141-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v141-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v141TblWrap th.v141-st1, #v141TblWrap td.v141-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 92px; max-width: 115px; background: #FFFFFF;
    }
    #v141TblWrap th.v141-st2, #v141TblWrap td.v141-st2 {
      position: sticky; left: 92px; z-index: 4; min-width: 205px; max-width: 260px; background: #FFFFFF;
      box-shadow: 3px 0 6px -2px rgba(15,23,42,0.14);
    }
    #v141TblWrap thead th.v141-st1, #v141TblWrap thead th.v141-st2 {
      z-index: 8; background: #1B263B; color: #FFFFFF;
    }
    #v141TblWrap tbody tr.v141-match > td { background: #EFF6FF !important; }
    #v141TblWrap tbody tr.v141-sel > td,
    #v141TblWrap tbody tr.v141-sel > td.v141-st1,
    #v141TblWrap tbody tr.v141-sel > td.v141-st2 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }

    .v141-pin {
      display: none; align-items: center; justify-content: space-between; gap: 10px;
      padding: 6px 12px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.8px; font-weight: 700; color: #78350F;
    }
    .v141-pin.top { margin-bottom: 6px; }
    .v141-pin.bot { margin-top: 6px; }

    .v141-th-wrap { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .v141-th-sort { cursor: pointer; }
    .v141-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 5px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10.5px; cursor: pointer; line-height: 1.2;
    }
    .v141-th-flt:hover, .v141-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v141ColMenu {
      position: fixed; z-index: 12500; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 290px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v141-dd-list {
      max-height: 215px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v141-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v141-dd-item:hover { background: #EFF6FF; }
    .v141-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st141);

  const STAMP_STORAGE_KEY = 'el_houda_stamp_config_v141';
  function _getStampCfg() {
    try {
      const raw = localStorage.getItem(STAMP_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      enabled: true,
      authorizedRoles: ['DIRECTEUR'],
      label: 'SARL EL HOUDA TRANS — DIRECTION / VISA',
      position: 'bottom-right', // bottom-right | bottom-left | top-right
      scale: 100,
      companyName: 'SARL EL HOUDA TRANS',
      companySub: 'Location Engins & Transport • Zone Industrielle Hassi Messaoud • RC / NIF / AI / RIB',
      transferredFrom: ''
    };
  }
  function _saveStampCfg(cfg) {
    try { localStorage.setItem(STAMP_STORAGE_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  let _invSessions = [];
  let _invSessFilters = {};
  let _invSessSort = { key: 'code_inv', dir: -1 };

  let _invLinesCache = [];
  let _invActiveMeta = null;
  let _invLineFilters = {};
  let _invLineSort = { key: 'code_piece', dir: 1 };
  let _invSmartQ = '';
  let _invSmartFilter = true;
  let _invSelectedId = null;
  let _invMenuCtx = null;

  const SESS_COLS = [
    { key: 'code_inv', label: 'Code', type: 'ref' },
    { key: 'libelle', label: 'Libellé', type: 'text' },
    { key: 'date_creation', label: 'Date', type: 'date' },
    { key: 'zone_filtre', label: 'Zone', type: 'cat' },
    { key: 'total_articles', label: 'Articles', type: 'num' },
    { key: 'total_ecart_val', label: 'Valeur Écart (DA)', type: 'num' },
    { key: 'statut', label: 'Statut', type: 'status' }
  ];

  const INV_LINE_COLS = [
    { key: 'code_piece', label: 'Code', type: 'ref', st: 1, visible: true },
    { key: 'designation', label: 'Désignation', type: 'text', st: 2, visible: true },
    { key: 'zone', label: 'Zone / Magasin', type: 'cat', visible: true },
    { key: 'stock_theorique', label: 'Stock Théorique', type: 'num', visible: true },
    { key: 'stock_physique', label: 'Stock Physique', type: 'num', visible: true },
    { key: 'ecart', label: 'Écart', type: 'num', visible: true },
    { key: 'pu_da', label: 'P.U CUMP (DA)', type: 'num', visible: true },
    { key: 'valeur_ecart', label: 'Val. Écart (DA)', type: 'num', visible: true },
    { key: 'observation', label: 'Observation', type: 'text', visible: true }
  ];

  function _normTxt(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function _matchesInvSmart(lg, qRaw) {
    const q = _normTxt(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _normTxt([lg.code_piece, lg.designation, lg.zone, lg.observation].join(' '));
    return toks.every(t => hay.includes(t));
  }

  function _lineCellStr(lg, col) {
    if (col.type === 'num') return fmt(Number(lg[col.key] || 0));
    const s = String(lg[col.key] ?? '').trim();
    return s || '-';
  }

  function _sessCellStr(sRow, col) {
    if (col.type === 'num') return fmt(Number(sRow[col.key] || 0));
    const s = String(sRow[col.key] ?? '').trim();
    return s || '-';
  }

  window.v141SortSess = function(key) {
    if (_invSessSort.key === key) _invSessSort.dir *= -1;
    else { _invSessSort.key = key; _invSessSort.dir = 1; }
    _renderInvSessionsTable();
  };

  window.v141SortLines = function(key) {
    if (_invLineSort.key === key) _invLineSort.dir *= -1;
    else { _invLineSort.key = key; _invLineSort.dir = 1; }
    window.renderInvLines();
  };

  window.v141ToggleColPanel = function() {
    const p = document.getElementById('v141ColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderInvColChips();
  };

  window.v141ToggleLineColVis = function(idx, checked) {
    if (INV_LINE_COLS[idx]) INV_LINE_COLS[idx].visible = !!checked;
    _renderInvColChips();
    window.renderInvLines();
  };

  window.v141ShowAllLineCols = function() {
    INV_LINE_COLS.forEach(c => { c.visible = true; });
    _renderInvColChips();
    window.renderInvLines();
  };

  function _renderInvColChips() {
    const box = document.getElementById('v141ColChips');
    if (!box) return;
    box.innerHTML = INV_LINE_COLS.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v141-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v141ToggleLineColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  window.v141OpenColMenu = function(scope, colKey, btnEl) {
    let menu = document.getElementById('v141ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v141ColMenu';
      document.body.appendChild(menu);
    }
    if (_invMenuCtx && _invMenuCtx.scope === scope && _invMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _invMenuCtx = null;
      return;
    }
    const cols = scope === 'sess' ? SESS_COLS : INV_LINE_COLS;
    const src = scope === 'sess' ? _invSessions : _invLinesCache;
    const col = cols.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set(src.map(r => scope === 'sess' ? _sessCellStr(r, col) : _lineCellStr(r, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const fMap = scope === 'sess' ? _invSessFilters : _invLineFilters;
    const curSet = fMap[colKey] || new Set();
    _invMenuCtx = { scope, colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v141ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v141MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v141-dd-list" id="v141MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v141-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v141ClearMenuFilter()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v141ApplyMenuFilter()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 305, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v141MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v141-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v141ApplyMenuFilter = function() {
    const menu = document.getElementById('v141ColMenu');
    if (!menu || !_invMenuCtx) return;
    const { scope, colKey, values } = _invMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v141MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    const fMap = scope === 'sess' ? _invSessFilters : _invLineFilters;
    if (chosen.size > 0) fMap[colKey] = chosen;
    else delete fMap[colKey];
    menu.style.display = 'none';
    _invMenuCtx = null;
    if (scope === 'sess') _renderInvSessionsTable();
    else window.renderInvLines();
  };

  window.v141ClearMenuFilter = function() {
    const menu = document.getElementById('v141ColMenu');
    if (_invMenuCtx) {
      const fMap = _invMenuCtx.scope === 'sess' ? _invSessFilters : _invLineFilters;
      delete fMap[_invMenuCtx.colKey];
      if (_invMenuCtx.scope === 'sess') _renderInvSessionsTable();
      else window.renderInvLines();
    }
    if (menu) menu.style.display = 'none';
    _invMenuCtx = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v141ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v141ColMenu') || e.target.closest('.v141-th-flt')) return;
    menu.style.display = 'none';
    _invMenuCtx = null;
  }, true);

  function _renderInvSessionsTable() {
    const thead = document.getElementById('v141SessHead');
    const tbody = document.getElementById('v141SessBody');
    if (!thead || !tbody) return;

    thead.innerHTML = `<tr>
      ${SESS_COLS.map(c => {
        const cnt = (_invSessFilters[c.key] && _invSessFilters[c.key].size) ? _invSessFilters[c.key].size : 0;
        const arr = _invSessSort.key === c.key ? (_invSessSort.dir === 1 ? '▲' : '▼') : '⇅';
        return `<th class="${c.type === 'num' ? 'num' : ''}">
          <span class="v141-th-wrap">
            <span class="v141-th-sort" onclick="v141SortSess('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v141-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v141OpenColMenu('sess','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Actions</th>
    </tr>`;

    let rows = (_invSessions || []).filter(sRow => {
      for (const c of SESS_COLS) {
        const set = _invSessFilters[c.key];
        if (set && set.size > 0 && !set.has(_sessCellStr(sRow, c))) return false;
      }
      return true;
    });

    const sp = SESS_COLS.find(c => c.key === _invSessSort.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_invSessSort.key] || 0) - Number(b[_invSessSort.key] || 0)) * _invSessSort.dir;
      return String(a[_invSessSort.key] ?? '').localeCompare(String(b[_invSessSort.key] ?? ''), 'fr', { numeric: true }) * _invSessSort.dir;
    });

    tbody.innerHTML = rows.length ? rows.map(i => `<tr>
      <td><b>${i.code_inv}</b></td>
      <td>${i.libelle}</td>
      <td>${i.date_creation}</td>
      <td>${i.zone_filtre}</td>
      <td class="ctr">${i.total_articles}</td>
      <td class="num"><b>${fmt(i.total_ecart_val)}</b></td>
      <td><span class="bdg ${i.statut === 'EN COURS' ? 'bdg-warn' : 'bdg-ok'}">${i.statut}</span></td>
      <td style="white-space:nowrap">
        <button type="button" class="btn btn-primary btn-sm" onclick="openInv(${i.id})">Ouvrir / Compter</button>
        <button type="button" class="btn btn-gold btn-sm" onclick="v141OpenPrintStudio(${i.id})">Impression &amp; Cachet</button>
        <a class="btn btn-ghost btn-sm" href="/api/export/inventaire_${i.id}" style="text-decoration:none">CSV</a>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="ctr">Aucune session d\'inventaire trouvée.</td></tr>';
  }

  function _updateInvBidirectionalPins() {
    const topPin = document.getElementById('v141PinTop');
    const botPin = document.getElementById('v141PinBot');
    const wrap = document.getElementById('v141TblWrap');
    if (!topPin || !botPin || !wrap) return;

    if (!_invSelectedId) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const lg = (_invLinesCache || []).find(x => Number(x.id) === Number(_invSelectedId));
    const tr = document.querySelector(`#invLinesBody tr[data-inv-line-id="${_invSelectedId}"]`);
    if (!lg || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const infoTxt = `${lg.code_piece} — ${lg.designation} | Théorique: ${lg.stock_theorique} | Physique: ${lg.stock_physique} | Écart: ${lg.ecart}`;

    if (rRect.bottom < wRect.top + 28) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>Ligne sélectionnée (au-dessus) : <b>${infoTxt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v141ScrollToInvLine()">Revenir à la ligne</button>`;
    } else {
      topPin.style.display = 'none';
    }

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>Ligne sélectionnée (en dessous) : <b>${infoTxt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v141ScrollToInvLine()">Revenir à la ligne</button>`;
    } else {
      botPin.style.display = 'none';
    }
  }

  window.v141ScrollToInvLine = function() {
    if (!_invSelectedId) return;
    const tr = document.querySelector(`#invLinesBody tr[data-inv-line-id="${_invSelectedId}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateInvBidirectionalPins, 120);
    }
  };

  window.v141SelectInvLine = function(lid) {
    const lg = (_invLinesCache || []).find(x => Number(x.id) === Number(lid));
    if (!lg) return;
    _invSelectedId = Number(lg.id);
    document.querySelectorAll('#invLinesBody tr.v141-sel').forEach(r => r.classList.remove('v141-sel'));
    const cur = document.querySelector(`#invLinesBody tr[data-inv-line-id="${lg.id}"]`);
    if (cur) cur.classList.add('v141-sel');

    if (document.getElementById('v141EditLineId')) document.getElementById('v141EditLineId').value = lg.id;
    if (document.getElementById('v141EditCodeDes')) document.getElementById('v141EditCodeDes').value = `${lg.code_piece} — ${lg.designation}`;
    if (document.getElementById('v141EditTheo')) document.getElementById('v141EditTheo').value = lg.stock_theorique ?? 0;
    if (document.getElementById('v141EditPhys')) document.getElementById('v141EditPhys').value = lg.stock_physique ?? 0;
    if (document.getElementById('v141EditObs')) document.getElementById('v141EditObs').value = lg.observation || '';
    _updateInvBidirectionalPins();
  };

  window.v141SaveSelectedFormLine = async function() {
    const lid = Number(document.getElementById('v141EditLineId')?.value || 0);
    if (!lid || !_invActiveMeta) return toast('Sélectionnez une ligne dans le tableau d\'abord', true);
    const phys = Number(document.getElementById('v141EditPhys')?.value || 0);
    const obs = document.getElementById('v141EditObs')?.value || '';
    const lg = _invLinesCache.find(x => Number(x.id) === lid);
    if (lg) {
      lg.stock_physique = phys;
      lg.ecart = Number((phys - Number(lg.stock_theorique || 0)).toFixed(2));
      lg.valeur_ecart = Number((lg.ecart * Number(lg.pu_da || 0)).toFixed(2));
      lg.observation = obs;
    }
    await api(`/api/inventaires/${_invActiveMeta.id}/ligne`, 'POST', { id: lid, stock_physique: phys, observation: obs });
    toast('Ligne d\'inventaire enregistrée');
    window.renderInvLines();
  };

  window.renderInvLines = function() {
    const thead = document.getElementById('v141InvLinesHead');
    const tbody = document.getElementById('invLinesBody');
    if (!thead || !tbody) return;

    const onlyDiff = !!document.getElementById('invOnlyDiff')?.checked;
    const isClosed = !_invActiveMeta || _invActiveMeta.statut !== 'EN COURS';
    const visCols = INV_LINE_COLS.filter(c => c.visible !== false);

    thead.innerHTML = `<tr>${visCols.map(c => {
      const cnt = (_invLineFilters[c.key] && _invLineFilters[c.key].size) ? _invLineFilters[c.key].size : 0;
      const arr = _invLineSort.key === c.key ? (_invLineSort.dir === 1 ? '▲' : '▼') : '⇅';
      const stCls = c.st ? `v141-st${c.st}` : '';
      return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
        <span class="v141-th-wrap">
          <span class="v141-th-sort" onclick="v141SortLines('${c.key}')">${c.label} ${arr}</span>
          <button type="button" class="v141-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v141OpenColMenu('lines','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
        </span>
      </th>`;
    }).join('')}</tr>`;

    let rows = (_invLinesCache || []).filter(lg => {
      if (onlyDiff && Math.abs(Number(lg.ecart || 0)) <= 0.0001) return false;
      for (const c of INV_LINE_COLS) {
        const set = _invLineFilters[c.key];
        if (set && set.size > 0 && !set.has(_lineCellStr(lg, c))) return false;
      }
      if (_invSmartQ && _invSmartFilter) {
        if (!_matchesInvSmart(lg, _invSmartQ)) return false;
      }
      return true;
    });

    const sp = INV_LINE_COLS.find(c => c.key === _invLineSort.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_invLineSort.key] || 0) - Number(b[_invLineSort.key] || 0)) * _invLineSort.dir;
      return String(a[_invLineSort.key] ?? '').localeCompare(String(b[_invLineSort.key] ?? ''), 'fr', { numeric: true }) * _invLineSort.dir;
    });

    const calcRows = (_invSmartQ && !_invSmartFilter) ? rows.filter(x => _matchesInvSmart(x, _invSmartQ)) : rows;
    const sumTheo = calcRows.reduce((s, x) => s + Number(x.stock_theorique || 0), 0);
    const sumPhys = calcRows.reduce((s, x) => s + Number(x.stock_physique || 0), 0);
    const sumEcart = calcRows.reduce((s, x) => s + Number(x.ecart || 0), 0);
    const sumValEcart = calcRows.reduce((s, x) => s + Number(x.valeur_ecart || 0), 0);

    const sumBox = document.getElementById('v141InvTotals');
    if (sumBox) {
      sumBox.innerHTML = `Lignes : <b>${calcRows.length} / ${(_invLinesCache || []).length}</b> &nbsp;|&nbsp; Théorique : <b>${fmt(sumTheo)} u.</b> &nbsp;|&nbsp; Physique : <b>${fmt(sumPhys)} u.</b> &nbsp;|&nbsp; Écart : <b>${sumEcart > 0 ? '+' : ''}${fmt(sumEcart)} u.</b> &nbsp;|&nbsp; Valeur Écart : <b>${fmt(sumValEcart)} DA</b>`;
    }

    tbody.innerHTML = rows.map(lg => {
      const ec = Number(lg.ecart || 0);
      const cls = ec === 0 ? 'bdg-ok' : (ec < 0 ? 'bdg-err' : 'bdg-info');
      const isSel = _invSelectedId && Number(lg.id) === Number(_invSelectedId);
      const isMatch = (_invSmartQ && !_invSmartFilter) && _matchesInvSmart(lg, _invSmartQ);
      const trCls = [isSel ? 'v141-sel' : '', isMatch ? 'v141-match' : ''].filter(Boolean).join(' ');

      const cells = visCols.map(c => {
        const stCls = c.st ? `v141-st${c.st}` : '';
        if (c.key === 'code_piece') return `<td class="${stCls}"><b>${lg.code_piece}</b></td>`;
        if (c.key === 'designation') return `<td class="${stCls}">${lg.designation}</td>`;
        if (c.key === 'zone') return `<td>${lg.zone || '-'}</td>`;
        if (c.key === 'stock_theorique') return `<td class="num">${lg.stock_theorique ?? 0}</td>`;
        if (c.key === 'stock_physique') return `<td class="num" onclick="event.stopPropagation()"><input type="number" step="any" style="width:88px;text-align:right" value="${lg.stock_physique ?? 0}" ${isClosed ? 'disabled' : ''} onchange="saveInvLine(${lg.id}, this.value)"></td>`;
        if (c.key === 'ecart') return `<td class="num"><span class="bdg ${cls}">${ec > 0 ? '+' : ''}${ec}</span></td>`;
        if (c.key === 'pu_da') return `<td class="num">${fmt(lg.pu_da)}</td>`;
        if (c.key === 'valeur_ecart') return `<td class="num"><b>${fmt(lg.valeur_ecart)}</b></td>`;
        if (c.key === 'observation') return `<td onclick="event.stopPropagation()"><input type="text" value="${String(lg.observation || '').replace(/"/g, '&quot;')}" placeholder="Observation / ملاحظة..." ${isClosed ? 'disabled' : ''} onchange="saveInvObs(${lg.id}, this.value)"></td>`;
        return `<td>${lg[c.key] ?? ''}</td>`;
      }).join('');

      return `<tr data-inv-line-id="${lg.id}" class="${trCls}" style="cursor:pointer" onclick="v141SelectInvLine(${lg.id})">${cells}</tr>`;
    }).join('') || `<tr><td colspan="${visCols.length || 1}" class="ctr">Aucune ligne d'inventaire</td></tr>`;

    _updateInvBidirectionalPins();
  };

  // Print, Layout, Parties & Stamp Studio for Inventaire Annuel (and shareable stamp config)
  window.v141OpenPrintStudio = async function(invId = null) {
    const targetId = invId || (_invActiveMeta && _invActiveMeta.id) || (_invSessions[0] && _invSessions[0].id);
    if (!targetId) return toast('Créez ou sélectionnez une session d\'inventaire', true);
    const res = await api(`/api/inventaires/${targetId}`);
    const inv = res.inventaire;
    const lignes = res.lignes || [];
    const stampCfg = _getStampCfg();
    const curRole = (typeof SESSION !== 'undefined' && SESSION.role) ? String(SESSION.role).toUpperCase() : 'UTILISATEUR';
    const canStamp = (stampCfg.authorizedRoles || ['DIRECTEUR']).includes(curRole) || curRole === 'DIRECTEUR';

    const clients = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.clients)) ? CACHE.clients : [];
    const fourns = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.fournisseurs)) ? CACHE.fournisseurs : [];
    const sts = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.sous_traitants)) ? CACHE.sous_traitants : [];

    document.getElementById('v141PrintModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v141PrintModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:12600;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:16px;width:720px;max-width:96vw;max-height:90vh;overflow:auto;box-shadow:0 22px 50px rgba(0,0,0,.35);font-size:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px;color:#0F172A">Impression A4, Informations &amp; Cachet — ${inv.code_inv}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v141PrintModal').remove()">✕</button>
        </div>

        <div class="form-grid">
          <div>
            <label>MODÈLE D'IMPRESSION</label>
            <select id="v141PrtMode">
              <option value="PV_COMPLET">PV d'Inventaire Officiel (Complet)</option>
              <option value="ECARTS_SEULS">État des Écarts Uniquement</option>
              <option value="SYNTHESE">Synthèse Financière &amp; Quantités</option>
            </select>
          </div>
          <div>
            <label>ORIENTATION PAGE</label>
            <select id="v141PrtOrient">
              <option value="landscape">Paysage (A4)</option>
              <option value="portrait">Portrait (A4)</option>
            </select>
          </div>
          <div style="grid-column:span 2">
            <label>TITRE DE LA DOCUMENT</label>
            <input type="text" id="v141PrtTitle" value="PROCÈS-VERBAL D'INVENTAIRE — ${inv.code_inv} (${inv.libelle})">
          </div>
          <div style="grid-column:span 2">
            <label>SOCIÉTÉ (MODIFIABLE)</label>
            <input type="text" id="v141PrtCoName" value="${String(stampCfg.companyName || 'SARL EL HOUDA TRANS').replace(/"/g, '&quot;')}">
          </div>
          <div style="grid-column:span 2">
            <label>COORDONNÉES / MENTIONS LÉGALES SOCIÉTÉ</label>
            <input type="text" id="v141PrtCoSub" value="${String(stampCfg.companySub || '').replace(/"/g, '&quot;')}">
          </div>
          <div>
            <label>CLIENT (RÉFÉRENCE OPTIONNELLE)</label>
            <select id="v141PrtCli"><option value="">-- Aucun --</option>${clients.map(c => `<option value="${String(c.nom||'').replace(/"/g,'&quot;')}">${c.nom}</option>`).join('')}</select>
          </div>
          <div>
            <label>FOURNISSEUR (RÉFÉRENCE OPTIONNELLE)</label>
            <select id="v141PrtFrn"><option value="">-- Aucun --</option>${fourns.map(f => `<option value="${String(f.nom||'').replace(/"/g,'&quot;')}">${f.nom}</option>`).join('')}</select>
          </div>
          <div>
            <label>SOUS-TRAITANT (RÉFÉRENCE OPTIONNELLE)</label>
            <select id="v141PrtSt"><option value="">-- Aucun --</option>${sts.map(s => `<option value="${String(s.nom||'').replace(/"/g,'&quot;')}">${s.nom}</option>`).join('')}</select>
          </div>
          <div>
            <label>RÔLES AUTORISÉS AU CACHET</label>
            <select id="v141StampAuthRole">
              <option value="DIRECTEUR" ${(stampCfg.authorizedRoles||['DIRECTEUR'])[0]==='DIRECTEUR'?'selected':''}>DIRECTEUR uniquement</option>
              <option value="DIRECTEUR,COMPTABLE" ${(stampCfg.authorizedRoles||[]).includes('COMPTABLE')?'selected':''}>DIRECTEUR + COMPTABLE</option>
              <option value="TOUS" ${(stampCfg.authorizedRoles||[]).includes('TOUS')?'selected':''}>Tous les utilisateurs connectés</option>
            </select>
          </div>
          <div>
            <label>POSITION DU CACHET</label>
            <select id="v141StampPos">
              <option value="bottom-right" ${stampCfg.position==='bottom-right'?'selected':''}>Bas à droite</option>
              <option value="bottom-left" ${stampCfg.position==='bottom-left'?'selected':''}>Bas à gauche</option>
              <option value="top-right" ${stampCfg.position==='top-right'?'selected':''}>Haut à droite</option>
            </select>
          </div>
          <div>
            <label>TAILLE CACHET (%)</label>
            <input type="number" min="60" max="160" id="v141StampScale" value="${stampCfg.scale || 100}">
          </div>
          <div style="grid-column:span 2">
            <label>LIBELLÉ DU CACHET</label>
            <input type="text" id="v141StampLbl" value="${String(stampCfg.label || 'SARL EL HOUDA TRANS — DIRECTION / VISA').replace(/"/g, '&quot;')}">
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid #E2E8F0">
          <div style="font-size:11.5px;color:${canStamp ? '#15803D' : '#B91C1C'};font-weight:700">
            ${canStamp ? '✔ Cachet actif pour votre rôle (' + curRole + ')' : '🔒 Votre rôle (' + curRole + ') n\'est pas autorisé à apposer le cachet'}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" onclick="v141TransferStampToAllDocs()">Transférer cachet aux autres pages</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="v141SaveStampSettings()">Enregistrer paramètres</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v141ExecuteInvPrint(${inv.id})">Générer A4 / PDF</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    m._inv = inv;
    m._lignes = lignes;
  };

  function _collectStampFormIntoCfg() {
    const prev = _getStampCfg();
    const authSel = document.getElementById('v141StampAuthRole')?.value || 'DIRECTEUR';
    const roles = authSel === 'TOUS' ? ['TOUS'] : authSel.split(',');
    return {
      ...prev,
      enabled: true,
      authorizedRoles: roles,
      label: (document.getElementById('v141StampLbl')?.value || prev.label).trim(),
      position: document.getElementById('v141StampPos')?.value || 'bottom-right',
      scale: Number(document.getElementById('v141StampScale')?.value || 100),
      companyName: (document.getElementById('v141PrtCoName')?.value || 'SARL EL HOUDA TRANS').trim(),
      companySub: (document.getElementById('v141PrtCoSub')?.value || '').trim()
    };
  }

  window.v141SaveStampSettings = function() {
    const cfg = _collectStampFormIntoCfg();
    _saveStampCfg(cfg);
    toast('Paramètres d\'impression et de cachet enregistrés');
  };

  window.v141TransferStampToAllDocs = function() {
    const cfg = _collectStampFormIntoCfg();
    cfg.transferredFrom = 'Inventaire Annuel';
    _saveStampCfg(cfg);
    toast('Configuration du cachet transférée et disponible sur les autres pages');
  };

  window.v141ExecuteInvPrint = function(invId) {
    const m = document.getElementById('v141PrintModal');
    const inv = m?._inv || _invActiveMeta;
    let lignes = m?._lignes || _invLinesCache || [];
    const cfg = _collectStampFormIntoCfg();
    _saveStampCfg(cfg);

    const mode = document.getElementById('v141PrtMode')?.value || 'PV_COMPLET';
    const orient = document.getElementById('v141PrtOrient')?.value || 'landscape';
    const title = document.getElementById('v141PrtTitle')?.value || `INVENTAIRE ${inv?.code_inv || ''}`;
    const cli = document.getElementById('v141PrtCli')?.value || '';
    const frn = document.getElementById('v141PrtFrn')?.value || '';
    const st = document.getElementById('v141PrtSt')?.value || '';

    if (mode === 'ECARTS_SEULS') {
      lignes = lignes.filter(l => Math.abs(Number(l.ecart || 0)) > 0.0001);
    }

    const curRole = (typeof SESSION !== 'undefined' && SESSION.role) ? String(SESSION.role).toUpperCase() : 'UTILISATEUR';
    const allowedRoles = cfg.authorizedRoles || ['DIRECTEUR'];
    const showStamp = cfg.enabled && (allowedRoles.includes('TOUS') || allowedRoles.includes(curRole));

    const posStyle = cfg.position === 'bottom-left'
      ? 'left:20px;bottom:16px;'
      : (cfg.position === 'top-right' ? 'right:20px;top:95px;' : 'right:20px;bottom:16px;');
    const scaleFactor = Math.max(0.6, Math.min(1.6, Number(cfg.scale || 100) / 100));

    const totTheo = lignes.reduce((s, x) => s + Number(x.stock_theorique || 0), 0);
    const totPhys = lignes.reduce((s, x) => s + Number(x.stock_physique || 0), 0);
    const totEc = lignes.reduce((s, x) => s + Number(x.ecart || 0), 0);
    const totVal = lignes.reduce((s, x) => s + Number(x.valeur_ecart || 0), 0);

    const partiesLine = [cli ? `Client : ${cli}` : '', frn ? `Fournisseur : ${frn}` : '', st ? `Sous-Traitant : ${st}` : ''].filter(Boolean).join('  |  ');

    const rowsHtml = mode === 'SYNTHESE'
      ? `<tr><td><b>${inv.code_inv}</b></td><td>${inv.libelle}</td><td>${inv.zone_filtre}</td><td class="num">${fmt(totTheo)}</td><td class="num">${fmt(totPhys)}</td><td class="num">${fmt(totEc)}</td><td class="num"><b>${fmt(totVal)} DA</b></td></tr>`
      : lignes.map(l => `<tr>
          <td><b>${l.code_piece}</b></td>
          <td>${l.designation}</td>
          <td>${l.zone || '-'}</td>
          <td class="num">${l.stock_theorique ?? 0}</td>
          <td class="num">${l.stock_physique ?? 0}</td>
          <td class="num">${l.ecart ?? 0}</td>
          <td class="num">${fmt(l.valeur_ecart)}</td>
          <td>${l.observation || ''}</td>
        </tr>`).join('') +
        `<tr style="background:#EEF2FF;font-weight:800"><td colspan="3">TOTAL (${lignes.length} articles)</td><td class="num">${fmt(totTheo)}</td><td class="num">${fmt(totPhys)}</td><td class="num">${fmt(totEc)}</td><td class="num">${fmt(totVal)} DA</td><td></td></tr>`;

    const w = window.open('', '_blank', 'width=1060,height=780');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${title}</title>
<style>
  @page { size: A4 ${orient}; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 14px; background: #f3f4f6; }
  .sheet { position: relative; background: #fff; margin: 0 auto; padding: 12mm; min-height: 170mm; }
  .no-print { text-align: center; margin-bottom: 10px; }
  .no-print button { background: #1B263B; color: #fff; border: none; padding: 7px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; margin: 0 4px; }
  .lh { display: flex; align-items: center; border-bottom: 2px solid #1B263B; padding-bottom: 8px; margin-bottom: 10px; }
  .lh img { width: 64px; height: 64px; object-fit: contain; margin-right: 12px; }
  .lh-t { flex: 1; text-align: center; }
  .lh-t h1 { margin: 0; font-size: 17px; color: #1B263B; }
  .lh-t p { margin: 2px 0 0; font-size: 11px; color: #475569; }
  .doc-title { background: #1B263B; color: #fff; text-align: center; padding: 6px; font-size: 13px; font-weight: 700; margin-bottom: 8px; }
  .parties { font-size: 11px; color: #1E293B; margin-bottom: 8px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th { background: #1B263B; color: #fff; padding: 5px; border: 1px solid #1B263B; text-align: left; }
  td { border: 1px solid #d1d5db; padding: 4px 5px; }
  .num { text-align: right; white-space: nowrap; }
  .stamp-box {
    position: absolute; ${posStyle}
    transform: scale(${scaleFactor}) rotate(-6deg);
    border: 2.5px solid #1E3A8A; color: #1E3A8A;
    padding: 8px 14px; border-radius: 8px; font-weight: 800;
    font-size: 11px; text-align: center; background: rgba(255,255,255,0.88);
    pointer-events: none;
  }
  @media print { body { background: #fff; padding: 0; } .sheet { padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">Imprimer / PDF A4</button><button onclick="window.close()">Fermer</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>${cfg.companyName}</h1><p>${cfg.companySub}</p></div></div>
    <div class="doc-title">${title}</div>
    ${partiesLine ? `<div class="parties">${partiesLine}</div>` : ''}
    <table><thead><tr>
      <th>Code</th><th>Désignation</th><th>Zone</th><th class="num">Théorique</th><th class="num">Physique</th><th class="num">Écart</th><th class="num">Val. Écart (DA)</th><th>Observation</th>
    </tr></thead><tbody>${rowsHtml}</tbody></table>
    ${showStamp ? `<div class="stamp-box">${cfg.label}<br><span style="font-size:9.5px;font-weight:600">${new Date().toLocaleDateString('fr-FR')}</span></div>` : ''}
  </div>
</body></html>`);
    w.document.close();
  };

  // Rebuild viewInventaire & openInv cleanly
  window.viewInventaire = async function() {
    _invSessFilters = {};
    _invSessions = await api('/api/inventaires');
    const zones = (typeof BOOT !== 'undefined' && BOOT.params && Array.isArray(BOOT.params.ZONE)) ? BOOT.params.ZONE : [];

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Inventaire Annuel &amp; Report Nouvel An</h1>
          <div class="sub">Comparaison Stock Théorique / Physique, calcul des écarts et clôture par le Directeur</div>
        </div>
      </div>

      <div class="card">
        <h3>Démarrer une Nouvelle Session d'Inventaire</h3>
        <div class="form-grid">
          <div><label>LIBELLÉ DE L'INVENTAIRE *</label><input type="text" id="invLib" value="INVENTAIRE DÉBUT D'ANNÉE 2027"></div>
          <div>
            <label>ZONE À INVENTORIER</label>
            <select id="invZone">
              <option value="TOUTES">TOUTES LES ZONES (COMPLET)</option>
              ${zones.map(z => `<option value="${z}">${z}</option>`).join('')}
            </select>
          </div>
        </div>
        <button type="button" class="btn btn-primary" onclick="createInv()">Démarrer l'Inventaire</button>
      </div>

      <div class="card">
        <h3>Sessions d'Inventaire Enregistrées (${_invSessions.length})</h3>
        <div class="tbl-wrap">
          <table class="dt" data-v38-custom="1" data-sort-init="1">
            <thead id="v141SessHead"></thead>
            <tbody id="v141SessBody"></tbody>
          </table>
        </div>
      </div>

      <div id="invDetailBox"></div>
    `;

    _renderInvSessionsTable();
  };

  window.openInv = async function(id) {
    _invLineFilters = {};
    _invSmartQ = '';
    _invSelectedId = null;

    const res = await api(`/api/inventaires/${id}`);
    _invActiveMeta = res.inventaire;
    _invLinesCache = res.lignes || [];
    if (typeof _invActive !== 'undefined') _invActive = _invActiveMeta;
    if (typeof _invLines !== 'undefined') _invLines = _invLinesCache;

    const isClosed = _invActiveMeta.statut !== 'EN COURS';
    const isDir = (typeof SESSION !== 'undefined' && SESSION.role === 'DIRECTEUR');

    document.getElementById('invDetailBox').innerHTML = `
      <div class="card">
        <h3>Comptage : ${_invActiveMeta.code_inv} — ${_invActiveMeta.libelle}
          <div class="actions">
            <button type="button" class="btn btn-gold btn-sm" onclick="v141OpenPrintStudio(${_invActiveMeta.id})">Impression &amp; Cachet A4</button>
            ${!isClosed ? (isDir
              ? `<button type="button" class="btn btn-success btn-sm" onclick="closeInv(${_invActiveMeta.id})">Valider &amp; Clôturer</button>`
              : `<span class="bdg bdg-warn">Clôture réservée au DIRECTEUR</span>`) : ''}
          </div>
        </h3>

        <div class="form-grid" style="background:#F8FAFC;padding:10px;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:10px">
          <input type="hidden" id="v141EditLineId">
          <div style="grid-column:span 2"><label>ARTICLE SÉLECTIONNÉ</label><input type="text" id="v141EditCodeDes" readonly class="ro" placeholder="Cliquez sur une ligne du tableau..."></div>
          <div><label>STOCK THÉORIQUE</label><input type="text" id="v141EditTheo" readonly class="ro"></div>
          <div><label>STOCK PHYSIQUE COMPTÉ</label><input type="number" step="any" id="v141EditPhys" ${isClosed ? 'disabled' : ''}></div>
          <div style="grid-column:span 2"><label>OBSERVATION (OBSERVATION / ملاحظة)</label><input type="text" id="v141EditObs" placeholder="Observation / ملاحظة..." ${isClosed ? 'disabled' : ''}></div>
          <div style="grid-column:span 2;display:flex;gap:8px">
            <button type="button" class="btn btn-primary btn-sm" ${isClosed ? 'disabled' : ''} onclick="v141SaveSelectedFormLine()">Enregistrer la Ligne Sélectionnée</button>
          </div>
        </div>

        <div class="v141-smart-bar">
          <input type="text" id="invQ" placeholder="Recherche intelligente (code, désignation, zone, observation)..." oninput="_invSmartQ=this.value;renderInvLines()">
          <label class="v141-toggle">
            <input type="checkbox" id="v141SmartFilterChk" ${_invSmartFilter ? 'checked' : ''} onchange="_invSmartFilter=this.checked;renderInvLines()">
            <span>Filtrer (sinon surligner)</span>
          </label>
          <label class="v141-toggle">
            <input type="checkbox" id="invOnlyDiff" onchange="renderInvLines()">
            <span>Écarts uniquement</span>
          </label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v141ToggleColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_invLineFilters={};_invSmartQ='';if(document.getElementById('invQ'))document.getElementById('invQ').value='';renderInvLines()">Reset filtres</button>
        </div>

        <div id="v141ColPanel" class="v141-col-panel">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:12px">Afficher / Masquer les colonnes :</b>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v141ShowAllLineCols()">Tout afficher</button>
          </div>
          <div id="v141ColChips" class="v141-col-chips"></div>
        </div>

        <div id="v141InvTotals" style="font-size:12px;color:#1E293B;margin-bottom:8px"></div>

        <div id="v141PinTop" class="v141-pin top"></div>
        <div class="tbl-wrap" id="v141TblWrap" style="max-height:430px">
          <table class="dt" data-v38-custom="1" data-sort-init="1">
            <thead id="v141InvLinesHead"></thead>
            <tbody id="invLinesBody"></tbody>
          </table>
        </div>
        <div id="v141PinBot" class="v141-pin bot"></div>
      </div>
    `;

    const tw = document.getElementById('v141TblWrap');
    if (tw) tw.addEventListener('scroll', _updateInvBidirectionalPins, { passive: true });
    window.addEventListener('scroll', _updateInvBidirectionalPins, { passive: true });

    window.renderInvLines();
  };
})();




// === V144 ENGINE: FLOTTE MATÉRIEL (FILTRES MULTI-CHOIX, RECHERCHE INTELLIGENTE, AUTO-REMPLISSAGE, LIGNE FIXE, COLONNES & IMPRESSION/CACHET) ===
(function() {
  const st143 = document.createElement('style');
  st143.id = 'v143-flotte-css';
  st143.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v143-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 8px 10px; margin-bottom: 10px;
    }
    .v143-smart-bar input[type="text"] {
      flex: 1; min-width: 230px; padding: 6px 10px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 12px; background: #FFFFFF;
    }
    .v143-toggle {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 11.8px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v143-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v143-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 8px 10px; margin-bottom: 10px;
    }
    .v143-col-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .v143-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11.5px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v143-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v143-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v143TblWrap th.v143-st1, #v143TblWrap td.v143-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 82px; max-width: 100px; background: #FFFFFF;
    }
    #v143TblWrap th.v143-st2, #v143TblWrap td.v143-st2 {
      position: sticky; left: 82px; z-index: 4; min-width: 135px; max-width: 175px; background: #FFFFFF;
      box-shadow: 3px 0 6px -2px rgba(15,23,42,0.14);
    }
    #v143TblWrap thead th.v143-st1, #v143TblWrap thead th.v143-st2 {
      z-index: 8; background: #1B263B; color: #FFFFFF;
    }
    #v143TblWrap tbody tr.v143-match > td { background: #EFF6FF !important; }
    #v143TblWrap tbody tr.v143-sel > td,
    #v143TblWrap tbody tr.v143-sel > td.v143-st1,
    #v143TblWrap tbody tr.v143-sel > td.v143-st2 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }

    .v143-pin {
      display: none; align-items: center; justify-content: space-between; gap: 10px;
      padding: 6px 12px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.8px; font-weight: 700; color: #78350F;
    }
    .v143-pin.top { margin-bottom: 6px; }
    .v143-pin.bot { margin-top: 6px; }

    .v143-th-wrap { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .v143-th-sort { cursor: pointer; }
    .v143-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 5px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10.5px; cursor: pointer; line-height: 1.2;
    }
    .v143-th-flt:hover, .v143-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v143ColMenu {
      position: fixed; z-index: 12500; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 290px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v143-dd-list {
      max-height: 215px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v143-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v143-dd-item:hover { background: #EFF6FF; }
    .v143-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st143);

  const STAMP_KEY_143 = 'el_houda_stamp_config_v141';
  function _getStamp143() {
    try {
      const r = localStorage.getItem(STAMP_KEY_143);
      if (r) return JSON.parse(r);
    } catch (e) {}
    return {
      enabled: true,
      authorizedRoles: ['DIRECTEUR'],
      label: 'SARL EL HOUDA TRANS — DIRECTION / VISA',
      position: 'bottom-right',
      scale: 100,
      companyName: 'SARL EL HOUDA TRANS',
      companySub: 'Location Engins & Transport • Hassi Messaoud • RC / NIF / AI / RIB'
    };
  }
  function _saveStamp143(cfg) {
    try { localStorage.setItem(STAMP_KEY_143, JSON.stringify(cfg)); } catch (e) {}
  }

  let _flCache = [];
  let _flFilters = {};
  let _flSort = { key: 'code', dir: 1 };
  let _flSmartQ = '';
  let _flSmartFilter = true;
  let _flSelectedId = null;
  let _flIncludeInternal = false;
  const _INTERNAL_IMMATS = new Set(['MAGASIN', 'ATELIER', 'CAISSE PERSONNELLE', 'PARC AUTO', 'PARC ENGINS', 'ADMIN', 'BASE HMD']);
  function _isInternalSiteRow(x) {
    const st = String(x.statut || '').trim().toUpperCase();
    const pr = String(x.propriete || '').trim().toUpperCase();
    const im = String(x.immatriculation || '').trim().toUpperCase();
    return st === 'INTERNE' || pr.includes('INFRASTRUCTURE') || _INTERNAL_IMMATS.has(im);
  }

  window.v144ToggleInternal = function(checked) {
    _flIncludeInternal = !!checked;
    window.renderFlTable();
  };

  window.v144DeleteFlotteItem = async function(id) {
    const it = (_flCache || []).find(x => Number(x.id) === Number(id));
    if (!it) return;
    const label = `${it.immatriculation || ''} — ${it.nom_complet || it.marque || it.code || ''}`;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer cet élément ?', `Voulez-vous vraiment supprimer « ${label} » ?`, 'danger')
      : confirm(`Supprimer « ${label} » ?`);
    if (!ok) return;
    try {
      await api('/api/flotte/delete', 'POST', { id: it.id });
      toast(`Supprimé : ${label}`);
      if (_flSelectedId === Number(it.id)) _flSelectedId = null;
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      await window.viewFlotte();
    } catch (e) {
      toast(e.message || 'Erreur lors de la suppression', true);
    }
  };

  let _flMenuCtx = null;

  const FL_COLS = [
    { key: 'code', label: 'Code', type: 'ref', st: 1, visible: true },
    { key: 'immatriculation', label: 'Immatriculation', type: 'ref', st: 2, visible: true },
    { key: 'statut', label: 'État', type: 'status', visible: true },
    { key: 'proprietaire_nom', label: 'Propriétaire', type: 'cat', visible: true },
    { key: 'nom_complet', label: 'Nom / Marque', type: 'text', visible: true },
    { key: 'site_actuel', label: 'Site Actuel', type: 'cat', visible: true },
    { key: 'conso_da', label: 'Conso. (DA)', type: 'num', visible: true },
    { key: 'assur_str', label: 'Assurance', type: 'text', visible: true },
    { key: 'ct_str', label: 'Contrôle Tech.', type: 'text', visible: true },
    { key: 'cab_str', label: 'CAB-EX', type: 'text', visible: true },
    { key: 'alerte_globale', label: 'Conformité', type: 'status', visible: true }
  ];

  function _enrichFlItem(x) {
    const conso = Number(x.conso_da ?? x.consommation_da ?? x.total_conso ?? 0);
    const assurStr = x.date_assur ? `${x.date_assur}${x.assur_status?.statut ? ' (' + x.assur_status.statut + ')' : ''}` : '-';
    const ctStr = (x.ct_requis === 0 || String(x.ct_requis) === '0')
      ? 'NON SOUMIS'
      : (x.date_ct ? `${x.date_ct}${x.ct_status?.statut ? ' (' + x.ct_status.statut + ')' : ''}` : '-');
    const cabStr = x.date_cabex ? `${x.date_cabex}${x.cabex_status?.statut ? ' (' + x.cabex_status.statut + ')' : ''}` : '-';
    return { ...x, conso_da: conso, assur_str: assurStr, ct_str: ctStr, cab_str: cabStr };
  }

  function _normFl(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function _matchesFlSmart(x, qRaw) {
    const q = _normFl(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _normFl([x.code, x.immatriculation, x.nom_complet, x.marque, x.proprietaire_nom, x.site_actuel, x.statut, x.alerte_globale].join(' '));
    return toks.every(t => hay.includes(t));
  }

  function _flCellStr(x, col) {
    if (col.type === 'num') return fmt(Number(x[col.key] || 0));
    const s = String(x[col.key] ?? '').trim();
    return s || '-';
  }

  window.v143SortFl = function(key) {
    if (_flSort.key === key) _flSort.dir *= -1;
    else { _flSort.key = key; _flSort.dir = 1; }
    window.renderFlTable();
  };

  window.v143ToggleColPanel = function() {
    const p = document.getElementById('v143ColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderFlColChips();
  };

  window.v143ToggleColVis = function(idx, checked) {
    if (FL_COLS[idx]) FL_COLS[idx].visible = !!checked;
    _renderFlColChips();
    window.renderFlTable();
  };

  window.v143ShowAllCols = function() {
    FL_COLS.forEach(c => { c.visible = true; });
    _renderFlColChips();
    window.renderFlTable();
  };

  function _renderFlColChips() {
    const box = document.getElementById('v143ColChips');
    if (!box) return;
    box.innerHTML = FL_COLS.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v143-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v143ToggleColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  window.v143OpenColMenu = function(colKey, btnEl) {
    let menu = document.getElementById('v143ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v143ColMenu';
      document.body.appendChild(menu);
    }
    if (_flMenuCtx && _flMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _flMenuCtx = null;
      return;
    }
    const col = FL_COLS.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set((_flCache || []).map(x => _flCellStr(x, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = _flFilters[colKey] || new Set();
    _flMenuCtx = { colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v143ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v143MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v143-dd-list" id="v143MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v143-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v143ClearCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v143ApplyCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 305, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v143MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v143-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v143ApplyCol = function() {
    const menu = document.getElementById('v143ColMenu');
    if (!menu || !_flMenuCtx) return;
    const { colKey, values } = _flMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v143MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (chosen.size > 0) _flFilters[colKey] = chosen;
    else delete _flFilters[colKey];
    menu.style.display = 'none';
    _flMenuCtx = null;
    window.renderFlTable();
  };

  window.v143ClearCol = function() {
    const menu = document.getElementById('v143ColMenu');
    if (_flMenuCtx) {
      delete _flFilters[_flMenuCtx.colKey];
      window.renderFlTable();
    }
    if (menu) menu.style.display = 'none';
    _flMenuCtx = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v143ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v143ColMenu') || e.target.closest('.v143-th-flt')) return;
    menu.style.display = 'none';
    _flMenuCtx = null;
  }, true);

  function _updateFlBidirectionalPins() {
    const topPin = document.getElementById('v143PinTop');
    const botPin = document.getElementById('v143PinBot');
    const wrap = document.getElementById('v143TblWrap');
    if (!topPin || !botPin || !wrap) return;

    if (!_flSelectedId) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const it = (_flCache || []).find(x => Number(x.id) === Number(_flSelectedId));
    const tr = document.querySelector(`#flBody tr[data-fl-id="${_flSelectedId}"]`);
    if (!it || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const desc = `${it.immatriculation || it.code || ''} — ${it.nom_complet || it.marque || ''} | Site: ${it.site_actuel || '-'} | État: ${it.statut || '-'}`;

    if (rRect.bottom < wRect.top + 28) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>Engin sélectionné (au-dessus) : <b>${desc}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v143ScrollToFlRow()">Revenir à la ligne</button>`;
    } else {
      topPin.style.display = 'none';
    }

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>Engin sélectionné (en dessous) : <b>${desc}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v143ScrollToFlRow()">Revenir à la ligne</button>`;
    } else {
      botPin.style.display = 'none';
    }
  }

  window.v143ScrollToFlRow = function() {
    if (!_flSelectedId) return;
    const tr = document.querySelector(`#flBody tr[data-fl-id="${_flSelectedId}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateFlBidirectionalPins, 120);
    }
  };

  window.v143SelectAndFillFl = function(id, scrollForm = false) {
    const x = (_flCache || []).find(i => Number(i.id) === Number(id));
    if (!x) return;
    _flSelectedId = Number(x.id);
    document.querySelectorAll('#flBody tr.v143-sel').forEach(r => r.classList.remove('v143-sel'));
    const cur = document.querySelector(`#flBody tr[data-fl-id="${x.id}"]`);
    if (cur) cur.classList.add('v143-sel');

    if (document.getElementById('flId')) document.getElementById('flId').value = x.id;
    if (document.getElementById('flProp')) document.getElementById('flProp').value = x.propriete || 'PROPRE À LA SOCIÉTÉ';
    if (document.getElementById('flPropNom')) document.getElementById('flPropNom').value = x.proprietaire_nom || 'EL HOUDA TRANS';
    if (document.getElementById('flImm')) document.getElementById('flImm').value = x.immatriculation || '';
    if (document.getElementById('flMarq')) document.getElementById('flMarq').value = x.marque || x.nom_complet || '';
    if (document.getElementById('flCap')) document.getElementById('flCap').value = x.capacite || '';
    if (document.getElementById('flSite')) document.getElementById('flSite').value = x.site_actuel || 'BASE HMD';
    if (document.getElementById('flStat')) document.getElementById('flStat').value = x.statut || 'ACTIF';
    if (document.getElementById('flCtReq')) {
      document.getElementById('flCtReq').value = String(x.ct_requis ?? 1);
      if (typeof toggleCTInputs === 'function') toggleCTInputs();
    }
    if (document.getElementById('flCompAss')) document.getElementById('flCompAss').value = x.compagnie_assur || '';
    if (document.getElementById('flNumAss')) document.getElementById('flNumAss').value = x.num_assur || '';
    if (document.getElementById('flAss')) document.getElementById('flAss').value = x.date_assur || '';
    if (document.getElementById('flNumCT')) document.getElementById('flNumCT').value = x.num_ct || '';
    if (document.getElementById('flCT')) document.getElementById('flCT').value = x.date_ct || '';
    if (document.getElementById('flNumCab')) document.getElementById('flNumCab').value = x.num_cabex || '';
    if (document.getElementById('flCab')) document.getElementById('flCab').value = x.date_cabex || '';

    if (scrollForm) {
      const mv = document.getElementById('mainView');
      if (mv) mv.scrollTop = 0;
    }
    _updateFlBidirectionalPins();
  };

  window.v143ResetFlForm = function() {
    _flSelectedId = null;
    if (typeof clearFlForm === 'function') clearFlForm();
    _updateFlBidirectionalPins();
  };

  window.v143PrintFlotteA4 = function() {
    const cfg = _getStamp143();
    const curRole = (typeof SESSION !== 'undefined' && SESSION.role) ? String(SESSION.role).toUpperCase() : 'UTILISATEUR';
    const roles = cfg.authorizedRoles || ['DIRECTEUR'];
    const canStamp = cfg.enabled && (roles.includes('TOUS') || roles.includes(curRole));
    const visCols = FL_COLS.filter(c => c.visible !== false);

    let rows = (_flCache || []).filter(x => {
      if (!_flIncludeInternal && _isInternalSiteRow(x)) return false;
      for (const c of FL_COLS) {
        const set = _flFilters[c.key];
        if (set && set.size > 0 && !set.has(_flCellStr(x, c))) return false;
      }
      if (_flSmartQ && _flSmartFilter && !_matchesFlSmart(x, _flSmartQ)) return false;
      return true;
    });

    const totConso = rows.reduce((s, x) => s + Number(x.conso_da || 0), 0);
    const posStyle = cfg.position === 'bottom-left' ? 'left:20px;bottom:16px;' : (cfg.position === 'top-right' ? 'right:20px;top:95px;' : 'right:20px;bottom:16px;');
    const sc = Math.max(0.6, Math.min(1.6, Number(cfg.scale || 100) / 100));

    const w = window.open('', '_blank', 'width=1060,height=780');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Flotte Matériel A4</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 14px; background: #f3f4f6; }
  .sheet { position: relative; background: #fff; margin: 0 auto; padding: 12mm; min-height: 170mm; }
  .no-print { text-align: center; margin-bottom: 10px; }
  .no-print button { background: #1B263B; color: #fff; border: none; padding: 7px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; margin: 0 4px; }
  .lh { display: flex; align-items: center; border-bottom: 2px solid #1B263B; padding-bottom: 8px; margin-bottom: 10px; }
  .lh img { width: 64px; height: 64px; object-fit: contain; margin-right: 12px; }
  .lh-t { flex: 1; text-align: center; }
  .lh-t h1 { margin: 0; font-size: 17px; color: #1B263B; }
  .doc-title { background: #1B263B; color: #fff; text-align: center; padding: 6px; font-size: 13px; font-weight: 700; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th { background: #1B263B; color: #fff; padding: 4px 5px; border: 1px solid #1B263B; text-align: left; }
  td { border: 1px solid #d1d5db; padding: 3px 5px; }
  .num { text-align: right; white-space: nowrap; }
  .stamp-box { position: absolute; ${posStyle} transform: scale(${sc}) rotate(-6deg); border: 2.5px solid #1E3A8A; color: #1E3A8A; padding: 8px 14px; border-radius: 8px; font-weight: 800; font-size: 11px; text-align: center; background: rgba(255,255,255,0.88); pointer-events: none; }
  @media print { body { background: #fff; padding: 0; } .sheet { padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">Imprimer / PDF A4</button><button onclick="window.close()">Fermer</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>${cfg.companyName || 'SARL EL HOUDA TRANS'}</h1><div style="font-size:11px;color:#475569">${cfg.companySub || ''}</div></div></div>
    <div class="doc-title">ÉTAT DE LA FLOTTE MATÉRIEL &amp; CONFORMITÉ (${rows.length} ENGINS)</div>
    <table><thead><tr>${visCols.map(c => `<th class="${c.type==='num'?'num':''}">${c.label}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(r => `<tr>${visCols.map(c => `<td class="${c.type==='num'?'num':''}">${c.type==='num'?fmt(Number(r[c.key]||0)):(r[c.key]??'')}</td>`).join('')}</tr>`).join('')}
      <tr style="background:#EEF2FF;font-weight:800"><td colspan="${visCols.length}">CONSOMMATION CUMULÉE : ${fmt(totConso)} DA (${rows.length} engins)</td></tr>
    </tbody></table>
    ${canStamp ? `<div class="stamp-box">${cfg.label}<br><span style="font-size:9.5px;font-weight:600">${new Date().toLocaleDateString('fr-FR')}</span></div>` : ''}
  </div>
</body></html>`);
    w.document.close();
  };

  window.renderFlTable = function() {
    const thead = document.getElementById('v143FlHead');
    const tbody = document.getElementById('flBody');
    if (!thead || !tbody) return;

    const visCols = FL_COLS.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_flFilters[c.key] && _flFilters[c.key].size) ? _flFilters[c.key].size : 0;
        const arr = _flSort.key === c.key ? (_flSort.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v143-st${c.st}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
          <span class="v143-th-wrap">
            <span class="v143-th-sort" onclick="v143SortFl('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v143-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v143OpenColMenu('${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    let rows = (_flCache || []).filter(x => {
      if (!_flIncludeInternal && _isInternalSiteRow(x)) return false;
      for (const c of FL_COLS) {
        const set = _flFilters[c.key];
        if (set && set.size > 0 && !set.has(_flCellStr(x, c))) return false;
      }
      if (_flSmartQ && _flSmartFilter && !_matchesFlSmart(x, _flSmartQ)) return false;
      return true;
    });

    const sp = FL_COLS.find(c => c.key === _flSort.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_flSort.key] || 0) - Number(b[_flSort.key] || 0)) * _flSort.dir;
      return String(a[_flSort.key] ?? '').localeCompare(String(b[_flSort.key] ?? ''), 'fr', { numeric: true }) * _flSort.dir;
    });

    const calcRows = (_flSmartQ && !_flSmartFilter) ? rows.filter(x => _matchesFlSmart(x, _flSmartQ)) : rows;
    const totConso = calcRows.reduce((s, x) => s + Number(x.conso_da || 0), 0);
    const sumLbl = document.getElementById('v143FlSummary');
    if (sumLbl) {
      sumLbl.innerHTML = `Engins affichés : <b>${calcRows.length} / ${(_flCache || []).length}</b> &nbsp;|&nbsp; Consommation cumulée : <b>${fmt(totConso)} DA</b>`;
    }

    tbody.innerHTML = rows.map(x => {
      const isSel = _flSelectedId && Number(x.id) === Number(_flSelectedId);
      const isMatch = (_flSmartQ && !_flSmartFilter) && _matchesFlSmart(x, _flSmartQ);
      const trCls = [isSel ? 'v143-sel' : '', isMatch ? 'v143-match' : ''].filter(Boolean).join(' ');
      const stUpper = String(x.statut || 'ACTIF').toUpperCase();
      const stCls = stUpper === 'ACTIF' ? 'bdg-ok' : (stUpper.includes('MAINT') ? 'bdg-warn' : 'bdg-err');
      const alUpper = String(x.alerte_globale || 'CONFORME').toUpperCase();
      const alCls = alUpper === 'CONFORME' ? 'bdg-ok' : (alUpper === 'BIENTÔT' ? 'bdg-warn' : 'bdg-err');

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v143-st${c.st}` : '';
        if (c.key === 'code') return `<td class="${stColCls}"><b>${x.code || ''}</b></td>`;
        if (c.key === 'immatriculation') return `<td class="${stColCls}"><b>${x.immatriculation || ''}</b></td>`;
        if (c.key === 'statut') return `<td><span class="bdg ${stCls}">${stUpper}</span></td>`;
        if (c.key === 'conso_da') return `<td class="num"><b>${fmt(x.conso_da)}</b></td>`;
        if (c.key === 'alerte_globale') return `<td><span class="bdg ${alCls}">${alUpper}</span></td>`;
        return `<td>${x[c.key] ?? '-'}</td>`;
      }).join('');

      return `<tr data-fl-id="${x.id}" class="${trCls}" style="cursor:pointer" onclick="v143SelectAndFillFl(${x.id}, false)">
        ${cells}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v143SelectAndFillFl(${x.id}, true)">Éditer</button>
          <button type="button" class="btn btn-danger btn-sm" title="Supprimer" onclick="v144DeleteFlotteItem(${x.id})">🗑</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 1}" class="ctr">Aucun engin trouvé</td></tr>`;

    _updateFlBidirectionalPins();
  };

  const _origViewFl = window.viewFlotte;
  window.viewFlotte = async function() {
    await _origViewFl();
    _flCache = ((typeof _flList !== 'undefined' && Array.isArray(_flList)) ? _flList : []).map(_enrichFlItem);
    _flFilters = {};
    _flSmartQ = '';
    _flSelectedId = null;

    const tbl = document.querySelector('#mainView table.dt');
    if (tbl) {
      tbl.dataset.v38Custom = '1';
      tbl.dataset.sortInit = '1';
      const oldHead = tbl.querySelector('thead');
      if (oldHead) {
        oldHead.id = 'v143FlHead';
      }
      const wrap = tbl.parentElement;
      if (wrap && !document.getElementById('v143TblWrap')) {
        wrap.id = 'v143TblWrap';
        const topPin = document.createElement('div');
        topPin.id = 'v143PinTop';
        topPin.className = 'v143-pin top';
        const botPin = document.createElement('div');
        botPin.id = 'v143PinBot';
        botPin.className = 'v143-pin bot';
        wrap.parentNode.insertBefore(topPin, wrap);
        wrap.insertAdjacentElement('afterend', botPin);
        wrap.addEventListener('scroll', _updateFlBidirectionalPins, { passive: true });
      }

      const card = tbl.closest('.card');
      if (card && !document.getElementById('v143SmartBar')) {
        const sBar = document.createElement('div');
        sBar.id = 'v143SmartBar';
        sBar.className = 'v143-smart-bar';
        sBar.innerHTML = `
          <input type="text" id="v143SmartInput" placeholder="Recherche intelligente (code, immatriculation, marque, propriétaire, site, état)..." oninput="_flSmartQ=this.value;renderFlTable()">
          <label class="v143-toggle">
            <input type="checkbox" ${_flSmartFilter ? 'checked' : ''} onchange="_flSmartFilter=this.checked;renderFlTable()">
            <span>Filtrer (sinon surligner)</span>
          </label>
          <label class="v143-toggle">
            <input type="checkbox" id="v144InclIntChk" ${_flIncludeInternal ? 'checked' : ''} onchange="v144ToggleInternal(this.checked)">
            <span>Inclure sites / internes</span>
          </label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v143ToggleColPanel()">Colonnes</button>
          <button type="button" class="btn btn-gold btn-sm" onclick="v143PrintFlotteA4()">Impression &amp; Cachet A4</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_flFilters={};_flSmartQ='';if(document.getElementById('v143SmartInput'))document.getElementById('v143SmartInput').value='';renderFlTable()">Reset filtres</button>
        `;
        const colPanel = document.createElement('div');
        colPanel.id = 'v143ColPanel';
        colPanel.className = 'v143-col-panel';
        colPanel.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:12px">Afficher / Masquer les colonnes :</b>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v143ShowAllCols()">Tout afficher</button>
          </div>
          <div id="v143ColChips" class="v143-col-chips"></div>
        `;
        const sumBar = document.createElement('div');
        sumBar.id = 'v143FlSummary';
        sumBar.style.cssText = 'font-size:12px;color:#1E293B;margin-bottom:8px;';

        card.insertBefore(sBar, card.firstChild);
        card.insertBefore(colPanel, sumBar.nextSibling || sBar.nextSibling);
        sBar.insertAdjacentElement('afterend', colPanel);
        colPanel.insertAdjacentElement('afterend', sumBar);
      }
    }

    window.addEventListener('scroll', _updateFlBidirectionalPins, { passive: true });
    window.renderFlTable();
  };
})();





// === NAMESPACE REGISTRATION: window.ElHoudaERP.magasin ===
(function() {
  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.magasin = {
    viewStock,
    viewArchiveStock,
    viewInventaire,
    viewFlotte
  };
})();




// === FLOTTE COMPLIANCE ALERTS (VALIDE / BIENTÔT EXPIRÉ / EXPIRÉ) & FRENCH A4 PRINT ===
(function() {
  function _formatComplianceLabel(stObj, dateStr) {
    if (!stObj) return '<span class="bdg bdg-muted">Non renseigné</span>';
    const st = String(stObj.statut || '').toUpperCase();
    const j = stObj.jours;
    if (st === 'NON SOUMIS') return '<span class="bdg bdg-muted">Non soumis</span>';
    if (st === 'NON RENSEIGNÉ') return '<span class="bdg bdg-muted">Non renseigné</span>';
    if (st === 'EXPIRÉ') {
      const dTxt = dateStr ? ` (${dateStr})` : '';
      const jTxt = (j !== null && j !== undefined) ? ` • ${Math.abs(j)}j` : '';
      return `<span class="bdg bdg-err" title="Document expiré">Expiré${dTxt}${jTxt}</span>`;
    }
    if (st === 'BIENTÔT') {
      const jTxt = (j !== null && j !== undefined) ? ` (${j}j)` : '';
      return `<span class="bdg bdg-warn" title="Échéance proche">Bientôt expiré • ${dateStr || ''}${jTxt}</span>`;
    }
    if (st === 'VALIDE') {
      return `<span class="bdg bdg-ok" title="Document valide">Valide • ${dateStr || ''}</span>`;
    }
    return `<span class="bdg bdg-warn">${st}</span>`;
  }

  function _globalComplianceBadge(alerteGlobale) {
    const a = String(alerteGlobale || '').toUpperCase();
    if (a === 'EXPIRÉ') return '<span class="bdg bdg-err">Expiré</span>';
    if (a === 'BIENTÔT') return '<span class="bdg bdg-warn">Bientôt expiré</span>';
    if (a === 'CONFORME') return '<span class="bdg bdg-ok">Valide</span>';
    if (a === 'INTERNE') return '<span class="bdg bdg-muted">Interne</span>';
    return '<span class="bdg bdg-muted">Incomplet</span>';
  }

  // Wrap renderFlTable so Assurance, Contrôle Technique, CAB-EX, and Conformité columns always display explicit French status badges
  if (typeof window.renderFlTable === 'function') {
    const _prevRenderFlTable = window.renderFlTable;
    window.renderFlTable = function(...args) {
      _prevRenderFlTable.apply(this, args);
      const tbody = document.getElementById('flBody');
      const thead = document.getElementById('v143FlHead') || tbody?.closest('table')?.querySelector('thead');
      if (!tbody || !thead) return;

      const headers = Array.from(thead.querySelectorAll('th')).map(th => th.textContent.replace(/[⇅▲▼▾()0-9]/g, '').trim().toUpperCase());
      const idxAssur = headers.findIndex(h => h.includes('ASSURANCE'));
      const idxCT = headers.findIndex(h => h.includes('CONTRÔLE') || h.includes('CONTROLE'));
      const idxCab = headers.findIndex(h => h.includes('CAB'));
      const idxConf = headers.findIndex(h => h.includes('CONFORMIT'));

      const listRef = (typeof _flList !== 'undefined' && Array.isArray(_flList)) ? _flList : [];
      tbody.querySelectorAll('tr[data-fl-id]').forEach(tr => {
        const fid = Number(tr.getAttribute('data-fl-id'));
        const item = listRef.find(x => Number(x.id) === fid);
        if (!item) return;
        const tds = tr.children;
        if (idxAssur >= 0 && tds[idxAssur]) tds[idxAssur].innerHTML = _formatComplianceLabel(item.assur_status, item.date_assur);
        if (idxCT >= 0 && tds[idxCT]) tds[idxCT].innerHTML = _formatComplianceLabel(item.ct_status, item.date_ct);
        if (idxCab >= 0 && tds[idxCab]) tds[idxCab].innerHTML = _formatComplianceLabel(item.cabex_status, item.date_cabex);
        if (idxConf >= 0 && tds[idxConf]) tds[idxConf].innerHTML = _globalComplianceBadge(item.alerte_globale);
      });
    };
  }

  // Enhance viewFlotte with urgent compliance alert banner at top when any machine has Expiré or Bientôt expiré documents
  if (typeof window.viewFlotte === 'function') {
    const _prevViewFlotte = window.viewFlotte;
    window.viewFlotte = async function(...args) {
      await _prevViewFlotte.apply(this, args);
      const mv = document.getElementById('mainView');
      const listRef = (typeof _flList !== 'undefined' && Array.isArray(_flList)) ? _flList : [];
      const expCount = listRef.filter(x => String(x.alerte_globale || '').toUpperCase() === 'EXPIRÉ').length;
      const soonCount = listRef.filter(x => String(x.alerte_globale || '').toUpperCase() === 'BIENTÔT').length;
      const validCount = listRef.filter(x => String(x.alerte_globale || '').toUpperCase() === 'CONFORME').length;

      if (mv && !document.getElementById('ehtFlotteComplianceBanner')) {
        const banner = document.createElement('div');
        banner.id = 'ehtFlotteComplianceBanner';
        banner.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:8px;padding:9px 14px;margin-bottom:12px;font-size:12.5px;';
        banner.innerHTML = `
          <div>
            <b>Conformité Réglementaire Flotte (${listRef.length} engins) :</b>
            <span class="bdg bdg-ok" style="margin-left:6px">Valide : ${validCount}</span>
            <span class="bdg bdg-warn" style="margin-left:6px">Bientôt expiré : ${soonCount}</span>
            <span class="bdg bdg-err" style="margin-left:6px">Expiré : ${expCount}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('LISTE_FLOTTE','TOUS')">Imprimer État Flotte A4</button>
          </div>
        `;
        const hdr = mv.querySelector('.view-header');
        if (hdr) hdr.insertAdjacentElement('afterend', banner);
      }
    };
  }
})();

