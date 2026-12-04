/* ============================================================================
   SARL EL HOUDA TRANS — ERP
   Module: static/js/finance.js (Commercial & Finance : Fournisseurs, Sous-Traitants, Clients, Factures, Contrats, Pointage ENTP, Caisse Admin)
   ============================================================================ */


// ============================================================================
// 10. FOURNISSEURS & ÉTAT FOURNISSEUR (PAIEMENT INTELLIGENT)
// ============================================================================
async function viewFournisseurs() {
  const list = await api('/api/fournisseurs');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Répertoire Fournisseurs (${list.length})</h1></div><div class="actions"><button class="btn btn-gold" onclick="printDoc('RECAP_FRN','2026')">🖨️ Imprimer Récap Fournisseurs A4</button></div></div>
    <div class="card">
      <h3>Ajouter un Fournisseur</h3>
      <div class="form-grid">
        <div><label>PRÉFIXE (EX: HF)</label><input type="text" id="fnPref"></div>
        <div><label>NOM FOURNISSEUR *</label><input type="text" id="fnNom"></div>
        <div><label>TÉLÉPHONE</label><input type="text" id="fnTel"></div>
        <div><label>ADRESSE</label><input type="text" id="fnAdr" value="HASSI MESSAOUD"></div>
        <div><label>NIF / RC</label><input type="text" id="fnNif"></div>
      </div>
      <button class="btn btn-primary" onclick="saveFourn()">💾 Enregistrer Fournisseur</button>
    </div>
    <div class="card">
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Fournisseur</th><th class="num">Total Achats</th><th class="num">Total Payé</th><th class="num">Reste à Payer</th><th>BR Non Payés</th><th>Action</th>
      </tr></thead><tbody>
        ${list.map(f => `<tr>
          <td><b>${f.code_prefixe}</b></td><td>${f.nom}</td><td class="num">${fmt(f.total_achats)}</td><td class="num">${fmt(f.total_paye)}</td>
          <td class="num"><b>${fmt(f.reste_a_payer)}</b></td><td class="ctr">${f.br_non_payes}</td>
          <td><button class="btn btn-primary btn-sm" onclick="navTo('etat_fournisseur','${f.nom.replace(/'/g,"\\'")}')">État &amp; Payer</button> <button class="btn btn-ghost btn-sm" onclick="showOpsModal('fourn','${f.nom.replace(/'/g,"\\'")}')">📜 Détail</button> <button class="btn btn-gold btn-sm" title="Imprimer l'état de ce fournisseur" onclick="printDoc('ETAT_FRN','${f.nom.replace(/'/g,"\\'")}')">🖨️</button></td>
        </tr>`).join('')}
      </tbody></table></div>
    </div>`;
}
async function saveFourn() {
  try {
    await api('/api/fournisseurs', 'POST', { code_prefixe: document.getElementById('fnPref').value, nom: document.getElementById('fnNom').value, telephone: document.getElementById('fnTel').value, adresse: document.getElementById('fnAdr').value, nif_rc: document.getElementById('fnNif').value });
    toast('Fournisseur enregistré'); await viewFournisseurs();
  } catch (e) { toast(e.message, true); }
}

async function viewEtatFournisseur(initNom = null) {
  const list = CACHE.fournisseurs.length ? CACHE.fournisseurs : await api('/api/fournisseurs');
  const sel = initNom || (list[0]?.nom || '');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>État Fournisseur &amp; Paiements (Bureau Finance)</h1><div class="sub">Paiement intelligent sur BR avec FEU VERT FINANCE ou paiement partiel / avance</div></div><div class="actions"><button class="btn btn-gold" onclick="const n=document.getElementById('efNom').value; if(n) printDoc('ETAT_FRN',n); else toast('Choisissez un fournisseur',true)">🖨️ Imprimer État de ce Fournisseur (A4)</button></div></div>
    <div class="card">
      <div class="form-grid">
        <div style="grid-column:span 2"><label>CHOISIR UN FOURNISSEUR</label><input type="text" id="efNom" list="dlFournisseurs" value="${sel}" onchange="loadEF()"></div>
        <div><label>MONTANT À PAYER (DA)</label><input type="number" step="any" id="efMnt" value="0"></div>
        <div><label>MODE PAIEMENT</label><select id="efMode">${(BOOT.params.MODE_PAIEMENT||['CHÈQUE','VIREMENT BANCAIRE','ESPÈCES']).map(m=>`<option>${m}</option>`).join('')}</select></div>
        <div><label>RÉF. (N° CHÈQUE / VIR)</label><input type="text" id="efRef" value="-"></div>
        <div><label>N° BR COUVERTS</label><input type="text" id="efBRs" value="AVANCE SUR COMPTE"></div>
      </div>
      <div class="actions">
        <button class="btn btn-gold" onclick="runSmartPay()">✨ Paiement Intelligent (Auto-Sélection BR Feu Vert)</button>
        <button class="btn btn-success" onclick="savePayFourn()">💾 Enregistrer le Paiement</button>
      </div>
    </div>
    <div id="efBox"></div>`;
  await loadEF();
}
async function loadEF() {
  const nom = document.getElementById('efNom').value;
  if (!nom) return;
  const d = await api(`/api/etat_fournisseur?nom=${encodeURIComponent(nom)}`);
  document.getElementById('efBox').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Total Achats TTC</div><div class="k-val">${fmt(d.total_achats)} DA</div></div>
      <div class="kpi green"><div class="k-lbl">Total Payé</div><div class="k-val">${fmt(d.total_paye)} DA</div></div>
      <div class="kpi red"><div class="k-lbl">Reste à Payer</div><div class="k-val">${fmt(d.reste_a_payer)} DA</div></div>
      <div class="kpi gold"><div class="k-lbl">Notre Avoir / Avance</div><div class="k-val">${fmt(d.avoir)} DA</div></div>
    </div>
    <div class="split">
      <div class="card"><h3>Bons de Réception (${d.brs.length})</h3>
        <div class="tbl-wrap"><table class="dt"><thead><tr><th>N° BR</th><th>Date</th><th class="num">TTC</th><th>Validation</th><th>Paiement</th></tr></thead><tbody>
          ${d.brs.map(b=>`<tr><td><b>${b.num_br}</b></td><td>${b.date_br}</td><td class="num">${fmt(b.total_ttc)}</td><td><span class="bdg ${b.statut_validation.includes('FEU')||b.statut_validation.includes('VALID')?'bdg-ok':'bdg-warn'}">${b.statut_validation}</span></td><td><span class="bdg ${b.statut_paiement==='PAYÉ'?'bdg-ok':'bdg-err'}">${b.statut_paiement}</span></td></tr>`).join('')}
        </tbody></table></div>
      </div>
      <div class="card"><h3>Historique Paiements (${d.paiements.length})</h3>
        <div class="tbl-wrap"><table class="dt"><thead><tr><th>N°</th><th>Date</th><th class="num">Montant</th><th>Mode</th><th>BR Couverts</th></tr></thead><tbody>
          ${d.paiements.map(p=>`<tr><td><b>${p.num_paiement}</b></td><td>${p.date_paiement}</td><td class="num">${fmt(p.montant)}</td><td>${p.mode_paiement}</td><td>${p.br_couverts}</td></tr>`).join('')}
        </tbody></table></div>
      </div>
    </div>`;
}
async function runSmartPay() {
  try {
    const res = await api('/api/paiements/intelligent', 'POST', { fournisseur: document.getElementById('efNom').value, montant: document.getElementById('efMnt').value });
    document.getElementById('efBRs').value = res.brs.join(', ');
    document.getElementById('efMnt').value = res.total_selectionne;
    toast(`Combinaison trouvée : ${res.brs.join(', ')} (${fmt(res.total_selectionne)} DA)`);
  } catch (e) { toast(e.message, true); }
}
async function savePayFourn() {
  try {
    await api('/api/paiements', 'POST', {
      fournisseur: document.getElementById('efNom').value, montant: document.getElementById('efMnt').value,
      mode_paiement: document.getElementById('efMode').value, ref_paiement: document.getElementById('efRef').value, br_couverts: document.getElementById('efBRs').value
    });
    toast('Paiement enregistré !'); await loadEF();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 11. SOUS-TRAITANTS & 12. CLIENTS & 13. FACTURATION CLIENTS
// ============================================================================
async function viewSousTraitants() {
  const list = await api('/api/sous_traitants');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Sous-Traitants (${list.length})</h1></div><div class="actions"><button class="btn btn-gold" onclick="printDoc('RECAP_ST','2026')">🖨️ Imprimer Récap Sous-Traitants A4</button></div></div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>Code</th><th>Sous-Traitant</th><th class="num">Prestations</th><th class="num">Règlements</th><th class="num">Reste à Payer</th><th>Statut</th><th>Action</th>
    </tr></thead><tbody>
      ${list.map(s=>`<tr><td><b>${s.code}</b></td><td>${s.nom}</td><td class="num">${fmt(s.total_prestations)}</td><td class="num">${fmt(s.total_reglements)}</td><td class="num"><b>${fmt(s.reste_a_payer)}</b></td><td><span class="bdg ${s.statut==='À PAYER'?'bdg-err':'bdg-ok'}">${s.statut}</span></td><td><button class="btn btn-success btn-sm" onclick="regST(${s.id},'${s.nom.replace(/'/g,"\\'")}')">+ Règlement</button> <button class="btn btn-primary btn-sm" onclick="showOpsModal('st','${s.nom.replace(/'/g,"\\'")}')">📜 Détail</button> <button class="btn btn-gold btn-sm" title="Imprimer l'état de ce sous-traitant" onclick="printDoc('ETAT_ST','${s.nom.replace(/'/g,"\\'")}')">🖨️</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
}
async function regST(id, nom) {
  const m = prompt(`Montant réglé à ${nom} (DA) :`); if (!m || Number(m)<=0) return;
  const r = prompt('Référence (Chèque / Virement / Espèces) :', 'CHÈQUE');
  await api('/api/sous_traitants/reglement', 'POST', { id, montant: Number(m), ref: r });
  toast('Règlement enregistré'); await viewSousTraitants();
}

async function viewClients() {
  const list = await api('/api/clients');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Suivi Clients &amp; Créances (${list.length})</h1></div><div class="actions"><button class="btn btn-gold" onclick="printDoc('RECAP_CLI','2026')">🖨️ Imprimer Récap Clients A4</button></div></div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>Code</th><th>Client</th><th class="num">Total Débit</th><th class="num">Encaissé</th><th class="num">Solde Restant</th><th class="ctr">Recouv.</th><th>Action</th>
    </tr></thead><tbody>
      ${list.map(c=>`<tr><td><b>${c.code}</b></td><td>${c.nom}</td><td class="num">${fmt(c.total_debit)}</td><td class="num">${fmt(c.total_credit)}</td><td class="num"><b>${fmt(c.solde)}</b></td><td class="ctr">${c.taux}%</td><td><button class="btn btn-success btn-sm" onclick="encCli(${c.id},'${c.nom.replace(/'/g,"\\'")}')">+ Encaissement</button> <button class="btn btn-primary btn-sm" onclick="showOpsModal('cli','${c.nom.replace(/'/g,"\\'")}')">📜 Détail</button> <button class="btn btn-gold btn-sm" title="Imprimer l'état de ce client" onclick="printDoc('ETAT_CLI','${c.nom.replace(/'/g,"\\'")}')">🖨️</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
}
async function encCli(id, nom) {
  const m = prompt(`Montant encaissé de ${nom} (DA) :`); if (!m || Number(m)<=0) return;
  const r = prompt('Référence Virement / Chèque :', 'VIREMENT');
  await api('/api/clients/encaissement', 'POST', { id, montant: Number(m), ref: r });
  toast('Encaissement enregistré'); await viewClients();
}

let _facList = [], _facCur = null;
async function viewFactures() {
  _facList = await api('/api/factures'); _facCur = null;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Facturation Clients 2026 (${_facList.length} factures)</h1><div class="sub">TVA 19% / Exonération Sud • Retenue de Garantie 10% • Impression A4 avec Montant en Lettres</div></div>
      <div class="actions"><a class="btn btn-success" href="/api/export/factures" download style="text-decoration:none">⬇️ Exporter Excel/CSV</a></div>
    </div>
    <div class="split">
      <div class="card">
        <h3>Liste des Factures</h3>
        <input type="text" id="facQ" placeholder="Rechercher N°, client, site..." oninput="renderFacList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:55vh"><table class="dt"><thead><tr><th>N° Fact</th><th>Client</th><th class="num">Net (DA)</th></tr></thead><tbody id="facListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="facTitle">Nouvelle Facture Client <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newFac()">+ Nouvelle</button><button class="btn btn-gold btn-sm" onclick="if(_facCur) printDoc('FAC',_facCur.num_facture); else toast('Sélectionnez ou enregistrez une facture',true)">🖨️ Imprimer A4</button></div></h3>
        <div class="form-grid">
          <div style="grid-column:span 2"><label>CLIENT *</label><input type="text" id="facCli" list="dlClients"></div>
          <div><label>N° CONTRAT / BC</label><input type="text" id="facCtr"></div>
          <div><label>LIEU / SITE</label><input type="text" id="facSite" list="dlSites"></div>
          <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="facDes" value="LOCATION GRUE 50T À 60T"></div>
          <div><label>MONTANT HT (DA) *</label><input type="number" step="any" id="facHT" value="0"></div>
          <div><label>RÉGIME TVA</label><select id="facTVA"><option value="EXONÉRÉ">EXONÉRÉ</option><option value="OUI">OUI (19%)</option></select></div>
          <div><label>RETENUE GARANTIE</label><select id="facRG"><option value="0%">0%</option><option value="10%">10%</option></select></div>
          <div><label>STATUT</label><select id="facStat"><option value="EN ATTENTE">EN ATTENTE</option><option value="ENCAISSÉE">ENCAISSÉE</option></select></div>
        </div>
        <button class="btn btn-primary" onclick="saveFac()">💾 Enregistrer / Modifier Facture</button>
      </div>
    </div>`;
  renderFacList();
}
function renderFacList() {
  const q = document.getElementById('facQ').value;
  const rows = _facList.filter(f => smartMatch(`${f.num_facture} ${f.client} ${f.lieu_site} ${f.num_contrat}`, q));
  document.getElementById('facListBody').innerHTML = rows.map(f => `<tr style="cursor:pointer" class="${_facCur&&_facCur.id===f.id?'selected':''}" onclick="loadFac(${f.id})"><td><b>${f.num_facture}</b></td><td>${f.client}</td><td class="num">${fmt(f.net_a_payer)}</td></tr>`).join('');
}
function loadFac(id) {
  const f = _facList.find(x => x.id === id); if (!f) return;
  _facCur = f; document.getElementById('facTitle').firstChild.textContent = `Modifier Facture : ${f.num_facture} `;
  document.getElementById('facCli').value = f.client; document.getElementById('facCtr').value = f.num_contrat; document.getElementById('facSite').value = f.lieu_site;
  document.getElementById('facDes').value = f.designation; document.getElementById('facHT').value = f.montant_ht;
  document.getElementById('facTVA').value = f.regime_tva; document.getElementById('facRG').value = f.regime_rg; document.getElementById('facStat').value = f.statut;
  renderFacList();
}
function newFac() { _facCur = null; document.getElementById('facTitle').firstChild.textContent = 'Nouvelle Facture Client '; ['facCli','facCtr','facSite'].forEach(i=>document.getElementById(i).value=''); document.getElementById('facHT').value=0; renderFacList(); }
async function saveFac() {
  try {
    const res = await api('/api/factures', 'POST', {
      id: _facCur ? _facCur.id : null, num_facture: _facCur ? _facCur.num_facture : '',
      client: document.getElementById('facCli').value, num_contrat: document.getElementById('facCtr').value,
      lieu_site: document.getElementById('facSite').value, designation: document.getElementById('facDes').value,
      montant_ht: document.getElementById('facHT').value, regime_tva: document.getElementById('facTVA').value,
      regime_rg: document.getElementById('facRG').value, statut: document.getElementById('facStat').value
    });
    toast(`Facture ${res.num_facture} enregistrée (${fmt(res.net_a_payer)} DA)`);
    _facList = await api('/api/factures'); _facCur = _facList.find(x => x.num_facture === res.num_facture); renderFacList();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 14. CONTRATS & 15. POINTAGE
// ============================================================================
async function viewContrats() {
  const list = await api('/api/contrats');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Contrats &amp; Alertes Échéances (${list.length})</h1></div><div class="actions"><button class="btn btn-gold" onclick="printDoc('ETAT_CONTRATS','2026')">🖨️ Imprimer Registre Contrats A4</button></div></div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>Code</th><th>Client</th><th>Matériel</th><th>N° Contrat / BC</th><th>Début</th><th>Fin</th><th class="ctr">Jours Rest.</th><th>Statut</th><th>Site</th><th>S-T</th>
    </tr></thead><tbody>
      ${list.map(c => {
        const cls = c.statut==='ACTIF'?'bdg-ok':(c.statut==='EXPIRÉ'||c.statut==='URGENT'?'bdg-err':'bdg-warn');
        return `<tr><td><b>${c.code}</b></td><td>${c.client}</td><td>${c.materiel}</td><td>${c.num_contrat}</td><td>${c.date_debut}</td><td>${c.date_fin}</td><td class="ctr"><b>${c.jours_restants}</b></td><td><span class="bdg ${cls}">${c.statut}</span></td><td>${c.site}</td><td>${c.sous_traitant}</td></tr>`;
      }).join('')}
    </tbody></table></div></div>`;
}

async function viewPointage() {
  const list = await api('/api/pointage');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Pointage Clients / ENTP (${list.length} lignes)</h1></div><div class="actions"><button class="btn btn-gold" onclick="printDoc('ETAT_POINTAGE','TOUS')">🖨️ Imprimer État Pointage A4</button></div></div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>BC</th><th>Mois</th><th>Site / TP</th><th>N° Facture</th><th>Immat.</th><th>Propriétaire</th><th class="num">Jours</th><th class="num">Tarif/J</th><th class="num">Net HT (DA)</th><th class="num">Gasoil</th>
    </tr></thead><tbody>
      ${list.map(p=>`<tr><td>${p.num_bc}</td><td>${p.mois}</td><td><b>${p.site_tp}</b></td><td>${p.num_facture}</td><td>${p.immatriculation}</td><td>${p.proprietaire}</td><td class="num">${p.nbr_jours}</td><td class="num">${fmt(p.tarif_jour)}</td><td class="num"><b>${fmt(p.total_net_ht)}</b></td><td class="num">${fmt(p.gasoil)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

// ============================================================================

// === V3 DETAILED HISTORICAL OPERATIONS VIEWER (FOURNISSEURS / SOUS-TRAITANTS / CLIENTS) ===
async function showOpsModal(type, nom) {
  let url = '', title = '', cols = [], renderRow = null;
  if (type === 'fourn') {
    url = `/api/fournisseurs/ops?nom=${encodeURIComponent(nom)}`;
    title = `📜 Historique Factures & Règlements — ${nom}`;
    cols = ['Date', 'N° Fact', 'Montant HT', 'TVA', 'Montant TTC', 'Règlement', 'Date Règl.', 'Observation'];
    renderRow = r => {
      const nfVal = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(String(r.num_fact || '').trim()) ? '-' : (r.num_fact || '-');
      const dtVal = (r.date_op && r.date_op !== '-') ? r.date_op : ((/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(String(r.num_fact || '').trim())) ? r.num_fact : '-');
      return `<tr><td>${dtVal}</td><td><b>${nfVal}</b></td><td class="num">${fmt(r.montant_ht)}</td><td class="num">${fmt(r.tva)}</td><td class="num"><b>${fmt(r.montant_ttc)}</b></td><td class="num">${fmt(r.reglement)}</td><td>${r.date_reglement || '-'}</td><td>${r.observation || ''}</td></tr>`;
    };
  } else if (type === 'st') {
    url = `/api/sous_traitants/ops?nom=${encodeURIComponent(nom)}`;
    title = `📜 Historique Prestations & Règlements — ${nom}`;
    cols = ['Mois', 'Jours', 'P.U', 'Montant HT', 'Immatriculation', 'Règlement', 'Date Règl.', 'Observation'];
    renderRow = r => `<tr><td>${r.mois}</td><td class="ctr">${r.nbr_jours}</td><td class="num">${fmt(r.pu)}</td><td class="num"><b>${fmt(r.montant_ht)}</b></td><td>${r.immatriculation}</td><td class="num">${fmt(r.reglement)}</td><td>${r.date_reglement}</td><td>${r.observation}</td></tr>`;
  } else {
    url = `/api/clients/ops?nom=${encodeURIComponent(nom)}`;
    title = `📜 Historique Factures & Encaissements — ${nom}`;
    cols = ['Date', 'Description / Facture', 'Débit (DA)', 'Crédit (DA)', 'Observation'];
    renderRow = r => `<tr><td>${r.date_op}</td><td><b>${r.description}</b></td><td class="num">${fmt(r.debit)}</td><td class="num">${fmt(r.credit)}</td><td>${r.observation}</td></tr>`;
  }
  let rows = [];
  try {
    rows = await api(url);
  } catch (err) {
    toast('تعذر جلب سجل المورد: ' + (err && err.message ? err.message : 'خطأ في الاتصال'), true);
    return;
  }
  const box = document.getElementById('opsDetailPanel') || (() => {
    const d = document.createElement('div'); d.id = 'opsDetailPanel'; document.getElementById('mainView').appendChild(d); return d;
  })();
  box.innerHTML = `<div class="card"><h3>${title} (${rows.length} opérations) <button class="btn btn-ghost btn-sm" onclick="document.getElementById('opsDetailPanel').innerHTML=''">✕ Fermer</button></h3>
    <div class="tbl-wrap"><table class="dt"><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>
      ${rows.length ? rows.map(renderRow).join('') : `<tr><td colspan="${cols.length}" class="ctr">Aucune opération détaillée enregistrée pour ce nom.</td></tr>`}
    </tbody></table></div></div>`;
  box.scrollIntoView({ behavior: 'smooth' });
}



// === V7 ENGINE: FACTURATION AVANCÉE (COLONNES DYNAMIQUES + HEURES SUPP. + PÉNALITÉ RETARD) ===
viewFactures = async function() {
  _facList = await api('/api/factures'); _facCur = null;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Facturation Clients 2026 (${_facList.length} factures)</h1>
      <div class="sub">Colonnes dynamiques (seul ce qui est calculé s'affiche) • Heures Supplémentaires &amp; Pénalité de Retard selon contrat</div></div>
      <div class="actions"><a class="btn btn-success" href="/api/export/factures" download style="text-decoration:none">⬇️ Exporter Excel/CSV</a></div>
    </div>
    <div class="split">
      <div class="card">
        <h3>Liste des Factures</h3>
        <input type="text" id="facQ" placeholder="Rechercher N°, client, site..." oninput="renderFacList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:60vh"><table class="dt"><thead><tr><th>N° Fact</th><th>Client</th><th class="num">Net (DA)</th></tr></thead><tbody id="facListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="facTitle">Nouvelle Facture Client <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newFac()">+ Nouvelle</button><button class="btn btn-gold btn-sm" onclick="if(_facCur) printDoc('FAC',_facCur.num_facture); else toast('Sélectionnez ou enregistrez une facture',true)">🖨️ Imprimer A4</button></div></h3>

        <!-- SHOW / HIDE COLUMNS BAR -->
        <div style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:8px;padding:9px 12px;margin-bottom:12px">
          <div style="font-size:11px;font-weight:800;color:var(--navy);margin-bottom:6px">🎛️ COLONNES &amp; RUBRIQUES À AFFICHER / CALCULER (Seul ce qui est coché s'affiche à l'impression) :</div>
          <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:12px;font-weight:700;color:#1F2937">
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColSite" checked onchange="syncFacUI()"> Lieu / Site</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColJP" onchange="syncFacUI()"> Jours × Tarif/J</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColHS" onchange="syncFacUI()"> ⏱️ Heures Supp.</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColPen" onchange="syncFacUI()"> ⚠️ Pénalité Retard</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColTVA" onchange="syncFacUI()"> TVA 19%</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:5px"><input type="checkbox" id="fColRG" onchange="syncFacUI()"> Retenue Garantie 10%</label>
          </div>
        </div>

        <div class="form-grid">
          <div style="grid-column:span 2"><label>CLIENT *</label><input type="text" id="facCli" list="dlClients"></div>
          <div><label>N° CONTRAT / BC</label><input type="text" id="facCtr"></div>
          <div id="wrapFacSite"><label>LIEU / SITE</label><input type="text" id="facSite" list="dlSites"></div>
          <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="facDes" value="LOCATION GRUE 50T À 60T"></div>
          <div id="wrapFacJours" style="display:none"><label>NBR JOURS</label><input type="number" step="any" id="facJours" value="0" oninput="recalcFac()"></div>
          <div id="wrapFacTarif" style="display:none"><label>TARIF / JOUR (DA)</label><input type="number" step="any" id="facTarif" value="0" oninput="recalcFac()"></div>
          <div><label>MONTANT HT BASE (DA) *</label><input type="number" step="any" id="facHT" value="0" oninput="recalcFac(true)"></div>
          <div><label>STATUT</label><select id="facStat"><option value="EN ATTENTE">EN ATTENTE</option><option value="ENCAISSÉE">ENCAISSÉE</option></select></div>
        </div>

        <!-- OVERTIME SECTION (SHOWN ONLY IF CHECKED) -->
        <div id="wrapFacHS" style="display:none;background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#166534;margin-bottom:6px">⏱️ HEURES SUPPLÉMENTAIRES (Mode selon Contrat)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div><label>MÉTHODE DE CALCUL</label>
              <select id="facHsMode" onchange="recalcFac()">
                <option value="TARIF_HORAIRE">Tarif Horaire (Heures × Prix/h)</option>
                <option value="POURCENTAGE_JOUR">% du Tarif/Jour (Heures × % × Tarif/J)</option>
                <option value="FORFAIT">Montant Forfaitaire (DA)</option>
              </select>
            </div>
            <div id="wrapHsQty"><label>NBR HEURES SUPP.</label><input type="number" step="any" id="facHsQty" value="0" oninput="recalcFac()"></div>
            <div><label id="lblHsRate">PRIX / HEURE (DA)</label><input type="number" step="any" id="facHsRate" value="0" oninput="recalcFac()"></div>
            <div><label>TOTAL HEURES SUPP. (DA)</label><input type="text" id="facHsTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <!-- DELAY PENALTY SECTION (SHOWN ONLY IF CHECKED) -->
        <div id="wrapFacPen" style="display:none;background:#FEF2F2;border:1px solid #FCA5A5;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#991B1B;margin-bottom:6px">⚠️ PÉNALITÉ DE RETARD (Mode selon Contrat)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div><label>MÉTHODE DE CALCUL</label>
              <select id="facPenMode" onchange="recalcFac()">
                <option value="POURCENTAGE_HT">Pourcentage du HT (%)</option>
                <option value="PAR_JOUR">Par Jour de Retard (Jours × Pénalité/J)</option>
                <option value="FORFAIT">Montant Forfaitaire (DA)</option>
              </select>
            </div>
            <div><label id="lblPenVal">TAUX PÉNALITÉ (%)</label><input type="number" step="any" id="facPenVal" value="0" oninput="recalcFac()"></div>
            <div id="wrapPenRate" style="display:none"><label>PÉNALITÉ / JOUR (DA)</label><input type="number" step="any" id="facPenRate" value="0" oninput="recalcFac()"></div>
            <div><label>TOTAL PÉNALITÉ (DA)</label><input type="text" id="facPenTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <!-- LIVE SUMMARY PREVIEW (ONLY ACTIVE ITEMS) -->
        <div id="facLivePreview" style="background:#FBF6E6;border:1px solid #D97706;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:12.5px;font-weight:700;color:#1B263B"></div>

        <button class="btn btn-primary" onclick="saveFac()">💾 Enregistrer / Modifier Facture</button>
      </div>
    </div>`;
  renderFacList();
  syncFacUI();
};

function syncFacUI() {
  const showSite = document.getElementById('fColSite')?.checked;
  const showJP = document.getElementById('fColJP')?.checked;
  const showHS = document.getElementById('fColHS')?.checked;
  const showPen = document.getElementById('fColPen')?.checked;
  const el = id => document.getElementById(id);
  if (el('wrapFacSite')) el('wrapFacSite').style.display = showSite ? '' : 'none';
  if (el('wrapFacJours')) el('wrapFacJours').style.display = showJP ? '' : 'none';
  if (el('wrapFacTarif')) el('wrapFacTarif').style.display = showJP ? '' : 'none';
  if (el('wrapFacHS')) el('wrapFacHS').style.display = showHS ? '' : 'none';
  if (el('wrapFacPen')) el('wrapFacPen').style.display = showPen ? '' : 'none';
  recalcFac();
}

function recalcFac(manualHT = false) {
  const el = id => document.getElementById(id);
  const showJP = el('fColJP')?.checked;
  const showHS = el('fColHS')?.checked;
  const showPen = el('fColPen')?.checked;
  const showTVA = el('fColTVA')?.checked;
  const showRG = el('fColRG')?.checked;

  const nj = Number(el('facJours')?.value || 0);
  const tj = Number(el('facTarif')?.value || 0);
  if (showJP && !manualHT && nj > 0 && tj > 0) {
    el('facHT').value = (nj * tj).toFixed(2);
  }
  const ht = Number(el('facHT')?.value || 0);

  let hsM = 0;
  if (showHS) {
    const hm = el('facHsMode').value;
    el('wrapHsQty').style.display = hm === 'FORFAIT' ? 'none' : '';
    el('lblHsRate').textContent = hm === 'FORFAIT' ? 'MONTANT FORFAIT (DA)' : (hm === 'POURCENTAGE_JOUR' ? 'POURCENTAGE / HEURE (%)' : 'PRIX / HEURE (DA)');
    const hq = Number(el('facHsQty').value || 0);
    const hr = Number(el('facHsRate').value || 0);
    if (hm === 'FORFAIT') hsM = hr;
    else if (hm === 'TARIF_HORAIRE') hsM = hq * hr;
    else if (hm === 'POURCENTAGE_JOUR') hsM = hq * ((tj > 0 ? tj : ht) * hr / 100);
    el('facHsTot').value = fmt(hsM);
  }

  let penM = 0;
  if (showPen) {
    const pm = el('facPenMode').value;
    el('wrapPenRate').style.display = pm === 'PAR_JOUR' ? '' : 'none';
    el('lblPenVal').textContent = pm === 'FORFAIT' ? 'MONTANT PÉNALITÉ (DA)' : (pm === 'PAR_JOUR' ? 'JOURS DE RETARD' : 'TAUX PÉNALITÉ (%)');
    const pv = Number(el('facPenVal').value || 0);
    const pr = Number(el('facPenRate').value || 0);
    if (pm === 'FORFAIT') penM = pv;
    else if (pm === 'POURCENTAGE_HT') penM = (ht + hsM) * pv / 100;
    else if (pm === 'PAR_JOUR') penM = pv * pr;
    el('facPenTot').value = fmt(penM);
  }

  const htNet = Math.max(0, ht + hsM - penM);
  const tva = showTVA ? htNet * 0.19 : 0;
  const rg = showRG ? htNet * 0.10 : 0;
  const net = htNet + tva - rg;

  const parts = [`HT Base : ${fmt(ht)} DA`];
  if (showHS && hsM > 0) parts.push(`<span style="color:#166534">+ Heures Supp. : ${fmt(hsM)} DA</span>`);
  if (showPen && penM > 0) parts.push(`<span style="color:#991B1B">- Pénalité : ${fmt(penM)} DA</span>`);
  if (showTVA) parts.push(`+ TVA 19% : ${fmt(tva)} DA`);
  if (showRG) parts.push(`- Ret. Gar. 10% : ${fmt(rg)} DA`);
  parts.push(`<span style="font-size:14px;color:var(--navy)">= NET À PAYER : ${fmt(net)} DA</span>`);
  if (el('facLivePreview')) el('facLivePreview').innerHTML = parts.join(' &nbsp;|&nbsp; ');
}

loadFac = function(id) {
  const f = _facList.find(x => x.id === id); if (!f) return;
  _facCur = f;
  document.getElementById('facTitle').firstChild.textContent = `Modifier Facture : ${f.num_facture} `;
  document.getElementById('facCli').value = f.client || '';
  document.getElementById('facCtr').value = f.num_contrat || '';
  document.getElementById('facSite').value = f.lieu_site || '';
  document.getElementById('facDes').value = f.designation || '';
  document.getElementById('facJours').value = f.nbr_jours || 0;
  document.getElementById('facTarif').value = f.tarif_jour || 0;
  document.getElementById('facHT').value = f.montant_ht || 0;
  document.getElementById('facStat').value = f.statut || 'EN ATTENTE';

  let cfg = {};
  try { if (f.cols_config) cfg = JSON.parse(f.cols_config); } catch (e) {}
  document.getElementById('fColSite').checked = cfg.site !== undefined ? !!cfg.site : Boolean(f.lieu_site);
  document.getElementById('fColJP').checked = cfg.jours_pu !== undefined ? !!cfg.jours_pu : (Number(f.nbr_jours || 0) > 0 && Number(f.tarif_jour || 0) > 0);
  document.getElementById('fColHS').checked = cfg.hs !== undefined ? !!cfg.hs : Number(f.hs_montant || 0) > 0;
  document.getElementById('fColPen').checked = cfg.pen !== undefined ? !!cfg.pen : Number(f.pen_montant || 0) > 0;
  document.getElementById('fColTVA').checked = f.regime_tva === 'OUI';
  document.getElementById('fColRG').checked = f.regime_rg === '10%';

  if (f.hs_mode && f.hs_mode !== 'AUCUN') document.getElementById('facHsMode').value = f.hs_mode;
  document.getElementById('facHsQty').value = f.hs_qty || 0;
  document.getElementById('facHsRate').value = f.hs_rate || 0;
  if (f.pen_mode && f.pen_mode !== 'AUCUN') document.getElementById('facPenMode').value = f.pen_mode;
  document.getElementById('facPenVal').value = f.pen_val || 0;
  document.getElementById('facPenRate').value = f.pen_rate || 0;

  syncFacUI();
  renderFacList();
};

newFac = function() {
  _facCur = null;
  document.getElementById('facTitle').firstChild.textContent = 'Nouvelle Facture Client ';
  ['facCli','facCtr','facSite'].forEach(i => document.getElementById(i).value = '');
  ['facJours','facTarif','facHT','facHsQty','facHsRate','facPenVal','facPenRate'].forEach(i => document.getElementById(i).value = 0);
  document.getElementById('fColSite').checked = true;
  ['fColJP','fColHS','fColPen','fColTVA','fColRG'].forEach(i => document.getElementById(i).checked = false);
  syncFacUI();
  renderFacList();
};

saveFac = async function() {
  try {
    const showSite = document.getElementById('fColSite').checked;
    const showJP = document.getElementById('fColJP').checked;
    const showHS = document.getElementById('fColHS').checked;
    const showPen = document.getElementById('fColPen').checked;
    const showTVA = document.getElementById('fColTVA').checked;
    const showRG = document.getElementById('fColRG').checked;
    const res = await api('/api/factures', 'POST', {
      id: _facCur ? _facCur.id : null,
      num_facture: _facCur ? _facCur.num_facture : '',
      client: document.getElementById('facCli').value,
      num_contrat: document.getElementById('facCtr').value,
      lieu_site: showSite ? document.getElementById('facSite').value : '',
      designation: document.getElementById('facDes').value,
      nbr_jours: showJP ? document.getElementById('facJours').value : 0,
      tarif_jour: showJP ? document.getElementById('facTarif').value : 0,
      montant_ht: document.getElementById('facHT').value,
      hs_mode: showHS ? document.getElementById('facHsMode').value : 'AUCUN',
      hs_qty: showHS ? document.getElementById('facHsQty').value : 0,
      hs_rate: showHS ? document.getElementById('facHsRate').value : 0,
      pen_mode: showPen ? document.getElementById('facPenMode').value : 'AUCUN',
      pen_val: showPen ? document.getElementById('facPenVal').value : 0,
      pen_rate: showPen ? document.getElementById('facPenRate').value : 0,
      regime_tva: showTVA ? 'OUI' : 'EXONÉRÉ',
      regime_rg: showRG ? '10%' : '0%',
      statut: document.getElementById('facStat').value,
      cols_config: { site: showSite, jours_pu: showJP, hs: showHS, pen: showPen, tva: showTVA, rg: showRG }
    });
    toast(`Facture ${res.num_facture} enregistrée (Net : ${fmt(res.net_a_payer)} DA)`);
    markTabDirty(false);
    _facList = await api('/api/factures');
    _facCur = _facList.find(x => x.num_facture === res.num_facture);
    renderFacList();
  } catch (e) { toast(e.message, true); }
};



// === V8 ENGINE: FACTURATION MULTI-LIGNES EXACTE (MODÈLE FACTURATION 2026 + FISCAL CLIENT + RG 2%/5%/10%) ===
let _facLines = [];

viewFactures = async function() {
  _facList = await api('/api/factures');
  _facCur = null;
  _facLines = [];
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Facturation Clients 2026 (${_facList.length} factures)</h1>
      <div class="sub">Modèle exact FACTURATION 2026 (Multi-lignes • Fiche fiscale client auto • RG 0/2/5/10% • Heures Supp. • Pénalité • Nouveau Logo)</div></div>
      <div class="actions"><a class="btn btn-success" href="/api/export/factures" download style="text-decoration:none">⬇️ Exporter Excel/CSV</a></div>
    </div>
    <div class="split">
      <div class="card">
        <h3>Liste des Factures (${_facList.length})</h3>
        <input type="text" id="facQ" placeholder="Rechercher N°, client, site, contrat..." oninput="renderFacList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:62vh"><table class="dt"><thead><tr><th>N° Fact</th><th>Client</th><th class="num">Net (DA)</th></tr></thead><tbody id="facListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="facTitle">Nouvelle Facture Client <div class="actions">
          <button class="btn btn-ghost btn-sm" onclick="newFac()">+ Nouvelle</button>
          <button class="btn btn-gold btn-sm" onclick="if(_facCur) printDoc('FAC',_facCur.id); else toast('Sélectionnez ou enregistrez une facture',true)">🖨️ Imprimer Facture A4</button>
        </div></h3>

        <!-- SHOW / HIDE COLUMNS BAR -->
        <div style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:8px;padding:9px 12px;margin-bottom:10px">
          <div style="font-size:11px;font-weight:800;color:var(--navy);margin-bottom:6px">🎛️ COLONNES &amp; RUBRIQUES À AFFICHER / CALCULER (Seul ce qui est coché s'affiche à l'impression) :</div>
          <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;font-weight:700;color:#1F2937">
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColSite" checked onchange="syncFacUI()"> Projet / Site</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColUnite" checked onchange="syncFacUI()"> Colonne Unité</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColHS" onchange="syncFacUI()"> ⏱️ Heures Supp.</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColPen" onchange="syncFacUI()"> ⚠️ Pénalité Retard</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColTVA" onchange="syncFacUI()"> TVA 19%</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px">Retenue Gar. :
              <select id="facRGPct" style="width:72px;padding:2px 4px;font-size:11.5px" onchange="syncFacUI()">
                <option value="0%">0%</option><option value="2%">2%</option><option value="5%">5%</option><option value="10%">10%</option>
              </select>
            </label>
          </div>
        </div>

        <div class="form-grid">
          <div style="grid-column:span 2"><label>CLIENT *</label><input type="text" id="facCli" list="dlClients" onchange="showClientFiscal(this.value)"></div>
          <div><label>N° CONTRAT / BC / AVENANT</label><input type="text" id="facCtr"></div>
          <div id="wrapFacSite"><label>PROJET / SITE</label><input type="text" id="facSite" list="dlSites"></div>
          <div><label>MODE PAIEMENT</label><select id="facModeP"><option>CHÈQUE OU VIREMENT</option><option>À TERME</option><option>VIREMENT BANCAIRE</option></select></div>
          <div style="grid-column:span 2"><label style="display:flex;justify-content:space-between;align-items:center">
              <span>COMPTE BANCAIRE SOCIÉTÉ (CB)</span>
              <label style="font-weight:600;font-size:10.5px;color:#1E5631;cursor:pointer;margin:0;display:flex;align-items:center;gap:3px">
                <input type="checkbox" id="facBankDef" style="width:auto"> Défaut pour ce client
              </label>
            </label>
            <div style="display:flex;gap:5px">
              <select id="facBank" style="flex:1">${(BOOT.params.COMPTE_BANCAIRE || ['004 00307 400 0027091-66 CPA BATNA','002 00035 0352200499 02 BEA HASSI MESSAOUD']).map(b => `<option value="${b}">${b}</option>`).join('')}</select>
              <button type="button" class="btn btn-ghost btn-sm" onclick="addNewBankAcc()" title="Ajouter un nouveau compte bancaire de la société">+ CB</button>
            </div>
          </div>
          <div><label>STATUT</label><select id="facStat"><option value="EN ATTENTE">EN ATTENTE</option><option value="ENCAISSÉE">ENCAISSÉE</option></select></div>
        </div>
        <div id="facFiscalBox" style="display:none;background:#F9FAFB;border:1px solid var(--border);border-radius:7px;padding:7px 11px;margin-bottom:10px;font-size:11.5px;color:#374151"></div>

        <!-- MULTI-LINE ITEMS TABLE -->
        <div style="background:#F9FAFB;border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:var(--navy);margin-bottom:6px">📋 LIGNES DE LA FACTURE (Engins, Périodes, Mobilisation, Heures Supp...)</div>
          <div class="form-grid" style="margin-bottom:8px">
            <div style="grid-column:span 2"><label>DESCRIPTION / IMMAT / PÉRIODE *</label><textarea id="flDesc" rows="2" placeholder="Ex: LOCATION GRUE XCMG 50T&#10;IMM : 000021-723-30 — Période du 01/11/2026 au 30/11/2026"></textarea></div>
            <div><label>QUANTITÉ</label><input type="number" step="any" id="flQte" value="1"></div>
            <div><label>UNITÉ</label><select id="flUnite"><option>Jour</option><option>Heure</option><option>Forfait</option><option>Mois</option><option>Unité</option></select></div>
            <div><label>P.U HT (DA)</label><input type="number" step="any" id="flPU" value="0"></div>
            <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="addFacLine()">+ Ajouter Ligne</button></div>
          </div>
          <div class="tbl-wrap" style="max-height:200px"><table class="dt"><thead><tr>
            <th>Description</th><th class="ctr">Qté</th><th class="ctr">Unité</th><th class="num">P.U HT</th><th class="num">Total HT</th><th></th>
          </tr></thead><tbody id="facLinesBody"></tbody></table></div>
        </div>

        <!-- OPTIONAL OVERTIME BLOCK -->
        <div id="wrapFacHS" style="display:none;background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#166534;margin-bottom:6px">⏱️ HEURES SUPPLÉMENTAIRES (Calcul séparé selon contrat)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div><label>MÉTHODE DE CALCUL</label>
              <select id="facHsMode" onchange="recalcFac()">
                <option value="TARIF_HORAIRE">Tarif Horaire (Heures × Prix/h)</option>
                <option value="POURCENTAGE_JOUR">% du Tarif/Jour (Heures × % × Tarif/J)</option>
                <option value="FORFAIT">Montant Forfaitaire (DA)</option>
              </select>
            </div>
            <div id="wrapHsQty"><label>NBR HEURES SUPP.</label><input type="number" step="any" id="facHsQty" value="0" oninput="recalcFac()"></div>
            <div><label id="lblHsRate">PRIX / HEURE (DA)</label><input type="number" step="any" id="facHsRate" value="0" oninput="recalcFac()"></div>
            <div><label>TOTAL HEURES SUPP. (DA)</label><input type="text" id="facHsTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <!-- OPTIONAL DELAY PENALTY BLOCK -->
        <div id="wrapFacPen" style="display:none;background:#FEF2F2;border:1px solid #FCA5A5;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#991B1B;margin-bottom:6px">⚠️ PÉNALITÉ DE RETARD (Calcul selon contrat)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div><label>MÉTHODE DE CALCUL</label>
              <select id="facPenMode" onchange="recalcFac()">
                <option value="POURCENTAGE_HT">Pourcentage du HT (%)</option>
                <option value="PAR_JOUR">Par Jour de Retard (Jours × Pénalité/J)</option>
                <option value="FORFAIT">Montant Forfaitaire (DA)</option>
              </select>
            </div>
            <div><label id="lblPenVal">TAUX PÉNALITÉ (%)</label><input type="number" step="any" id="facPenVal" value="0" oninput="recalcFac()"></div>
            <div id="wrapPenRate" style="display:none"><label>PÉNALITÉ / JOUR (DA)</label><input type="number" step="any" id="facPenRate" value="0" oninput="recalcFac()"></div>
            <div><label>TOTAL PÉNALITÉ (DA)</label><input type="text" id="facPenTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <input type="hidden" id="facHT" value="0">
        <div id="facLivePreview" style="background:#FBF6E6;border:1px solid #D97706;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:12.5px;font-weight:700;color:#1B263B"></div>

        <button class="btn btn-primary" onclick="saveFac()">💾 Enregistrer / Modifier Facture</button>
      </div>
    </div>`;
  renderFacList();
  renderFacLines();
  syncFacUI();
};

function showClientFiscal(nom) {
  const box = document.getElementById('facFiscalBox');
  if (!box) return;
  const c = CACHE.clients.find(x => x.nom.toUpperCase() === String(nom || '').toUpperCase().trim());
  if (c && (c.nif || c.rc || c.adresse)) {
    const parts = [];
    if (c.nom_complet) parts.push(`<b>${c.nom_complet}</b>`);
    if (c.adresse) parts.push(`Adresse : ${c.adresse}`);
    if (c.rc) parts.push(`RC : ${c.rc}`);
    if (c.nif) parts.push(`NIF : ${c.nif}`);
    if (c.ai) parts.push(`AI : ${c.ai}`);
    box.innerHTML = parts.join(' &nbsp;|&nbsp; ');
    box.style.display = 'block';
    if (c.bank_cb_defaut) setFacBankVal(c.bank_cb_defaut);
  } else {
    box.style.display = 'none';
  }
}

function addFacLine() {
  const d = document.getElementById('flDesc').value.trim();
  const q = Number(document.getElementById('flQte').value || 0);
  const u = document.getElementById('flUnite').value;
  const pu = Number(document.getElementById('flPU').value || 0);
  if (!d || (q * pu) <= 0) return toast('Description, quantité et prix unitaire requis', true);
  _facLines.push({ description: d, quantite: q, unite: u, pu_ht: pu, montant_ht: Math.round(q * pu * 100) / 100 });
  document.getElementById('flDesc').value = '';
  document.getElementById('flQte').value = 1;
  document.getElementById('flPU').value = 0;
  renderFacLines();
  recalcFac();
}

function renderFacLines() {
  const tb = document.getElementById('facLinesBody');
  if (!tb) return;
  tb.innerHTML = _facLines.length ? _facLines.map((l, i) => `<tr>
    <td style="white-space:pre-line">${l.description}</td>
    <td class="ctr">${l.quantite}</td><td class="ctr">${l.unite||'Jour'}</td>
    <td class="num">${fmt(l.pu_ht)}</td><td class="num"><b>${fmt(l.montant_ht)}</b></td>
    <td><button class="btn btn-danger btn-sm" onclick="_facLines.splice(${i},1);renderFacLines();recalcFac()">✕</button></td>
  </tr>`).join('') : '<tr><td colspan="6" class="ctr" style="color:var(--muted)">Ajoutez une ou plusieurs lignes ci-dessus.</td></tr>';
}

syncFacUI = function() {
  const el = id => document.getElementById(id);
  if (el('wrapFacSite')) el('wrapFacSite').style.display = el('fColSite')?.checked ? '' : 'none';
  if (el('wrapFacHS')) el('wrapFacHS').style.display = el('fColHS')?.checked ? '' : 'none';
  if (el('wrapFacPen')) el('wrapFacPen').style.display = el('fColPen')?.checked ? '' : 'none';
  recalcFac();
};

recalcFac = function() {
  const el = id => document.getElementById(id);
  const ht = _facLines.reduce((s, l) => s + Number(l.montant_ht || 0), 0);
  if (el('facHT')) el('facHT').value = ht.toFixed(2);
  const showHS = el('fColHS')?.checked;
  const showPen = el('fColPen')?.checked;
  const showTVA = el('fColTVA')?.checked;
  const rgPct = parseFloat(String(el('facRGPct')?.value || '0').replace('%', '')) || 0;

  let hsM = 0;
  if (showHS) {
    const hm = el('facHsMode').value;
    el('wrapHsQty').style.display = hm === 'FORFAIT' ? 'none' : '';
    el('lblHsRate').textContent = hm === 'FORFAIT' ? 'MONTANT FORFAIT (DA)' : (hm === 'POURCENTAGE_JOUR' ? 'POURCENTAGE / HEURE (%)' : 'PRIX / HEURE (DA)');
    const hq = Number(el('facHsQty').value || 0);
    const hr = Number(el('facHsRate').value || 0);
    if (hm === 'FORFAIT') hsM = hr;
    else if (hm === 'TARIF_HORAIRE') hsM = hq * hr;
    else if (hm === 'POURCENTAGE_JOUR') hsM = hq * ((_facLines[0]?.pu_ht || ht) * hr / 100);
    el('facHsTot').value = fmt(hsM);
  }

  let penM = 0;
  if (showPen) {
    const pm = el('facPenMode').value;
    el('wrapPenRate').style.display = pm === 'PAR_JOUR' ? '' : 'none';
    el('lblPenVal').textContent = pm === 'FORFAIT' ? 'MONTANT PÉNALITÉ (DA)' : (pm === 'PAR_JOUR' ? 'JOURS DE RETARD' : 'TAUX PÉNALITÉ (%)');
    const pv = Number(el('facPenVal').value || 0);
    const pr = Number(el('facPenRate').value || 0);
    if (pm === 'FORFAIT') penM = pv;
    else if (pm === 'POURCENTAGE_HT') penM = (ht + hsM) * pv / 100;
    else if (pm === 'PAR_JOUR') penM = pv * pr;
    el('facPenTot').value = fmt(penM);
  }

  const htNet = Math.max(0, ht + hsM - penM);
  const tva = showTVA ? htNet * 0.19 : 0;
  const rg = rgPct > 0 ? htNet * (rgPct / 100) : 0;
  const net = htNet + tva - rg;

  const parts = [`TOTAL HT : ${fmt(ht)} DA`];
  if (showHS && hsM > 0) parts.push(`<span style="color:#166534">+ Heures Supp. : ${fmt(hsM)} DA</span>`);
  if (showPen && penM > 0) parts.push(`<span style="color:#991B1B">- Pénalité : ${fmt(penM)} DA</span>`);
  if (rgPct > 0) parts.push(`- Ret. Gar. ${rgPct}% : ${fmt(rg)} DA`);
  parts.push(showTVA ? `+ TVA 19% : ${fmt(tva)} DA` : `TVA : EXO`);
  parts.push(`<span style="font-size:14px;color:var(--navy)">= NET À PAYER : ${fmt(net)} DA</span>`);
  if (el('facLivePreview')) el('facLivePreview').innerHTML = parts.join(' &nbsp;|&nbsp; ');
};

loadFac = function(id) {
  const f = _facList.find(x => x.id === id); if (!f) return;
  _facCur = f;
  document.getElementById('facTitle').firstChild.textContent = `Modifier Facture : ${f.num_facture} `;
  document.getElementById('facCli').value = f.client || '';
  showClientFiscal(f.client);
  document.getElementById('facCtr').value = f.num_contrat || '';
  document.getElementById('facSite').value = f.lieu_site || '';
  document.getElementById('facStat').value = f.statut || 'EN ATTENTE';
  if (f.mode_paiement && document.getElementById('facModeP')) document.getElementById('facModeP').value = f.mode_paiement;
  if (f.bank_cb) setFacBankVal(f.bank_cb);

  _facLines = [];
  try { if (f.lignes_json) _facLines = JSON.parse(f.lignes_json); } catch (e) {}
  if (!_facLines.length && Number(f.montant_ht || 0) > 0) {
    _facLines = [{ description: f.designation || 'LOCATION MATÉRIEL', quantite: f.nbr_jours || 1, unite: 'Jour', pu_ht: f.tarif_jour || f.montant_ht, montant_ht: Number(f.montant_ht) }];
  }
  renderFacLines();

  let cfg = {};
  try { if (f.cols_config) cfg = JSON.parse(f.cols_config); } catch (e) {}
  document.getElementById('fColSite').checked = cfg.site !== undefined ? !!cfg.site : Boolean(f.lieu_site);
  document.getElementById('fColUnite').checked = cfg.unite !== undefined ? !!cfg.unite : true;
  const hasHsLine = _facLines.some(l => String(l.description||'').toUpperCase().includes('HEURE') && String(l.description||'').toUpperCase().includes('SUPP'));
  document.getElementById('fColHS').checked = !hasHsLine && Number(f.hs_montant || 0) > 0;
  document.getElementById('fColPen').checked = Number(f.pen_montant || 0) > 0;
  document.getElementById('fColTVA').checked = f.regime_tva === 'OUI';
  document.getElementById('facRGPct').value = ['0%','2%','5%','10%'].includes(f.regime_rg) ? f.regime_rg : '0%';

  if (f.hs_mode && f.hs_mode !== 'AUCUN') document.getElementById('facHsMode').value = f.hs_mode;
  document.getElementById('facHsQty').value = f.hs_qty || 0;
  document.getElementById('facHsRate').value = f.hs_rate || 0;
  if (f.pen_mode && f.pen_mode !== 'AUCUN') document.getElementById('facPenMode').value = f.pen_mode;
  document.getElementById('facPenVal').value = f.pen_val || 0;
  document.getElementById('facPenRate').value = f.pen_rate || 0;

  syncFacUI();
  renderFacList();
};

newFac = function() {
  _facCur = null;
  _facLines = [];
  document.getElementById('facTitle').firstChild.textContent = 'Nouvelle Facture Client ';
  ['facCli','facCtr','facSite','flDesc'].forEach(i => document.getElementById(i).value = '');
  ['facHsQty','facHsRate','facPenVal','facPenRate'].forEach(i => document.getElementById(i).value = 0);
  document.getElementById('fColSite').checked = true;
  document.getElementById('fColUnite').checked = true;
  ['fColHS','fColPen','fColTVA'].forEach(i => document.getElementById(i).checked = false);
  document.getElementById('facRGPct').value = '0%';
  document.getElementById('facFiscalBox').style.display = 'none';
  renderFacLines();
  syncFacUI();
  renderFacList();
};

saveFac = async function() {
  if (!_facLines.length) return toast('Ajoutez au moins une ligne à la facture', true);
  try {
    const showSite = document.getElementById('fColSite').checked;
    const showUnite = document.getElementById('fColUnite').checked;
    const showHS = document.getElementById('fColHS').checked;
    const showPen = document.getElementById('fColPen').checked;
    const showTVA = document.getElementById('fColTVA').checked;
    const rgPct = document.getElementById('facRGPct').value;
    const res = await api('/api/factures', 'POST', {
      id: _facCur ? _facCur.id : null,
      num_facture: _facCur ? _facCur.num_facture : '',
      client: document.getElementById('facCli').value,
      num_contrat: document.getElementById('facCtr').value,
      lieu_site: showSite ? document.getElementById('facSite').value : '',
      lignes: _facLines,
      hs_mode: showHS ? document.getElementById('facHsMode').value : 'AUCUN',
      hs_qty: showHS ? document.getElementById('facHsQty').value : 0,
      hs_rate: showHS ? document.getElementById('facHsRate').value : 0,
      pen_mode: showPen ? document.getElementById('facPenMode').value : 'AUCUN',
      pen_val: showPen ? document.getElementById('facPenVal').value : 0,
      pen_rate: showPen ? document.getElementById('facPenRate').value : 0,
      regime_tva: showTVA ? 'OUI' : 'EXONÉRÉ',
      regime_rg: rgPct,
      mode_paiement: document.getElementById('facModeP').value,
      bank_cb: document.getElementById('facBank').value,
      save_bank_default: !!document.getElementById('facBankDef')?.checked,
      statut: document.getElementById('facStat').value,
      cols_config: { site: showSite, unite: showUnite, hs: showHS, pen: showPen, tva: showTVA, rg: rgPct !== '0%' }
    });
    toast(`Facture ${res.num_facture} enregistrée (Net : ${fmt(res.net_a_payer)} DA)`);
    markTabDirty(false);
    if (document.getElementById('facBankDef')?.checked) {
      CACHE.clients = await api('/api/clients');
      document.getElementById('facBankDef').checked = false;
    }
    _facList = await api('/api/factures');
    _facCur = _facList.find(x => x.id === res.id) || _facList.find(x => x.num_facture === res.num_facture);
    renderFacList();
  } catch (e) { toast(e.message, true); }
};


function setFacBankVal(val) {
  const sel = document.getElementById('facBank');
  if (!sel || !val) return;
  let found = false;
  for (const opt of sel.options) {
    if (opt.value === val) { found = true; break; }
  }
  if (!found) {
    const opt = document.createElement('option');
    opt.value = val; opt.textContent = val;
    sel.appendChild(opt);
  }
  sel.value = val;
}

async function addNewBankAcc() {
  const val = prompt("Entrez le nouveau N° de Compte Bancaire / RIB de la société :\n(Ex: 002 00035 0352200499 02 BEA HASSI MESSAOUD)");
  if (!val || !val.trim()) return;
  try {
    const res = await api('/api/parametres/banque', 'POST', { valeur: val.trim() });
    BOOT.params.COMPTE_BANCAIRE = res.banques;
    setFacBankVal(res.valeur);
    toast('Compte bancaire ajouté à la liste !');
  } catch (e) { toast(e.message, true); }
}



// === V25 ENGINE: VUE SUIVI CLIENTS ENRICHIE (KPIs + RECHERCHE + NOTES D'AUDIT 2026) ===
let _cliList_v25 = [];
viewClients = async function() {
  _cliList_v25 = await api('/api/clients');
  CACHE.clients = _cliList_v25;
  const totD = _cliList_v25.reduce((s, c) => s + Number(c.total_debit || 0), 0);
  const totC = _cliList_v25.reduce((s, c) => s + Number(c.total_credit || 0), 0);
  const totS = totD - totC;
  const tauxG = totD > 0 ? (totC / totD * 100).toFixed(1) : '0.0';
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Suivi Clients &amp; Créances 2026 (${_cliList_v25.length} clients)</h1>
      <div class="sub">Données vérifiées et synchronisées depuis SUIVI CLIENTS 2026 (549 opérations détaillées)</div></div>
      <div class="actions"><button class="btn btn-gold" onclick="printDoc('RECAP_CLI','2026')">🖨️ Imprimer Récap Clients A4</button></div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Total Débit 2026</div><div class="k-val">${fmt(totD)} DA</div><div class="k-sub">${_cliList_v25.length} comptes clients</div></div>
      <div class="kpi green"><div class="k-lbl">Total Encaissé (Crédit)</div><div class="k-val">${fmt(totC)} DA</div><div class="k-sub">Taux recouvrement : ${tauxG}%</div></div>
      <div class="kpi red"><div class="k-lbl">Solde Restant à Encaisser</div><div class="k-val">${fmt(totS)} DA</div><div class="k-sub">Créances nettes vérifiées</div></div>
    </div>
    <div class="card">
      <div class="search-bar">
        <input type="text" id="cliQ" placeholder="Rechercher un client (ENTP, GCB, SONALGAZ, SARPI...)..." oninput="renderCliTable_v25()">
        <select id="cliStatF" style="width:170px" onchange="renderCliTable_v25()">
          <option value="">Tous les statuts</option>
          <option value="À ENCAISSER">À Encaisser (Solde > 0)</option>
          <option value="SOLDÉ">Soldés (= 0)</option>
        </select>
      </div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>Client</th><th class="num">Total Débit</th><th class="num">Encaissé</th><th class="num">Solde Restant</th><th class="ctr">Recouv.</th><th>Observation</th><th>Action</th>
      </tr></thead><tbody id="cliBody_v25"></tbody></table></div>
    </div>`;
  renderCliTable_v25();
};

function renderCliTable_v25() {
  const q = document.getElementById('cliQ')?.value || '';
  const sf = document.getElementById('cliStatF')?.value || '';
  const rows = _cliList_v25.filter(c =>
    (!sf || c.statut === sf) && smartMatch(`${c.code} ${c.nom} ${c.observation}`, q)
  );
  document.getElementById('cliBody_v25').innerHTML = rows.map(c => `<tr>
    <td><b>${c.code}</b></td>
    <td><b>${c.nom}</b></td>
    <td class="num">${fmt(c.total_debit)}</td>
    <td class="num">${fmt(c.total_credit)}</td>
    <td class="num"><b style="color:${Number(c.solde||0)>0?'var(--burgundy)':'var(--emerald)'}">${fmt(c.solde)}</b></td>
    <td class="ctr"><span class="bdg ${c.solde<=0?'bdg-ok':(c.taux>=50?'bdg-info':'bdg-warn')}">${c.taux}%</span></td>
    <td style="font-size:11px;color:var(--muted)">${c.observation || ''}</td>
    <td style="white-space:nowrap">
      <button class="btn btn-success btn-sm" onclick="encCli(${c.id},'${c.nom.replace(/'/g,"\\'")}')">+ Encaissement</button>
      <button class="btn btn-primary btn-sm" onclick="showOpsModal('cli','${c.nom.replace(/'/g,"\\'")}')">📜 Détail</button>
      <button class="btn btn-gold btn-sm" title="Imprimer l'état de ce client" onclick="printDoc('ETAT_CLI','${c.nom.replace(/'/g,"\\'")}')">🖨️</button>
    </td>
  </tr>`).join('');
}



// === V28 ENGINE: PRÉFÉRENCES ENREGISTRÉES PAR UTILISATEUR (STUDIO TABLEAUX) + FACTURATION ULTRA-FLEXIBLE ===
let _stPresets = [];

const _origViewImpressions_v28 = viewImpressions;
viewImpressions = async function() {
  await _origViewImpressions_v28();
  const box = document.getElementById('tableStudioContainer');
  if (!box) return;
  const formGrid = box.querySelector('.form-grid');
  const bar = document.createElement('div');
  bar.id = 'stPresetBar';
  bar.style.cssText = 'background:#EEF2FF;border:1.5px solid #818CF8;border-radius:8px;padding:9px 12px;margin-bottom:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center';
  bar.innerHTML = `
    <span style="font-size:11.5px;font-weight:800;color:var(--navy)">⭐ Mes Configurations (${SESSION.user}) :</span>
    <select id="stPresetSel" style="flex:1;min-width:210px;max-width:340px" onchange="studioApplyPreset(this.value)">
      <option value="">-- Configuration par défaut --</option>
    </select>
    <button type="button" class="btn btn-primary btn-sm" onclick="studioSavePreset(false)" title="Enregistrer les colonnes, filtres et options d'impression actuels">💾 Enregistrer Config</button>
    <button type="button" class="btn btn-success btn-sm" onclick="studioSavePreset(true)" title="Enregistrer et charger automatiquement cette configuration pour ce tableau">⭐ Par Défaut</button>
    <button type="button" class="btn btn-danger btn-sm" onclick="studioDeletePreset()" title="Supprimer la configuration sélectionnée">🗑️ Supprimer</button>
  `;
  box.insertBefore(bar, formGrid);
  await studioRefreshPresets(true);
};

const _origStudioLoadTable_v28 = studioLoadTable;
studioLoadTable = async function(key) {
  await _origStudioLoadTable_v28(key);
  await studioRefreshPresets(true);
};

async function studioRefreshPresets(autoLoadDefault = false) {
  try {
    const scope = 'studio_' + _stCurKey;
    _stPresets = await api(`/api/presets?scope=${encodeURIComponent(scope)}`);
    const sel = document.getElementById('stPresetSel');
    if (!sel) return;
    sel.innerHTML = '<option value="">-- Configuration standard (sans modèle) --</option>' +
      _stPresets.map(p => `<option value="${p.id}">${p.is_default ? '⭐ ' : ''}${p.nom} (${p.updated_at.slice(0,10)})</option>`).join('');
    if (autoLoadDefault) {
      const def = _stPresets.find(p => p.is_default);
      if (def) {
        sel.value = String(def.id);
        studioApplyPreset(def.id, true);
      }
    }
  } catch (e) {}
}

function studioApplyPreset(pid, silent = false) {
  const p = _stPresets.find(x => String(x.id) === String(pid));
  if (!p || !p.config) return;
  const cfg = p.config;
  if (cfg.docTitle && document.getElementById('stDocTitle')) document.getElementById('stDocTitle').value = cfg.docTitle;
  if (cfg.orient && document.getElementById('stOrient')) document.getElementById('stOrient').value = cfg.orient;
  if (cfg.fontSize && document.getElementById('stFontSize')) document.getElementById('stFontSize').value = cfg.fontSize;
  if (cfg.showTotals !== undefined && document.getElementById('stShowTotals')) document.getElementById('stShowTotals').checked = !!cfg.showTotals;
  if (Array.isArray(cfg.cols) && cfg.cols.length) {
    const mapSpec = {};
    _stCols.forEach(c => { mapSpec[c.key] = c; });
    const ordered = [];
    cfg.cols.forEach(sc => {
      if (mapSpec[sc.key]) {
        ordered.push({ ...mapSpec[sc.key], on: !!sc.on });
        delete mapSpec[sc.key];
      }
    });
    Object.values(mapSpec).forEach(rem => ordered.push({ ...rem, on: false }));
    _stCols = ordered;
  }
  if (Array.isArray(cfg.rules)) {
    _stRules = cfg.rules.map(r => ({
      id: Date.now() + Math.random(),
      colKey: r.colKey, mode: r.mode || 'multi',
      values: Array.isArray(r.values) ? [...r.values] : [],
      text: r.text || ''
    }));
  }
  studioRenderCols();
  studioRenderRules();
  studioRenderPreview();
  if (!silent) toast(`Configuration chargée : ${p.nom}`);
}

async function studioSavePreset(asDefault = false) {
  const sel = document.getElementById('stPresetSel');
  const curP = _stPresets.find(x => String(x.id) === String(sel?.value || ''));
  const suggested = curP ? curP.nom : `${STUDIO_TABLES[_stCurKey]?.label?.replace(/^[^\s]+\s*/, '') || _stCurKey} — Ma vue`;
  const nom = prompt('Nom de cette configuration personnalisée (propre à votre compte ' + SESSION.user + ') :', suggested);
  if (!nom || !nom.trim()) return;
  const cfg = {
    docTitle: document.getElementById('stDocTitle')?.value || '',
    orient: document.getElementById('stOrient')?.value || 'landscape',
    fontSize: document.getElementById('stFontSize')?.value || '11px',
    showTotals: !!document.getElementById('stShowTotals')?.checked,
    cols: _stCols.map(c => ({ key: c.key, on: !!c.on })),
    rules: _stRules.map(r => ({ colKey: r.colKey, mode: r.mode, values: r.values, text: r.text }))
  };
  try {
    const res = await api('/api/presets', 'POST', {
      scope: 'studio_' + _stCurKey,
      nom: nom.trim(),
      is_default: asDefault,
      config: cfg
    });
    toast(asDefault ? `⭐ Configuration "${res.nom}" enregistrée par défaut !` : `💾 Configuration "${res.nom}" enregistrée !`);
    await studioRefreshPresets(false);
    if (document.getElementById('stPresetSel')) document.getElementById('stPresetSel').value = String(res.id);
  } catch (e) { toast(e.message, true); }
}

async function studioDeletePreset() {
  const sel = document.getElementById('stPresetSel');
  const pid = sel?.value;
  if (!pid) return toast('Sélectionnez d\'abord une configuration à supprimer', true);
  const curP = _stPresets.find(x => String(x.id) === String(pid));
  const ok = await confirmAction('Supprimer cette configuration ?', `Voulez-vous supprimer le modèle "${curP?.nom || ''}" ?`, '🗑️ Supprimer', 'danger');
  if (!ok) return;
  await api('/api/presets/delete', 'POST', { id: Number(pid) });
  toast('Configuration supprimée');
  await studioRefreshPresets(false);
}

// ============================================================================
// V28 FACTURATION ULTRA-FLEXIBLE (TOUS MODES HS / PÉNALITÉS + AFFICHAGE SUR MESURE + PROFILS)
// ============================================================================
let _facPresets = [];

viewFactures = async function() {
  const [facs, presets] = await Promise.all([api('/api/factures'), api('/api/presets?scope=facture_layout')]);
  _facList = facs;
  _facPresets = presets;
  _facCur = null;
  _facLines = [];

  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Facturation Clients 2026 (${_facList.length} factures)</h1>
      <div class="sub">Affichage 100% sur mesure • Tous modes d'Heures Supp. &amp; Pénalités de Retard • Profils par Client &amp; par Utilisateur</div></div>
      <div class="actions"><a class="btn btn-success" href="/api/export/factures" download style="text-decoration:none">⬇️ Exporter Excel/CSV</a></div>
    </div>
    <div class="split">
      <div class="card">
        <h3>Liste des Factures (${_facList.length})</h3>
        <input type="text" id="facQ" placeholder="Rechercher N°, client, site, contrat..." oninput="renderFacList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:66vh"><table class="dt"><thead><tr><th>N° Fact</th><th>Client</th><th class="num">Net (DA)</th></tr></thead><tbody id="facListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="facTitle">Nouvelle Facture Client <div class="actions">
          <button class="btn btn-ghost btn-sm" onclick="newFac()">+ Nouvelle</button>
          <button class="btn btn-gold btn-sm" onclick="if(_facCur) printDoc('FAC',_facCur.id); else toast('Sélectionnez ou enregistrez une facture',true)">🖨️ Imprimer Facture A4</button>
        </div></h3>

        <!-- USER & CLIENT PRESETS BAR -->
        <div style="background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:8px;padding:8px 11px;margin-bottom:10px;display:flex;flex-wrap:wrap;gap:7px;align-items:center">
          <span style="font-size:11.5px;font-weight:800;color:#166534">⭐ Modèles Facture (${SESSION.user}) :</span>
          <select id="facPresetSel" style="flex:1;min-width:170px;max-width:260px" onchange="applyFacPreset(this.value)">
            <option value="">-- Modèle standard --</option>
            ${_facPresets.map(p => `<option value="${p.id}">${p.is_default?'⭐ ':''}${p.nom}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" onclick="saveFacPreset()">💾 Sauver Modèle</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteFacPreset()" title="Supprimer le modèle sélectionné">🗑️</button>
          <button type="button" class="btn btn-gold btn-sm" onclick="saveClientFacProfile()" title="Enregistrer ces règles (HS, Pénalités, Affichage) comme profil automatique de ce client">🏢 Profil Client Auto</button>
        </div>

        <!-- COMPLETE SHOW / HIDE PANEL -->
        <div style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:8px;padding:9px 12px;margin-bottom:10px">
          <div style="font-size:11px;font-weight:800;color:var(--navy);margin-bottom:6px">🎛️ AFFICHER / MASQUER SUR LA FACTURE (Seul ce qui est coché apparaît à l'impression A4) :</div>
          <div style="display:flex;flex-wrap:wrap;gap:10px 14px;font-size:11.8px;font-weight:700;color:#1F2937">
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColContrat" checked onchange="syncFacUI()" style="width:auto"> N° Contrat/BC</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColSite" checked onchange="syncFacUI()" style="width:auto"> Projet / Site</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColFiscal" checked onchange="syncFacUI()" style="width:auto"> Fiche Fiscale</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColQte" checked onchange="syncFacUI()" style="width:auto"> Col. Quantité</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColUnite" checked onchange="syncFacUI()" style="width:auto"> Col. Unité</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColPU" checked onchange="syncFacUI()" style="width:auto"> Col. P.U HT</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px;color:#166534"><input type="checkbox" id="fColHS" onchange="syncFacUI()" style="width:auto"> ⏱️ Heures Supp.</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px;color:#991B1B"><input type="checkbox" id="fColPen" onchange="syncFacUI()" style="width:auto"> ⚠️ Pénalité Retard</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColTVA" onchange="syncFacUI()" style="width:auto"> TVA 19%</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColTvaExo" checked onchange="syncFacUI()" style="width:auto"> Ligne TVA EXO</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColFranchise" checked onchange="syncFacUI()" style="width:auto"> Mention Franchise</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColModeP" checked onchange="syncFacUI()" style="width:auto"> Mode Paiement</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColCB" checked onchange="syncFacUI()" style="width:auto"> Compte Bancaire</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px"><input type="checkbox" id="fColLettres" checked onchange="syncFacUI()" style="width:auto"> Montant Lettres</label>
            <label style="cursor:pointer;display:flex;align-items:center;gap:4px">Retenue Gar. :
              <select id="facRGPct" style="width:82px;padding:2px 4px;font-size:11.5px" onchange="syncFacUI()">
                <option value="0%">0%</option><option value="2%">2%</option><option value="5%">5%</option><option value="10%">10%</option><option value="CUSTOM">Autre %</option>
              </select>
              <input type="number" step="any" min="0" max="100" id="facRGCustom" value="0" style="width:58px;padding:2px 5px;display:none" oninput="recalcFac()" title="Taux Retenue de Garantie personnalisé (%)">
            </label>
          </div>
        </div>

        <div class="form-grid">
          <div style="grid-column:span 2"><label>CLIENT *</label><input type="text" id="facCli" list="dlClients" onchange="onSelectFacClient_v28(this.value)"></div>
          <div id="wrapFacCtr"><label>N° CONTRAT / BC / AVENANT</label><input type="text" id="facCtr"></div>
          <div id="wrapFacSite"><label>PROJET / SITE</label><input type="text" id="facSite" list="dlSites"></div>
          <div id="wrapFacModeP"><label>MODE PAIEMENT</label><select id="facModeP"><option>CHÈQUE OU VIREMENT</option><option>À TERME</option><option>VIREMENT BANCAIRE</option></select></div>
          <div id="wrapFacCB" style="grid-column:span 2"><label style="display:flex;justify-content:space-between;align-items:center">
              <span>COMPTE BANCAIRE SOCIÉTÉ (CB)</span>
              <label style="font-weight:600;font-size:10.5px;color:#1E5631;cursor:pointer;margin:0;display:flex;align-items:center;gap:3px">
                <input type="checkbox" id="facBankDef" style="width:auto"> Défaut pour ce client
              </label>
            </label>
            <div style="display:flex;gap:5px">
              <select id="facBank" style="flex:1">${(BOOT.params.COMPTE_BANCAIRE || ['004 00307 400 0027091-66 CPA BATNA','002 00035 0352200499 02 BEA HASSI MESSAOUD']).map(b => `<option value="${b}">${b}</option>`).join('')}</select>
              <button type="button" class="btn btn-ghost btn-sm" onclick="addNewBankAcc()" title="Ajouter un nouveau compte bancaire de la société">+ CB</button>
            </div>
          </div>
          <div><label>STATUT</label><select id="facStat"><option value="EN ATTENTE">EN ATTENTE</option><option value="ENCAISSÉE">ENCAISSÉE</option></select></div>
        </div>
        <div id="facFiscalBox" style="display:none;background:#F9FAFB;border:1px solid var(--border);border-radius:7px;padding:7px 11px;margin-bottom:10px;font-size:11.5px;color:#374151"></div>

        <!-- MULTI-LINE ITEMS TABLE -->
        <div style="background:#F9FAFB;border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:var(--navy);margin-bottom:6px">📋 LIGNES DE LA FACTURE (Engins, Périodes, Mobilisation...)</div>
          <div class="form-grid" style="margin-bottom:8px">
            <div style="grid-column:span 2"><label>DESCRIPTION / IMMAT / PÉRIODE *</label><textarea id="flDesc" rows="2" placeholder="Ex: LOCATION GRUE XCMG 50T&#10;IMM : 000021-723-30 — Période du 01/11/2026 au 30/11/2026"></textarea></div>
            <div><label>QUANTITÉ</label><input type="number" step="any" id="flQte" value="1"></div>
            <div><label>UNITÉ</label><select id="flUnite"><option>Jour</option><option>Heure</option><option>Forfait</option><option>Mois</option><option>Unité</option></select></div>
            <div><label>P.U HT (DA)</label><input type="number" step="any" id="flPU" value="0"></div>
            <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="addFacLine()">+ Ajouter Ligne</button></div>
          </div>
          <div class="tbl-wrap" style="max-height:200px"><table class="dt"><thead><tr>
            <th>Description</th><th class="ctr">Qté</th><th class="ctr">Unité</th><th class="num">P.U HT</th><th class="num">Total HT</th><th></th>
          </tr></thead><tbody id="facLinesBody"></tbody></table></div>
        </div>

        <!-- FLEXIBLE OVERTIME SECTION (5 METHODS) -->
        <div id="wrapFacHS" style="display:none;background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#166534;margin-bottom:6px">⏱️ HEURES SUPPLÉMENTAIRES (Adaptez le calcul selon le contrat du client)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div style="grid-column:span 2"><label>MÉTHODE DE CALCUL</label>
              <select id="facHsMode" onchange="recalcFac()">
                <option value="TARIF_HORAIRE">1. Tarif Horaire Fixe (Heures × Prix/h)</option>
                <option value="POURCENTAGE_JOUR">2. % du Tarif/Jour par heure (Heures × % × Tarif/J)</option>
                <option value="DIVISEUR_JOUR_MAJOR">3. Tarif/J ÷ H/Jour × Majoration (ex: ÷8 × 1.25 ou 1.5)</option>
                <option value="FORFAIT">4. Montant Forfaitaire (DA)</option>
                <option value="FORMULE_LIBRE">5. Formule Libre Personnalisée (ex: 10*4500 + 5*6000)</option>
              </select>
            </div>
            <div><label>LIBELLÉ SUR LA FACTURE</label><input type="text" id="facHsLabel" value="HEURES SUPPLÉMENTAIRES"></div>
            <div id="wrapHsQty"><label>NBR HEURES SUPP.</label><input type="number" step="any" id="facHsQty" value="0" oninput="recalcFac()"></div>
            <div id="wrapHsRate"><label id="lblHsRate">PRIX / HEURE (DA)</label><input type="number" step="any" id="facHsRate" value="0" oninput="recalcFac()"></div>
            <div id="wrapHsDiv" style="display:none"><label>HEURES / JOUR (BASE)</label><input type="number" step="any" id="facHsDiv" value="8" oninput="recalcFac()"></div>
            <div id="wrapHsCoef" style="display:none"><label>COEF. MAJORATION (ex: 1.25 / 1.5)</label><input type="number" step="any" id="facHsCoef" value="1.25" oninput="recalcFac()"></div>
            <div id="wrapHsForm" style="display:none;grid-column:span 2"><label>FORMULE LIBRE (DA)</label><input type="text" id="facHsForm" placeholder="Ex: (12 * 3500) + (4 * 5000)" oninput="recalcFac()"></div>
            <div><label>TOTAL HEURES SUPP. (DA)</label><input type="text" id="facHsTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <!-- FLEXIBLE DELAY PENALTY SECTION (6 METHODS) -->
        <div id="wrapFacPen" style="display:none;background:#FEF2F2;border:1.5px solid #FCA5A5;border-radius:8px;padding:10px;margin-bottom:10px">
          <div style="font-size:11.5px;font-weight:800;color:#991B1B;margin-bottom:6px">⚠️ PÉNALITÉ DE RETARD / INDISPONIBILITÉ (Adaptez le calcul selon le contrat du client)</div>
          <div class="form-grid" style="margin-bottom:0">
            <div style="grid-column:span 2"><label>MÉTHODE DE CALCUL</label>
              <select id="facPenMode" onchange="recalcFac()">
                <option value="POURCENTAGE_HT">1. Pourcentage du HT (%)</option>
                <option value="PAR_JOUR">2. Par Jour de Retard (Jours × Pénalité/J)</option>
                <option value="PAR_HEURE">3. Par Heure de Retard/Panne (Heures × Pénalité/h)</option>
                <option value="POURCENTAGE_JOUR">4. % du Tarif/Jour (Jours × % × Tarif/J)</option>
                <option value="FORFAIT">5. Montant Forfaitaire (DA)</option>
                <option value="FORMULE_LIBRE">6. Formule Libre Personnalisée (ex: 2*45000*1.5)</option>
              </select>
            </div>
            <div><label>LIBELLÉ SUR LA FACTURE</label><input type="text" id="facPenLabel" value="PÉNALITÉ DE RETARD"></div>
            <div id="wrapPenVal"><label id="lblPenVal">TAUX PÉNALITÉ (%)</label><input type="number" step="any" id="facPenVal" value="0" oninput="recalcFac()"></div>
            <div id="wrapPenRate" style="display:none"><label id="lblPenRate">PÉNALITÉ / JOUR (DA)</label><input type="number" step="any" id="facPenRate" value="0" oninput="recalcFac()"></div>
            <div id="wrapPenForm" style="display:none;grid-column:span 2"><label>FORMULE LIBRE (DA)</label><input type="text" id="facPenForm" placeholder="Ex: (3 * 50000) + 15000" oninput="recalcFac()"></div>
            <div><label>TOTAL PÉNALITÉ (DA)</label><input type="text" id="facPenTot" class="ro" readonly value="0,00"></div>
          </div>
        </div>

        <input type="hidden" id="facHT" value="0">
        <div id="facLivePreview" style="background:#FBF6E6;border:1px solid #D97706;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:12.5px;font-weight:700;color:#1B263B"></div>

        <button class="btn btn-primary" onclick="saveFac()">💾 Enregistrer / Modifier Facture</button>
      </div>
    </div>`;

  renderFacList();
  renderFacLines();
  const defP = _facPresets.find(p => p.is_default);
  if (defP) {
    document.getElementById('facPresetSel').value = String(defP.id);
    applyFacPreset(defP.id, true);
  } else {
    syncFacUI();
  }
};

function getCurrentFacConfig() {
  const el = id => document.getElementById(id);
  const rgSel = el('facRGPct')?.value || '0%';
  const rgVal = rgSel === 'CUSTOM' ? `${Number(el('facRGCustom')?.value || 0)}%` : rgSel;
  const hsMode = el('fColHS')?.checked ? (el('facHsMode')?.value || 'AUCUN') : 'AUCUN';
  const penMode = el('fColPen')?.checked ? (el('facPenMode')?.value || 'AUCUN') : 'AUCUN';
  let hsDetail = '';
  if (el('fColHS')?.checked) {
    const q = Number(el('facHsQty')?.value || 0), r = Number(el('facHsRate')?.value || 0);
    if (hsMode === 'TARIF_HORAIRE' && q > 0) hsDetail = `${q}h × ${fmt(r)}`;
    else if (hsMode === 'POURCENTAGE_JOUR' && q > 0) hsDetail = `${q}h × ${r}%/J`;
    else if (hsMode === 'DIVISEUR_JOUR_MAJOR' && q > 0) hsDetail = `${q}h (÷${el('facHsDiv')?.value||8} × ${el('facHsCoef')?.value||1.25})`;
    else if (hsMode === 'FORMULE_LIBRE') hsDetail = el('facHsForm')?.value || '';
  }
  let penDetail = '';
  if (el('fColPen')?.checked) {
    const v = Number(el('facPenVal')?.value || 0), r = Number(el('facPenRate')?.value || 0);
    if (penMode === 'POURCENTAGE_HT' && v > 0) penDetail = `${v}%`;
    else if (penMode === 'PAR_JOUR' && v > 0) penDetail = `${v}j × ${fmt(r)}`;
    else if (penMode === 'PAR_HEURE' && v > 0) penDetail = `${v}h × ${fmt(r)}`;
    else if (penMode === 'POURCENTAGE_JOUR' && v > 0) penDetail = `${v}j × ${r}%/J`;
    else if (penMode === 'FORMULE_LIBRE') penDetail = el('facPenForm')?.value || '';
  }
  return {
    show_contrat: !!el('fColContrat')?.checked,
    site: !!el('fColSite')?.checked,
    show_fiscal: !!el('fColFiscal')?.checked,
    show_qte: !!el('fColQte')?.checked,
    unite: !!el('fColUnite')?.checked,
    show_pu: !!el('fColPU')?.checked,
    hs: !!el('fColHS')?.checked,
    pen: !!el('fColPen')?.checked,
    tva: !!el('fColTVA')?.checked,
    show_tva_exo: !!el('fColTvaExo')?.checked,
    show_franchise: !!el('fColFranchise')?.checked,
    show_mode_p: !!el('fColModeP')?.checked,
    show_cb: !!el('fColCB')?.checked,
    show_lettres: !!el('fColLettres')?.checked,
    rg: rgVal !== '0%',
    regime_rg: rgVal,
    hs_mode: hsMode,
    hs_label: el('facHsLabel')?.value || 'HEURES SUPPLÉMENTAIRES',
    hs_rate: Number(el('facHsRate')?.value || 0),
    hs_div: Number(el('facHsDiv')?.value || 8),
    hs_coef: Number(el('facHsCoef')?.value || 1.25),
    hs_formula: el('facHsForm')?.value || '',
    hs_detail: hsDetail,
    pen_mode: penMode,
    pen_label: el('facPenLabel')?.value || 'PÉNALITÉ DE RETARD',
    pen_val: Number(el('facPenVal')?.value || 0),
    pen_rate: Number(el('facPenRate')?.value || 0),
    pen_formula: el('facPenForm')?.value || '',
    pen_detail: penDetail,
    mode_paiement: el('facModeP')?.value || 'CHÈQUE OU VIREMENT',
    bank_cb: el('facBank')?.value || ''
  };
}

function applyFacConfigToUI(cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  const setChk = (id, val, def = true) => { const e = document.getElementById(id); if (e) e.checked = val !== undefined ? !!val : def; };
  setChk('fColContrat', cfg.show_contrat, true);
  setChk('fColSite', cfg.site, true);
  setChk('fColFiscal', cfg.show_fiscal, true);
  setChk('fColQte', cfg.show_qte, true);
  setChk('fColUnite', cfg.unite, true);
  setChk('fColPU', cfg.show_pu, true);
  setChk('fColHS', cfg.hs, false);
  setChk('fColPen', cfg.pen, false);
  setChk('fColTVA', cfg.tva, false);
  setChk('fColTvaExo', cfg.show_tva_exo, true);
  setChk('fColFranchise', cfg.show_franchise, true);
  setChk('fColModeP', cfg.show_mode_p, true);
  setChk('fColCB', cfg.show_cb, true);
  setChk('fColLettres', cfg.show_lettres, true);

  if (cfg.regime_rg) {
    const sel = document.getElementById('facRGPct');
    if (['0%','2%','5%','10%'].includes(cfg.regime_rg)) {
      sel.value = cfg.regime_rg;
    } else {
      sel.value = 'CUSTOM';
      document.getElementById('facRGCustom').value = parseFloat(String(cfg.regime_rg).replace('%','')) || 0;
    }
  }
  if (cfg.hs_mode && cfg.hs_mode !== 'AUCUN') document.getElementById('facHsMode').value = cfg.hs_mode;
  if (cfg.hs_label) document.getElementById('facHsLabel').value = cfg.hs_label;
  if (cfg.hs_rate !== undefined) document.getElementById('facHsRate').value = cfg.hs_rate;
  if (cfg.hs_div !== undefined) document.getElementById('facHsDiv').value = cfg.hs_div;
  if (cfg.hs_coef !== undefined) document.getElementById('facHsCoef').value = cfg.hs_coef;
  if (cfg.hs_formula !== undefined) document.getElementById('facHsForm').value = cfg.hs_formula;

  if (cfg.pen_mode && cfg.pen_mode !== 'AUCUN') document.getElementById('facPenMode').value = cfg.pen_mode;
  if (cfg.pen_label) document.getElementById('facPenLabel').value = cfg.pen_label;
  if (cfg.pen_val !== undefined) document.getElementById('facPenVal').value = cfg.pen_val;
  if (cfg.pen_rate !== undefined) document.getElementById('facPenRate').value = cfg.pen_rate;
  if (cfg.pen_formula !== undefined) document.getElementById('facPenForm').value = cfg.pen_formula;

  if (cfg.mode_paiement && document.getElementById('facModeP')) document.getElementById('facModeP').value = cfg.mode_paiement;
  if (cfg.bank_cb) setFacBankVal(cfg.bank_cb);
  syncFacUI();
}

function onSelectFacClient_v28(nom) {
  showClientFiscal(nom);
  if (_facCur) return; // Don't overwrite settings when editing an existing invoice
  const c = CACHE.clients.find(x => x.nom.toUpperCase() === String(nom || '').toUpperCase().trim());
  if (c && c.facture_config_json) {
    try {
      const prof = JSON.parse(c.facture_config_json);
      applyFacConfigToUI(prof);
      toast(`Profil de facturation chargé automatiquement pour ${c.nom}`);
    } catch (e) {}
  }
}

function applyFacPreset(pid, silent = false) {
  const p = _facPresets.find(x => String(x.id) === String(pid));
  if (!p || !p.config) return;
  applyFacConfigToUI(p.config);
  if (!silent) toast(`Modèle de facture appliqué : ${p.nom}`);
}

async function saveFacPreset() {
  const nom = prompt('Nom de ce modèle de facture (pour votre compte ' + SESSION.user + ') :', 'Mon modèle de facture');
  if (!nom || !nom.trim()) return;
  const res = await api('/api/presets', 'POST', { scope: 'facture_layout', nom: nom.trim(), is_default: false, config: getCurrentFacConfig() });
  _facPresets = await api('/api/presets?scope=facture_layout');
  const sel = document.getElementById('facPresetSel');
  if (sel) {
    sel.innerHTML = '<option value="">-- Modèle standard --</option>' +
      _facPresets.map(p => `<option value="${p.id}">${p.is_default?'⭐ ':''}${p.nom}</option>`).join('');
    sel.value = String(res.id);
  }
  toast(`💾 Modèle "${res.nom}" enregistré !`);
}

async function deleteFacPreset() {
  const sel = document.getElementById('facPresetSel');
  const pid = sel?.value;
  if (!pid) return toast('Sélectionnez un modèle à supprimer', true);
  await api('/api/presets/delete', 'POST', { id: Number(pid) });
  _facPresets = await api('/api/presets?scope=facture_layout');
  sel.innerHTML = '<option value="">-- Modèle standard --</option>' +
    _facPresets.map(p => `<option value="${p.id}">${p.is_default?'⭐ ':''}${p.nom}</option>`).join('');
  toast('Modèle supprimé');
}

async function saveClientFacProfile() {
  const cli = document.getElementById('facCli')?.value?.trim();
  if (!cli) return toast('Choisissez d\'abord un client', true);
  try {
    await api('/api/clients/facture_profile', 'POST', { client: cli, profile: getCurrentFacConfig() });
    CACHE.clients = await api('/api/clients');
    toast(`🏢 Profil de facturation sauvegardé par défaut pour ${cli} !`);
  } catch (e) { toast(e.message, true); }
}

syncFacUI = function() {
  const el = id => document.getElementById(id);
  if (el('wrapFacCtr')) el('wrapFacCtr').style.display = el('fColContrat')?.checked ? '' : 'none';
  if (el('wrapFacSite')) el('wrapFacSite').style.display = el('fColSite')?.checked ? '' : 'none';
  if (el('wrapFacModeP')) el('wrapFacModeP').style.display = el('fColModeP')?.checked ? '' : 'none';
  if (el('wrapFacCB')) el('wrapFacCB').style.display = el('fColCB')?.checked ? '' : 'none';
  if (el('wrapFacHS')) el('wrapFacHS').style.display = el('fColHS')?.checked ? '' : 'none';
  if (el('wrapFacPen')) el('wrapFacPen').style.display = el('fColPen')?.checked ? '' : 'none';
  if (el('facRGCustom')) el('facRGCustom').style.display = (el('facRGPct')?.value === 'CUSTOM') ? 'inline-block' : 'none';
  recalcFac();
};

recalcFac = function() {
  const el = id => document.getElementById(id);
  const ht = _facLines.reduce((s, l) => s + Number(l.montant_ht || 0), 0);
  if (el('facHT')) el('facHT').value = ht.toFixed(2);
  const baseJour = (_facLines[0] && Number(_facLines[0].pu_ht) > 0) ? Number(_facLines[0].pu_ht) : ht;

  const showHS = el('fColHS')?.checked;
  const showPen = el('fColPen')?.checked;
  const showTVA = el('fColTVA')?.checked;
  const rgSel = el('facRGPct')?.value || '0%';
  const rgPct = rgSel === 'CUSTOM' ? (Number(el('facRGCustom')?.value || 0)) : (parseFloat(String(rgSel).replace('%', '')) || 0);

  let hsM = 0;
  if (showHS) {
    const hm = el('facHsMode').value;
    el('wrapHsQty').style.display = (hm === 'FORFAIT' || hm === 'FORMULE_LIBRE') ? 'none' : '';
    el('wrapHsRate').style.display = (hm === 'DIVISEUR_JOUR_MAJOR' || hm === 'FORMULE_LIBRE') ? 'none' : '';
    el('wrapHsDiv').style.display = (hm === 'DIVISEUR_JOUR_MAJOR') ? '' : 'none';
    el('wrapHsCoef').style.display = (hm === 'DIVISEUR_JOUR_MAJOR') ? '' : 'none';
    el('wrapHsForm').style.display = (hm === 'FORMULE_LIBRE') ? '' : 'none';
    el('lblHsRate').textContent = hm === 'FORFAIT' ? 'MONTANT FORFAIT (DA)' : (hm === 'POURCENTAGE_JOUR' ? 'POURCENTAGE / HEURE (%)' : 'PRIX / HEURE (DA)');

    const hq = Number(el('facHsQty').value || 0);
    const hr = Number(el('facHsRate').value || 0);
    if (hm === 'FORFAIT') hsM = hr;
    else if (hm === 'TARIF_HORAIRE') hsM = hq * hr;
    else if (hm === 'POURCENTAGE_JOUR') hsM = hq * (baseJour * hr / 100);
    else if (hm === 'DIVISEUR_JOUR_MAJOR') {
      const dv = Number(el('facHsDiv').value || 8) || 8;
      const cf = Number(el('facHsCoef').value || 1.25) || 1;
      hsM = hq * (baseJour / dv) * cf;
    } else if (hm === 'FORMULE_LIBRE') {
      try { hsM = Math.max(0, safeEvalFormula(el('facHsForm').value)); } catch (e) { hsM = 0; }
    }
    el('facHsTot').value = fmt(hsM);
  }

  let penM = 0;
  if (showPen) {
    const pm = el('facPenMode').value;
    el('wrapPenVal').style.display = (pm === 'FORMULE_LIBRE') ? 'none' : '';
    el('wrapPenRate').style.display = (pm === 'PAR_JOUR' || pm === 'PAR_HEURE' || pm === 'POURCENTAGE_JOUR') ? '' : 'none';
    el('wrapPenForm').style.display = (pm === 'FORMULE_LIBRE') ? '' : 'none';
    el('lblPenVal').textContent = pm === 'FORFAIT' ? 'MONTANT PÉNALITÉ (DA)' : (pm === 'PAR_JOUR' || pm === 'POURCENTAGE_JOUR' ? 'JOURS DE RETARD' : (pm === 'PAR_HEURE' ? 'HEURES DE RETARD' : 'TAUX PÉNALITÉ (%)'));
    el('lblPenRate').textContent = pm === 'PAR_HEURE' ? 'PÉNALITÉ / HEURE (DA)' : (pm === 'POURCENTAGE_JOUR' ? '% DU TARIF/JOUR' : 'PÉNALITÉ / JOUR (DA)');

    const pv = Number(el('facPenVal').value || 0);
    const pr = Number(el('facPenRate').value || 0);
    if (pm === 'FORFAIT') penM = pv;
    else if (pm === 'POURCENTAGE_HT') penM = (ht + hsM) * pv / 100;
    else if (pm === 'PAR_JOUR' || pm === 'PAR_HEURE') penM = pv * pr;
    else if (pm === 'POURCENTAGE_JOUR') penM = pv * (baseJour * pr / 100);
    else if (pm === 'FORMULE_LIBRE') {
      try { penM = Math.max(0, safeEvalFormula(el('facPenForm').value)); } catch (e) { penM = 0; }
    }
    el('facPenTot').value = fmt(penM);
  }

  const htNet = Math.max(0, ht + hsM - penM);
  const tva = showTVA ? htNet * 0.19 : 0;
  const rg = rgPct > 0 ? htNet * (rgPct / 100) : 0;
  const net = htNet + tva - rg;

  const parts = [`TOTAL HT : ${fmt(ht)} DA`];
  if (showHS && hsM > 0) parts.push(`<span style="color:#166534">+ ${el('facHsLabel')?.value||'Heures Supp.'} : ${fmt(hsM)} DA</span>`);
  if (showPen && penM > 0) parts.push(`<span style="color:#991B1B">- ${el('facPenLabel')?.value||'Pénalité'} : ${fmt(penM)} DA</span>`);
  if (rgPct > 0) parts.push(`- Ret. Gar. ${rgPct}% : ${fmt(rg)} DA`);
  parts.push(showTVA ? `+ TVA 19% : ${fmt(tva)} DA` : `TVA : EXO`);
  parts.push(`<span style="font-size:14px;color:var(--navy)">= NET À PAYER : ${fmt(net)} DA</span>`);
  if (el('facLivePreview')) el('facLivePreview').innerHTML = parts.join(' &nbsp;|&nbsp; ');
};

loadFac = function(id) {
  const f = _facList.find(x => x.id === id); if (!f) return;
  _facCur = f;
  document.getElementById('facTitle').firstChild.textContent = `Modifier Facture : ${f.num_facture} `;
  document.getElementById('facCli').value = f.client || '';
  showClientFiscal(f.client);
  document.getElementById('facCtr').value = f.num_contrat || '';
  document.getElementById('facSite').value = f.lieu_site || '';
  document.getElementById('facStat').value = f.statut || 'EN ATTENTE';
  if (f.mode_paiement && document.getElementById('facModeP')) document.getElementById('facModeP').value = f.mode_paiement;
  if (f.bank_cb) setFacBankVal(f.bank_cb);

  _facLines = [];
  try { if (f.lignes_json) _facLines = JSON.parse(f.lignes_json); } catch (e) {}
  if (!_facLines.length && Number(f.montant_ht || 0) > 0) {
    _facLines = [{ description: f.designation || 'LOCATION MATÉRIEL', quantite: f.nbr_jours || 1, unite: 'Jour', pu_ht: f.tarif_jour || f.montant_ht, montant_ht: Number(f.montant_ht) }];
  }
  renderFacLines();

  let cfg = {};
  try { if (f.cols_config) cfg = JSON.parse(f.cols_config); } catch (e) {}
  cfg.tva = (f.regime_tva === 'OUI');
  cfg.regime_rg = f.regime_rg || '0%';
  cfg.hs = cfg.hs !== undefined ? cfg.hs : (Number(f.hs_montant || 0) > 0);
  cfg.pen = cfg.pen !== undefined ? cfg.pen : (Number(f.pen_montant || 0) > 0);
  if (f.hs_mode && f.hs_mode !== 'AUCUN') cfg.hs_mode = f.hs_mode;
  if (f.pen_mode && f.pen_mode !== 'AUCUN') cfg.pen_mode = f.pen_mode;
  applyFacConfigToUI(cfg);

  document.getElementById('facHsQty').value = f.hs_qty || 0;
  document.getElementById('facHsRate').value = f.hs_rate || 0;
  document.getElementById('facPenVal').value = f.pen_val || 0;
  document.getElementById('facPenRate').value = f.pen_rate || 0;
  recalcFac();
  renderFacList();
};

saveFac = async function() {
  if (!_facLines.length) return toast('Ajoutez au moins une ligne à la facture', true);
  try {
    const cfg = getCurrentFacConfig();
    const res = await api('/api/factures', 'POST', {
      id: _facCur ? _facCur.id : null,
      num_facture: _facCur ? _facCur.num_facture : '',
      client: document.getElementById('facCli').value,
      num_contrat: cfg.show_contrat ? document.getElementById('facCtr').value : '',
      lieu_site: cfg.site ? document.getElementById('facSite').value : '',
      lignes: _facLines,
      hs_mode: cfg.hs ? document.getElementById('facHsMode').value : 'AUCUN',
      hs_qty: cfg.hs ? document.getElementById('facHsQty').value : 0,
      hs_rate: cfg.hs ? document.getElementById('facHsRate').value : 0,
      pen_mode: cfg.pen ? document.getElementById('facPenMode').value : 'AUCUN',
      pen_val: cfg.pen ? document.getElementById('facPenVal').value : 0,
      pen_rate: cfg.pen ? document.getElementById('facPenRate').value : 0,
      regime_tva: cfg.tva ? 'OUI' : 'EXONÉRÉ',
      regime_rg: cfg.regime_rg,
      mode_paiement: document.getElementById('facModeP').value,
      bank_cb: document.getElementById('facBank').value,
      save_bank_default: !!document.getElementById('facBankDef')?.checked,
      statut: document.getElementById('facStat').value,
      cols_config: cfg
    });
    toast(`Facture ${res.num_facture} enregistrée (Net : ${fmt(res.net_a_payer)} DA)`);
    markTabDirty(false);
    if (document.getElementById('facBankDef')?.checked) {
      CACHE.clients = await api('/api/clients');
      document.getElementById('facBankDef').checked = false;
    }
    _facList = await api('/api/factures');
    _facCur = _facList.find(x => x.id === res.id) || _facList.find(x => x.num_facture === res.num_facture);
    renderFacList();
  } catch (e) { toast(e.message, true); }
};



// === V38 ENGINE: FILTRES INTELLIGENTS MULTI-CRITÈRES (TOUS TABLEAUX) + CHÈQUES/BS/DOCS FACTURES + BR DATE & TRI ===
(function() {
  // Helper: parse DD/MM/YYYY or YYYY-MM-DD to YYYY-MM-DD string for comparison
  function _parseDateISO(str) {
    if (!str) return '';
    const s = String(str).trim();
    let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return '';
  }

  // Helper: extract year from num_facture or date_facture
  function _facYear(f) {
    const m1 = String(f.num_facture || '').match(/\/(\d{4})/);
    if (m1) return m1[1];
    const m2 = String(f.date_facture || '').match(/(\d{4})/);
    if (m2) return m2[1];
    return '';
  }

  // Inject compact styles for V38 Smart Filter Bars & Linked Docs Panel
  const st = document.createElement('style');
  st.textContent = `
    .v38-fbar { display:flex; flex-wrap:wrap; gap:6px; align-items:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:12px; }
    .v38-fbar input, .v38-fbar select { padding:5px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; background:#fff; color:#1e293b; max-width:170px; }
    .v38-fbar input[type="date"] { max-width:132px; }
    .v38-fbar .v38-stat { margin-left:auto; font-weight:600; color:#0f172a; background:#e0f2fe; padding:4px 9px; border-radius:6px; white-space:nowrap; }
    .v38-fbar .v38-rst { padding:4px 8px; border:1px solid #fca5a5; background:#fef2f2; color:#b91c1c; border-radius:6px; cursor:pointer; font-size:11px; font-weight:600; }
    .v38-fbar .v38-rst:hover { background:#fee2e2; }
    .v38-links-box { margin-top:14px; border:1px solid #cbd5e1; border-radius:10px; background:#f8fafc; padding:12px; }
    .v38-links-hdr { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #e2e8f0; padding-bottom:6px; }
    .v38-links-hdr h4 { margin:0; font-size:13px; color:#0f172a; }
    .v38-links-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px; }
    .v38-link-card { background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; font-size:11.5px; }
    .v38-link-card h5 { margin:0 0 6px 0; font-size:12px; color:#1d4ed8; display:flex; justify-content:space-between; }
    .v38-link-item { padding:5px 6px; border-bottom:1px dashed #e2e8f0; display:flex; justify-content:space-between; gap:6px; align-items:center; }
    .v38-link-item:last-child { border-bottom:none; }
    .v38-badge { display:inline-block; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:700; background:#dbeafe; color:#1e40af; }
    .v38-badge.chq { background:#dcfce7; color:#166534; }
    .v38-badge.bs { background:#fef3c7; color:#92400e; }
    .v38-badge.om { background:#f3e8ff; color:#6b21a8; }
    th.v38-sort { cursor:pointer; user-select:none; }
    th.v38-sort:hover { background:#e2e8f0; }
  `;
  document.head.appendChild(st);

  // =========================================================================
  // 1. FACTURATION CLIENTS: MULTI-CRITERIA SMART FILTER + CHÈQUES/BS/DOCS
  // =========================================================================
  const _origViewFactures_v38 = viewFactures;
  viewFactures = async function() {
    await _origViewFactures_v38();
    const facQ = document.getElementById('facQ');
    if (facQ && !document.getElementById('v38FacFilterBar')) {
      const clients = [...new Set(_facList.map(f => (f.client||'').trim()).filter(Boolean))].sort();
      const sites = [...new Set(_facList.map(f => (f.lieu_site||'').trim()).filter(Boolean))].sort();
      const years = [...new Set(_facList.map(_facYear).filter(Boolean))].sort().reverse();
      const statuts = [...new Set(_facList.map(f => (f.statut||'').trim()).filter(Boolean))].sort();

      const bar = document.createElement('div');
      bar.id = 'v38FacFilterBar';
      bar.className = 'v38-fbar';
      bar.innerHTML = `
        <input type="text" id="facQ_v38" placeholder="🔍 N°, client, site, contrat..." oninput="renderFacList()" style="flex:1;min-width:130px">
        <select id="facFCli" onchange="renderFacList()"><option value="">Tous Clients</option>${clients.map(c=>`<option value="${c}">${c}</option>`).join('')}</select>
        <select id="facFSite" onchange="renderFacList()"><option value="">Toutes Destinations</option>${sites.map(s=>`<option value="${s}">${s}</option>`).join('')}</select>
        <select id="facFYear" onchange="renderFacList()"><option value="">Toutes Années</option>${years.map(y=>`<option value="${y}">${y}</option>`).join('')}</select>
        <select id="facFStat" onchange="renderFacList()"><option value="">Tous Statuts</option>${statuts.map(s=>`<option value="${s}">${s}</option>`).join('')}</select>
        <input type="date" id="facFDu" title="Date début" onchange="renderFacList()">
        <input type="date" id="facFAu" title="Date fin" onchange="renderFacList()">
        <span class="v38-stat" id="facFStatCount">${_facList.length} factures</span>
        <button type="button" class="v38-rst" onclick="resetFacFilters_v38()">✕ Reset</button>
      `;
      facQ.style.display = 'none';
      facQ.insertAdjacentElement('afterend', bar);

      // Mark table as custom-filtered so universal observer skips it
      const tbl = bar.nextElementSibling?.querySelector('table.dt');
      if (tbl) tbl.dataset.v38Custom = '1';
    }

    // Add Linked Chèques / BS / Docs container inside the right-hand Facture card
    const facTitle = document.getElementById('facTitle');
    if (facTitle && !document.getElementById('v38FacLinksPanel')) {
      const rightCard = facTitle.closest('.card');
      if (rightCard) {
        const panel = document.createElement('div');
        panel.id = 'v38FacLinksPanel';
        panel.className = 'v38-links-box';
        panel.innerHTML = `<div class="v38-links-hdr"><h4>🔗 Chèques, BS, Pointages &amp; Documents liés</h4><span style="font-size:11px;color:#64748b">Sélectionnez une facture à gauche pour voir ses chèques et documents</span></div>`;
        rightCard.appendChild(panel);
      }
    }
    renderFacList();
  };

  window.resetFacFilters_v38 = function() {
    ['facQ_v38','facFCli','facFSite','facFYear','facFStat','facFDu','facFAu'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    renderFacList();
  };

  renderFacList = function() {
    const q = (document.getElementById('facQ_v38')?.value || document.getElementById('facQ')?.value || '').trim();
    const fCli = (document.getElementById('facFCli')?.value || '').trim().toUpperCase();
    const fSite = (document.getElementById('facFSite')?.value || '').trim().toUpperCase();
    const fYear = (document.getElementById('facFYear')?.value || '').trim();
    const fStat = (document.getElementById('facFStat')?.value || '').trim().toUpperCase();
    const fDu = document.getElementById('facFDu')?.value || '';
    const fAu = document.getElementById('facFAu')?.value || '';

    const rows = _facList.filter(f => {
      if (q && !smartMatch(`${f.num_facture} ${f.client} ${f.lieu_site} ${f.num_contrat} ${f.designation} ${f.date_facture} ${f.statut}`, q)) return false;
      if (fCli && String(f.client||'').trim().toUpperCase() !== fCli) return false;
      if (fSite && String(f.lieu_site||'').trim().toUpperCase() !== fSite) return false;
      if (fYear && _facYear(f) !== fYear) return false;
      if (fStat && String(f.statut||'').trim().toUpperCase() !== fStat) return false;
      if (fDu || fAu) {
        const dIso = _parseDateISO(f.date_facture);
        if (!dIso) return false;
        if (fDu && dIso < fDu) return false;
        if (fAu && dIso > fAu) return false;
      }
      return true;
    });

    const totalNet = rows.reduce((s, x) => s + Number(x.net_a_payer || 0), 0);
    const statEl = document.getElementById('facFStatCount');
    if (statEl) statEl.textContent = `${rows.length} / ${_facList.length} • ${fmt(totalNet)} DA`;

    const tbody = document.getElementById('facListBody');
    if (!tbody) return;
    tbody.innerHTML = rows.slice(0, 300).map(f => `
      <tr style="cursor:pointer" class="${_facCur && _facCur.id===f.id?'selected row-active':''}" onclick="loadFac(${f.id})">
        <td><b>${f.num_facture}</b><div style="font-size:10px;color:#64748b">${f.date_facture||''}</div></td>
        <td>${f.client}<div style="font-size:10px;color:#0369a1">${f.lieu_site||''}</div></td>
        <td class="num">${fmt(f.net_a_payer)}<div style="font-size:9.5px;color:${String(f.statut||'').includes('ENCAIS')||String(f.statut||'').includes('PAY')?'#15803d':'#b45309'}">${f.statut||''}</div></td>
      </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:#64748b;padding:14px">Aucune facture ne correspond aux filtres</td></tr>';
  };

  // Hook loadFac to also load Chèques, BS, OM, Pointages & Documents liés
  const _origLoadFac_v38 = loadFac;
  loadFac = function(id) {
    _origLoadFac_v38(id);
    if (_facCur) loadFacLinks_v38(_facCur.id);
  };

  window.loadFacLinks_v38 = async function(facId) {
    const panel = document.getElementById('v38FacLinksPanel');
    if (!panel) return;
    panel.innerHTML = `<div class="v38-links-hdr"><h4>🔗 Chargement des Chèques, BS &amp; Documents...</h4></div>`;
    try {
      const data = await api(`/api/factures/${facId}/links`);
      const f = data.facture || _facCur;
      const chqHtml = (data.cheques || []).length ? data.cheques.map(c => `
        <div class="v38-link-item">
          <div><span class="v38-badge chq">CHÈQUE / RÈG.</span> <b>${c.date_op || '-'}</b><br><span>${c.description || ''}</span>${c.observation ? `<br><i style="color:#475569">${c.observation}</i>`:''}</div>
          <div style="text-align:right;white-space:nowrap"><b>${fmt(c.credit || c.debit || 0)} DA</b></div>
        </div>`).join('') : '<div style="color:#94a3b8;padding:4px">Aucun chèque enregistré dans le relevé client pour ce N°</div>';

      const bsHtml = (data.bs || []).length ? data.bs.map(b => `
        <div class="v38-link-item">
          <div><span class="v38-badge bs">${b.num_bs}</span> <b>${b.date_bs || ''}</b> • ${b.immatriculation || b.site || ''}<br><span>${b.designation || ''} (Qté: ${b.quantite})</span></div>
        </div>`).join('') : '<div style="color:#94a3b8;padding:4px">Aucun BS détecté pour ce site / matricule</div>';

      const ptOmItems = [
        ...(data.pointages || []).map(p => `<div class="v38-link-item"><div><span class="v38-badge">POINTAGE</span> <b>${p.mois||''}</b> • ${p.site_tp||''} • ${p.immatriculation||''} (${p.nbr_jours||0}j)</div><div>${p.etat_facture||''}</div></div>`),
        ...(data.om || []).map(o => `<div class="v38-link-item"><div><span class="v38-badge om">OM ${o.num_om}</span> <b>${o.date_le||''}</b> • ${o.nom_prenom||''} → ${o.destination||''}</div></div>`)
      ].join('') || '<div style="color:#94a3b8;padding:4px">Aucun pointage / OM détecté</div>';

      const docsHtml = (data.docs || []).length ? data.docs.map(d => `
        <div class="v38-link-item">
          <div><span class="v38-badge">${d.doc_type}</span> <b>${d.ref_doc || d.filename || 'Document'}</b> (${d.date_doc||''})${d.montant?` • <b>${fmt(d.montant)} DA</b>`:''}${d.notes?`<br><span style="color:#475569">${d.notes}</span>`:''}</div>
          <div style="display:flex;gap:4px">
            ${d.data_b64 ? `<a href="${d.data_b64}" download="${d.filename||'document'}" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:10px;text-decoration:none">⬇️</a>` : ''}
            <button type="button" class="v38-rst" style="padding:2px 6px" onclick="delFacDoc_v38(${d.id}, ${f.id})">🗑️</button>
          </div>
        </div>`).join('') : '<div style="color:#94a3b8;padding:4px">Aucun document joint manuellement</div>';

      panel.innerHTML = `
        <div class="v38-links-hdr">
          <h4>🔗 Chèques, BS, Pointages &amp; Documents liés — Facture ${f.num_facture}</h4>
          <button type="button" class="btn btn-primary btn-sm" onclick="openAddFacDocModal_v38(${f.id}, '${(f.num_facture||'').replace(/'/g,"\\'")}')">+ Lier Chèque / BS / Document</button>
        </div>
        <div class="v38-links-grid">
          <div class="v38-link-card"><h5>💳 Chèques &amp; Paiements <span>(${data.cheques.length})</span></h5>${chqHtml}</div>
          <div class="v38-link-card"><h5>📦 BS (Bons de Sortie) <span>(${data.bs.length})</span></h5>${bsHtml}</div>
          <div class="v38-link-card"><h5>📋 Pointages &amp; OM <span>(${data.pointages.length + data.om.length})</span></h5>${ptOmItems}</div>
          <div class="v38-link-card"><h5>📎 Documents joints <span>(${data.docs.length})</span></h5>${docsHtml}</div>
        </div>`;
    } catch (e) {
      panel.innerHTML = `<div style="color:#b91c1c;font-size:12px">Erreur chargement liaisons: ${e.message}</div>`;
    }
  };

  window.openAddFacDocModal_v38 = function(facId, numFac) {
    const old = document.getElementById('v38DocModal');
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'v38DocModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9999;display:flex;align-items:center;justify-content:center;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:440px;max-width:95vw;box-shadow:0 20px 40px rgba(0,0,0,.25)">
        <h3 style="margin:0 0 12px 0;font-size:15px">📎 Lier un Chèque / BS / Document à la Facture ${numFac}</h3>
        <div style="display:grid;gap:8px;font-size:12px">
          <div><label>Type de document</label><select id="v38DocType" style="width:100%;padding:6px"><option value="CHÈQUE">💳 Chèque</option><option value="VIREMENT">🏦 Virement / Ordre</option><option value="BS">📦 Bon de Sortie (BS)</option><option value="ATTACHEMENT">📋 Attachement / Pointage</option><option value="OM">🚗 Ordre de Mission (OM)</option><option value="AUTRE">📄 Autre Document</option></select></div>
          <div><label>N° Référence (N° Chèque, N° BS...)</label><input type="text" id="v38DocRef" placeholder="Ex: CHQ N° 458210 ou BS-124" style="width:100%;padding:6px"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div><label>Date</label><input type="date" id="v38DocDate" style="width:100%;padding:6px"></div>
            <div><label>Montant (DA, optionnel)</label><input type="number" step="any" id="v38DocMnt" value="0" style="width:100%;padding:6px"></div>
          </div>
          <div><label>Notes / Détails</label><input type="text" id="v38DocNotes" placeholder="Banque, chantier, remarque..." style="width:100%;padding:6px"></div>
          <div><label>Fichier joint (PDF / Image, optionnel)</label><input type="file" id="v38DocFile" accept=".pdf,image/*" style="width:100%"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v38DocModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="saveFacDoc_v38(${facId}, '${numFac.replace(/'/g,"\\'")}')">💾 Enregistrer</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.saveFacDoc_v38 = async function(facId, numFac) {
    const fileInput = document.getElementById('v38DocFile');
    let filename = '', data_b64 = '';
    if (fileInput && fileInput.files && fileInput.files[0]) {
      const f = fileInput.files[0];
      filename = f.name;
      data_b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = rej;
        r.readAsDataURL(f);
      });
    }
    const dtRaw = document.getElementById('v38DocDate')?.value || '';
    const dtFmt = dtRaw ? dtRaw.split('-').reverse().join('/') : '';
    try {
      await api('/api/factures/docs', 'POST', {
        facture_id: facId,
        num_facture: numFac,
        doc_type: document.getElementById('v38DocType')?.value || 'DOCUMENT',
        ref_doc: document.getElementById('v38DocRef')?.value || '',
        date_doc: dtFmt,
        montant: Number(document.getElementById('v38DocMnt')?.value || 0),
        notes: document.getElementById('v38DocNotes')?.value || '',
        filename, data_b64
      });
      document.getElementById('v38DocModal')?.remove();
      toast('✅ Document lié à la facture !');
      loadFacLinks_v38(facId);
    } catch (e) { toast(e.message, true); }
  };

  window.delFacDoc_v38 = async function(docId, facId) {
    if (!confirm('Supprimer ce document lié ?')) return;
    try {
      await api('/api/factures/docs/delete', 'POST', { id: docId });
      toast('🗑️ Document supprimé');
      loadFacLinks_v38(facId);
    } catch (e) { toast(e.message, true); }
  };

  // =========================================================================
  // 2. BR (BONS DE RÉCEPTION): COLONNE DATE + TRI + FILTRES MULTI-CRITÈRES
  // =========================================================================
  let _brSortKey = 'date_br';
  let _brSortDir = -1; // -1 = desc (most recent first)

  const _origViewBR_v38 = viewBR;
  viewBR = async function(extra = null) {
    await _origViewBR_v38(extra);
    const brQ = document.getElementById('brQ');
    if (brQ && !document.getElementById('v38BrFilterBar')) {
      const fourns = [...new Set(_brDocs.map(d => (d.fournisseur||'').trim()).filter(Boolean))].sort();
      const stats = [...new Set(_brDocs.map(d => (d.statut_validation||'').trim()).filter(Boolean))].sort();

      const bar = document.createElement('div');
      bar.id = 'v38BrFilterBar';
      bar.className = 'v38-fbar';
      bar.innerHTML = `
        <input type="text" id="brQ_v38" placeholder="🔍 N° BR, BC, BL, fournisseur..." oninput="renderBRList()" style="flex:1;min-width:130px">
        <select id="brFFourn" onchange="renderBRList()"><option value="">Tous Fournisseurs</option>${fourns.map(x=>`<option value="${x}">${x}</option>`).join('')}</select>
        <select id="brFStat" onchange="renderBRList()"><option value="">Tous Statuts</option>${stats.map(x=>`<option value="${x}">${x}</option>`).join('')}</select>
        <input type="date" id="brFDu" title="Date début" onchange="renderBRList()">
        <input type="date" id="brFAu" title="Date fin" onchange="renderBRList()">
        <span class="v38-stat" id="brFStatCount">${_brDocs.length} BR</span>
        <button type="button" class="v38-rst" onclick="resetBRFilters_v38()">✕ Reset</button>
      `;
      brQ.style.display = 'none';
      brQ.insertAdjacentElement('afterend', bar);

      // Upgrade BR table header to include sortable Date column
      const tbl = bar.nextElementSibling?.querySelector('table.dt');
      if (tbl) {
        tbl.dataset.v38Custom = '1';
        const thead = tbl.querySelector('thead');
        if (thead) {
          thead.innerHTML = `<tr>
            <th class="v38-sort" onclick="sortBR_v38('num_br')">N° BR ⇅</th>
            <th class="v38-sort" onclick="sortBR_v38('date_br')">Date ⇅</th>
            <th class="v38-sort" onclick="sortBR_v38('fournisseur')">Fournisseur ⇅</th>
            <th class="num v38-sort" onclick="sortBR_v38('total_ttc')">Total TTC ⇅</th>
          </tr>`;
        }
      }
    }
    renderBRList();
  };

  window.sortBR_v38 = function(key) {
    if (_brSortKey === key) _brSortDir *= -1;
    else { _brSortKey = key; _brSortDir = (key === 'date_br' || key === 'total_ttc') ? -1 : 1; }
    renderBRList();
  };

  window.resetBRFilters_v38 = function() {
    ['brQ_v38','brFFourn','brFStat','brFDu','brFAu'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    renderBRList();
  };

  renderBRList = function() {
    const q = (document.getElementById('brQ_v38')?.value || document.getElementById('brQ')?.value || '').trim();
    const fFourn = (document.getElementById('brFFourn')?.value || '').trim().toUpperCase();
    const fStat = (document.getElementById('brFStat')?.value || '').trim().toUpperCase();
    const fDu = document.getElementById('brFDu')?.value || '';
    const fAu = document.getElementById('brFAu')?.value || '';

    let rows = _brDocs.filter(d => {
      if (q && !smartMatch(`${d.num_br} ${d.date_br} ${d.fournisseur} ${d.num_bc} ${d.num_bl} ${d.statut_validation}`, q)) return false;
      if (fFourn && String(d.fournisseur||'').trim().toUpperCase() !== fFourn) return false;
      if (fStat && String(d.statut_validation||'').trim().toUpperCase() !== fStat) return false;
      if (fDu || fAu) {
        const dIso = _parseDateISO(d.date_br);
        if (!dIso) return false;
        if (fDu && dIso < fDu) return false;
        if (fAu && dIso > fAu) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      let va = a[_brSortKey] || '', vb = b[_brSortKey] || '';
      if (_brSortKey === 'date_br') { va = _parseDateISO(va); vb = _parseDateISO(vb); }
      else if (_brSortKey === 'total_ttc') { return (Number(va) - Number(vb)) * _brSortDir; }
      return String(va).localeCompare(String(vb), 'fr', { numeric: true }) * _brSortDir;
    });

    const totalTTC = rows.reduce((s, x) => s + Number(x.total_ttc || 0), 0);
    const statEl = document.getElementById('brFStatCount');
    if (statEl) statEl.textContent = `${rows.length} / ${_brDocs.length} BR • ${fmt(totalTTC)} DA`;

    const tbody = document.getElementById('brListBody');
    if (!tbody) return;
    tbody.innerHTML = rows.map(d => `
      <tr style="cursor:pointer" class="${d.num_br===_brCur?'selected row-active':''}" onclick="loadBR('${d.num_br}')">
        <td><b>${d.num_br}</b></td>
        <td style="white-space:nowrap;font-size:11.5px;color:#334155">${d.date_br || '-'}</td>
        <td>${d.fournisseur}</td>
        <td class="num">${fmt(d.total_ttc)}</td>
      </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:14px">Aucun BR ne correspond aux filtres</td></tr>';
  };

  // =========================================================================
  // 3. UNIVERSAL SMART MULTI-FILTER ENGINE FOR ALL TABLES (table.dt)
  // =========================================================================
  function _attachSmartFilterToTable(tbl) {
    if (!tbl || tbl.dataset.v38Custom === '1' || tbl.dataset.v38Enhanced === '1') return;
    const tbody = tbl.querySelector('tbody');
    const thead = tbl.querySelector('thead');
    if (!tbody || !thead) return;
    const rows = Array.from(tbody.querySelectorAll('tr')).filter(tr => !(tr.children.length === 1 && tr.children[0].hasAttribute('colspan')));
    if (rows.length < 3) return; // Skip tiny form/cart tables

    tbl.dataset.v38Enhanced = '1';
    const headers = Array.from(thead.querySelectorAll('th')).map(th => th.textContent.replace(/[⇅▲▼]/g,'').trim());

    // Detect categorical columns (2..35 distinct non-empty values) & date column
    const catCols = [];
    let dateColIdx = -1;
    headers.forEach((h, idx) => {
      const vals = rows.map(r => (r.children[idx]?.textContent || '').trim()).filter(Boolean);
      if (!vals.length) return;
      const dateCount = vals.filter(v => _parseDateISO(v) !== '').length;
      if (dateColIdx === -1 && dateCount >= vals.length * 0.5) {
        dateColIdx = idx;
        return;
      }
      const uniq = [...new Set(vals)];
      if (uniq.length >= 2 && uniq.length <= 35 && h && !/montant|total|prix|pu|qté|net|solde|débit|crédit|da|action/i.test(h)) {
        catCols.push({ idx, label: h, values: uniq.sort((a,b) => a.localeCompare(b, 'fr', {numeric:true})) });
      }
    });

    const wrap = tbl.closest('.tbl-wrap') || tbl;
    const bar = document.createElement('div');
    bar.className = 'v38-fbar';
    const uid = 'v38t_' + Math.random().toString(36).slice(2, 8);

    let inner = `<input type="text" id="${uid}_q" placeholder="🔍 Filtre rapide..." style="min-width:120px;flex:1">`;
    catCols.slice(0, 3).forEach((c, i) => {
      inner += `<select data-col="${c.idx}" class="${uid}_sel"><option value="">${c.label} (Tous)</option>${c.values.map(v => `<option value="${v.replace(/"/g,'&quot;')}">${v.slice(0,32)}</option>`).join('')}</select>`;
    });
    if (dateColIdx !== -1) {
      inner += `<input type="date" id="${uid}_du" title="Date début (${headers[dateColIdx]})"><input type="date" id="${uid}_au" title="Date fin (${headers[dateColIdx]})">`;
    }
    inner += `<span class="v38-stat" id="${uid}_cnt">${rows.length} / ${rows.length}</span><button type="button" class="v38-rst" id="${uid}_rst">✕</button>`;
    bar.innerHTML = inner;
    wrap.insertAdjacentElement('beforebegin', bar);

    function applyFilters() {
      const q = (document.getElementById(`${uid}_q`)?.value || '').trim().toLowerCase();
      const sels = Array.from(bar.querySelectorAll(`.${uid}_sel`)).map(s => ({ col: Number(s.dataset.col), val: s.value }));
      const du = document.getElementById(`${uid}_du`)?.value || '';
      const au = document.getElementById(`${uid}_au`)?.value || '';
      const curRows = Array.from(tbody.querySelectorAll('tr')).filter(tr => !(tr.children.length === 1 && tr.children[0].hasAttribute('colspan')));
      let vis = 0;
      curRows.forEach(tr => {
        let ok = true;
        if (q && !tr.textContent.toLowerCase().includes(q)) ok = false;
        if (ok) {
          for (const s of sels) {
            if (s.val && (tr.children[s.col]?.textContent || '').trim() !== s.val) { ok = false; break; }
          }
        }
        if (ok && dateColIdx !== -1 && (du || au)) {
          const dIso = _parseDateISO(tr.children[dateColIdx]?.textContent || '');
          if (!dIso || (du && dIso < du) || (au && dIso > au)) ok = false;
        }
        tr.style.display = ok ? '' : 'none';
        if (ok) vis++;
      });
      const cntEl = document.getElementById(`${uid}_cnt`);
      if (cntEl) cntEl.textContent = `${vis} / ${curRows.length}`;
    }

    bar.addEventListener('input', applyFilters);
    bar.addEventListener('change', applyFilters);
    document.getElementById(`${uid}_rst`)?.addEventListener('click', () => {
      const qEl = document.getElementById(`${uid}_q`); if (qEl) qEl.value = '';
      bar.querySelectorAll(`.${uid}_sel`).forEach(s => s.value = '');
      const duEl = document.getElementById(`${uid}_du`); if (duEl) duEl.value = '';
      const auEl = document.getElementById(`${uid}_au`); if (auEl) auEl.value = '';
      applyFilters();
    });
  }

  let _obsTimer = null;
  const obs = new MutationObserver(() => {
    clearTimeout(_obsTimer);
    _obsTimer = setTimeout(() => {
      document.querySelectorAll('#mainView table.dt').forEach(_attachSmartFilterToTable);
    }, 250);
  });
  const mv = document.getElementById('mainView');
  if (mv) obs.observe(mv, { childList: true, subtree: true });
})();



// === V45 ENGINE: GESTION COMPLÈTE POINTAGE CLIENTS / ENTP (AJOUT, MODIFICATION, SUPPRESSION, CALCUL AUTO) ===
(function() {
  let _ptListV45 = [];

  viewPointage = async function() {
    _ptListV45 = await api('/api/pointage');
    const totNet = _ptListV45.reduce((s, p) => s + Number(p.total_net_ht || 0), 0);
    const totGas = _ptListV45.reduce((s, p) => s + Number(p.gasoil || 0), 0);

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Pointage Clients / ENTP (${_ptListV45.length} lignes)</h1>
          <div class="sub">Total Net HT : <b>${fmt(totNet)} DA</b> • Total Gasoil : <b>${fmt(totGas)} DA</b> • Ajout, modification et suppression en temps réel</div>
        </div>
        <div class="actions" style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="openPointageModal_v45(null)">+ Nouveau Pointage Client</button>
          <a class="btn btn-success btn-sm" href="/api/export-xlsx/pointage" download style="text-decoration:none">📊 Excel Formaté (.xlsx)</a>
          <button class="btn btn-gold btn-sm" onclick="printDoc('ETAT_POINTAGE','TOUS')">🖨️ Imprimer État Pointage A4</button>
        </div>
      </div>
      <div class="card">
        <div class="tbl-wrap" style="max-height:66vh">
          <table class="dt" id="ptClientsTable">
            <thead>
              <tr>
                <th>BC</th>
                <th>Mois</th>
                <th>Site / TP</th>
                <th>N° Facture</th>
                <th>Immat.</th>
                <th>Propriétaire</th>
                <th class="num">Jours</th>
                <th class="num">Tarif/J</th>
                <th class="num">Net HT (DA)</th>
                <th class="num">Gasoil</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${_ptListV45.map(p => `
                <tr>
                  <td>${p.num_bc || '-'}</td>
                  <td>${p.mois || ''}</td>
                  <td><b>${p.site_tp || ''}</b></td>
                  <td>${p.num_facture || '-'}</td>
                  <td>${p.immatriculation || ''}</td>
                  <td>${p.proprietaire || ''}</td>
                  <td class="num">${p.nbr_jours || 0}</td>
                  <td class="num">${fmt(p.tarif_jour || 0)}</td>
                  <td class="num"><b>${fmt(p.total_net_ht || 0)}</b></td>
                  <td class="num">${fmt(p.gasoil || 0)}</td>
                  <td style="white-space:nowrap">
                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="openPointageModal_v45(${p.id})" title="Modifier">✏️</button>
                    <button type="button" class="btn btn-danger btn-sm" style="padding:2px 6px;font-size:11px" onclick="delPointage_v45(${p.id})" title="Supprimer">🗑️</button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  };

  window.openPointageModal_v45 = function(id) {
    const p = id ? (_ptListV45 || []).find(x => x.id === id) : null;
    const sites = [...new Set(_ptListV45.map(x => (x.site_tp||'').trim()).filter(Boolean))].sort();
    const immats = [...new Set(_ptListV45.map(x => (x.immatriculation||'').trim()).filter(Boolean))].sort();
    const props = [...new Set(_ptListV45.map(x => (x.proprietaire||'').trim()).filter(Boolean))].sort();

    document.getElementById('v45PtModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v45PtModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:600px;max-width:96vw;box-shadow:0 24px 48px rgba(0,0,0,.28)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px">${p ? '✏️ Modifier Pointage Client / ENTP' : '➕ Nouveau Pointage Client / ENTP'}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v45PtModal').remove()">✕</button>
        </div>

        <datalist id="v45DlSites">${sites.map(s=>`<option value="${s}">`).join('')}</datalist>
        <datalist id="v45DlImmats">${immats.map(s=>`<option value="${s}">`).join('')}</datalist>
        <datalist id="v45DlProps">${props.map(s=>`<option value="${s}">`).join('')}</datalist>

        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:9px;font-size:12px">
          <div><label>N° BC</label><input type="text" id="ptBC" value="${p?.num_bc||''}" placeholder="Ex: 340" style="width:100%;padding:6px"></div>
          <div><label>MOIS *</label><input type="text" id="ptMois" value="${p?.mois||'NOVEMBRE 2026'}" placeholder="Ex: NOVEMBRE 2026" style="width:100%;padding:6px"></div>
          <div><label>SITE / TP *</label><input type="text" id="ptSite" list="v45DlSites" value="${p?.site_tp||''}" placeholder="Ex: TP 128" style="width:100%;padding:6px"></div>
          <div><label>IMMATRICULATION</label><input type="text" id="ptImmat" list="v45DlImmats" value="${p?.immatriculation||''}" placeholder="Ex: 00441-720-40" style="width:100%;padding:6px"></div>
          <div><label>PROPRIÉTAIRE</label><input type="text" id="ptProp" list="v45DlProps" value="${p?.proprietaire||'EL HOUDA'}" placeholder="EL HOUDA / Sous-traitant" style="width:100%;padding:6px"></div>
          <div><label>N° FACTURE</label><input type="text" id="ptFac" value="${p?.num_facture||''}" placeholder="Ex: 0519/2026" style="width:100%;padding:6px"></div>
          <div><label>NBR JOURS *</label><input type="number" step="any" id="ptJours" value="${p?.nbr_jours ?? 30}" oninput="calcPtNet_v45()" style="width:100%;padding:6px"></div>
          <div><label>TARIF / JOUR (DA) *</label><input type="number" step="any" id="ptTarif" value="${p?.tarif_jour ?? 29770}" oninput="calcPtNet_v45()" style="width:100%;padding:6px"></div>
          <div><label>PÉNALITÉ (DA)</label><input type="number" step="any" id="ptPen" value="${p?.penalite ?? 0}" oninput="calcPtNet_v45()" style="width:100%;padding:6px"></div>
          <div><label>GASOIL (DA)</label><input type="number" step="any" id="ptGas" value="${p?.gasoil ?? 0}" style="width:100%;padding:6px"></div>
          <div><label>ÉTAT FACTURE</label><select id="ptEtat" style="width:100%;padding:6px"><option ${(p?.etat_facture||'EN ATTENTE')==='EN ATTENTE'?'selected':''}>EN ATTENTE</option><option ${p?.etat_facture==='FACTURÉ'?'selected':''}>FACTURÉ</option><option ${p?.etat_facture==='PAYÉ'?'selected':''}>PAYÉ</option></select></div>
          <div><label>DATE RÈGLEMENT</label><input type="text" id="ptDtReg" value="${p?.date_reglement||''}" placeholder="JJ/MM/AAAA" style="width:100%;padding:6px"></div>
        </div>

        <div id="ptNetPreview" style="margin-top:12px;padding:10px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;text-align:right;font-size:14px;font-weight:800;color:#1d4ed8">
          NET HT CALCULÉ : 0,00 DA
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v45PtModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="savePointage_v45(${p ? p.id : 'null'})">💾 Enregistrer Pointage</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    calcPtNet_v45();
  };

  window.calcPtNet_v45 = function() {
    const j = Number(document.getElementById('ptJours')?.value || 0);
    const t = Number(document.getElementById('ptTarif')?.value || 0);
    const pen = Number(document.getElementById('ptPen')?.value || 0);
    const net = Math.round((j * t - pen) * 100) / 100;
    const el = document.getElementById('ptNetPreview');
    if (el) el.textContent = `NET HT CALCULÉ : ${fmt(net)} DA`;
  };

  window.savePointage_v45 = async function(id) {
    const mois = (document.getElementById('ptMois')?.value || '').trim();
    const site_tp = (document.getElementById('ptSite')?.value || '').trim();
    if (!mois || !site_tp) return toast('Le Mois et le Site / TP sont obligatoires', true);
    try {
      await api('/api/pointage', 'POST', {
        id,
        num_bc: document.getElementById('ptBC')?.value || '',
        mois,
        site_tp,
        immatriculation: document.getElementById('ptImmat')?.value || '',
        proprietaire: document.getElementById('ptProp')?.value || 'EL HOUDA',
        num_facture: document.getElementById('ptFac')?.value || '',
        nbr_jours: Number(document.getElementById('ptJours')?.value || 0),
        tarif_jour: Number(document.getElementById('ptTarif')?.value || 0),
        penalite: Number(document.getElementById('ptPen')?.value || 0),
        gasoil: Number(document.getElementById('ptGas')?.value || 0),
        etat_facture: document.getElementById('ptEtat')?.value || 'EN ATTENTE',
        date_reglement: document.getElementById('ptDtReg')?.value || ''
      });
      document.getElementById('v45PtModal')?.remove();
      toast(id ? '✅ Pointage modifié et enregistré !' : '✅ Nouveau pointage ajouté avec succès !');
      await viewPointage();
    } catch (e) { toast(e.message, true); }
  };

  window.delPointage_v45 = async function(id) {
    if (!confirm('Supprimer définitivement cette ligne de pointage client ?')) return;
    try {
      await api('/api/pointage/delete', 'POST', { id });
      toast('🗑️ Ligne de pointage supprimée');
      await viewPointage();
    } catch (e) { toast(e.message, true); }
  };
})();



// === V46 ENGINE: POINTAGE ENTP PRO (PÉNALITÉS 3 MODES + STAND-BY 40% + GÉNÉRATION MOIS & FACTURE 1-CLIC) ===
(function() {
  let _ptListV46 = [];

  viewPointage = async function() {
    _ptListV46 = await api('/api/pointage');
    const moisList = [...new Set(_ptListV46.map(p => (p.mois||'').trim()).filter(Boolean))];
    const siteList = [...new Set(_ptListV46.map(p => (p.site_tp||'').trim()).filter(Boolean))].sort();
    const propList = [...new Set(_ptListV46.map(p => (p.proprietaire||'').trim()).filter(Boolean))].sort();
    const etatList = [...new Set(_ptListV46.map(p => (p.etat_facture||'').trim()).filter(Boolean))].sort();

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Pointage Clients / ENTP — Suivi Complet (${_ptListV46.length} lignes)</h1>
          <div class="sub">Calcul exact : Jours × Tarif + Stand-by (+40%) − Pénalités (DA / Jours 100% / Jours 40%) • Suivi Gasoil • Flotte Propre vs Sous-Traitants • Facturation 1-Clic</div>
        </div>
        <div class="actions" style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" onclick="openPointageModal_v46(null)">+ Nouveau Pointage</button>
          <button class="btn btn-ghost btn-sm" style="border-color:#2563eb;color:#1d4ed8;font-weight:700" onclick="openGenMoisModal_v46()">⚡ Préparer Nouveau Mois</button>
          <a class="btn btn-success btn-sm" href="/api/export-xlsx/pointage" download style="text-decoration:none">📊 Excel ENTP (.xlsx)</a>
          <button class="btn btn-gold btn-sm" onclick="printDoc('ETAT_POINTAGE','TOUS')">🖨️ État A4</button>
        </div>
      </div>

      <div id="ptKpisV46" class="v39-kpis"></div>

      <div class="card">
        <div class="v38-fbar" id="ptFilterBarV46">
          <input type="text" id="ptQ_v46" placeholder="🔍 BC, Facture, Site TP, Matricule..." oninput="renderPtTable_v46()" style="flex:1;min-width:140px">
          <select id="ptFMois" onchange="renderPtTable_v46()"><option value="">📅 Tous les Mois</option>${moisList.map(m=>`<option value="${m}">${m}</option>`).join('')}</select>
          <select id="ptFSite" onchange="renderPtTable_v46()"><option value="">📍 Tous Sites / TP</option>${siteList.map(s=>`<option value="${s}">${s}</option>`).join('')}</select>
          <select id="ptFProp" onchange="renderPtTable_v46()"><option value="">🏗️ Tous Propriétaires</option><option value="__PROPRE__">✅ EL HOUDA (Propre)</option><option value="__ST__">🤝 Sous-Traitants uniquement</option>${propList.map(p=>`<option value="${p}">${p}</option>`).join('')}</select>
          <select id="ptFEtat" onchange="renderPtTable_v46()"><option value="">📌 Tous États</option>${etatList.map(e=>`<option value="${e}">${e}</option>`).join('')}</select>
          <button type="button" class="v38-rst" onclick="resetPtFilters_v46()">✕ Reset</button>
          <button type="button" class="v39-exp-btn" onclick="exportFilteredTableXlsx_v39(document.getElementById('ptClientsTableV46'), 'POINTAGE ENTP FILTRÉ')">📊 .xlsx</button>
        </div>

        <div class="tbl-wrap" style="max-height:60vh">
          <table class="dt" data-v38-custom="1" id="ptClientsTableV46">
            <thead>
              <tr>
                <th>BC</th>
                <th>Mois</th>
                <th>Site / TP</th>
                <th>N° Facture &amp; État</th>
                <th>Immat.</th>
                <th>Propriétaire</th>
                <th class="num">Jours</th>
                <th class="num">Tarif/J</th>
                <th class="num">Stand-by (+40%)</th>
                <th class="num">Pénalité (−)</th>
                <th class="num">Net HT (DA)</th>
                <th class="num">Gasoil</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="ptBodyV46"></tbody>
          </table>
        </div>
      </div>`;
    renderPtTable_v46();
  };

  window.resetPtFilters_v46 = function() {
    ['ptQ_v46','ptFMois','ptFSite','ptFProp','ptFEtat'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    renderPtTable_v46();
  };

  window.renderPtTable_v46 = function() {
    const q = (document.getElementById('ptQ_v46')?.value || '').trim();
    const fMois = (document.getElementById('ptFMois')?.value || '').trim().toUpperCase();
    const fSite = (document.getElementById('ptFSite')?.value || '').trim().toUpperCase();
    const fProp = (document.getElementById('ptFProp')?.value || '').trim().toUpperCase();
    const fEtat = (document.getElementById('ptFEtat')?.value || '').trim().toUpperCase();

    const rows = (_ptListV46 || []).filter(p => {
      if (q && !smartMatch(`${p.num_bc} ${p.mois} ${p.site_tp} ${p.num_facture} ${p.immatriculation} ${p.proprietaire} ${p.etat_facture} ${p.remarque}`, q)) return false;
      if (fMois && String(p.mois||'').trim().toUpperCase() !== fMois) return false;
      if (fSite && String(p.site_tp||'').trim().toUpperCase() !== fSite) return false;
      if (fProp === '__PROPRE__' && String(p.proprietaire||'').trim().toUpperCase() !== 'EL HOUDA') return false;
      if (fProp === '__ST__' && String(p.proprietaire||'').trim().toUpperCase() === 'EL HOUDA') return false;
      if (fProp && !fProp.startsWith('__') && String(p.proprietaire||'').trim().toUpperCase() !== fProp) return false;
      if (fEtat && String(p.etat_facture||'').trim().toUpperCase() !== fEtat) return false;
      return true;
    });

    const totNet = rows.reduce((s, p) => s + Number(p.total_net_ht || 0), 0);
    const totPen = rows.reduce((s, p) => s + Number(p.penalite || 0), 0);
    const totSB = rows.reduce((s, p) => s + Number(p.standby_montant || 0), 0);
    const totGas = rows.reduce((s, p) => s + Number(p.gasoil || 0), 0);
    const totPropre = rows.filter(p => String(p.proprietaire||'').toUpperCase() === 'EL HOUDA').reduce((s, p) => s + Number(p.total_net_ht || 0), 0);
    const totST = totNet - totPropre;

    const kpiEl = document.getElementById('ptKpisV46');
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="v39-kpi" style="border-color:#93c5fd;background:#eff6ff"><div class="lbl">💰 Total Net HT (${rows.length} l.)</div><div class="val" style="color:#1d4ed8">${fmt(totNet)} DA</div></div>
        <div class="v39-kpi"><div class="lbl">🏗️ Flotte Propre (EL HOUDA)</div><div class="val" style="color:#15803d">${fmt(totPropre)} DA</div></div>
        <div class="v39-kpi"><div class="lbl">🤝 Part Sous-Traitants</div><div class="val" style="color:#7c3aed">${fmt(totST)} DA</div></div>
        <div class="v39-kpi"><div class="lbl">⚠️ Pénalités Déduites</div><div class="val" style="color:#b91c1c">${fmt(totPen)} DA</div></div>
        <div class="v39-kpi"><div class="lbl">⏱️ Stand-by (+40%)</div><div class="val" style="color:#0369a1">${fmt(totSB)} DA</div></div>
        <div class="v39-kpi"><div class="lbl">⛽ Total Gasoil</div><div class="val" style="color:#b45309">${fmt(totGas)} DA</div></div>
      `;
    }

    const body = document.getElementById('ptBodyV46');
    if (!body) return;
    body.innerHTML = rows.map(p => {
      const et = String(p.etat_facture || 'EN ATTENTE').toUpperCase();
      const etStyle = et.includes('REJET') ? 'background:#fef08a;color:#854d0e'
                    : et.includes('PAY') ? 'background:#dcfce7;color:#166534'
                    : et.includes('BC') || et.includes('FACTUR') ? 'background:#dbeafe;color:#1e40af'
                    : 'background:#f1f5f9;color:#475569';
      const isST = String(p.proprietaire||'').toUpperCase() !== 'EL HOUDA';
      return `
        <tr>
          <td>${p.num_bc || '-'}</td>
          <td style="white-space:nowrap">${p.mois || ''}</td>
          <td><b>${p.site_tp || ''}</b></td>
          <td>
            <b>${p.num_facture || '-'}</b>
            <div><span class="v38-badge" style="${etStyle}">${et}</span></div>
          </td>
          <td style="white-space:nowrap">${p.immatriculation || ''}</td>
          <td><span class="v38-badge ${isST?'om':'chq'}">${p.proprietaire || 'EL HOUDA'}</span></td>
          <td class="num">${p.nbr_jours || 0}</td>
          <td class="num">${fmt(p.tarif_jour || 0)}</td>
          <td class="num" style="color:#0369a1">${Number(p.standby_montant||0)>0 ? '+'+fmt(p.standby_montant) : '-'}</td>
          <td class="num" style="color:#b91c1c">${Number(p.penalite||0)>0 ? '-'+fmt(p.penalite) : '-'}</td>
          <td class="num"><b style="color:#1d4ed8">${fmt(p.total_net_ht || 0)}</b></td>
          <td class="num">${Number(p.gasoil||0)>0 ? fmt(p.gasoil) : '-'}</td>
          <td style="white-space:nowrap">
            <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="openPointageModal_v46(${p.id})" title="Modifier">✏️</button>
            ${!p.num_facture ? `<button type="button" class="btn btn-success btn-sm" style="padding:2px 6px;font-size:11px" onclick="creerFacFromPt_v46(${p.id})" title="Créer Facture ENTP automatiquement">🧾</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" style="padding:2px 6px;font-size:11px" onclick="delPointage_v45(${p.id})" title="Supprimer">🗑️</button>
          </td>
        </tr>`;
    }).join('') || '<tr><td colspan="13" style="text-align:center;padding:18px;color:#64748b">Aucune ligne ne correspond aux filtres</td></tr>';
  };

  window.openGenMoisModal_v46 = function() {
    const moisList = [...new Set(_ptListV46.map(p => (p.mois||'').trim()).filter(Boolean))];
    const srcDefault = moisList[0] || 'OCTOBRE 2026';
    document.getElementById('v46GenModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v46GenModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:440px;max-width:95vw;box-shadow:0 24px 48px rgba(0,0,0,.28)">
        <h3 style="margin:0 0 10px 0;font-size:15px">⚡ Préparer un Nouveau Mois ENTP (Automatique)</h3>
        <div style="font-size:12px;color:#475569;margin-bottom:12px">Copie automatiquement tous les sites (TP) et grues actifs du mois précédent sans avoir à les ressaisir.</div>
        <div style="display:grid;gap:9px;font-size:12px">
          <div><label>NOUVEAU MOIS À CRÉER *</label><input type="text" id="v46NewMois" value="NOVEMBRE 2026" style="width:100%;padding:6px"></div>
          <div><label>COPIER LES SITES (TP) DEPUIS LE MOIS :</label><select id="v46SrcMois" style="width:100%;padding:6px">${moisList.map(x=>`<option value="${x}" ${x===srcDefault?'selected':''}>${x}</option>`).join('')}</select></div>
          <div><label>NOMBRE DE JOURS PAR DÉFAUT</label><input type="number" id="v46DefJ" value="30" style="width:100%;padding:6px"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v46GenModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="runGenMois_v46()">⚡ Générer le Mois</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.runGenMois_v46 = async function() {
    const mois = (document.getElementById('v46NewMois')?.value || '').trim();
    const source_mois = (document.getElementById('v46SrcMois')?.value || '').trim();
    const nbr_jours = Number(document.getElementById('v46DefJ')?.value || 30);
    if (!mois) return toast('Indiquez le nom du nouveau mois', true);
    try {
      const res = await api('/api/pointage/generer-mois', 'POST', { mois, source_mois, nbr_jours });
      document.getElementById('v46GenModal')?.remove();
      toast(`✅ ${res.added} sites TP générés pour ${res.mois} !`);
      await viewPointage();
      const sel = document.getElementById('ptFMois');
      if (sel) { sel.value = res.mois; renderPtTable_v46(); }
    } catch (e) { toast(e.message, true); }
  };

  window.creerFacFromPt_v46 = async function(id) {
    if (!confirm('Créer automatiquement une Facture Client ENTP à partir de cette ligne de pointage ?')) return;
    try {
      const res = await api('/api/pointage/creer-facture', 'POST', { id });
      toast(`🧾 Facture ${res.num_facture} créée et liée automatiquement !`);
      await viewPointage();
    } catch (e) { toast(e.message, true); }
  };

  window.openPointageModal_v46 = function(id) {
    const p = id ? (_ptListV46 || []).find(x => x.id === id) : null;
    const sites = [...new Set(_ptListV46.map(x => (x.site_tp||'').trim()).filter(Boolean))].sort();
    const immats = [...new Set(_ptListV46.map(x => (x.immatriculation||'').trim()).filter(Boolean))].sort();
    const props = [...new Set(_ptListV46.map(x => (x.proprietaire||'').trim()).filter(Boolean))].sort();

    document.getElementById('v46PtModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v46PtModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;';
    const pm = p?.pen_mode || 'DA';
    const pv = p ? (p.pen_val ?? p.penalite ?? 0) : 0;
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:660px;max-width:96vw;max-height:92vh;overflow:auto;box-shadow:0 24px 48px rgba(0,0,0,.3)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px">${p ? '✏️ Modifier Pointage ENTP' : '➕ Nouveau Pointage ENTP'}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v46PtModal').remove()">✕</button>
        </div>

        <datalist id="v46DlSites">${sites.map(s=>`<option value="${s}">`).join('')}</datalist>
        <datalist id="v46DlImmats">${immats.map(s=>`<option value="${s}">`).join('')}</datalist>
        <datalist id="v46DlProps">${props.map(s=>`<option value="${s}">`).join('')}</datalist>

        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:9px;font-size:12px">
          <div><label>N° BC</label><input type="text" id="ptBC" value="${p?.num_bc||''}" placeholder="Ex: 345" style="width:100%;padding:6px"></div>
          <div><label>MOIS *</label><input type="text" id="ptMois" value="${p?.mois||'NOVEMBRE 2026'}" style="width:100%;padding:6px"></div>
          <div><label>SITE / TP *</label><input type="text" id="ptSite" list="v46DlSites" value="${p?.site_tp||''}" placeholder="Ex: TP 218" style="width:100%;padding:6px"></div>
          <div><label>IMMATRICULATION</label><input type="text" id="ptImmat" list="v46DlImmats" value="${p?.immatriculation||''}" style="width:100%;padding:6px"></div>
          <div><label>PROPRIÉTAIRE</label><input type="text" id="ptProp" list="v46DlProps" value="${p?.proprietaire||'EL HOUDA'}" style="width:100%;padding:6px"></div>
          <div><label>N° FACTURE</label><input type="text" id="ptFac" value="${p?.num_facture||''}" placeholder="Ex: 0520/2026" style="width:100%;padding:6px"></div>

          <div><label>NBR JOURS TRAVAILLÉS *</label><input type="number" step="any" id="ptJours" value="${p?.nbr_jours ?? 30}" oninput="calcPtNet_v46()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>TARIF / JOUR (DA) *</label><input type="number" step="any" id="ptTarif" value="${p?.tarif_jour ?? 29770}" oninput="calcPtNet_v46()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>STAND-BY / MOB. (+40%)</label><input type="number" step="any" id="ptSBJ" value="${p?.standby_jours ?? 0}" placeholder="Nbr jours (ex: 2)" oninput="calcPtNet_v46()" style="width:100%;padding:6px"></div>

          <div style="grid-column:span 2;background:#fef2f2;padding:8px;border-radius:8px;border:1px solid #fecaca">
            <label style="color:#991b1b;font-weight:700">⚠️ MODE PÉNALITÉ DE RETARD / PANNE</label>
            <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;margin-top:4px">
              <select id="ptPenMode" onchange="calcPtNet_v46()" style="padding:6px">
                <option value="DA" ${pm==='DA'?'selected':''}>Montant fixe (DA)</option>
                <option value="JOURS_100" ${pm==='JOURS_100'?'selected':''}>Jours × Tarif 100% (29 770)</option>
                <option value="JOURS_40" ${pm==='JOURS_40'?'selected':''}>Jours × Stand-by 40% (11 908)</option>
              </select>
              <input type="number" step="any" id="ptPenVal" value="${pv}" oninput="calcPtNet_v46()" placeholder="Valeur (DA ou Jours)" style="padding:6px;font-weight:700">
            </div>
          </div>

          <div><label>GASOIL (DA)</label><input type="number" step="any" id="ptGas" value="${p?.gasoil ?? 0}" style="width:100%;padding:6px"></div>

          <div><label>ÉTAT / STATUT</label>
            <select id="ptEtat" style="width:100%;padding:6px">
              ${['EN ATTENTE','BC / RECU','FACTURÉ','FACTURE REJET','PAYÉ'].map(st => `<option value="${st}" ${(p?.etat_facture||'EN ATTENTE')===st?'selected':''}>${st}</option>`).join('')}
            </select>
          </div>
          <div><label>DATE RÈGLEMENT</label><input type="text" id="ptDtReg" value="${p?.date_reglement||''}" placeholder="JJ/MM/AAAA" style="width:100%;padding:6px"></div>
          <div><label>REMARQUE</label><input type="text" id="ptRem" value="${p?.remarque||''}" placeholder="Note / motif rejet..." style="width:100%;padding:6px"></div>
        </div>

        <div id="ptNetPreviewV46" style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;display:flex;justify-content:space-between;align-items:center;font-size:12.5px"></div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v46PtModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="savePointage_v46(${p ? p.id : 'null'})">💾 Enregistrer Pointage</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    calcPtNet_v46();
  };

  window.calcPtNet_v46 = function() {
    const j = Number(document.getElementById('ptJours')?.value || 0);
    const t = Number(document.getElementById('ptTarif')?.value || 0);
    const sbj = Number(document.getElementById('ptSBJ')?.value || 0);
    const pm = document.getElementById('ptPenMode')?.value || 'DA';
    const pv = Number(document.getElementById('ptPenVal')?.value || 0);

    const baseHT = Math.round(j * t * 100) / 100;
    const sbMnt = Math.round(sbj * t * 0.40 * 100) / 100;
    const penDA = pm === 'JOURS_100' ? Math.round(pv * t * 100) / 100
                : pm === 'JOURS_40' ? Math.round(pv * t * 0.40 * 100) / 100
                : Math.round(pv * 100) / 100;
    const net = Math.round((baseHT + sbMnt - penDA) * 100) / 100;

    const el = document.getElementById('ptNetPreviewV46');
    if (el) {
      el.innerHTML = `
        <div>Base: <b>${fmt(baseHT)}</b> ${sbMnt>0?`+ Stand-by: <b style="color:#0369a1">${fmt(sbMnt)}</b>`:''} ${penDA>0?`− Pénalité: <b style="color:#b91c1c">${fmt(penDA)}</b>`:''}</div>
        <div style="font-size:15px;font-weight:800;color:#1d4ed8">NET HT : ${fmt(net)} DA</div>`;
    }
  };

  window.savePointage_v46 = async function(id) {
    const mois = (document.getElementById('ptMois')?.value || '').trim();
    const site_tp = (document.getElementById('ptSite')?.value || '').trim();
    if (!mois || !site_tp) return toast('Le Mois et le Site / TP sont obligatoires', true);
    try {
      await api('/api/pointage', 'POST', {
        id,
        client: 'ENTP',
        num_bc: document.getElementById('ptBC')?.value || '',
        mois,
        site_tp,
        immatriculation: document.getElementById('ptImmat')?.value || '',
        proprietaire: document.getElementById('ptProp')?.value || 'EL HOUDA',
        num_facture: document.getElementById('ptFac')?.value || '',
        nbr_jours: Number(document.getElementById('ptJours')?.value || 0),
        tarif_jour: Number(document.getElementById('ptTarif')?.value || 0),
        standby_jours: Number(document.getElementById('ptSBJ')?.value || 0),
        standby_taux: 40,
        pen_mode: document.getElementById('ptPenMode')?.value || 'DA',
        pen_val: Number(document.getElementById('ptPenVal')?.value || 0),
        gasoil: Number(document.getElementById('ptGas')?.value || 0),
        etat_facture: document.getElementById('ptEtat')?.value || 'EN ATTENTE',
        date_reglement: document.getElementById('ptDtReg')?.value || '',
        remarque: document.getElementById('ptRem')?.value || ''
      });
      document.getElementById('v46PtModal')?.remove();
      toast(id ? '✅ Pointage ENTP mis à jour !' : '✅ Nouveau pointage ENTP enregistré !');
      await viewPointage();
    } catch (e) { toast(e.message, true); }
  };
})();



// === V47 ENGINE: CALCULATRICE MULTI-FORMULES PÉNALITÉS DE RETARD (OPTIONNELLE, TOUS CLIENTS) ===
(function() {
  const st = document.createElement('style');
  st.textContent = `
    .v47-calc-btn { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:6px; border:1px solid #dc2626; background:#fff; color:#b91c1c; font-size:11px; font-weight:700; cursor:pointer; }
    .v47-calc-btn:hover { background:#fee2e2; }
    .v47-tabs { display:flex; flex-wrap:wrap; gap:5px; margin-bottom:10px; }
    .v47-tab { padding:6px 10px; border-radius:6px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-size:11.5px; font-weight:700; cursor:pointer; }
    .v47-tab.active { background:#b91c1c; color:#fff; border-color:#b91c1c; }
    .v47-panel { background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; font-size:12px; }
    .v47-res { margin-top:10px; padding:10px 12px; border-radius:8px; background:#fef2f2; border:1px solid #fecaca; display:flex; justify-content:space-between; align-items:center; }
  `;
  document.head.appendChild(st);

  // 1. Enhance openPointageModal_v46 to include CLIENT field (all clients) + optional Calculator button
  const _origOpenPtModal_v47 = window.openPointageModal_v46;
  window.openPointageModal_v46 = function(id) {
    _origOpenPtModal_v47(id);
    const modal = document.getElementById('v46PtModal');
    if (!modal) return;

    // Update modal title to be generic for all clients
    const h3 = modal.querySelector('h3');
    if (h3) h3.textContent = id ? '✏️ Modifier Pointage Client' : '➕ Nouveau Pointage Client';

    // Find current row client if editing
    let curClient = 'ENTP';
    try {
      const bcVal = document.getElementById('ptBC')?.value || '';
      const siteVal = document.getElementById('ptSite')?.value || '';
      // If server returned client field, we can read it via a quick fetch or default ENTP
    } catch (e) {}

    // Insert CLIENT field at the top of the grid
    const grid = modal.querySelector('div[style*="grid-template-columns:repeat(3, 1fr)"]');
    if (grid && !document.getElementById('ptClientV47')) {
      const cliDiv = document.createElement('div');
      cliDiv.style.gridColumn = 'span 3';
      cliDiv.innerHTML = `
        <label style="font-weight:700;color:#1e3a5f">🏢 CLIENT (ENTP, SONATRACH, GCB, SARPI, SONELGAZ...)</label>
        <input type="text" id="ptClientV47" list="dlClients" value="${curClient}" placeholder="Ex: ENTP, SONATRACH, GCB..." style="width:100%;padding:6px;font-weight:700;background:#f8fafc">
      `;
      grid.prepend(cliDiv);
    }

    // Add optional Multi-Formula Calculator button inside the Penalty box
    const penSel = document.getElementById('ptPenMode');
    if (penSel && !document.getElementById('v47OpenPenCalcBtn')) {
      const penBox = penSel.closest('div[style*="background:#fef2f2"]');
      if (penBox) {
        const lbl = penBox.querySelector('label');
        if (lbl) {
          lbl.style.display = 'flex';
          lbl.style.justifyContent = 'space-between';
          lbl.style.alignItems = 'center';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'v47OpenPenCalcBtn';
          btn.className = 'v47-calc-btn';
          btn.innerHTML = '🧮 Calculatrice Pénalités';
          btn.title = 'Ouvrir la calculatrice multi-formules (optionnelle)';
          btn.onclick = () => openPenCalcModal_v47();
          lbl.appendChild(btn);
        }
      }
    }
  };

  // Override savePointage_v46 to pass the selected client from ptClientV47
  const _origSavePt_v47 = window.savePointage_v46;
  window.savePointage_v46 = async function(id) {
    const mois = (document.getElementById('ptMois')?.value || '').trim();
    const site_tp = (document.getElementById('ptSite')?.value || '').trim();
    const client = (document.getElementById('ptClientV47')?.value || 'ENTP').trim().toUpperCase();
    if (!mois || !site_tp) return toast('Le Mois et le Site / TP sont obligatoires', true);
    try {
      await api('/api/pointage', 'POST', {
        id,
        client,
        num_bc: document.getElementById('ptBC')?.value || '',
        mois,
        site_tp,
        immatriculation: document.getElementById('ptImmat')?.value || '',
        proprietaire: document.getElementById('ptProp')?.value || 'EL HOUDA',
        num_facture: document.getElementById('ptFac')?.value || '',
        nbr_jours: Number(document.getElementById('ptJours')?.value || 0),
        tarif_jour: Number(document.getElementById('ptTarif')?.value || 0),
        standby_jours: Number(document.getElementById('ptSBJ')?.value || 0),
        standby_taux: 40,
        pen_mode: document.getElementById('ptPenMode')?.value || 'DA',
        pen_val: Number(document.getElementById('ptPenVal')?.value || 0),
        gasoil: Number(document.getElementById('ptGas')?.value || 0),
        etat_facture: document.getElementById('ptEtat')?.value || 'EN ATTENTE',
        date_reglement: document.getElementById('ptDtReg')?.value || '',
        remarque: document.getElementById('ptRem')?.value || ''
      });
      document.getElementById('v46PtModal')?.remove();
      toast(id ? '✅ Pointage mis à jour !' : '✅ Nouveau pointage enregistré !');
      await viewPointage();
    } catch (e) { toast(e.message, true); }
  };

  // 2. MULTI-FORMULA PENALTY CALCULATOR MODAL
  let _pcMode = 'jours_pct';
  let _pcResult = 0;
  let _pcFormulaNote = '';

  window.openPenCalcModal_v47 = function() {
    const tarif = Number(document.getElementById('ptTarif')?.value || 29770);
    const jours = Number(document.getElementById('ptJours')?.value || 30);
    const baseHT = Math.round(tarif * jours * 100) / 100;

    document.getElementById('v47PenCalcModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v47PenCalcModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.65);z-index:10050;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:580px;max-width:96vw;box-shadow:0 24px 55px rgba(0,0,0,.35)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:10px">
          <div>
            <h3 style="margin:0;font-size:15px;color:#991b1b">🧮 Calculatrice Multi-Formules — Pénalités de Retard</h3>
            <div style="font-size:11px;color:#64748b">Tarif/J actuel : <b>${fmt(tarif)} DA</b> • Jours : <b>${jours}</b> • Base HT : <b>${fmt(baseHT)} DA</b></div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v47PenCalcModal').remove()">✕</button>
        </div>

        <div class="v47-tabs">
          <button type="button" class="v47-tab active" id="v47t_jours_pct" onclick="setPenCalcTab_v47('jours_pct')">📅 Jours × % Tarif</button>
          <button type="button" class="v47-tab" id="v47t_heures" onclick="setPenCalcTab_v47('heures')">⏱️ Heures d'Arrêt</button>
          <button type="button" class="v47-tab" id="v47t_pct_base" onclick="setPenCalcTab_v47('pct_base')">📊 % du Montant Base</button>
          <button type="button" class="v47-tab" id="v47t_libre" onclick="setPenCalcTab_v47('libre')">✍️ Formule Libre</button>
        </div>

        <div id="v47CalcBody" class="v47-panel"></div>

        <div class="v47-res">
          <div>
            <div style="font-size:11px;color:#7f1d1d;font-weight:700">PÉNALITÉ CALCULÉE</div>
            <div id="v47FormulaTxt" style="font-size:11px;color:#475569"></div>
          </div>
          <div id="v47ResVal" style="font-size:18px;font-weight:800;color:#b91c1c">0,00 DA</div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px">
          <label style="font-size:11.5px;color:#334155;display:flex;align-items:center;gap:5px;cursor:pointer">
            <input type="checkbox" id="v47AddNote" checked> Écrire le détail dans Remarque
          </label>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v47PenCalcModal').remove()">Annuler</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="applyPenCalc_v47()">✅ Appliquer au Pointage</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(m);
    setPenCalcTab_v47('jours_pct');
  };

  window.setPenCalcTab_v47 = function(mode) {
    _pcMode = mode;
    ['jours_pct','heures','pct_base','libre'].forEach(k => {
      document.getElementById('v47t_' + k)?.classList.toggle('active', k === mode);
    });
    const tarif = Number(document.getElementById('ptTarif')?.value || 29770);
    const jours = Number(document.getElementById('ptJours')?.value || 30);
    const baseHT = Math.round(tarif * jours * 100) / 100;
    const body = document.getElementById('v47CalcBody');
    if (!body) return;

    if (mode === 'jours_pct') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px">
          <div><label>Nbr Jours Pénalité</label><input type="number" step="any" id="pc_j" value="1" oninput="runPenCalc_v47()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>Taux (%) du Tarif</label><input type="number" step="any" id="pc_pct" value="100" oninput="runPenCalc_v47()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>Tarif / Jour (DA)</label><input type="number" step="any" id="pc_t" value="${tarif}" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
        </div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_pct').value=100;runPenCalc_v47()">100% (Tarif plein)</button>
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_pct').value=40;runPenCalc_v47()">40% (Stand-by)</button>
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_pct').value=50;runPenCalc_v47()">50% (Demi-tarif)</button>
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_pct').value=150;runPenCalc_v47()">150% (Majorée)</button>
        </div>`;
    } else if (mode === 'heures') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px">
          <div><label>Heures d'Arrêt</label><input type="number" step="any" id="pc_h" value="4" oninput="runPenCalc_v47()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>Heures / Jour</label><input type="number" step="any" id="pc_hj" value="12" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
          <div><label>Coeff. (%)</label><input type="number" step="any" id="pc_hc" value="100" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
          <div><label>Tarif / Jour</label><input type="number" step="any" id="pc_ht" value="${tarif}" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
        </div>
        <div style="font-size:11px;color:#64748b;margin-top:6px">Formule : Heures × (Tarif/Jour ÷ Heures/Jour) × Coeff%</div>`;
    } else if (mode === 'pct_base') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
          <div><label>Montant Base (DA)</label><input type="number" step="any" id="pc_base" value="${baseHT}" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
          <div><label>Taux Pénalité (%)</label><input type="number" step="any" id="pc_bpct" value="5" oninput="runPenCalc_v47()" style="width:100%;padding:6px;font-weight:700"></div>
          <div><label>Plafond Max (DA, 0=aucun)</label><input type="number" step="any" id="pc_cap" value="0" oninput="runPenCalc_v47()" style="width:100%;padding:6px"></div>
        </div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_bpct').value=2;runPenCalc_v47()">2%</button>
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_bpct').value=5;runPenCalc_v47()">5%</button>
          <button type="button" class="v42-btn" onclick="document.getElementById('pc_bpct').value=10;runPenCalc_v47()">10%</button>
        </div>`;
    } else {
      body.innerHTML = `
        <div>
          <label>Expression Mathématique Libre (ex: <code>2*11908 + 5000</code> ou <code>(29770/2)*3</code>)</label>
          <input type="text" id="pc_expr" value="2 * ${Math.round(tarif*0.4)}" oninput="runPenCalc_v47()" style="width:100%;padding:7px;font-family:monospace;font-size:13px;font-weight:700;margin-top:4px">
        </div>
        <div style="font-size:11px;color:#64748b;margin-top:6px">Opérateurs autorisés : <b>+  -  *  /  (  )</b> et nombres décimaux.</div>`;
    }
    runPenCalc_v47();
  };

  window.runPenCalc_v47 = function() {
    let val = 0, note = '';
    if (_pcMode === 'jours_pct') {
      const j = Number(document.getElementById('pc_j')?.value || 0);
      const p = Number(document.getElementById('pc_pct')?.value || 0);
      const t = Number(document.getElementById('pc_t')?.value || 0);
      val = Math.round(j * t * (p / 100) * 100) / 100;
      note = `Pénalité ${j}j × ${p}% × ${fmt(t)} DA`;
    } else if (_pcMode === 'heures') {
      const h = Number(document.getElementById('pc_h')?.value || 0);
      const hj = Math.max(1, Number(document.getElementById('pc_hj')?.value || 12));
      const c = Number(document.getElementById('pc_hc')?.value || 100);
      const t = Number(document.getElementById('pc_ht')?.value || 0);
      val = Math.round(h * (t / hj) * (c / 100) * 100) / 100;
      note = `Pénalité ${h}h/${hj}h × ${c}%`;
    } else if (_pcMode === 'pct_base') {
      const b = Number(document.getElementById('pc_base')?.value || 0);
      const p = Number(document.getElementById('pc_bpct')?.value || 0);
      const cap = Number(document.getElementById('pc_cap')?.value || 0);
      val = Math.round(b * (p / 100) * 100) / 100;
      if (cap > 0 && val > cap) val = cap;
      note = `Pénalité ${p}% sur Base (${fmt(b)} DA)` + (cap > 0 ? ` [Plafond ${fmt(cap)}]` : '');
    } else {
      const expr = (document.getElementById('pc_expr')?.value || '').replace(/,/g, '.').trim();
      if (expr && /^[0-9+\-*/().\s]+$/.test(expr)) {
        try {
          const r = Function('"use strict";return (' + expr + ')')();
          val = (typeof r === 'number' && isFinite(r)) ? Math.round(r * 100) / 100 : 0;
          note = `Pénalité formule: ${expr}`;
        } catch (e) { val = 0; note = 'Formule invalide'; }
      }
    }
    _pcResult = Math.max(0, val);
    _pcFormulaNote = note;
    const vEl = document.getElementById('v47ResVal');
    const nEl = document.getElementById('v47FormulaTxt');
    if (vEl) vEl.textContent = fmt(_pcResult) + ' DA';
    if (nEl) nEl.textContent = _pcFormulaNote;
  };

  window.applyPenCalc_v47 = function() {
    const modeEl = document.getElementById('ptPenMode');
    const valEl = document.getElementById('ptPenVal');
    const remEl = document.getElementById('ptRem');
    if (modeEl) modeEl.value = 'DA';
    if (valEl) valEl.value = _pcResult;
    if (remEl && document.getElementById('v47AddNote')?.checked && _pcFormulaNote) {
      remEl.value = _pcFormulaNote;
    }
    if (typeof calcPtNet_v46 === 'function') calcPtNet_v46();
    document.getElementById('v47PenCalcModal')?.remove();
    toast(`🧮 Pénalité appliquée : ${fmt(_pcResult)} DA`);
  };
})();



// === V54 ENGINE: ENTP ARTICLE 19 PENALTIES + CUSTOM EDITABLE INVOICE FORMULAS + 42-DAY RELEVE ALERT ===
(function() {
  const ENTP_SITES = {
    'TP 203': { zone: 1, delai: 1, label: 'Zone 1 (24h / 1j) — Hassi Messaoud & Nord' },
    'TP 137': { zone: 1, delai: 1, label: 'Zone 1 (24h / 1j) — Hassi Messaoud & Nord' },
    'TP 235': { zone: 1, delai: 1, label: 'Zone 1 (24h / 1j) — Hassi Messaoud & Nord' },
    'TP 226': { zone: 1, delai: 1, label: 'Zone 1 (24h / 1j) — Hassi Messaoud & Nord' },
    'TP 218': { zone: 2, delai: 2, label: 'Zone 2 (48h / 2j) — Rhourde Nouss / Gassi Touil / TFT / Berkine' },
    'TP 210': { zone: 2, delai: 2, label: 'Zone 2 (48h / 2j) — Rhourde Nouss / Gassi Touil / TFT / Berkine' },
    'TP 228': { zone: 2, delai: 2, label: 'Zone 2 (48h / 2j) — Rhourde Nouss / Gassi Touil / TFT / Berkine' },
    'TP 220': { zone: 2, delai: 2, label: 'Zone 2 (48h / 2j) — Rhourde Nouss / Gassi Touil / TFT / Berkine' },
    'TP 128': { zone: 3, delai: 3, label: 'Zone 3 (72h / 3j) — In Salah / In Amenas / Illizi / Sud-Ouest' },
    'TP 216': { zone: 3, delai: 3, label: 'Zone 3 (72h / 3j) — In Salah / In Amenas / Illizi / Sud-Ouest' },
    'TP 198': { zone: 3, delai: 3, label: 'Zone 3 (72h / 3j) — In Salah / In Amenas / Illizi / Sud-Ouest' }
  };

  // 1. Inject button into viewFactures() whenever Facturation Clients is opened
  const _origViewFactures_v54 = viewFactures;
  viewFactures = async function() {
    await _origViewFactures_v54();
    const facTitle = document.getElementById('facTitle');
    if (facTitle && !document.getElementById('v54FacFormulaBtn')) {
      const acts = facTitle.querySelector('.actions') || facTitle;
      const btn = document.createElement('button');
      btn.id = 'v54FacFormulaBtn';
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.style.cssText = 'background:#b91c1c;color:#fff;border:0;margin-right:4px';
      btn.innerHTML = '🧮 Pénalités &amp; Formules (ENTP / Perso)';
      btn.onclick = () => openV54FormulaModal(true);
      acts.insertBefore(btn, acts.firstChild);
    }
  };

  // 2. Place Penalties & Formulas button strictly inside FINANCES section (after Facturation Clients / Contrats)
  function _injectV54Sidebar() {
    if (document.getElementById('v54NavPen')) return;
    const btns = Array.from(document.querySelectorAll('.sidebar button, .nav-item, nav button, aside button'));
    const refBtn = btns.find(b => b.textContent.includes('Facturation Clients'))
                || btns.find(b => b.textContent.includes('Contrats & Alertes'))
                || btns.find(b => b.textContent.includes('Facturation'))
                || btns.find(b => b.textContent.includes('Suivi Clients'));
    if (!refBtn) return;
    const b = document.createElement(refBtn.tagName);
    b.id = 'v54NavPen';
    b.className = refBtn.className.replace(/\bactive\b/g, '').trim();
    b.textContent = '⚖️ Pénalités ENTP &amp; Formules';
    b.onclick = () => openV54FormulaModal(false);
    refBtn.insertAdjacentElement('afterend', b);
  }
  // v64: handled natively in NAV_GROUPS

  // 3. Inject 42-day (6-week) ENTP Article 19 stay alert into Relèves Grutiers cards
  function _daysSince(ddmmyyyy) {
    const m = String(ddmmyyyy || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((now - dt) / 86400000);
  }
  const _origViewReleves_v54 = window.viewRelevesRH_v49;
  window.viewRelevesRH_v49 = async function() {
    await _origViewReleves_v54();
    // Enhance rendered cards with 42-day stay warning
    document.querySelectorAll('#mainView .card').forEach(card => {
      if (card.querySelector('.v54-stay-alert')) return;
      const m = card.innerHTML.match(/آخر تبديل:\s*<b>(\d{2}\/\d{2}\/\d{4})<\/b>/);
      if (!m) return;
      const days = _daysSince(m[1]);
      if (days === null || days < 35) return;
      const div = document.createElement('div');
      div.className = 'v54-stay-alert';
      if (days > 42) {
        const extra = days - 42;
        div.style.cssText = 'margin-top:6px;padding:6px 8px;border-radius:7px;background:#fef2f2;border:1px solid #ef4444;color:#991b1b;font-size:11.5px;font-weight:700';
        div.innerHTML = `🚨 Alerte ENTP Art.19 : équipe sur site depuis <b>${days} يوماً</b> (تجاوزوا 42 يوماً بـ ${extra} j — pénalité 0,5j / jour supp. !)`;
      } else {
        div.style.cssText = 'margin-top:6px;padding:6px 8px;border-radius:7px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;font-size:11.5px;font-weight:700';
        div.innerHTML = `⚠️ تنبيه ENTP: السائقون في الموقع Duذ <b>${days}/42 يوماً</b> (تبقت ${42 - days} j avant limite 42j).`;
      }
      card.appendChild(div);
    });
  };

  // 4. MASTER MODAL: ENTP ARTICLE 19 + EDITABLE FORMULAS FOR ANY CLIENT INVOICE
  let _v54FromInvoice = false;
  let _v54LastCalc = { ded: 0, newHT: 0, summary: '', mode: 'entp_arret' };

  window.openV54FormulaModal = function(fromInvoice) {
    _v54FromInvoice = !!fromInvoice;
    const curHT = Number(document.getElementById('facHT')?.value || 0);
    const curCli = (document.getElementById('facCli')?.value || '').trim();
    const curSite = (document.getElementById('facSite')?.value || '').trim().toUpperCase();
    const siteInfo = ENTP_SITES[curSite] || null;
    const initDelai = siteInfo ? siteInfo.delai : 1;

    document.getElementById('v54Modal')?.remove();
    const m = document.createElement('div');
    m.id = 'v54Modal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.66);z-index:10300;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:720px;max-width:97vw;max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.35)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">⚖️ Calculateur Pénalités &amp; Formules ${curCli ? '— ' + curCli : '(ENTP Art. 19 &amp; Tous Clients)'}</h3>
            <div style="font-size:11.5px;color:#64748b">Modifiez les taux/délais ou saisissez une formule personnalisée et appliquez-la à la facture</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v54Modal').remove()">✕</button>
        </div>

        <div class="v47-tabs" id="v54Tabs">
          <button type="button" class="v47-tab active" data-t="entp_arret" onclick="v54SwitchTab('entp_arret')">1️⃣ Arrêt / Panne (ENTP Art.19)</button>
          <button type="button" class="v47-tab" data-t="entp_1drv" onclick="v54SwitchTab('entp_1drv')">2️⃣ 1 Chauffeur / 2 Postes (40%/60%)</button>
          <button type="button" class="v47-tab" data-t="entp_42d" onclick="v54SwitchTab('entp_42d')">3️⃣ Dépassement 42j (6 Semaines)</button>
          <button type="button" class="v47-tab" data-t="custom" onclick="v54SwitchTab('custom')">🛠️ Formule Libre (Tout Client)</button>
        </div>

        <!-- TAB 1: ENTP ARRET / PANNE -->
        <div id="v54p_entp_arret" class="v47-panel">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">
            <div>
              <label>🏗️ Site / Zone (Délai automatique)</label>
              <select id="v54SiteSel" onchange="v54OnSiteChange(this.value)" style="width:100%;padding:6px">
                <option value="CUSTOM">-- Délai manuel --</option>
                ${Object.entries(ENTP_SITES).map(([k, v]) => `<option value="${k}" ${curSite === k ? 'selected' : ''}>${k} — ${v.label}</option>`).join('')}
              </select>
            </div>
            <div><label>💰 Tarif journalier P (DA)</label><input type="number" step="any" id="v54P1" value="100000" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>📅 Jours d'arrêt J</label><input type="number" step="any" id="v54J1" value="5" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>⏳ Délai de grâce D (jours : 1, 2 ou 3)</label><input type="number" step="any" id="v54D1" value="${initDelai}" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>📉 Déduction jours non prestés (%)</label><input type="number" step="any" id="v54PctNP" value="100" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>⚖️ Taux pénalité après délai (% — ENTP : 50%)</label><input type="number" step="any" id="v54PctPen" value="50" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
          </div>
          <div id="v54Detail1" style="margin-top:8px;font-size:12px;color:#334155"></div>
        </div>

        <!-- TAB 2: 1 DRIVER INSTEAD OF 2 POSTES -->
        <div id="v54p_entp_1drv" class="v47-panel" style="display:none">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:9px">
            <div><label>💰 Tarif 2 postes P2 (DA)</label><input type="number" step="any" id="v54P2" value="120000" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>📅 Jours avec 1 chauffeur</label><input type="number" step="any" id="v54J2" value="3" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>✅ Rémunération appliquée (% — ENTP : 40%)</label><input type="number" step="any" id="v54PayPct2" value="40" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
          </div>
          <div id="v54Detail2" style="margin-top:8px;font-size:12px;color:#334155"></div>
        </div>

        <!-- TAB 3: EXCEEDING 42 DAYS (6 WEEKS) -->
        <div id="v54p_entp_42d" class="v47-panel" style="display:none">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">
            <div><label>💰 Tarif journalier P (DA)</label><input type="number" step="any" id="v54P3" value="100000" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>📅 Durée séjour chauffeur (jours)</label><input type="number" step="any" id="v54Stay3" value="48" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>⏳ Durée max autorisée (jours — ENTP : 42)</label><input type="number" step="any" id="v54Max3" value="42" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
            <div><label>⚖️ Pénalité / jour supp. (% — ENTP : 50%)</label><input type="number" step="any" id="v54Pct3" value="50" oninput="v54Recalc()" style="width:100%;padding:6px"></div>
          </div>
          <div id="v54Detail3" style="margin-top:8px;font-size:12px;color:#334155"></div>
        </div>

        <!-- TAB 4: CUSTOM FREE FORMULA FOR ANY CLIENT -->
        <div id="v54p_custom" class="v47-panel" style="display:none">
          <div style="font-size:11.5px;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:7px;margin-bottom:8px">
            Saisissez une formule avec les variables : <b>HT</b> (montant HT actuel)، <b>P</b> (tarif journalier)، <b>J</b> (nb jours)، <b>D</b> (délai grâce)، <b>R</b> (jours retard = max(0, J-D))، <b>T</b> (taux %).
          </div>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:8px">
            <div><label>HT (DA)</label><input type="number" step="any" id="v54cHT" value="${curHT || 1000000}" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
            <div><label>P (DA)</label><input type="number" step="any" id="v54cP" value="100000" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
            <div><label>J (أيام)</label><input type="number" step="any" id="v54cJ" value="4" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
            <div><label>D (سماح)</label><input type="number" step="any" id="v54cD" value="1" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
            <div><label>T (%)</label><input type="number" step="any" id="v54cT" value="10" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
          </div>
          <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px">
            <div>
              <label>🧮 Formule (مثال: <code>J * P + R * 0.5 * P</code> أو <code>HT * (T / 100)</code>)</label>
              <input id="v54cExpr" value="J * P + R * 0.5 * P" oninput="v54Recalc()" style="width:100%;padding:7px;font-family:monospace;font-weight:700;direction:ltr">
            </div>
            <div>
              <label>Type de résultat</label>
              <select id="v54cType" onchange="v54Recalc()" style="width:100%;padding:7px">
                <option value="DEDUCT">Déduire de la facture</option>
                <option value="SET_HT">Définir le montant HT</option>
              </select>
            </div>
          </div>
          <div id="v54Detail4" style="margin-top:8px;font-size:12px;color:#334155"></div>
        </div>

        <!-- 10% CONTRACT CAP CHECKER -->
        <div style="margin-top:10px;padding:9px 11px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px">
          <div style="font-weight:700;margin-bottom:6px">🛡️ Plafond cumulé 10% du contrat (Optionnel — ENTP Art. 19)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div><label>Montant global contrat (DA)</label><input type="number" step="any" id="v54CapCtr" placeholder="مثال: 50000000" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
            <div><label>Pénalités cumulées antérieures (DA)</label><input type="number" step="any" id="v54CapPrev" value="0" oninput="v54Recalc()" style="width:100%;padding:5px"></div>
          </div>
          <div id="v54CapWarn" style="margin-top:6px"></div>
        </div>

        <!-- LIVE RESULT BAR -->
        <div class="v47-res">
          <div>
            <div style="font-size:11.5px;color:#7f1d1d" id="v54ResLbl">Total déduction / pénalité :</div>
            <div style="font-size:20px;font-weight:900;color:#b91c1c" id="v54ResVal">0 DA</div>
          </div>
          <div style="text-align:left;font-size:12px" id="v54NetPreview"></div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap">
          <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer">
            <input type="checkbox" id="v54AppendDes" checked> Ajouter le détail dans la désignation de la facture
          </label>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v54Modal').remove()">Fermer</button>
            ${_v54FromInvoice ? `<button type="button" class="btn btn-primary btn-sm" onclick="v54ApplyToInvoice()">✅ Appliquer à la facture</button>` : ''}
          </div>
        </div>
      </div>`;
    document.body.appendChild(m);
    v54Recalc();
  };

  window.v54SwitchTab = function(t) {
    _v54LastCalc.mode = t;
    document.querySelectorAll('#v54Tabs .v47-tab').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    ['entp_arret', 'entp_1drv', 'entp_42d', 'custom'].forEach(k => {
      const el = document.getElementById('v54p_' + k);
      if (el) el.style.display = (k === t ? 'block' : 'none');
    });
    v54Recalc();
  };

  window.v54OnSiteChange = function(site) {
    if (ENTP_SITES[site]) {
      document.getElementById('v54D1').value = ENTP_SITES[site].delai;
    }
    v54Recalc();
  };

  window.v54Recalc = function() {
    const mode = _v54LastCalc.mode;
    const curHT = Number(document.getElementById('facHT')?.value || 0);
    let ded = 0, penOnly = 0, newHT = curHT, summary = '', isSetHT = false;

    if (mode === 'entp_arret') {
      const P = Number(document.getElementById('v54P1')?.value || 0);
      const J = Number(document.getElementById('v54J1')?.value || 0);
      const D = Number(document.getElementById('v54D1')?.value || 0);
      const pctNP = Number(document.getElementById('v54PctNP')?.value || 100) / 100;
      const pctPen = Number(document.getElementById('v54PctPen')?.value || 50) / 100;
      const R = Math.max(0, J - D);
      const mNP = J * P * pctNP;
      penOnly = R * P * pctPen;
      ded = mNP + penOnly;
      newHT = Math.max(0, curHT - ded);
      summary = `Déduction Art.19 (${J}j arrêt, délai ${D}j, ${R}j pénalité): -${fmt(ded)} DA`;
      document.getElementById('v54Detail1').innerHTML =
        `Jours de pénalité : <b>${R} يوم</b> • Non prestés : <b>${fmt(mNP)} DA</b> • Pénalité suppl. : <b>${fmt(penOnly)} DA</b>`;
    } else if (mode === 'entp_1drv') {
      const P2 = Number(document.getElementById('v54P2')?.value || 0);
      const J2 = Number(document.getElementById('v54J2')?.value || 0);
      const payPct = Number(document.getElementById('v54PayPct2')?.value || 40) / 100;
      const paid = J2 * P2 * payPct;
      ded = J2 * P2 * (1 - payPct);
      penOnly = ded;
      newHT = Math.max(0, curHT - ded);
      summary = `Déduction 1 conducteur/2 postes (${J2}j à ${Math.round(payPct * 100)}%): -${fmt(ded)} DA`;
      document.getElementById('v54Detail2').innerHTML =
        `Montant payé (${Math.round(payPct * 100)}%): <b style="color:#15803d">${fmt(paid)} DA</b> • Montant déduit (${Math.round((1 - payPct) * 100)}%): <b style="color:#b91c1c">${fmt(ded)} DA</b>`;
    } else if (mode === 'entp_42d') {
      const P3 = Number(document.getElementById('v54P3')?.value || 0);
      const S = Number(document.getElementById('v54Stay3')?.value || 0);
      const MX = Number(document.getElementById('v54Max3')?.value || 42);
      const pct3 = Number(document.getElementById('v54Pct3')?.value || 50) / 100;
      const over = Math.max(0, S - MX);
      ded = over * P3 * pct3;
      penOnly = ded;
      newHT = Math.max(0, curHT - ded);
      summary = `Pénalité dépassement séjour (${S}j > ${MX}j, +${over}j): -${fmt(ded)} DA`;
      document.getElementById('v54Detail3').innerHTML =
        `Jours de dépassement : <b>${over} يوم</b> • Pénalité (${Math.round(pct3 * 100)}%/يوم): <b style="color:#b91c1c">${fmt(ded)} DA</b>`;
    } else if (mode === 'custom') {
      const HT = Number(document.getElementById('v54cHT')?.value || 0);
      const P = Number(document.getElementById('v54cP')?.value || 0);
      const J = Number(document.getElementById('v54cJ')?.value || 0);
      const D = Number(document.getElementById('v54cD')?.value || 0);
      const T = Number(document.getElementById('v54cT')?.value || 0);
      const R = Math.max(0, J - D);
      const expr = (document.getElementById('v54cExpr')?.value || '0').trim();
      isSetHT = (document.getElementById('v54cType')?.value === 'SET_HT');
      try {
        if (/[^0-9+\-*/().,\sHTPJDTRmaxinMath]/.test(expr)) throw new Error('Caractères non autorisés dans la formule');
        const val = Function('HT', 'P', 'J', 'D', 'R', 'T', 'max', 'min', `"use strict"; return (${expr});`)(HT, P, J, D, R, T, Math.max, Math.min);
        if (!isFinite(val)) throw new Error('Résultat invalide');
        if (isSetHT) {
          newHT = Math.max(0, val); ded = 0;
          summary = `Formule personnalisée (${expr}) = ${fmt(newHT)} DA`;
        } else {
          ded = Math.max(0, val); penOnly = ded;
          newHT = Math.max(0, curHT - ded);
          summary = `Déduction formule (${expr}): -${fmt(ded)} DA`;
        }
        document.getElementById('v54Detail4').innerHTML = `✅ Résultat formule : <b>${fmt(val)} DA</b> (R = ${R})`;
      } catch (e) {
        document.getElementById('v54Detail4').innerHTML = `<span style="color:#dc2626">⚠️ Erreur formule : ${e.message}</span>`;
      }
    }

    _v54LastCalc = { mode, ded, newHT, summary, isSetHT };
    document.getElementById('v54ResLbl').textContent = isSetHT ? 'Nouveau montant HT :' : 'Total déduction / pénalité :';
    document.getElementById('v54ResVal').textContent = fmt(isSetHT ? newHT : ded) + ' DA';
    document.getElementById('v54NetPreview').innerHTML = _v54FromInvoice
      ? `HT actuel : <b>${fmt(curHT)} DA</b><br>HT après calcul : <b style="color:#15803d">${fmt(newHT)} DA</b>`
      : '';

    // 10% Contract Cap check
    const capCtr = Number(document.getElementById('v54CapCtr')?.value || 0);
    const capPrev = Number(document.getElementById('v54CapPrev')?.value || 0);
    const capEl = document.getElementById('v54CapWarn');
    if (capCtr > 0) {
      const cum = capPrev + penOnly;
      const pct = (cum / capCtr) * 100;
      const maxAllow = capCtr * 0.10;
      if (pct >= 10) {
        capEl.innerHTML = `<span style="color:#b91c1c;font-weight:700">🚨 Alerte résiliation : pénalités cumulées à ${pct.toFixed(2)}% (${fmt(cum)} DA ≥ سقف 10% = ${fmt(maxAllow)} DA)!</span>`;
      } else {
        capEl.innerHTML = `<span style="color:#15803d;font-weight:700">✅ Sous le plafond 10% : ${pct.toFixed(2)}% du contrat (Reste avant plafond 10% : ${fmt(maxAllow - cum)} DA).</span>`;
      }
    } else {
      capEl.innerHTML = '';
    }
  };

  window.v54ApplyToInvoice = function() {
    const htEl = document.getElementById('facHT');
    const desEl = document.getElementById('facDes');
    if (htEl) htEl.value = Math.round(_v54LastCalc.newHT * 100) / 100;
    if (desEl && document.getElementById('v54AppendDes')?.checked && _v54LastCalc.summary) {
      desEl.value = (desEl.value.trim() + ' | ' + _v54LastCalc.summary).trim();
    }
    document.getElementById('v54Modal')?.remove();
    toast('✅ Formule appliquée et montant HT mis à jour !');
  };
})();



// === V57 ENGINE: FINANCE RECONCILIATION VERIFIER BUTTON (ENTP + DEDUP 2026 + TRAIFI) ===
(function() {
  window.runV57FinanceSync = async function() {
    try {
      const res = await api('/api/finance/sync-v57', 'POST', { force: true });
      const s = res.stats || {};
      alert(
        '✅ تمت مزاDuة وتصحيح بيانات الفينونص بنجاح (مع حفظ نسخة احتياطية تلقائية في مجلد backups)!\n\n' +
        '• تحديث حساب ENTP (المدين: 157,724,437 دج | التحصيل: 109,092,165 دج | الرصيد: 48,632,272 دج): ' + (s.entp_client_updated ? '✔' : '-') + '\n' +
        '• استيراد حركات ENTP التفصيلية 2026: ' + (s.entp_ops_inserted || 0) + ' عملية\n' +
        '• تصحيح مبالغ فواتير (0432/2026 -> 848,445 دج): ' + (s.factures_fixed || 0) + '\n' +
        '• إضافة فواتير ENTP الناقصة (0499 / 0508 / 0515-0517): ' + (s.factures_added || 0) + '\n' +
        '• تنظيف الفواتير المكررة لعام 2026: ' + (s.factures_dedup_removed || 0) + ' سطر مكرر\n' +
        '• تحديث مدفوعات TRAIFI MOHAMED (+14,900 دج -> 2,079,360 دج): ' + (s.traifi_updated ? '✔' : 'محدّث مسبقاً')
      );
      if (typeof viewFactures === 'function' && document.getElementById('facListBody')) await viewFactures();
    } catch (e) { toast('Erreur Sync v57: ' + e.message, true); }
  };

  function _injectV57Btn() {
    if (document.getElementById('v57SyncBtn')) return;
    const penBtn = document.getElementById('v54NavPen');
    if (!penBtn) return;
    const b = document.createElement(penBtn.tagName);
    b.id = 'v57SyncBtn';
    b.className = penBtn.className.replace(/\bactive\b/g, '').trim();
    b.textContent = '✅ Réconciliation Finance (v57)';
    b.onclick = () => runV57FinanceSync();
    penBtn.insertAdjacentElement('afterend', b);
  }
  setTimeout(_injectV57Btn, 1500);
  setInterval(_injectV57Btn, 3000);
})();



// === V60 ENGINE: CONTRATS MULTI-MATÉRIELS, CRUD COMPLET (AJOUT/MODIF/SUPPR) & LISTES DÉROULANTES DYNAMIQUES ===
(function() {
  let _v60List = [], _v60Clients = [], _v60ST = [], _v60Flotte = [];
  let _v60EditId = null, _v60Mats = [], _v60Q = '', _v60StatF = '';

  function _v60Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v60Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  function _v60ParseMats(c) {
    try {
      if (c.materiels_json) {
        const arr = JSON.parse(c.materiels_json);
        if (Array.isArray(arr) && arr.length) return arr;
      }
    } catch (e) {}
    const txt = String(c.materiel || '').trim();
    if (!txt) return [];
    return txt.split(/\s*\+\s*/).filter(Boolean).map(x => ({ label: x.trim(), code: '', immat: '', qte: 1 }));
  }

  async function _v60LoadAll() {
    const [ctrs, clis, sts, fls] = await Promise.all([
      api('/api/contrats').catch(() => []),
      api('/api/clients').catch(() => []),
      api('/api/sous_traitants').catch(() => []),
      api('/api/flotte').catch(() => [])
    ]);
    _v60List = Array.isArray(ctrs) ? ctrs : [];
    _v60Clients = Array.isArray(clis) ? clis : [];
    _v60ST = Array.isArray(sts) ? sts : [];
    _v60Flotte = Array.isArray(fls) ? fls : [];
  }

  function _v60BuildOptions(items, selectedVal, addLabel) {
    const cur = String(selectedVal || '').trim();
    const uniq = [];
    const seen = new Set();
    items.forEach(x => {
      const v = String(x || '').trim();
      if (v && !seen.has(v.toUpperCase())) { seen.add(v.toUpperCase()); uniq.push(v); }
    });
    if (cur && !seen.has(cur.toUpperCase())) uniq.unshift(cur);
    return `<option value="">-- Sélectionner --</option>` +
      uniq.map(v => `<option value="${_v60Esc(v)}" ${v.toUpperCase() === cur.toUpperCase() ? 'selected' : ''}>${_v60Esc(v)}</option>`).join('') +
      (addLabel ? `<option value="__ADD_NEW__">${addLabel}</option>` : '');
  }

  function _v60RenderMatsList() {
    const box = document.getElementById('v60MatsBox');
    if (!box) return;
    if (!_v60Mats.length) {
      box.innerHTML = `<div style="font-size:12px;color:#64748b;padding:8px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:7px">Aucun matériel ajouté. Sélectionnez un engin ci-dessus et cliquez sur <b>« ➕ Ajouter »</b>.</div>`;
      return;
    }
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px">` +
      _v60Mats.map((m, idx) => `
        <div style="display:inline-flex;align-items:center;gap:6px;background:#eff6ff;border:1px solid #93c5fd;color:#1e3a8a;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:700">
          <span>🏗️ ${m.qte > 1 ? m.qte + '× ' : ''}${_v60Esc(m.label)}${m.immat ? ' [' + _v60Esc(m.immat) + ']' : ''}</span>
          <button type="button" onclick="v60RemoveMat(${idx})" style="border:0;background:#dc2626;color:#fff;border-radius:50%;width:18px;height:18px;line-height:16px;font-size:11px;cursor:pointer;padding:0" title="Retirer">✕</button>
        </div>`).join('') + `</div>`;
  }

  function _v60RenderTable() {
    const tb = document.getElementById('v60CtrBody');
    if (!tb) return;
    const q = _v60Q.trim().toUpperCase();
    const rows = _v60List.filter(c => {
      if (_v60StatF && String(c.statut || '').toUpperCase() !== _v60StatF) return false;
      if (!q) return true;
      return [c.code, c.client, c.materiel, c.num_contrat, c.site, c.sous_traitant, c.statut].some(x => String(x || '').toUpperCase().includes(q));
    });
    const cntEl = document.getElementById('v60CtrCnt');
    if (cntEl) cntEl.textContent = `${rows.length} / ${_v60List.length}`;
    tb.innerHTML = rows.length ? rows.map(c => {
      const cls = c.statut === 'ACTIF' ? 'bdg-ok' : (c.statut === 'EXPIRÉ' || c.statut === 'URGENT' ? 'bdg-err' : 'bdg-warn');
      const ms = _v60ParseMats(c);
      const matHtml = ms.length > 1
        ? `<span style="background:#dbeafe;color:#1e40af;padding:1px 6px;border-radius:99px;font-size:10.5px;font-weight:800;margin-right:4px">${ms.length} عتاد</span>${_v60Esc(c.materiel)}`
        : _v60Esc(c.materiel);
      return `<tr style="${_v60EditId === c.id ? 'background:#fef9c3' : ''}">
        <td><b>${_v60Esc(c.code)}</b></td>
        <td><b>${_v60Esc(c.client)}</b></td>
        <td style="max-width:260px;white-space:normal;line-height:1.3">${matHtml}</td>
        <td>${_v60Esc(c.num_contrat)}</td>
        <td>${_v60Esc(c.date_debut)}</td>
        <td>${_v60Esc(c.date_fin)}</td>
        <td class="ctr"><b>${c.jours_restants ?? 0}</b></td>
        <td><span class="bdg ${cls}">${_v60Esc(c.statut)}</span></td>
        <td>${_v60Esc(c.site)}</td>
        <td>${_v60Esc(c.sous_traitant)}</td>
        <td style="white-space:nowrap">
          <button type="button" class="btn btn-ghost btn-sm" style="padding:3px 7px;font-size:11px" onclick="v60EditContrat(${c.id})">✏ Modifier</button>
          <button type="button" class="btn btn-sm" style="padding:3px 7px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v60DeleteContrat(${c.id})">🗑 حذف</button>
        </td>
      </tr>`;
    }).join('') : `<tr><td colspan="11" style="text-align:center;color:#64748b;padding:16px">Aucun contrat trouvé</td></tr>`;
  }

  viewContrats = async function() {
    await _v60LoadAll();
    const cliNames = [..._v60Clients.map(x => x.nom), ..._v60List.map(x => x.client)];
    const siteNames = [...(BOOT.params.SITE || []), ..._v60List.map(x => x.site)];
    const stNames = ['EL HOUDA TRANS', ..._v60ST.map(x => x.nom), ..._v60List.map(x => x.sous_traitant)];

    // Pre-fill equipment if coming from Flotte Matériel
    let preSite = '';
    if (window._v58ReturnToFlotte && window._v58DraftFlotte && !_v60EditId) {
      const df = window._v58DraftFlotte;
      preSite = df.site_actuel || '';
      const lbl = `${df.marque || ''} ${df.capacite || ''}`.trim();
      if (lbl && !_v60Mats.length) {
        _v60Mats = [{ label: lbl.toUpperCase(), code: '', immat: (df.immatriculation || '').toUpperCase(), qte: 1 }];
      }
    }

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>📑 Contrats &amp; Alertes Échéances (${_v60List.length})</h1>
          <div class="sub">Gestion des contrats • Multi-matériels • Listes dynamiques avec ajout rapide • CRUD complet</div>
        </div>
        <div class="actions">
          <button class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CONTRATS','2026')">🖨️ Imprimer Registre Contrats A4</button>
        </div>
      </div>

      <div class="card" style="border-top:4px solid #1d4ed8;margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <h3 id="v60FormTitle" style="margin:0">➕ Nouveau Contrat Client</h3>
          <div style="display:flex;gap:6px">
            ${window._v58ReturnToFlotte ? `<button type="button" class="btn btn-gold btn-sm" onclick="window._v58ReturnToFlotte=false;navTo('flotte')">↩️ العودة Au Engin</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" onclick="v60ResetForm()">🆕 Nouveau contrat</button>
          </div>
        </div>

        <input type="hidden" id="v60cId" value="">
        <div class="form-grid">
          <div>
            <label>CLIENT (الزبون) *</label>
            <div style="display:flex;gap:4px">
              <select id="v60cCli" onchange="v60OnDropChange('cli',this.value)" style="flex:1">${_v60BuildOptions(cliNames, '', '➕ Nouveau client...')}</select>
              <button type="button" class="btn btn-gold btn-sm" style="padding:5px 8px" title="Ajouter un client" onclick="v60QuickAdd('cli')">+</button>
            </div>
          </div>
          <div>
            <label>N° CONTRAT / BC (رقم العقد) *</label>
            <input type="text" id="v60cNum" placeholder="CONTRAT N° ...">
          </div>
          <div>
            <label>SITE / LIEU (الموقع)</label>
            <div style="display:flex;gap:4px">
              <select id="v60cSite" onchange="v60OnDropChange('site',this.value)" style="flex:1">${_v60BuildOptions(siteNames, preSite, '➕ Nouveau site...')}</select>
              <button type="button" class="btn btn-gold btn-sm" style="padding:5px 8px" title="Ajouter un site" onclick="v60QuickAdd('site')">+</button>
            </div>
          </div>
          <div>
            <label>SOUS-TRAITANT / المالك</label>
            <div style="display:flex;gap:4px">
              <select id="v60cST" onchange="v60OnDropChange('st',this.value)" style="flex:1">${_v60BuildOptions(stNames, 'EL HOUDA TRANS', '➕ Nouveau sous-traitant...')}</select>
              <button type="button" class="btn btn-gold btn-sm" style="padding:5px 8px" title="Ajouter un sous-traitant" onclick="v60QuickAdd('st')">+</button>
            </div>
          </div>
          <div>
            <label>DATE DÉBUT (JJ/MM/AAAA)</label>
            <input type="text" id="v60cDeb" value="${_v60Today()}">
          </div>
          <div>
            <label>DURÉE (JOURS)</label>
            <input type="number" id="v60cDur" value="365">
          </div>
          <div>
            <label>JOURS SUPP. (تمديد)</label>
            <input type="number" id="v60cJsup" value="0">
          </div>
          <div>
            <label>SUIVI / STATUT (الحالة)</label>
            <select id="v60cSuivi">
              <option value="EN COURS">EN COURS (جاري)</option>
              <option value="ACTIF">ACTIF (نشط)</option>
              <option value="RENOUVELÉ">RENOUVELÉ (مجدد)</option>
              <option value="SUSPENDU">SUSPENDU (معلق)</option>
              <option value="CLÔTURÉ">CLÔTURÉ (مغلق)</option>
            </select>
          </div>
          <div style="grid-column:span 2">
            <label>OBSERVATION (ملاحظات)</label>
            <input type="text" id="v60cObs" placeholder="Observations...">
          </div>
        </div>

        <!-- MULTI-EQUIPMENT SECTION -->
        <div style="margin-top:12px;padding:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px">
          <div style="font-weight:800;font-size:13px;color:#0f172a;margin-bottom:8px">🏗️ Matériel(s) inclus dans le contrat (un ou plusieurs engins)</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
            <select id="v60MatSel" onchange="v60OnMatSelChange(this.value)" style="flex:2;min-width:240px;padding:7px">
              <option value="">-- Sélectionner un engin (Flotte) --</option>
              ${_v60Flotte.map(f => {
                const lbl = `${f.marque || ''}${f.capacite ? ' (' + f.capacite + ')' : ''}`.trim();
                const full = `${f.code || ''} — ${lbl}${f.immatriculation ? ' [' + f.immatriculation + ']' : ''}`;
                return `<option value="${_v60Esc(f.id)}">${_v60Esc(full)}</option>`;
              }).join('')}
              <option value="__CUSTOM__">➕ Saisie manuelle / Nouvel engin...</option>
            </select>
            <input type="text" id="v60MatCustom" placeholder="Désignation matériel (ex. GRUE XCMG 100T)" style="display:none;flex:1.5;min-width:190px;padding:7px">
            <input type="number" id="v60MatQte" value="1" min="1" title="Qté" style="width:72px;padding:7px;text-align:center">
            <button type="button" class="btn btn-primary btn-sm" onclick="v60AddMat()">➕ ➕ Ajouter</button>
          </div>
          <div id="v60MatsBox"></div>
        </div>

        <div class="actions" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" onclick="v60SaveContrat()">💾 Enregistrer Contrat (Enregistrer)</button>
          <button type="button" class="btn btn-ghost" onclick="v60ResetForm()">✕ Réinitialiser</button>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
          <input type="text" value="${_v60Esc(_v60Q)}" placeholder="🔍 Rechercher contrat (client, n°, matériel, site)..." oninput="v60SetSearch(this.value)" style="flex:1;min-width:220px;padding:7px 10px">
          <select onchange="v60SetStatF(this.value)" style="width:180px;padding:7px">
            <option value="">Tous statuts</option>
            <option value="ACTIF" ${_v60StatF === 'ACTIF' ? 'selected' : ''}>ACTIF</option>
            <option value="ÉCHÉANCE PROCHE" ${_v60StatF === 'ÉCHÉANCE PROCHE' ? 'selected' : ''}>ÉCHÉANCE PROCHE</option>
            <option value="URGENT" ${_v60StatF === 'URGENT' ? 'selected' : ''}>URGENT</option>
            <option value="EXPIRÉ" ${_v60StatF === 'EXPIRÉ' ? 'selected' : ''}>EXPIRÉ</option>
            <option value="RENOUVELÉ" ${_v60StatF === 'RENOUVELÉ' ? 'selected' : ''}>RENOUVELÉ</option>
            <option value="CLÔTURÉ" ${_v60StatF === 'CLÔTURÉ' ? 'selected' : ''}>CLÔTURÉ</option>
          </select>
          <span id="v60CtrCnt" style="font-size:12px;font-weight:700;color:#475569"></span>
        </div>
        <div class="tbl-wrap"><table class="dt"><thead><tr>
          <th>Code</th><th>Client</th><th>Matériel (Engin)</th><th>N° Contrat / BC</th><th>Début</th><th>Fin</th><th class="ctr">Jours Rest.</th><th>Statut</th><th>Site</th><th>S-T</th><th>Actions</th>
        </tr></thead><tbody id="v60CtrBody"></tbody></table></div>
      </div>`;

    _v60RenderMatsList();
    _v60RenderTable();
  };

  window.v60SetSearch = function(v) { _v60Q = v; _v60RenderTable(); };
  window.v60SetStatF = function(v) { _v60StatF = v; _v60RenderTable(); };

  window.v60OnMatSelChange = function(val) {
    const inp = document.getElementById('v60MatCustom');
    if (!inp) return;
    inp.style.display = (val === '__CUSTOM__' ? 'block' : 'none');
    if (val === '__CUSTOM__') inp.focus();
  };

  window.v60AddMat = function() {
    const sel = document.getElementById('v60MatSel');
    const val = sel?.value || '';
    const qte = Math.max(1, parseInt(document.getElementById('v60MatQte')?.value || '1', 10) || 1);
    if (!val) { toast('Sélectionnez un matériel ou la saisie manuelle', true); return; }
    if (val === '__CUSTOM__') {
      const txt = (document.getElementById('v60MatCustom')?.value || '').trim().toUpperCase();
      if (!txt) { toast('Veuillez saisir la désignation du matériel', true); return; }
      _v60Mats.push({ label: txt, code: '', immat: '', qte });
      document.getElementById('v60MatCustom').value = '';
    } else {
      const f = _v60Flotte.find(x => String(x.id) === String(val));
      if (!f) return;
      const lbl = `${f.marque || ''}${f.capacite ? ' (' + f.capacite + ')' : ''}`.trim().toUpperCase();
      _v60Mats.push({ label: lbl, code: f.code || '', immat: f.immatriculation || '', qte });
    }
    if (sel) sel.value = '';
    const inp = document.getElementById('v60MatCustom'); if (inp) inp.style.display = 'none';
    const qEl = document.getElementById('v60MatQte'); if (qEl) qEl.value = '1';
    _v60RenderMatsList();
  };

  window.v60RemoveMat = function(idx) {
    _v60Mats.splice(idx, 1);
    _v60RenderMatsList();
  };

  window.v60OnDropChange = function(kind, val) {
    if (val === '__ADD_NEW__') v60QuickAdd(kind);
  };

  window.v60QuickAdd = async function(kind) {
    const titles = {
      cli: '👤 Nom du nouveau client :',
      site: '📍 Nom du nouveau site :',
      st: '🤝 Nom du nouveau sous-traitant :'
    };
    const nm = prompt(titles[kind] || 'أدخل الاسم الNouveau:');
    const selId = kind === 'cli' ? 'v60cCli' : (kind === 'site' ? 'v60cSite' : 'v60cST');
    const sel = document.getElementById(selId);
    if (!nm || !nm.trim()) { if (sel && sel.value === '__ADD_NEW__') sel.value = ''; return; }
    try {
      if (kind === 'cli') {
        const r = await api('/api/clients/quick-add', 'POST', { nom: nm.trim() });
        _v60Clients = r.clients || _v60Clients;
        const allC = [..._v60Clients.map(x => x.nom), ..._v60List.map(x => x.client)];
        if (sel) sel.innerHTML = _v60BuildOptions(allC, r.nom, '➕ Nouveau client...');
        if (typeof fillDL === 'function') fillDL('dlClients', _v60Clients.map(x => x.nom));
        toast(`✅ تم حفظ الزبون «${r.nom}» في القائمة!`);
      } else if (kind === 'site') {
        const r = await api('/api/sites/add', 'POST', { site: nm.trim() });
        if (r.sites) {
          BOOT.params.SITE = r.sites;
          if (typeof fillDL === 'function') fillDL('dlSites', BOOT.params.SITE);
        }
        const allS = [...(BOOT.params.SITE || []), ..._v60List.map(x => x.site)];
        if (sel) sel.innerHTML = _v60BuildOptions(allS, r.site, '➕ Nouveau site...');
        toast(`✅ Site « ${r.site}» في القائمة!`);
      } else if (kind === 'st') {
        const r = await api('/api/sous-traitants/quick-add', 'POST', { nom: nm.trim() });
        _v60ST = r.sous_traitants || _v60ST;
        const allST = ['EL HOUDA TRANS', ..._v60ST.map(x => x.nom), ..._v60List.map(x => x.sous_traitant)];
        if (sel) sel.innerHTML = _v60BuildOptions(allST, r.nom, '➕ Nouveau sous-traitant...');
        if (typeof fillDL === 'function') fillDL('dlSousTraitants', _v60ST.map(x => x.nom));
        toast(`✅ تم حفظ السوتريتون «${r.nom}» في القائمة!`);
      }
    } catch (e) { toast(e.message, true); }
  };

  window.v60ResetForm = function() {
    _v60EditId = null;
    _v60Mats = [];
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV('v60cId', ''); setV('v60cCli', ''); setV('v60cNum', ''); setV('v60cSite', '');
    setV('v60cST', 'EL HOUDA TRANS'); setV('v60cDeb', _v60Today()); setV('v60cDur', '365');
    setV('v60cJsup', '0'); setV('v60cSuivi', 'EN COURS'); setV('v60cObs', '');
    const t = document.getElementById('v60FormTitle');
    if (t) t.textContent = '➕ Nouveau Contrat Client';
    _v60RenderMatsList();
    _v60RenderTable();
  };

  window.v60EditContrat = function(id) {
    const c = _v60List.find(x => x.id === id);
    if (!c) return;
    _v60EditId = c.id;
    _v60Mats = _v60ParseMats(c);

    const cliNames = [..._v60Clients.map(x => x.nom), ..._v60List.map(x => x.client)];
    const siteNames = [...(BOOT.params.SITE || []), ..._v60List.map(x => x.site)];
    const stNames = ['EL HOUDA TRANS', ..._v60ST.map(x => x.nom), ..._v60List.map(x => x.sous_traitant)];

    const cSel = document.getElementById('v60cCli'); if (cSel) cSel.innerHTML = _v60BuildOptions(cliNames, c.client, '➕ Nouveau client...');
    const sSel = document.getElementById('v60cSite'); if (sSel) sSel.innerHTML = _v60BuildOptions(siteNames, c.site, '➕ Nouveau site...');
    const stSel = document.getElementById('v60cST'); if (stSel) stSel.innerHTML = _v60BuildOptions(stNames, c.sous_traitant, '➕ Nouveau sous-traitant...');

    const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v ?? ''; };
    setV('v60cId', c.id); setV('v60cNum', c.num_contrat); setV('v60cDeb', c.date_debut);
    setV('v60cDur', c.duree_jours || 365); setV('v60cJsup', c.jours_supp || 0);
    setV('v60cSuivi', c.suivi || 'EN COURS'); setV('v60cObs', c.observation || '');

    const t = document.getElementById('v60FormTitle');
    if (t) t.textContent = `✏ Modifier Contrat : ${c.code} — ${c.client} (${c.num_contrat})`;
    _v60RenderMatsList();
    _v60RenderTable();
    document.getElementById('mainView')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.v60SaveContrat = async function() {
    const cli = (document.getElementById('v60cCli')?.value || '').trim();
    const num = (document.getElementById('v60cNum')?.value || '').trim();
    if (!cli || cli === '__ADD_NEW__') { toast('⚠️ Veuillez sélectionner ou ajouter un client', true); return; }
    if (!num) { toast('⚠️ Veuillez saisir le numéro de contrat', true); return; }
    // Auto-add equipment if user picked one in dropdown but forgot to click "+ ➕ Ajouter"
    const matSelVal = document.getElementById('v60MatSel')?.value || '';
    if (matSelVal && !_v60Mats.length) v60AddMat();

    const site = (document.getElementById('v60cSite')?.value || '').trim();
    const st = (document.getElementById('v60cST')?.value || 'EL HOUDA TRANS').trim();
    try {
      await api('/api/contrats', 'POST', {
        id: _v60EditId || null,
        client: cli,
        num_contrat: num,
        materiels: _v60Mats,
        materiel: _v60Mats.map(m => (m.qte > 1 ? m.qte + '× ' : '') + m.label).join(' + '),
        date_debut: document.getElementById('v60cDeb')?.value || _v60Today(),
        duree_jours: document.getElementById('v60cDur')?.value || 365,
        jours_supp: document.getElementById('v60cJsup')?.value || 0,
        site: site === '__ADD_NEW__' ? '' : site,
        sous_traitant: st === '__ADD_NEW__' ? 'EL HOUDA TRANS' : st,
        suivi: document.getElementById('v60cSuivi')?.value || 'EN COURS',
        observation: document.getElementById('v60cObs')?.value || ''
      });
      toast(_v60EditId ? '✅ Contrat mis à jour !' : '✅ Nouveau contrat enregistré !');
      _v60EditId = null;
      _v60Mats = [];
      if (window._v58ReturnToFlotte) {
        window._v58ReturnToFlotte = false;
        if (window._v58DraftFlotte) window._v58DraftFlotte._new_contrat = num.toUpperCase();
        await navTo('flotte');
      } else {
        await viewContrats();
      }
    } catch (e) { toast(e.message, true); }
  };

  window.v60DeleteContrat = async function(id) {
    const c = _v60List.find(x => x.id === id);
    if (!c) return;
    if (!confirm(`⚠️ هل أنت متأكد Du حذف الكونترا «${c.code} — ${c.client} (${c.num_contrat})» نهائياً؟`)) return;
    try {
      await api('/api/contrats/delete', 'POST', { id });
      if (_v60EditId === id) { _v60EditId = null; _v60Mats = []; }
      toast('🗑 Contrat supprimé');
      await viewContrats();
    } catch (e) { toast(e.message, true); }
  };
})();



// === V62 ENGINE: AUTO-SYNC FLOTTE SOUS-TRAITANTS + QUICK-ADD BUTTON IN SOUS-TRAITANTS PAGE ===
(function() {
  // 1. Add "+ Nouveau Sous-Traitant" button in Sous-Traitants header
  if (typeof viewSousTraitants === 'function') {
    const _origViewST_v62 = viewSousTraitants;
    viewSousTraitants = async function() {
      await _origViewST_v62();
      const acts = document.querySelector('#mainView .view-header .actions');
      if (acts && !document.getElementById('v62AddSTBtn')) {
        const b = document.createElement('button');
        b.id = 'v62AddSTBtn';
        b.type = 'button';
        b.className = 'btn btn-primary btn-sm';
        b.style.marginRight = '6px';
        b.textContent = '➕ Ajouter un sous-traitant';
        b.onclick = async () => {
          const nm = prompt('🤝 Nom du nouveau sous-traitant :');
          if (!nm || !nm.trim()) return;
          try {
            const r = await api('/api/sous-traitants/quick-add', 'POST', { nom: nm.trim() });
            if (r.sous_traitants && typeof fillDL === 'function') {
              fillDL('dlSousTraitants', r.sous_traitants.map(x => x.nom));
            }
            toast(`✅ تم إضافة السوتريتون «${r.nom}» بنجاح!`);
            await viewSousTraitants();
          } catch (e) { toast(e.message, true); }
        };
        acts.insertBefore(b, acts.firstChild);
      }
    };
  }

  // 2. Refresh dlSousTraitants immediately after saving a Flotte Sous-Traitant
  if (typeof saveFl === 'function') {
    const _origSaveFl_v62 = saveFl;
    saveFl = async function() {
      const isST = (document.getElementById('flProp')?.value || '').toUpperCase() === 'SOUS-TRAITANT';
      const pNom = (document.getElementById('flPropNom')?.value || '').trim().toUpperCase();
      await _origSaveFl_v62();
      if (isST && pNom && pNom !== 'SOUS-TRAITANT' && pNom !== 'EL HOUDA TRANS') {
        try {
          const sts = await api('/api/sous_traitants');
          if (Array.isArray(sts) && typeof fillDL === 'function') {
            fillDL('dlSousTraitants', sts.map(x => x.nom));
          }
        } catch (e) {}
      }
    };
  }
})();



// === V63 ENGINE: SOUS-TRAITANTS RENTAL WITHOUT CONTRACT + AUTO DEDUCTIONS + PERIOD STATEMENT ===
(function() {
  let _v63STList = [], _v63Flotte = [], _v63Emps = [];
  let _v63CurSTId = null, _v63CurSTNom = '', _v63CurStmt = null;

  function _v63Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v63Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  async function _v63LoadRefs() {
    const [sts, fls, emps] = await Promise.all([
      api('/api/sous_traitants').catch(() => []),
      api('/api/flotte').catch(() => []),
      api('/api/rh').catch(() => [])
    ]);
    _v63STList = Array.isArray(sts) ? sts : [];
    _v63Flotte = Array.isArray(fls) ? fls : [];
    _v63Emps = Array.isArray(emps) ? emps : [];
  }

  // Enhance viewSousTraitants with top "📊 كشف حساب سوتريتون بالفترة" button + per-row "🏗️ 🏗️ Location Engin" & "📊 📊 Relevé Période"
  if (typeof viewSousTraitants === 'function') {
    const _origViewST_v63 = viewSousTraitants;
    viewSousTraitants = async function() {
      await _origViewST_v63();
      const acts = document.querySelector('#mainView .view-header .actions');
      if (acts && !document.getElementById('v63StmtTopBtn')) {
        const b = document.createElement('button');
        b.id = 'v63StmtTopBtn';
        b.type = 'button';
        b.className = 'btn btn-primary btn-sm';
        b.style.marginRight = '6px';
        b.textContent = '📊 📊 Relevé / Situation S-T';
        b.onclick = () => openV63StatementModal(null, '');
        acts.insertBefore(b, acts.firstChild);
      }

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v63-loc-btn')) return;
        const btn = tr.querySelector('button[onclick^="regST("]');
        if (!btn) return;
        const m = btn.getAttribute('onclick').match(/regST\((\d+),'([^']*)'/);
        if (!m) return;
        const stId = Number(m[1]), stNom = m[2];

        const locBtn = document.createElement('button');
        locBtn.type = 'button';
        locBtn.className = 'btn btn-primary btn-sm v63-loc-btn';
        locBtn.style.cssText = 'padding:3px 7px;font-size:11px;margin-right:4px';
        locBtn.title = 'احتساب 🏗️ Location Engin (بدون كونترا / بكونترا)';
        locBtn.textContent = '🏗️ 🏗️ Location Engin';
        locBtn.onclick = () => openV63LocationModal(stId, stNom);

        const stBtn = document.createElement('button');
        stBtn.type = 'button';
        stBtn.className = 'btn btn-sm v63-stmt-btn';
        stBtn.style.cssText = 'padding:3px 7px;font-size:11px;margin-left:4px;background:#eef2ff;color:#1e3a8a;border:1px solid #93c5fd';
        stBtn.title = 'استخراج كشف حساب ومستحقات السوتريتون حسب الفترة';
        stBtn.textContent = '📊 📊 Relevé Période';
        stBtn.onclick = () => openV63StatementModal(stId, stNom);

        btn.parentNode.insertBefore(locBtn, btn);
        btn.parentNode.appendChild(stBtn);
      });
    };
  }

  // ============================================================================
  // 1. MODAL: LOCATION SOUS-TRAITANT (MÉTHODE 1: SANS CONTRAT | MÉTHODE 2: CONTRAT)
  // ============================================================================
  window.openV63LocationModal = async function(stId, stNom) {
    await _v63LoadRefs();
    _v63CurSTId = stId;
    _v63CurSTNom = stNom;

    // Filter non-EL HOUDA TRANS equipment (prioritize this Sous-Traitant's machines first)
    const externalFlotte = _v63Flotte.filter(f => {
      const p = String(f.propriete || '').toUpperCase();
      const pn = String(f.proprietaire_nom || '').toUpperCase();
      return p === 'SOUS-TRAITANT' || (!pn.includes('EL HOUDA') && !p.includes('PROPRE') && !p.includes('INFRA'));
    });
    const ownSTFlotte = externalFlotte.filter(f => String(f.proprietaire_nom || '').toUpperCase().includes(String(stNom || '').toUpperCase()));
    const otherSTFlotte = externalFlotte.filter(f => !ownSTFlotte.includes(f));

    document.getElementById('v63LocModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v63LocModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10450;display:flex;align-items:center;justify-content:center;padding:10px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:780px;max-width:97vw;max-height:93vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">🏗️ Location Engin Sous-Traitant — <span style="color:#1d4ed8">${_v63Esc(stNom)}</span></h3>
            <div style="font-size:11.5px;color:#64748b">Ajouté aux prestations du sous-traitant avec déduction automatique chauffeur / maintenance / transport si à notre charge</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v63LocModal').remove()">✕</button>
        </div>

        <div class="v47-tabs" id="v63LocTabs">
          <button type="button" class="v47-tab active" data-m="m1" onclick="v63SwitchLocTab('m1')">1️⃣ Méthode 1 : Location Sans Contrat</button>
          <button type="button" class="v47-tab" data-m="m2" onclick="v63SwitchLocTab('m2')">2️⃣ Méthode 2 : Location Avec Contrat</button>
        </div>

        <!-- TAB 1: SANS CONTRAT -->
        <div id="v63PaneM1">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12px">
            <div style="grid-column:span 2;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:9px">
              <label style="font-weight:800;color:#0f172a">🚜 Engin du sous-traitant (hors EL HOUDA TRANS)</label>
              <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">
                <select id="v63EngSel" onchange="v63OnEngSel(this.value)" style="flex:2;min-width:250px;padding:6px">
                  <option value="">-- Sélectionner un engin --</option>
                  ${ownSTFlotte.length ? `<optgroup label="عتاد ${_v63Esc(stNom)} (${ownSTFlotte.length})">` + ownSTFlotte.map(f => `<option value="${_v63Esc(f.immatriculation)}||${_v63Esc(f.marque + ' ' + (f.capacite||''))}">${_v63Esc(f.code)} — ${_v63Esc(f.marque)} ${_v63Esc(f.capacite)} [${_v63Esc(f.immatriculation)}]</option>`).join('') + `</optgroup>` : ''}
                  ${otherSTFlotte.length ? `<optgroup label="Autres sous-traitants (${otherSTFlotte.length})">` + otherSTFlotte.map(f => `<option value="${_v63Esc(f.immatriculation)}||${_v63Esc(f.marque + ' ' + (f.capacite||''))}">${_v63Esc(f.proprietaire_nom)} | ${_v63Esc(f.marque)} ${_v63Esc(f.capacite)} [${_v63Esc(f.immatriculation)}]</option>`).join('') + `</optgroup>` : ''}
                  <option value="__MANUAL__">➕ ➕ Saisie manuelle...</option>
                </select>
                <input type="text" id="v63EngManual" placeholder="Immatriculation / Engin" style="display:none;flex:1;min-width:160px;padding:6px">
              </div>
            </div>

            <div><label>📅 Date début (Du)</label><input type="text" id="v63DtDeb" value="${_v63Today()}" style="width:100%;padding:6px"></div>
            <div><label>📅 Date fin (Au)</label><input type="text" id="v63DtFin" value="${_v63Today()}" style="width:100%;padding:6px"></div>

            <div>
              <label>⏱️ Mode de facturation</label>
              <select id="v63ModeTarif" onchange="v63OnTarifMode()" style="width:100%;padding:6px">
                <option value="JOUR">Par Jour</option>
                <option value="HEURE">Par Heure</option>
                <option value="MOIS">Par Mois</option>
              </select>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
              <div><label id="v63QteLbl">Durée (Jours)</label><input type="number" step="any" id="v63Qte" value="1" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
              <div id="v63JsMoisWrap" style="display:none"><label>Jours supp. (÷30)</label><input type="number" step="any" id="v63JsMois" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
              <div><label id="v63PuLbl">Tarif / Jour (DA)</label><input type="number" step="any" id="v63Pu" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
            </div>

            <!-- OVERTIME SECTION -->
            <div style="grid-column:span 2;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:9px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <label style="font-weight:800;margin:0">⏰ Heures Supplémentaires (H.S)</label>
                <select id="v63HsActif" onchange="v63ToggleHS()" style="width:220px;padding:5px">
                  <option value="0">NON — Sans heures supplémentaires</option>
                  <option value="1">OUI — Avec heures supplémentaires</option>
                </select>
              </div>
              <div id="v63HsBox" style="display:none;grid-template-columns:1.4fr 1fr 1fr;gap:8px;margin-top:8px">
                <div>
                  <label>Mode calcul H.S</label>
                  <select id="v63HsMode" onchange="v63RecalcLoc()" style="width:100%;padding:6px">
                    <option value="FIXE">Tarif horaire fixe (DA/h)</option>
                    <option value="PCT_H">% du tarif horaire normal</option>
                    <option value="PCT_J">% du tarif journalier (÷ 8h)</option>
                  </select>
                </div>
                <div><label>Nombre d'heures supp.</label><input type="number" step="any" id="v63HsQty" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
                <div><label id="v63HsValLbl">Tarif heure supp. (DA)</label><input type="number" step="any" id="v63HsVal" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
              </div>
            </div>

            <!-- MAINTENANCE & TRANSPORT -->
            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:9px">
              <label style="font-weight:800">🔧 Maintenance</label>
              <select id="v63MaintCharge" onchange="v63ToggleMT()" style="width:100%;padding:6px;margin-top:4px">
                <option value="PROPRIETAIRE">À charge du propriétaire (S-T)</option>
                <option value="NOUS_SANS_DED">À notre charge (sans déduction)</option>
                <option value="NOUS_DEDUIT">À notre charge &amp; déduit du compte S-T</option>
              </select>
              <div id="v63MaintMntWrap" style="display:none;margin-top:6px">
                <label>Maintenance déduite (DA)</label>
                <input type="number" step="any" id="v63MaintMnt" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px">
              </div>
            </div>

            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:9px">
              <label style="font-weight:800">🚛 Transport</label>
              <select id="v63TransCharge" onchange="v63ToggleMT()" style="width:100%;padding:6px;margin-top:4px">
                <option value="PROPRIETAIRE">À charge du propriétaire (S-T)</option>
                <option value="NOUS_SANS_DED">À notre charge (sans déduction)</option>
                <option value="NOUS_DEDUIT">علينا ويُخصم Du حساب السوتريتون</option>
              </select>
              <div id="v63TransMntWrap" style="display:none;margin-top:6px">
                <label>Transport déduit (DA)</label>
                <input type="number" step="any" id="v63TransMnt" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px">
              </div>
            </div>

            <!-- DRIVER & SALARY DEDUCTION -->
            <div style="grid-column:span 2;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:9px">
              <label style="font-weight:800;color:#92400e">👷 Chauffeur &amp; Rémunération (déduit automatiquement si payé par nous)</label>
              <select id="v63ChMode" onchange="v63ToggleCh()" style="width:100%;padding:6px;margin-top:4px">
                <option value="SON_CHAUFFEUR_LUI_PAIE">1. Chauffeur du S-T — payé par lui (aucune déduction)</option>
                <option value="NOTRE_CHAUFFEUR">2. Notre chauffeur — à notre charge &amp; déduit du compte S-T</option>
                <option value="SON_CHAUFFEUR_NOUS_PAYONS">3. Chauffeur du S-T — payé par nous &amp; déduit du compte S-T</option>
              </select>
              <div id="v63ChBox" style="display:none;grid-template-columns:1.3fr 1fr 1fr;gap:8px;margin-top:8px">
                <div style="grid-column:span 2">
                  <label>👷 القائمة المنسدلة لسائقينا (Chauffeurs — علامة 🔴 لغير المتوفر)</label>
                  <div style="display:flex;gap:6px;align-items:center;margin-top:3px">
                    <select id="v63ChSel" onchange="v70OnChSelect(this.value)" style="flex:1;padding:6px">
                      <option value="">-- اختر سائقاً من قائمتنا --</option>
                    </select>
                    <input type="text" id="v63ChNom" placeholder="اسم السائق أو كتابة يدوية" style="display:none;flex:1;padding:6px">
                  </div>
                  <div id="v70ChStatusHint" style="font-size:11px;margin-top:4px;color:#475569"></div>
                </div>
                <div>
                  <label>Mode calcul salaire chauffeur</label>
                  <select id="v63ChCalcMode" onchange="v63ToggleChCalc()" style="width:100%;padding:6px">
                    <option value="FORFAIT">Forfait global (DA)</option>
                    <option value="JOUR">Jours × Tarif journalier</option>
                  </select>
                </div>
                <div id="v63ChForfWrap">
                  <label>Montant chauffeur déduit (DA)</label>
                  <input type="number" step="any" id="v63ChForf" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px">
                </div>
                <div id="v63ChJourWrap" style="display:none;grid-column:span 3;grid-template-columns:1fr 1fr;gap:8px">
                  <div><label>Jours chauffeur</label><input type="number" step="any" id="v63ChJours" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
                  <div><label>Tarif journalier chauffeur (DA)</label><input type="number" step="any" id="v63ChTj" value="0" oninput="v63RecalcLoc()" style="width:100%;padding:6px"></div>
                </div>
              </div>
            </div>

            <div style="grid-column:span 2"><label>📝 Observations</label><input type="text" id="v63Obs" placeholder="Site, bon, observation..." style="width:100%;padding:6px"></div>
          </div>

          <!-- LIVE FINANCIAL SUMMARY BAR -->
          <div style="margin-top:12px;padding:12px;border-radius:10px;background:#f1f5f9;border:1.5px solid #94a3b8;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;text-align:center">
            <div>
              <div style="font-size:11px;color:#475569;font-weight:700">Total Location (+ H.S)</div>
              <div style="font-size:17px;font-weight:900;color:#1d4ed8" id="v63SumBrut">0,00 DA</div>
            </div>
            <div>
              <div style="font-size:11px;color:#475569;font-weight:700">Déductions auto (Chauffeur / Maint. / Transp.)</div>
              <div style="font-size:17px;font-weight:900;color:#b91c1c" id="v63SumDed">- 0,00 DA</div>
            </div>
            <div>
              <div style="font-size:11px;color:#475569;font-weight:700">Net à payer Sous-Traitant</div>
              <div style="font-size:18px;font-weight:900;color:#15803d" id="v63SumNet">0,00 DA</div>
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
            <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v63LocModal').remove()">إلغاء</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="v63SaveSansContrat()">💾 Enregistrer &amp; Mettre à jour le compte</button>
          </div>
        </div>

        <!-- TAB 2: AVEC CONTRAT (PLACEHOLDER FOR METHOD 2) -->
        <div id="v63PaneM2" style="display:none;padding:18px;background:#f8fafc;border:1px dashed #94a3b8;border-radius:10px;text-align:center">
          <div style="font-size:15px;font-weight:800;color:#1e3a8a;margin-bottom:6px">📑 Méthode 2 : Location Avec Contrat</div>
          <div style="font-size:12.5px;color:#475569">Section prête pour les règles de la <b>Méthode 2 (Location Avec Contrat)</b>.</div>
        </div>
      </div>`;
    document.body.appendChild(m);
    if (ownSTFlotte.length === 1) {
      const sel = document.getElementById('v63EngSel');
      if (sel) sel.selectedIndex = 1;
    }
    v63RecalcLoc();
  };

  window.v63SwitchLocTab = function(tab) {
    document.querySelectorAll('#v63LocTabs .v47-tab').forEach(b => b.classList.toggle('active', b.dataset.m === tab));
    document.getElementById('v63PaneM1').style.display = (tab === 'm1' ? 'block' : 'none');
    document.getElementById('v63PaneM2').style.display = (tab === 'm2' ? 'block' : 'none');
  };

  window.v63OnEngSel = function(v) {
    const inp = document.getElementById('v63EngManual');
    if (inp) inp.style.display = (v === '__MANUAL__' ? 'block' : 'none');
  };

  window.v63OnTarifMode = function() {
    const m = document.getElementById('v63ModeTarif')?.value || 'JOUR';
    document.getElementById('v63QteLbl').textContent = m === 'HEURE' ? 'Durée (Heures)' : (m === 'MOIS' ? 'Durée (Mois)' : 'Durée (Jours)');
    document.getElementById('v63PuLbl').textContent = m === 'HEURE' ? 'Tarif / Heure (DA)' : (m === 'MOIS' ? 'Tarif / Mois (DA)' : 'Tarif / Jour (DA)');
    document.getElementById('v63JsMoisWrap').style.display = (m === 'MOIS' ? 'block' : 'none');
    v63RecalcLoc();
  };

  window.v63ToggleHS = function() {
    const on = document.getElementById('v63HsActif')?.value === '1';
    document.getElementById('v63HsBox').style.display = on ? 'grid' : 'none';
    v63RecalcLoc();
  };

  window.v63ToggleMT = function() {
    const mc = document.getElementById('v63MaintCharge')?.value || '';
    const tc = document.getElementById('v63TransCharge')?.value || '';
    document.getElementById('v63MaintMntWrap').style.display = (mc === 'NOUS_DEDUIT' ? 'block' : 'none');
    document.getElementById('v63TransMntWrap').style.display = (tc === 'NOUS_DEDUIT' ? 'block' : 'none');
    v63RecalcLoc();
  };

  window.v63ToggleCh = function() {
    const cm = document.getElementById('v63ChMode')?.value || '';
    document.getElementById('v63ChBox').style.display = (cm === 'SON_CHAUFFEUR_LUI_PAIE' ? 'none' : 'grid');
    v63RecalcLoc();
  };

  window.v63ToggleChCalc = function() {
    const m = document.getElementById('v63ChCalcMode')?.value || 'FORFAIT';
    document.getElementById('v63ChForfWrap').style.display = (m === 'FORFAIT' ? 'block' : 'none');
    document.getElementById('v63ChJourWrap').style.display = (m === 'JOUR' ? 'grid' : 'none');
    v63RecalcLoc();
  };

  window.v63RecalcLoc = function() {
    const mode = document.getElementById('v63ModeTarif')?.value || 'JOUR';
    const qte = Number(document.getElementById('v63Qte')?.value || 0);
    const jsMois = Number(document.getElementById('v63JsMois')?.value || 0);
    const pu = Number(document.getElementById('v63Pu')?.value || 0);
    const baseMnt = mode === 'MOIS' ? ((qte * pu) + ((pu / 30) * jsMois)) : (qte * pu);

    let hsMnt = 0;
    if (document.getElementById('v63HsActif')?.value === '1') {
      const hm = document.getElementById('v63HsMode')?.value || 'FIXE';
      const hq = Number(document.getElementById('v63HsQty')?.value || 0);
      const hv = Number(document.getElementById('v63HsVal')?.value || 0);
      const lbl = document.getElementById('v63HsValLbl');
      if (lbl) lbl.textContent = hm === 'FIXE' ? 'Tarif heure supp. (DA)' : 'Pourcentage (%)';
      if (hm === 'FIXE') hsMnt = hq * hv;
      else if (hm === 'PCT_H') hsMnt = hq * pu * (hv / 100);
      else if (hm === 'PCT_J') hsMnt = hq * (pu / 8) * (hv / 100);
    }

    const brut = baseMnt + hsMnt;
    const dedMaint = document.getElementById('v63MaintCharge')?.value === 'NOUS_DEDUIT' ? Number(document.getElementById('v63MaintMnt')?.value || 0) : 0;
    const dedTrans = document.getElementById('v63TransCharge')?.value === 'NOUS_DEDUIT' ? Number(document.getElementById('v63TransMnt')?.value || 0) : 0;
    const cm = document.getElementById('v63ChMode')?.value || 'SON_CHAUFFEUR_LUI_PAIE';
    let dedCh = 0;
    if (cm !== 'SON_CHAUFFEUR_LUI_PAIE') {
      const ccm = document.getElementById('v63ChCalcMode')?.value || 'FORFAIT';
      dedCh = ccm === 'JOUR'
        ? (Number(document.getElementById('v63ChJours')?.value || 0) * Number(document.getElementById('v63ChTj')?.value || 0))
        : Number(document.getElementById('v63ChForf')?.value || 0);
    }
    const totDed = dedMaint + dedTrans + dedCh;
    const net = brut - totDed;

    document.getElementById('v63SumBrut').textContent = fmt(brut) + ' DA';
    document.getElementById('v63SumDed').textContent = '- ' + fmt(totDed) + ' DA';
    document.getElementById('v63SumNet').textContent = fmt(net) + ' DA';
  };

  window.v63SaveSansContrat = async function() {
    const selVal = document.getElementById('v63EngSel')?.value || '';
    let imm = '', engLbl = '';
    if (selVal === '__MANUAL__') {
      imm = (document.getElementById('v63EngManual')?.value || '').trim();
      engLbl = imm;
    } else if (selVal) {
      const parts = selVal.split('||');
      imm = parts[0] || '';
      engLbl = parts[1] || '';
    }
    try {
      const res = await api('/api/sous-traitants/location-sans-contrat', 'POST', {
        sous_traitant_id: _v63CurSTId,
        sous_traitant: _v63CurSTNom,
        immatriculation: imm,
        engin_label: engLbl,
        date_debut: document.getElementById('v63DtDeb')?.value || '',
        date_fin: document.getElementById('v63DtFin')?.value || '',
        mode_tarif: document.getElementById('v63ModeTarif')?.value || 'JOUR',
        quantite: Number(document.getElementById('v63Qte')?.value || 0),
        jours_supp_mois: Number(document.getElementById('v63JsMois')?.value || 0),
        tarif_unitaire: Number(document.getElementById('v63Pu')?.value || 0),
        hs_actif: document.getElementById('v63HsActif')?.value || '0',
        hs_mode: document.getElementById('v63HsMode')?.value || 'FIXE',
        hs_qty: Number(document.getElementById('v63HsQty')?.value || 0),
        hs_val: Number(document.getElementById('v63HsVal')?.value || 0),
        maint_charge: document.getElementById('v63MaintCharge')?.value || 'PROPRIETAIRE',
        maint_montant: Number(document.getElementById('v63MaintMnt')?.value || 0),
        trans_charge: document.getElementById('v63TransCharge')?.value || 'PROPRIETAIRE',
        trans_montant: Number(document.getElementById('v63TransMnt')?.value || 0),
        chauffeur_mode: document.getElementById('v63ChMode')?.value || 'SON_CHAUFFEUR_LUI_PAIE',
        chauffeur_nom: document.getElementById('v63ChNom')?.value || '',
        chauffeur_calc_mode: document.getElementById('v63ChCalcMode')?.value || 'FORFAIT',
        chauffeur_jours: Number(document.getElementById('v63ChJours')?.value || 0),
        chauffeur_tarif_jour: Number(document.getElementById('v63ChTj')?.value || 0),
        chauffeur_forfait: Number(document.getElementById('v63ChForf')?.value || 0),
        observation: document.getElementById('v63Obs')?.value || ''
      });
      document.getElementById('v63LocModal')?.remove();
      toast(`✅ تم تسجيل الكراء (${fmt(res.brut_prestation)} DA) والخصومات (-${fmt(res.total_deductions)} DA) وتحديث رصيد ${_v63CurSTNom}!`);
      if (typeof viewSousTraitants === 'function') await viewSousTraitants();
    } catch (e) { toast(e.message, true); }
  };

  // ============================================================================
  // 2. MODAL: EXTRACT SOUS-TRAITANT STATEMENT (ALL / FROM DATE / DATE RANGE)
  // ============================================================================
  window.openV63StatementModal = async function(stId, stNom) {
    await _v63LoadRefs();
    if (!stId && !stNom && _v63STList.length) {
      stId = _v63STList[0].id;
      stNom = _v63STList[0].nom;
    }
    document.getElementById('v63StmtModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v63StmtModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10460;display:flex;align-items:center;justify-content:center;padding:10px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:960px;max-width:98vw;max-height:93vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:16px;color:#0f172a">📊 Relevé &amp; Situation Sous-Traitant par Période</h3>
            <div style="font-size:11.5px;color:#64748b">Calcul automatique du solde antérieur, prestations, règlements/déductions &amp; impression A4</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v63StmtModal').remove()">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:1.4fr 1.2fr 1fr 1fr auto;gap:8px;align-items:end;background:#f8fafc;padding:10px;border-radius:9px;border:1px solid #cbd5e1;font-size:12px;margin-bottom:12px">
          <div>
            <label>🤝 Sous-Traitant</label>
            <select id="v63StSel" onchange="v63RefreshStmt()" style="width:100%;padding:6px">
              ${_v63STList.map(s => `<option value="${s.id}" ${(stId && Number(s.id) === Number(stId)) || (stNom && String(s.nom).toUpperCase() === String(stNom).toUpperCase()) ? 'selected' : ''}>${_v63Esc(s.nom)} (${_v63Esc(s.code)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label>📅 Période</label>
            <select id="v63StMode" onchange="v63OnStmtMode()" style="width:100%;padding:6px">
              <option value="ALL">Tout l'historique</option>
              <option value="FROM">À partir d'une date</option>
              <option value="RANGE">Période définie (Du ... Au ...)</option>
            </select>
          </div>
          <div id="v63StDuWrap" style="display:none"><label>Du (JJ/MM/AAAA)</label><input type="text" id="v63StDu" placeholder="01/11/2026" style="width:100%;padding:6px"></div>
          <div id="v63StAuWrap" style="display:none"><label>Au (JJ/MM/AAAA)</label><input type="text" id="v63StAu" value="${_v63Today()}" style="width:100%;padding:6px"></div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-primary btn-sm" onclick="v63RefreshStmt()">🔍 Afficher</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v63PrintStmtA4()">🖨️ 🖨️ Imprimer A4</button>
          </div>
        </div>

        <div id="v63StmtBody"></div>
      </div>`;
    document.body.appendChild(m);
    await v63RefreshStmt();
  };

  window.v63OnStmtMode = function() {
    const md = document.getElementById('v63StMode')?.value || 'ALL';
    document.getElementById('v63StDuWrap').style.display = (md === 'FROM' || md === 'RANGE') ? 'block' : 'none';
    document.getElementById('v63StAuWrap').style.display = (md === 'RANGE') ? 'block' : 'none';
  };

  window.v63RefreshStmt = async function() {
    const sid = document.getElementById('v63StSel')?.value || '';
    const mode = document.getElementById('v63StMode')?.value || 'ALL';
    const du = (document.getElementById('v63StDu')?.value || '').trim();
    const au = (document.getElementById('v63StAu')?.value || '').trim();
    const res = await api(`/api/sous-traitants/statement?id=${encodeURIComponent(sid)}&mode=${encodeURIComponent(mode)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);
    _v63CurStmt = res;
    const ops = res.operations || [];

    const lr = res.last_reglement;
    const lm = res.last_maintenance;
    const lrTxt = lr
      ? `<b>${fmt(lr.montant)} DA</b> <span style="color:#475569">(${_v63Esc(lr.date)}${lr.mode ? ' • ' + _v63Esc(lr.mode) : ''}${lr.ref ? ' • Réf: ' + _v63Esc(lr.ref) : ''})</span>`
      : `<span style="color:#64748b">Aucun règlement</span>`;
    const lmTxt = lm
      ? `<b>${fmt(lm.montant)} DA</b> <span style="color:#475569">(${_v63Esc(lm.date)}${lm.immatriculation && lm.immatriculation !== '-' ? ' • ' + _v63Esc(lm.immatriculation) : ''})</span>`
      : `<span style="color:#64748b">Aucune maintenance</span>`;

    const sumDuree = ops.reduce((s, o) => s + Number(o.nbr_jours || 0), 0);
    const sumPU = ops.reduce((s, o) => s + Number(o.pu || 0), 0);
    const sumPrest = ops.reduce((s, o) => s + Number(o.montant_ht || 0), 0);
    const sumReg = ops.reduce((s, o) => s + Number(o.reglement || 0), 0);
    const soldeAnt = Number(res.solde_anterieur || 0);
    const netFinal = (mode !== 'ALL' ? soldeAnt : 0) + sumPrest - sumReg;

    document.getElementById('v63StmtBody').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;background:#eff6ff;border:1.5px solid #93c5fd;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12px">
        <div style="background:#fff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px">
          <div style="font-size:11px;font-weight:700;color:#1e40af">💼 Prestations / المستحقات</div>
          <div style="font-size:15px;font-weight:900;color:#0f172a;margin-top:2px">${fmt(res.global_prestations)} DA <span style="font-size:11px;font-weight:600;color:#475569">(Période: ${fmt(sumPrest)} DA)</span></div>
        </div>
        <div style="background:#fff;border:1px solid #bbf7d0;border-radius:8px;padding:8px 10px">
          <div style="font-size:11px;font-weight:700;color:#15803d">💳 Dernier Règlement / آخر دفعة</div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:3px">${lrTxt}</div>
        </div>
        <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:8px 10px">
          <div style="font-size:11px;font-weight:700;color:#92400e">🔧 Dernière Maintenance / آخر صيانة</div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:3px">${lmTxt}</div>
        </div>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:10px">
        <div class="kpi"><div class="k-lbl">Solde Antérieur</div><div class="k-val" style="font-size:15px">${fmt(soldeAnt)} DA</div></div>
        <div class="kpi"><div class="k-lbl">Prestations (+)</div><div class="k-val" style="font-size:15px;color:#1d4ed8">${fmt(sumPrest)} DA</div></div>
        <div class="kpi green"><div class="k-lbl">Réglé / Déduit (−)</div><div class="k-val" style="font-size:15px">${fmt(sumReg)} DA</div></div>
        <div class="kpi gold"><div class="k-lbl">Solde Période</div><div class="k-val" style="font-size:15px">${fmt(sumPrest - sumReg)} DA</div></div>
        <div class="kpi red"><div class="k-lbl">Solde Final</div><div class="k-val" style="font-size:16px">${fmt(netFinal)} DA</div></div>
      </div>

      <div class="tbl-wrap" style="max-height:52vh"><table class="dt">
        <thead><tr><th>Mois</th><th>Durée</th><th>P.U</th><th class="num">Prestations (+)</th><th>Du</th><th>Au</th><th>Engin</th><th class="num">Réglé / Déduit (−)</th><th class="num">Solde Cumulé</th><th>Observation</th><th>Suppr.</th></tr></thead>
        <tbody>
          ${(mode !== 'ALL' && Math.abs(soldeAnt) > 0.01) ? `<tr style="background:#fef9c3"><td colspan="8"><b>Solde antérieur au ${_v63Esc(du)}</b></td><td class="num"><b>${fmt(soldeAnt)}</b></td><td colspan="2">Report antérieur</td></tr>` : ''}
          ${ops.length ? ops.map(o => `<tr>
            <td>${_v63Esc(o.mois)}</td>
            <td class="ctr">${o.nbr_jours || '-'}</td>
            <td class="num">${o.pu ? fmt(o.pu) : '-'}</td>
            <td class="num" style="color:#1d4ed8"><b>${o.montant_ht ? fmt(o.montant_ht) : '-'}</b></td>
            <td>${_v63Esc(o.du)}</td>
            <td>${_v63Esc(o.au)}</td>
            <td>${_v63Esc(o.immatriculation)}</td>
            <td class="num" style="color:#b91c1c"><b>${o.reglement ? fmt(o.reglement) : '-'}</b></td>
            <td class="num"><b>${fmt(o.solde_cumule)}</b></td>
            <td style="max-width:240px;white-space:normal;font-size:11px">${_v63Esc(o.observation)}</td>
            <td><button type="button" class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v63DeleteOp(${o.id})">🗑</button></td>
          </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:#64748b;padding:16px">Aucune opération sur cette période</td></tr>`}
        </tbody>
        <tfoot>
          <tr style="background:#e2e8f0;font-weight:900;color:#0f172a;border-top:2px solid #334155">
            <td>TOTAL</td>
            <td class="ctr">${sumDuree ? sumDuree : '-'}</td>
            <td class="num">${sumPU ? fmt(sumPU) : '-'}</td>
            <td class="num" style="color:#1d4ed8">${fmt(sumPrest)}</td>
            <td>—</td>
            <td>—</td>
            <td>${ops.length} op.</td>
            <td class="num" style="color:#b91c1c">${fmt(sumReg)}</td>
            <td class="num" style="color:#15803d">${fmt(netFinal)}</td>
            <td>Net: ${fmt(sumPrest - sumReg)} DA</td>
            <td>—</td>
          </tr>
        </tfoot>
      </table></div>`;
  };

  window.v63DeleteOp = async function(opId) {
    if (!confirm('⚠️ Supprimer cette opération et recalculer le solde ?')) return;
    await api('/api/sous-traitants/ops/delete', 'POST', { id: opId });
    toast('🗑 Opération supprimée et solde recalculé');
    await v63RefreshStmt();
    if (typeof viewSousTraitants === 'function') await viewSousTraitants();
  };

  window.v63PrintStmtA4 = function() {
    if (!_v63CurStmt || !_v63CurStmt.sous_traitant) return;
    const nm = _v63CurStmt.sous_traitant.nom;
    const mode = document.getElementById('v63StMode')?.value || 'ALL';
    const du = (document.getElementById('v63StDu')?.value || '').trim();
    const au = (document.getElementById('v63StAu')?.value || '').trim();
    const docKey = mode === 'ALL' ? nm : `${nm}||${mode}||${du}||${au}`;
    printDoc('ETAT_ST', docKey);
  };
})();



// === V65 ENGINE: UNIFIED PAYMENTS (ST & FOURN: SINGLE/INSTALLMENTS, CHEQUE/CASH, WITH/WITHOUT TVA) + CONTRACT BILLING RULES ===
(function() {
  let _v65Tranches = [];
  let _v65PayCtx = { partyType: 'ST', partyId: null, partyNom: '' };

  function _v65Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v65Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  // 1. Unified Payment Modal for both Sous-Traitants ('ST') and Fournisseurs ('FOURN')
  window.openV65PaymentModal = function(partyType, partyId, partyNom) {
    _v65PayCtx = { partyType: partyType || 'ST', partyId: partyId || null, partyNom: partyNom || '' };
    _v65Tranches = [{ date: _v65Today(), montant: 0, mode: 'CHÈQUE', ref: '', note: '' }];

    document.getElementById('v65PayModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v65PayModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10500;display:flex;align-items:center;justify-content:center;padding:10px;';
    const titleLbl = partyType === 'FOURN'
      ? `💳 Règlement Fournisseur — ${_v65Esc(partyNom)}`
      : `💰 Règlement Sous-Traitant — ${_v65Esc(partyNom)}`;

    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:760px;max-width:98vw;max-height:93vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">${titleLbl}</h3>
            <div style="font-size:11.5px;color:#64748b">Paiement unique ou échelonné • Chèque / Espèces / Virement • Avec ou sans TVA</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v65PayModal').remove()">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;background:#f8fafc;padding:10px;border-radius:9px;border:1px solid #cbd5e1;font-size:12px;margin-bottom:12px">
          <div>
            <label style="font-weight:800">📌 Type de règlement</label>
            <select id="v65PayType" onchange="v65OnPayTypeChange()" style="width:100%;padding:6px;margin-top:3px">
              <option value="UNIQUE">Paiement unique</option>
              <option value="TRANCHES">Plusieurs versements (Tranches)</option>
            </select>
          </div>
          <div>
            <label style="font-weight:800">🧾 Appliquer TVA ?</label>
            <select id="v65TvaOn" onchange="v65RecalcPay()" style="width:100%;padding:6px;margin-top:3px">
              <option value="0">Sans TVA</option>
              <option value="1">Avec TVA</option>
            </select>
          </div>
          <div id="v65TvaRateWrap" style="display:none">
            <label style="font-weight:800">📊 Taux TVA (%)</label>
            <input type="number" step="any" id="v65TvaRate" value="0" disabled oninput="v65RecalcPay()" style="width:100%;padding:6px;margin-top:3px;background:#e2e8f0;color:#64748b">
          </div>
          ${partyType === 'FOURN' ? `
          <div style="grid-column:span 3">
            <label style="font-weight:800">📋 N° BR couverts</label>
            <input type="text" id="v65Brs" value="AVANCE / RÈGLEMENT COMPTE" style="width:100%;padding:6px;margin-top:3px">
          </div>` : ''}
        </div>

        <div id="v65TranchesBox" style="display:grid;gap:8px;margin-bottom:10px"></div>

        <div id="v65AddTrancheBar" style="display:none;margin-bottom:12px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v65AddTranche()">➕ ➕ Ajouter un versement</button>
        </div>

        <div style="margin-bottom:12px;font-size:12px">
          <label style="font-weight:700">📝 Observation générale</label>
          <input type="text" id="v65PayObs" placeholder="Référence dossier ou motif..." style="width:100%;padding:6px;margin-top:3px">
        </div>

        <div style="padding:12px;border-radius:10px;background:#f0fdf4;border:1.5px solid #86efac;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;text-align:center">
          <div>
            <div style="font-size:11px;color:#166534;font-weight:700">Montant de base / HT</div>
            <div style="font-size:16px;font-weight:900;color:#0f172a" id="v65SumHT">0,00 DA</div>
          </div>
          <div>
            <div style="font-size:11px;color:#166534;font-weight:700">Montant TVA</div>
            <div style="font-size:16px;font-weight:900;color:#1d4ed8" id="v65SumTVA">0,00 DA</div>
          </div>
          <div>
            <div style="font-size:11px;color:#166534;font-weight:700">Total réglé (TTC)</div>
            <div style="font-size:18px;font-weight:900;color:#15803d" id="v65SumTTC">0,00 DA</div>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v65PayModal').remove()">إلغاء</button>
          <button type="button" class="btn btn-success btn-sm" onclick="v65SubmitPayment()">💾 Valider le règlement</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    v65RenderTranches();
  };

  function v65RenderTranches() {
    const box = document.getElementById('v65TranchesBox');
    if (!box) return;
    box.innerHTML = _v65Tranches.map((tr, i) => `
      <div style="display:grid;grid-template-columns:110px 1fr 130px 140px 1fr ${_v65Tranches.length > 1 ? '32px' : ''};gap:6px;align-items:center;background:#f8fafc;padding:8px;border-radius:8px;border:1px solid #e2e8f0;font-size:12px">
        <div>
          <label style="font-size:10.5px">Date</label>
          <input type="text" value="${_v65Esc(tr.date)}" onchange="_v65Tranches[${i}].date=this.value" style="width:100%;padding:5px">
        </div>
        <div>
          <label style="font-size:10.5px">Montant (DA) *</label>
          <input type="number" step="any" value="${tr.montant}" oninput="_v65Tranches[${i}].montant=Number(this.value||0);v65RecalcPay()" style="width:100%;padding:5px;font-weight:700">
        </div>
        <div>
          <label style="font-size:10.5px">Mode paiement</label>
          <select onchange="_v65Tranches[${i}].mode=this.value" style="width:100%;padding:5px">
            <option value="CHÈQUE" ${tr.mode==='CHÈQUE'?'selected':''}>CHÈQUE</option>
            <option value="ESPÈCES" ${tr.mode==='ESPÈCES'?'selected':''}>ESPÈCES</option>
            <option value="VIREMENT" ${tr.mode==='VIREMENT'?'selected':''}>VIREMENT</option>
          </select>
        </div>
        <div>
          <label style="font-size:10.5px">N° Chèque / Réf</label>
          <input type="text" value="${_v65Esc(tr.ref)}" placeholder="N° Chèque / Réf" oninput="_v65Tranches[${i}].ref=this.value" style="width:100%;padding:5px">
        </div>
        <div>
          <label style="font-size:10.5px">Libellé</label>
          <input type="text" value="${_v65Esc(tr.note)}" placeholder="Versement 1 / تسوية..." oninput="_v65Tranches[${i}].note=this.value" style="width:100%;padding:5px">
        </div>
        ${_v65Tranches.length > 1 ? `<button type="button" onclick="v65RemoveTranche(${i})" style="margin-top:14px;border:0;background:#fee2e2;color:#b91c1c;border-radius:6px;height:28px;cursor:pointer;font-weight:700">✕</button>` : ''}
      </div>`).join('');
    v65RecalcPay();
  }

  window.v65OnPayTypeChange = function() {
    const pt = document.getElementById('v65PayType')?.value || 'UNIQUE';
    const bar = document.getElementById('v65AddTrancheBar');
    if (bar) bar.style.display = (pt === 'TRANCHES' ? 'block' : 'none');
    if (pt === 'TRANCHES' && _v65Tranches.length < 2) {
      _v65Tranches.push({ date: _v65Today(), montant: 0, mode: 'CHÈQUE', ref: '', note: 'Versement 2' });
      v65RenderTranches();
    }
  };

  window.v65AddTranche = function() {
    _v65Tranches.push({ date: _v65Today(), montant: 0, mode: 'CHÈQUE', ref: '', note: `Versement ${_v65Tranches.length + 1}` });
    v65RenderTranches();
  };

  window.v65RemoveTranche = function(idx) {
    if (_v65Tranches.length <= 1) return;
    _v65Tranches.splice(idx, 1);
    v65RenderTranches();
  };

  window.v65RecalcPay = function() {
    const tvaOn = document.getElementById('v65TvaOn')?.value === '1';
    const rate = tvaOn ? Number(document.getElementById('v65TvaRate')?.value || 0) : 0;
    let ht = 0, tva = 0, ttc = 0;
    _v65Tranches.forEach(tr => {
      const m = Number(tr.montant || 0);
      const tv = tvaOn ? (m * rate / 100) : 0;
      ht += m; tva += tv; ttc += (m + tv);
    });
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setT('v65SumHT', fmt(ht) + ' DA');
    setT('v65SumTVA', fmt(tva) + ' DA');
    setT('v65SumTTC', fmt(ttc) + ' DA');
  };

  window.v65SubmitPayment = async function() {
    const tvaActif = document.getElementById('v65TvaOn')?.value || '0';
    const tvaTaux = Number(document.getElementById('v65TvaRate')?.value || 19);
    const payType = document.getElementById('v65PayType')?.value || 'UNIQUE';
    const obs = document.getElementById('v65PayObs')?.value || '';
    const brs = document.getElementById('v65Brs')?.value || 'AVANCE / RÈGLEMENT COMPTE';

    const validTr = _v65Tranches.filter(x => Number(x.montant || 0) > 0);
    if (!validTr.length) { toast('⚠️ Veuillez saisir un montant supérieur à 0', true); return; }

    try {
      const res = await api('/api/reglement-unifie', 'POST', {
        party_type: _v65PayCtx.partyType,
        party_id: _v65PayCtx.partyId,
        party_nom: _v65PayCtx.partyNom,
        pay_type: payType,
        tva_actif: tvaActif,
        tva_taux: tvaTaux,
        br_couverts: brs,
        observation: obs,
        tranches: validTr
      });
      document.getElementById('v65PayModal')?.remove();
      toast(`✅ تم تسجيل الدفع (${fmt(res.total_ttc)} DA) لـ ${_v65PayCtx.partyNom}!`);
      if (_v65PayCtx.partyType === 'ST' && typeof viewSousTraitants === 'function') await viewSousTraitants();
      if (_v65PayCtx.partyType === 'FOURN' && typeof viewEtatFournisseur === 'function') await viewEtatFournisseur(_v65PayCtx.partyNom);
    } catch (e) { toast(e.message, true); }
  };

  // Hook "+ Règlement" button in Sous-Traitants table to open V65 Unified Payment Modal
  if (typeof viewSousTraitants === 'function') {
    const _origViewST_v65 = viewSousTraitants;
    viewSousTraitants = async function() {
      await _origViewST_v65();
      document.querySelectorAll('#mainView table.dt tbody tr button[onclick^="regST("]').forEach(btn => {
        const m = btn.getAttribute('onclick').match(/regST\((\d+),'([^']*)'/);
        if (!m) return;
        const sid = Number(m[1]), snom = m[2].replace(/\\'/g, "'");
        btn.onclick = () => openV65PaymentModal('ST', sid, snom);
      });
    };
  }

  // Hook Fournisseur Payment view to also offer V65 Unified Payment Modal (Single/Installments, Cheque/Cash, With/Without TVA)
  if (typeof viewEtatFournisseur === 'function') {
    const _origViewEF_v65 = viewEtatFournisseur;
    viewEtatFournisseur = async function(initNom = null) {
      await _origViewEF_v65(initNom);
      const actDiv = document.querySelector('#mainView .card .actions');
      if (actDiv && !document.getElementById('v65FournPayBtn')) {
        const b = document.createElement('button');
        b.id = 'v65FournPayBtn';
        b.type = 'button';
        b.className = 'btn btn-primary';
        b.textContent = '💳 💳 Règlement Avancé (Tranches / TVA)';
        b.onclick = () => {
          const nm = (document.getElementById('efNom')?.value || '').trim();
          if (!nm) { toast('Veuillez sélectionner un fournisseur', true); return; }
          openV65PaymentModal('FOURN', null, nm);
        };
        actDiv.appendChild(b);
      }
    };
  }

  // 2. Contract Billing Rules ("كيفيات الفوترة وكيفيات الخصوم واحتساب المدفوعات") inside Contrats & Auto-Apply in Facturation
  if (typeof viewContrats === 'function') {
    const _origViewCtr_v65 = viewContrats;
    viewContrats = async function() {
      await _origViewCtr_v65();
      const saveBtn = document.querySelector('button[onclick="v60SaveContrat()"]');
      const card = saveBtn?.closest('.card');
      if (card && !document.getElementById('v65CtrBillingBox')) {
        const box = document.createElement('div');
        box.id = 'v65CtrBillingBox';
        box.style.cssText = 'margin-top:12px;padding:12px;background:#fefce8;border:1px solid #fde047;border-radius:10px;font-size:12px';
        box.innerHTML = `
          <div style="font-weight:800;color:#854d0e;margin-bottom:8px">⚙️ Conditions de facturation, déductions &amp; modalités de règlement du contrat (appliquées automatiquement à la facturation)</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
            <div>
              <label>Régime TVA</label>
              <select id="v65rTvaMode" style="width:100%;padding:6px">
                <option value="EXONÉRÉ">EXONÉRÉ (بدون TVA)</option>
                <option value="OUI">OUI (TVA 19%)</option>
              </select>
            </div>
            <div>
              <label>Retenue de garantie</label>
              <select id="v65rRg" style="width:100%;padding:6px">
                <option value="0%">0%</option>
                <option value="5%">5%</option>
                <option value="10%">10%</option>
              </select>
            </div>
            <div>
              <label>Heures supplémentaires (H.S)</label>
              <select id="v65rHsMode" style="width:100%;padding:6px">
                <option value="AUCUN">Aucun (AUCUN)</option>
                <option value="TARIF_HORAIRE">Tarif horaire fixe</option>
                <option value="POURCENTAGE_JOUR">% du tarif journalier</option>
                <option value="FORFAIT">Forfait (DA)</option>
              </select>
            </div>
            <div>
              <label>Tarif / Taux H.S</label>
              <input type="number" step="any" id="v65rHsRate" value="0" style="width:100%;padding:6px">
            </div>
            <div>
              <label>Déductions / Pénalités</label>
              <select id="v65rPenMode" style="width:100%;padding:6px">
                <option value="AUCUN">Aucune (AUCUN)</option>
                <option value="POURCENTAGE_HT">% du montant HT</option>
                <option value="PAR_JOUR">Par jour de retard</option>
                <option value="FORFAIT">Forfait déduction (DA)</option>
              </select>
            </div>
            <div>
              <label>Valeur / Taux déduction</label>
              <input type="number" step="any" id="v65rPenVal" value="0" style="width:100%;padding:6px">
            </div>
            <div>
              <label>Mode de règlement</label>
              <select id="v65rModeP" style="width:100%;padding:6px">
                <option value="CHÈQUE OU VIREMENT">CHÈQUE OU VIREMENT</option>
                <option value="VIREMENT BANCAIRE">VIREMENT BANCAIRE</option>
                <option value="CHÈQUE">CHÈQUE</option>
                <option value="ESPÈCES">ESPÈCES</option>
              </select>
            </div>
            <div>
              <label>Conditions / Délai paiement</label>
              <input type="text" id="v65rPayTerms" placeholder="Ex. 30 jours / échéances..." style="width:100%;padding:6px">
            </div>
          </div>`;
        saveBtn.parentElement.parentElement.insertBefore(box, saveBtn.parentElement);
      }

      // Enhance v60EditContrat to load billing_rules_json if present
      const _origEditCtr_v65 = window.v60EditContrat;
      if (_origEditCtr_v65 && !_origEditCtr_v65._v65Wrapped) {
        window.v60EditContrat = function(id) {
          _origEditCtr_v65(id);
          const list = window._v60List || [];
          const c = list.find(x => x.id === id);
          if (c && c.billing_rules_json) {
            try {
              const br = JSON.parse(c.billing_rules_json);
              const s = (k, v) => { const el = document.getElementById(k); if (el && v !== undefined) el.value = v; };
              s('v65rTvaMode', br.tva_mode); s('v65rRg', br.regime_rg);
              s('v65rHsMode', br.hs_mode); s('v65rHsRate', br.hs_rate);
              s('v65rPenMode', br.pen_mode); s('v65rPenVal', br.pen_val);
              s('v65rModeP', br.mode_paiement); s('v65rPayTerms', br.pay_terms);
            } catch (e) {}
          }
        };
        window.v60EditContrat._v65Wrapped = true;
      }

      // Enhance v60SaveContrat to attach billing_rules
      const _origSaveCtr_v65 = window.v60SaveContrat;
      if (_origSaveCtr_v65 && !_origSaveCtr_v65._v65Wrapped) {
        window.v60SaveContrat = async function() {
          const origApi = window.api;
          window.api = async function(url, method, payload) {
            if (url === '/api/contrats' && method === 'POST' && payload) {
              payload.billing_rules = {
                tva_mode: document.getElementById('v65rTvaMode')?.value || 'EXONÉRÉ',
                regime_rg: document.getElementById('v65rRg')?.value || '0%',
                hs_mode: document.getElementById('v65rHsMode')?.value || 'AUCUN',
                hs_rate: Number(document.getElementById('v65rHsRate')?.value || 0),
                pen_mode: document.getElementById('v65rPenMode')?.value || 'AUCUN',
                pen_val: Number(document.getElementById('v65rPenVal')?.value || 0),
                mode_paiement: document.getElementById('v65rModeP')?.value || 'CHÈQUE OU VIREMENT',
                pay_terms: document.getElementById('v65rPayTerms')?.value || ''
              };
            }
            return await origApi(url, method, payload);
          };
          try { await _origSaveCtr_v65(); } finally { window.api = origApi; }
        };
        window.v60SaveContrat._v65Wrapped = true;
      }
    };
  }

  // Auto-apply contract billing rules when selecting Client or Contrat in Facturation Clients
  async function _v65ApplyContractRulesIfMatched() {
    const cliVal = (document.getElementById('facCli')?.value || '').trim().toUpperCase();
    const ctrVal = (document.getElementById('facCtr')?.value || '').trim().toUpperCase();
    if (!cliVal && !ctrVal) return;
    try {
      const ctrs = await api('/api/contrats');
      const match = (ctrs || []).find(c =>
        (ctrVal && String(c.num_contrat || '').toUpperCase().includes(ctrVal)) ||
        (!ctrVal && cliVal && String(c.client || '').toUpperCase() === cliVal && c.billing_rules_json)
      );
      if (!match || !match.billing_rules_json) return;
      const br = JSON.parse(match.billing_rules_json);
      if (typeof applyFacConfigToUI === 'function') {
        applyFacConfigToUI({
          tva: br.tva_mode === 'OUI',
          regime_rg: br.regime_rg || '0%',
          rg: (br.regime_rg || '0%') !== '0%',
          hs: br.hs_mode && br.hs_mode !== 'AUCUN',
          hs_mode: br.hs_mode || 'TARIF_HORAIRE',
          hs_rate: br.hs_rate || 0,
          pen: br.pen_mode && br.pen_mode !== 'AUCUN',
          pen_mode: br.pen_mode || 'POURCENTAGE_HT',
          pen_val: br.pen_val || 0,
          mode_paiement: br.mode_paiement || 'CHÈQUE OU VIREMENT'
        });
      }
      if (br.tva_mode && document.getElementById('facTVA')) document.getElementById('facTVA').value = br.tva_mode;
      if (br.regime_rg && document.getElementById('facRG')) document.getElementById('facRG').value = br.regime_rg;
      toast(`📑 تم تطبيق كيفيات الكونترا (${match.num_contrat}) تلقائياً على الفاتورة!`);
    } catch (e) {}
  }

  document.addEventListener('change', function(ev) {
    if (ev.target && (ev.target.id === 'facCli' || ev.target.id === 'facCtr')) {
      _v65ApplyContractRulesIfMatched();
    }
  });
})();



// === V70 ENGINE: DRIVERS DROPDOWN WITH UNAVAILABLE MARKER IN SOUS-TRAITANT RENTAL ===
(function() {
  let _v70Drivers = [];

  async function _v70LoadDrivers() {
    try {
      const rows = await api('/api/rh/drivers-availability');
      _v70Drivers = Array.isArray(rows) ? rows : [];
    } catch (e) {
      _v70Drivers = [];
    }
    return _v70Drivers;
  }

  function _v70PopulateChSelect(preVal = '') {
    const sel = document.getElementById('v63ChSel');
    if (!sel) return;

    // Prefer drivers/grutiers/conducteurs first, then all RH employees
    const isDriverRole = r => /CHAUFF|GRUTI|COND| chauffeur|grutier/i.test(String(r.poste || ''));
    const driversOnly = _v70Drivers.filter(isDriverRole);
    const others = _v70Drivers.filter(r => !isDriverRole(r));
    const ordered = [...driversOnly, ...others];

    let opts = `<option value="">-- اختر سائقاً من قائمتنا (المتوفّر 🟢 / غير المتوفر 🔴) --</option>`;
    if (driversOnly.length) {
      opts += `<optgroup label="👷 سائقونا / grutiers (${driversOnly.length})">` +
        driversOnly.map(d => {
          const mark = d.available ? '🟢 متوفر' : `🔴 غير متوفر (${d.reason || 'مشغول'})`;
          const val = d.nom_complet || '';
          const selAttr = preVal && val.toUpperCase() === String(preVal).toUpperCase() ? 'selected' : '';
          return `<option value="${val.replace(/"/g, '&quot;')}" data-avail="${d.available ? '1' : '0'}" data-reason="${(d.reason || '').replace(/"/g, '&quot;')}" ${selAttr}>${mark} — ${val}${d.poste ? ' [' + d.poste + ']' : ''}</option>`;
        }).join('') + `</optgroup>`;
    }
    if (others.length) {
      opts += `<optgroup label="👥 بقية عمال RH (${others.length})">` +
        others.map(d => {
          const mark = d.available ? '🟢 متوفر' : `🔴 غير متوفر (${d.reason || 'مشغول'})`;
          const val = d.nom_complet || '';
          const selAttr = preVal && val.toUpperCase() === String(preVal).toUpperCase() ? 'selected' : '';
          return `<option value="${val.replace(/"/g, '&quot;')}" data-avail="${d.available ? '1' : '0'}" data-reason="${(d.reason || '').replace(/"/g, '&quot;')}" ${selAttr}>${mark} — ${val}${d.poste ? ' [' + d.poste + ']' : ''}</option>`;
        }).join('') + `</optgroup>`;
    }
    opts += `<option value="__MANUAL__">➕ إدخال / كتابة اسم سائق يدوياً...</option>`;
    sel.innerHTML = opts;
    v70OnChSelect(sel.value);
  }

  window.v70OnChSelect = function(val) {
    const sel = document.getElementById('v63ChSel');
    const inp = document.getElementById('v63ChNom');
    const hint = document.getElementById('v70ChStatusHint');
    if (!sel || !inp) return;

    if (val === '__MANUAL__') {
      inp.style.display = 'block';
      inp.value = '';
      inp.focus();
      if (hint) hint.innerHTML = `<span style="color:#1d4ed8;font-weight:700">✍ اكتب اسم السائق يدوياً</span>`;
      return;
    }

    inp.style.display = 'none';
    inp.value = val || '';
    const opt = sel.selectedOptions && sel.selectedOptions[0];
    if (!val || !opt) {
      if (hint) hint.textContent = '';
      return;
    }
    const avail = opt.dataset.avail === '1';
    const rsn = opt.dataset.reason || '';
    if (avail) {
      if (hint) hint.innerHTML = `<span style="color:#15803d;font-weight:700">🟢 السائق متوفر حالياً (${val})</span>`;
    } else {
      if (hint) hint.innerHTML = `<span style="color:#b91c1c;font-weight:800">🔴 تنبيه: هذا السائق غير متوفر حالياً (${rsn || 'غير متاح'}) — يمكنك اختيار غيره أو المتابعة مع التنبيه</span>`;
    }
  };

  // Wrap openV63LocationModal to load drivers availability & populate dropdown
  const _origOpenLoc_v70 = window.openV63LocationModal;
  if (_origOpenLoc_v70) {
    window.openV63LocationModal = async function(stId, stNom) {
      await _origOpenLoc_v70(stId, stNom);
      await _v70LoadDrivers();
      _v70PopulateChSelect('');
    };
  }

  // Wrap v63SaveSansContrat so it reads from v63ChSel / v63ChNom
  const _origSaveLoc_v70 = window.v63SaveSansContrat;
  if (_origSaveLoc_v70) {
    window.v63SaveSansContrat = async function() {
      const selVal = document.getElementById('v63ChSel')?.value || '';
      const manInp = document.getElementById('v63ChNom');
      if (manInp && selVal && selVal !== '__MANUAL__') {
        manInp.value = selVal;
      }
      return await _origSaveLoc_v70();
    };
  }
})();



// === V74 ENGINE: COFFRE / CAISSE PROFILES (RIB/CCP) + LOANS/RETURNS + MAGASINIER IMPREST & JUSTIFICATIONS ===
(function() {
  let _v74Personnes = [], _v74Mouvements = [], _v74Caisse = [], _v74Emps = [];
  let _v74SelPersonId = null, _v74EditPersonId = null, _v74EditCaisseId = null, _v74CaisseQ = '';
  window._v74EditCaisseId = window._v74EditCaisseId || null;

  function _v74Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v74Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  async function _v74LoadAll() {
    const [pers, mvs, cai, emps] = await Promise.all([
      api('/api/coffre/personnes').catch(() => []),
      api('/api/coffre/mouvements').catch(() => []),
      api('/api/admin/caisse').catch(() => []),
      api('/api/rh').catch(() => [])
    ]);
    _v74Personnes = Array.isArray(pers) ? pers : [];
    _v74Mouvements = Array.isArray(mvs) ? mvs : [];
    _v74Caisse = Array.isArray(cai) ? cai : [];
    _v74Emps = Array.isArray(emps) ? emps : [];
    if (!_v74SelPersonId && _v74Personnes.length) {
      _v74SelPersonId = _v74Personnes[0].id;
    }
  }

  window.viewCaisseAdmin_v49 = async function() {
    await _v74LoadAll();
    _v74RenderPage();
  };

  function _v74RenderPage() {
    const totRec = _v74Caisse.reduce((s, x) => s + Number(x.recette || 0), 0);
    const totDep = _v74Caisse.reduce((s, x) => s + Number(x.depense || 0), 0);
    const soldeCaisse = totRec - totDep;
    const totalEnCours = _v74Personnes.reduce((s, p) => s + Number(p.solde_en_cours || 0), 0);

    const selP = _v74Personnes.find(p => Number(p.id) === Number(_v74SelPersonId)) || _v74Personnes[0] || null;
    const pMvs = selP ? _v74Mouvements.filter(m => Number(m.personne_id) === Number(selP.id)) : [];

    const q = _v74CaisseQ.trim().toUpperCase();
    const cList = _v74Caisse.filter(c => !q || [c.date_op, c.designation, c.observation].some(x => String(x || '').toUpperCase().includes(q)));

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>💰 Gestion Coffre, Comptes Personnes &amp; Caisse Admin (${_v74Caisse.length} opérations)</h1>
          <div class="sub">
            Recettes : <b>${fmt(totRec)} DA</b> • Dépenses : <b>${fmt(totDep)} DA</b> • Solde Caisse : <b style="color:#1d4ed8">${fmt(soldeCaisse)} DA</b> •
            En cours dans les comptes / Magasinier : <b style="color:#b91c1c">${fmt(totalEnCours)} DA</b>
          </div>
        </div>
        <div class="actions" style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" onclick="v74OpenPersonModal(null)">➕ Ajouter Personne / Compte</button>
          <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CAISSE','2026')">🖨️ Imprimer État Caisse A4</button>
        </div>
      </div>

      <!-- COFFRE : COMPTES PERSONNES & MAGASINIER (PRIS / RENDU / JUSTIFICATIFS / RIB-CCP) -->
      <div class="card" style="border-top:4px solid #0f766e;margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <div>
            <h3 style="margin:0">🏦 Comptes du Coffre (Personnes &amp; Caisse Magasinier — RIB / CCP)</h3>
            <div style="font-size:11.5px;color:#64748b">Suivi exact : sommes prises, espèces rendues, justificatifs d'achat du magasinier (déduits automatiquement) &amp; motif</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="v74OpenPersonModal(null)">➕ Ajouter une personne</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-bottom:12px">
          ${_v74Personnes.length ? _v74Personnes.map(p => {
            const active = selP && Number(selP.id) === Number(p.id);
            const isMag = String(p.type_compte || '').toUpperCase() === 'MAGASINIER';
            return `
            <div onclick="v74SelectPerson(${p.id})" style="cursor:pointer;border-radius:10px;padding:10px;border:${active ? '2px solid #1d4ed8' : '1px solid #cbd5e1'};background:${active ? '#eff6ff' : (isMag ? '#fffbeb' : '#f8fafc')}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b style="font-size:13px;color:#0f172a">${isMag ? '📦 ' : '👤 '}${_v74Esc(p.nom_complet)}</b>
                <span class="bdg ${isMag ? 'bdg-warn' : 'bdg-info'}">${_v74Esc(p.fonction || p.type_compte)}</span>
              </div>
              <div style="font-size:11px;color:#475569;margin-top:4px">RIB / CCP : <b>${_v74Esc(p.rib_ccp || '-')}</b></div>
              <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:11.5px">
                <span>Pris : <b>${fmt(p.total_pris)}</b></span>
                <span>Rendu/Justif : <b>${fmt(p.total_rendu)}</b></span>
              </div>
              <div style="margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center">
                <span style="font-size:11px;font-weight:700;color:#475569">Reste dû / En cours :</span>
                <b style="font-size:13px;color:${Number(p.solde_en_cours || 0) > 0 ? '#b91c1c' : '#15803d'}">${fmt(p.solde_en_cours)} DA</b>
              </div>
            </div>`;
          }).join('') : `<div style="grid-column:span 3;padding:12px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;font-size:12px;color:#64748b">
            Aucun compte personne ou magasinier enregistré dans le coffre. Cliquez sur <b>« ➕ Ajouter une personne »</b> pour créer un compte (avec RIB/CCP) ou la caisse du magasinier.
          </div>`}
        </div>

        ${selP ? `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <div>
              <b style="font-size:14px;color:#0f172a">📋 Détails &amp; Mouvements — ${_v74Esc(selP.nom_complet)}</b>
              <span style="font-size:11.5px;color:#475569;margin-left:8px">RIB/CCP : <b>${_v74Esc(selP.rib_ccp || '-')}</b> • Tél : ${_v74Esc(selP.telephone || '-')}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-burg btn-sm" onclick="v74OpenMvtModal(${selP.id}, 'SORTIE_COFFRE')">💸 Donner argent du coffre</button>
              <button type="button" class="btn btn-success btn-sm" onclick="v74OpenMvtModal(${selP.id}, 'RETOUR_ESPECES')">💵 Retour / Versement espèces</button>
              <button type="button" class="btn btn-gold btn-sm" onclick="v74OpenMvtModal(${selP.id}, 'JUSTIFICATIF_MAGASIN')">🧾 Justificatifs achats (Déduire)</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="v74OpenPersonModal(${selP.id})">✏ Modifier compte</button>
              <button type="button" class="btn btn-sm" style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v74DeletePerson(${selP.id})">🗑</button>
            </div>
          </div>

          <div class="tbl-wrap" style="max-height:240px"><table class="dt">
            <thead><tr><th>Date</th><th>Type</th><th class="num">Pris (+)</th><th class="num">Rendu / Justifié (−)</th><th>Mode &amp; Réf / Pièces</th><th>Motif / But</th><th>Observation</th><th>Suppr.</th></tr></thead>
            <tbody>${pMvs.length ? pMvs.map(m => {
              const isPris = String(m.type_mvt || '').toUpperCase() === 'SORTIE_COFFRE';
              const badgeTxt = isPris ? 'SORTIE COFFRE' : (String(m.type_mvt).toUpperCase() === 'JUSTIFICATIF_MAGASIN' ? 'JUSTIFICATIF ACHAT' : 'RETOUR ESPÈCES');
              const modeRef = [m.mode_op, m.ref_op ? 'Réf: ' + m.ref_op : '', m.justificatif_ref ? 'Justif: ' + m.justificatif_ref : ''].filter(Boolean).join(' • ');
              return `<tr>
                <td>${_v74Esc(m.date_op)}</td>
                <td><span class="bdg ${isPris ? 'bdg-warn' : 'bdg-ok'}">${badgeTxt}</span></td>
                <td class="num" style="color:#b91c1c"><b>${isPris ? fmt(m.montant) : '-'}</b></td>
                <td class="num" style="color:#15803d"><b>${!isPris ? fmt(m.montant) : '-'}</b></td>
                <td>${_v74Esc(modeRef || '-')}</td>
                <td><b>${_v74Esc(m.motif || '-')}</b></td>
                <td>${_v74Esc(m.observation || '')}</td>
                <td><button type="button" class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v74DeleteMvt(${m.id})">🗑</button></td>
              </tr>`;
            }).join('') : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:12px">Aucun mouvement enregistré pour ce compte</td></tr>`}</tbody>
          </table></div>
        </div>` : ''}
      </div>

      <!-- CAISSE ADMIN JOURNAL -->
      <div class="card" style="border-top:4px solid #1d4ed8;margin-bottom:12px">
        <h3 id="v61CaisseTitle" style="margin-top:0">➕ Nouvelle Opération de Caisse</h3>
        <div class="form-grid">
          <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v61csDt" value="${_v74Today()}"></div>
          <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v61csDes" placeholder="Ex: AVANCE, ACHAT, ALIMENTATION CAISSE..."></div>
          <div><label>DÉPENSE (DA)</label><input type="number" step="any" id="v61csDep" value="0"></div>
          <div><label>RECETTE (DA)</label><input type="number" step="any" id="v61csRec" value="0"></div>
          <div><label>OBSERVATION</label><input type="text" id="v61csObs"></div>
        </div>
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn btn-primary btn-sm" onclick="v61SaveCaisse()">💾 Enregistrer Opération</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="v61ResetCaisse()">✕ Nouveau / Annuler</button>
        </div>
      </div>

      <div class="card">
        <input type="text" value="${_v74Esc(_v74CaisseQ)}" placeholder="Rechercher une opération (date, désignation, observation)..." oninput="v61FilterCaisse(this.value)" style="margin-bottom:8px;width:100%;max-width:440px;padding:7px">
        <div class="tbl-wrap" style="max-height:58vh"><table class="dt">
          <thead><tr><th>Date</th><th>Désignation</th><th class="num">Dépense (DA)</th><th class="num">Recette (DA)</th><th>Observation</th><th>Actions</th></tr></thead>
          <tbody>${cList.slice(0, 400).map(c => `<tr style="${_v74EditCaisseId===c.id?'background:#fef9c3':''}">
            <td>${_v74Esc(c.date_op)}</td><td><b>${_v74Esc(c.designation)}</b></td>
            <td class="num" style="color:#b91c1c">${c.depense ? fmt(c.depense) : '-'}</td>
            <td class="num" style="color:#15803d">${c.recette ? fmt(c.recette) : '-'}</td>
            <td>${_v74Esc(c.observation || '')}</td>
            <td style="white-space:nowrap">
              <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="v61EditCaisse(${c.id})">✏</button>
              <button type="button" class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v61DelCaisse(${c.id})">🗑</button>
            </td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
  };

  window.v74SelectPerson = function(pid) {
    _v74SelPersonId = pid;
    _v74RenderPage();
  };

  window.v74OpenPersonModal = function(editId) {
    _v74EditPersonId = editId || null;
    const p = editId ? _v74Personnes.find(x => Number(x.id) === Number(editId)) : null;
    document.getElementById('v74PersModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v74PersModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10650;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:520px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15.5px;color:#0f172a">${p ? '✏ Modifier Compte Coffre' : '➕ Ajouter une Personne / Compte Coffre'}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v74PersModal').remove()">✕</button>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>
            <label>Importer depuis Personnel RH (Optionnel)</label>
            <select onchange="v74OnPickRhForCoffre(this.value)" style="width:100%;padding:6px">
              <option value="">-- Sélectionner un employé RH --</option>
              ${_v74Emps.map(e => `<option value="${e.id}">${_v74Esc(((e.nom||'')+' '+(e.prenom||'')).trim())}${e.poste ? ' — ' + _v74Esc(e.poste) : ''}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Nom &amp; Prénom / Intitulé du compte *</label>
            <input type="text" id="v74pNom" value="${_v74Esc(p?.nom_complet || '')}" placeholder="Ex: MAGASINIER PRINCIPAL ou Nom de la personne" style="width:100%;padding:7px">
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Type de compte *</label>
              <select id="v74pType" style="width:100%;padding:7px">
                <option value="PERSONNE" ${p?.type_compte !== 'MAGASINIER' ? 'selected' : ''}>Personne / Employé</option>
                <option value="MAGASINIER" ${p?.type_compte === 'MAGASINIER' ? 'selected' : ''}>Caisse Magasinier (Fonds &amp; Justificatifs)</option>
              </select>
            </div>
            <div>
              <label>Fonction / Poste</label>
              <input type="text" id="v74pFonc" value="${_v74Esc(p?.fonction || '')}" placeholder="Ex: MAGASINIER, CHAUFFEUR..." style="width:100%;padding:7px">
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>RIB Bancaire ou CCP *</label>
              <input type="text" id="v74pRib" value="${_v74Esc(p?.rib_ccp || '')}" placeholder="Ex: 007999... / CCP..." style="width:100%;padding:7px">
            </div>
            <div>
              <label>Téléphone</label>
              <input type="text" id="v74pTel" value="${_v74Esc(p?.telephone || '')}" placeholder="06..." style="width:100%;padding:7px">
            </div>
          </div>
          <div>
            <label>Observation</label>
            <input type="text" id="v74pObs" value="${_v74Esc(p?.observation || '')}" style="width:100%;padding:7px">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v74PersModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v74SavePerson()">💾 Enregistrer le compte</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v74OnPickRhForCoffre = function(empId) {
    const e = _v74Emps.find(x => String(x.id) === String(empId));
    if (!e) return;
    const s = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
    s('v74pNom', `${e.nom || ''} ${e.prenom || ''}`.trim().toUpperCase());
    s('v74pFonc', String(e.poste || '').toUpperCase());
    s('v74pRib', String(e.rib_ccp || '').toUpperCase());
    s('v74pTel', String(e.telephone || '').trim());
    if (/MAGASIN/i.test(String(e.poste || ''))) {
      const tp = document.getElementById('v74pType');
      if (tp) tp.value = 'MAGASINIER';
    }
  };

  window.v74SavePerson = async function() {
    const nom = (document.getElementById('v74pNom')?.value || '').trim();
    if (!nom) { toast('Veuillez saisir le nom ou intitulé du compte', true); return; }
    try {
      const res = await api('/api/coffre/personnes', 'POST', {
        id: _v74EditPersonId,
        nom_complet: nom,
        type_compte: document.getElementById('v74pType')?.value || 'PERSONNE',
        fonction: document.getElementById('v74pFonc')?.value || '',
        rib_ccp: document.getElementById('v74pRib')?.value || '',
        telephone: document.getElementById('v74pTel')?.value || '',
        observation: document.getElementById('v74pObs')?.value || ''
      });
      if (res.id) _v74SelPersonId = res.id;
      document.getElementById('v74PersModal')?.remove();
      toast('✅ Compte enregistré dans le coffre !');
      await viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v74DeletePerson = async function(pid) {
    if (!confirm('Supprimer ce compte et ses mouvements du coffre ?')) return;
    await api('/api/coffre/personnes/delete', 'POST', { id: pid });
    if (Number(_v74SelPersonId) === Number(pid)) _v74SelPersonId = null;
    toast('🗑 Compte supprimé');
    await viewCaisseAdmin_v49();
  };

  window.v74OpenMvtModal = function(pid, typeMvt) {
    const p = _v74Personnes.find(x => Number(x.id) === Number(pid));
    if (!p) return;
    const isJustif = typeMvt === 'JUSTIFICATIF_MAGASIN';
    const isRet = typeMvt === 'RETOUR_ESPECES';
    const title = isJustif
      ? `🧾 Saisir Justificatifs d'Achat Magasinier — ${_v74Esc(p.nom_complet)}`
      : (isRet ? `💵 Retour / Versement Espèces au Coffre — ${_v74Esc(p.nom_complet)}`
               : `💸 Sortie d'Argent du Coffre — ${_v74Esc(p.nom_complet)}`);

    document.getElementById('v74MvtModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v74MvtModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10660;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:520px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px;color:#0f172a">${title}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v74MvtModal').remove()">✕</button>
        </div>
        <div style="font-size:12px;background:#f1f5f9;padding:7px 10px;border-radius:8px;margin-bottom:10px">
          Reste dû / En cours actuel : <b style="color:#b91c1c">${fmt(p.solde_en_cours)} DA</b>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div><label>Date (JJ/MM/AAAA) *</label><input type="text" id="v74mDt" value="${_v74Today()}" style="width:100%;padding:7px"></div>
            <div><label>Montant (DA) *</label><input type="number" step="any" id="v74mMnt" value="0" style="width:100%;padding:7px;font-weight:700"></div>
          </div>
          ${!isJustif ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Mode (Espèces / Chèque / Virement)</label>
              <select id="v74mMode" style="width:100%;padding:7px">
                <option value="ESPÈCES">ESPÈCES (Liquide / Coffre)</option>
                <option value="CHÈQUE">CHÈQUE</option>
                <option value="VIREMENT">VIREMENT</option>
              </select>
            </div>
            <div>
              <label>N° Référence / Reçu / Chèque</label>
              <input type="text" id="v74mRef" placeholder="N° reçu / chèque..." style="width:100%;padding:7px">
            </div>
          </div>` : `
          <div>
            <label>N° Factures / Bons / Pièces justificatives *</label>
            <input type="text" id="v74mJustRef" placeholder="Ex: FACT-2026-14, BR-092, Reçus..." style="width:100%;padding:7px">
          </div>`}
          <div>
            <label>${isJustif ? 'Détail des achats justifiés' : 'Motif / Pour quelle fin ?'} *</label>
            <input type="text" id="v74mMotif" placeholder="${isJustif ? 'Ex: Achats pièces détachées & consommables sur la semaine' : 'Ex: Mission, avance achat, déplacement...'}" style="width:100%;padding:7px">
          </div>
          <div>
            <label>Observation</label>
            <input type="text" id="v74mObs" style="width:100%;padding:7px">
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;margin:0">
            <input type="checkbox" id="v74mSyncCaisse" checked style="width:auto">
            <span>Synchroniser avec le journal de Caisse Admin</span>
          </label>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v74MvtModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v74SaveMvt(${pid}, '${typeMvt}')">💾 Valider</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v74SaveMvt = async function(pid, typeMvt) {
    const mnt = Number(document.getElementById('v74mMnt')?.value || 0);
    const motif = (document.getElementById('v74mMotif')?.value || '').trim();
    if (mnt <= 0) { toast('Saisissez un montant supérieur à 0', true); return; }
    try {
      await api('/api/coffre/mouvement', 'POST', {
        personne_id: pid,
        type_mvt: typeMvt,
        date_op: document.getElementById('v74mDt')?.value || _v74Today(),
        montant: mnt,
        mode_op: typeMvt === 'JUSTIFICATIF_MAGASIN' ? 'JUSTIFICATIFS' : (document.getElementById('v74mMode')?.value || 'ESPÈCES'),
        ref_op: document.getElementById('v74mRef')?.value || '',
        justificatif_ref: document.getElementById('v74mJustRef')?.value || '',
        motif: motif,
        observation: document.getElementById('v74mObs')?.value || '',
        sync_caisse: document.getElementById('v74mSyncCaisse')?.checked ? '1' : '0'
      });
      _v74SelPersonId = pid;
      document.getElementById('v74MvtModal')?.remove();
      toast('✅ Opération enregistrée et solde mis à jour !');
      await viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v74DeleteMvt = async function(mid) {
    if (!confirm('Supprimer ce mouvement et recalculer le solde ?')) return;
    await api('/api/coffre/mouvement/delete', 'POST', { id: mid });
    toast('🗑 Mouvement supprimé');
    await viewCaisseAdmin_v49();
  };
})();



// === V75 ENGINE: IMPUTE MAINTENANCE & OTHER CHARGES DIRECTLY TO SOUS-TRAITANT ACCOUNT ===
(function() {
  window._v75ST = window._v75ST || []; window._v75Flotte = window._v75Flotte || []; let _v75ST = window._v75ST, _v75Flotte = window._v75Flotte;

  function _v75Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v75Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  async function _v75LoadRefs() {
    const [sts, fls] = await Promise.all([
      api('/api/sous_traitants').catch(() => []),
      api('/api/flotte').catch(() => [])
    ]);
    _v75ST = window._v75ST = Array.isArray(sts) ? sts : [];
    _v75Flotte = window._v75Flotte = Array.isArray(fls) ? fls : [];
  }

  window.openV75ChargeModal = async function(stId, stNom, preCat = 'MAINTENANCE', preImm = '') {
    await _v75LoadRefs();
    if (!stId && !stNom && _v75ST.length) {
      stId = _v75ST[0].id;
      stNom = _v75ST[0].nom;
    }
    const stObj = _v75ST.find(s => (stId && Number(s.id) === Number(stId)) || (stNom && String(s.nom).toUpperCase() === String(stNom).toUpperCase()));
    const targetName = stObj ? stObj.nom : (stNom || '');
    const targetId = stObj ? stObj.id : (stId || '');

    document.getElementById('v75ChargeModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v75ChargeModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10700;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:540px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">🔧 Imputer Maintenance ou Frais au Compte Sous-Traitant</h3>
            <div style="font-size:11.5px;color:#64748b">Déduit automatiquement le montant des frais (maintenance, réparation, transport...) du solde dû au sous-traitant</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v75ChargeModal').remove()">✕</button>
        </div>

        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>
            <label>Sous-Traitant *</label>
            <select id="v75cStSel" style="width:100%;padding:7px">
              ${_v75ST.map(s => `<option value="${s.id}" ${Number(s.id) === Number(targetId) ? 'selected' : ''}>${_v75Esc(s.nom)} (${_v75Esc(s.code)})</option>`).join('')}
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Nature des frais *</label>
              <select id="v75cCat" style="width:100%;padding:7px">
                <option value="MAINTENANCE" ${preCat === 'MAINTENANCE' ? 'selected' : ''}>Maintenance / Réparation engin</option>
                <option value="TRANSPORT" ${preCat === 'TRANSPORT' ? 'selected' : ''}>Transport / Déplacement</option>
                <option value="CARBURANT" ${preCat === 'CARBURANT' ? 'selected' : ''}>Carburant / Gasoil</option>
                <option value="CHAUFFEUR" ${preCat === 'CHAUFFEUR' ? 'selected' : ''}>Frais / Salaire Chauffeur</option>
                <option value="AUTRE" ${preCat === 'AUTRE' ? 'selected' : ''}>Autres frais / Charges</option>
              </select>
            </div>
            <div>
              <label>Engin / Immatriculation</label>
              <select id="v75cImm" style="width:100%;padding:7px">
                <option value="">-- Engin concerné (optionnel) --</option>
                ${_v75Flotte.map(f => {
                  const v = f.immatriculation || f.code || '';
                  return `<option value="${_v75Esc(v)}" ${preImm && v.toUpperCase() === String(preImm).toUpperCase() ? 'selected' : ''}>${_v75Esc(f.code)} — ${_v75Esc(f.marque)} ${_v75Esc(f.capacite)} [${_v75Esc(v)}]</option>`;
                }).join('')}
              </select>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Date (JJ/MM/AAAA) *</label>
              <input type="text" id="v75cDt" value="${_v75Today()}" style="width:100%;padding:7px">
            </div>
            <div>
              <label>Montant à imputer (DA) *</label>
              <input type="number" step="any" id="v75cMnt" value="0" style="width:100%;padding:7px;font-weight:700">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>N° Réf. (N° BS / Facture / Reçu)</label>
              <input type="text" id="v75cRef" placeholder="Ex: BS-045, FACT-112..." style="width:100%;padding:7px">
            </div>
            <div>
              <label>Motif / Détail des travaux ou frais *</label>
              <input type="text" id="v75cMotif" placeholder="Ex: Changement flexibles hydrauliques, vidange..." style="width:100%;padding:7px">
            </div>
          </div>

          <div>
            <label>Observation</label>
            <input type="text" id="v75cObs" style="width:100%;padding:7px">
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v75ChargeModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v75SubmitCharge()">💾 Imputer au compte</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v75SubmitCharge = async function() {
    const sid = document.getElementById('v75cStSel')?.value || '';
    const mnt = Number(document.getElementById('v75cMnt')?.value || 0);
    const motif = (document.getElementById('v75cMotif')?.value || '').trim();
    if (!sid) { toast('Sélectionnez un sous-traitant', true); return; }
    if (mnt <= 0) { toast('Saisissez un montant supérieur à 0', true); return; }
    try {
      const res = await api('/api/sous-traitants/imputation-charge', 'POST', {
        sous_traitant_id: Number(sid),
        categorie: document.getElementById('v75cCat')?.value || 'MAINTENANCE',
        immatriculation: document.getElementById('v75cImm')?.value || '',
        date_op: document.getElementById('v75cDt')?.value || _v75Today(),
        montant: mnt,
        ref_op: document.getElementById('v75cRef')?.value || '',
        motif: motif,
        observation: document.getElementById('v75cObs')?.value || ''
      });
      document.getElementById('v75ChargeModal')?.remove();
      toast(`✅ Frais (${fmt(res.montant)} DA) imputés sur le compte ${res.sous_traitant} !`);
      if (typeof viewSousTraitants === 'function') await viewSousTraitants();
    } catch (e) { toast(e.message, true); }
  };

  // Add "🔧 Imputer Frais / Maint." button per row in Sous-Traitants table
  if (typeof viewSousTraitants === 'function') {
    const _origViewST_v75 = viewSousTraitants;
    viewSousTraitants = async function() {
      await _origViewST_v75();
      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v75-chg-btn')) return;
        const btn = tr.querySelector('button[onclick^="regST("]');
        if (!btn) return;
        const m = btn.getAttribute('onclick').match(/regST\((\d+),'([^']*)'/);
        if (!m) return;
        const sid = Number(m[1]), snom = m[2].replace(/\\'/g, "'");
        const chBtn = document.createElement('button');
        chBtn.type = 'button';
        chBtn.className = 'btn btn-gold btn-sm v75-chg-btn';
        chBtn.style.cssText = 'padding:3px 7px;font-size:11px;margin-right:4px';
        chBtn.title = 'Imputer maintenance, réparation ou autres frais à ce sous-traitant';
        chBtn.textContent = '🔧 Frais / Maint.';
        chBtn.onclick = () => openV75ChargeModal(sid, snom, 'MAINTENANCE', '');
        btn.parentNode.insertBefore(chBtn, btn);
      });
    };
  }
})();



// === V76 ENGINE: FILTER ENGINS BY SELECTED SOUS-TRAITANT WHEN IMPUTING CHARGES ===
(function() {
  function _v76NormWords(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(w => w.length >= 2 && !['SARL', 'EURL', 'ETS', 'SPA', 'SNC', 'ST', 'SOUS', 'TRAITANT', 'TRAITANTS'].includes(w));
  }

  function _v76BelongsToST(engin, stNom) {
    const targetWords = _v76NormWords(stNom);
    if (!targetWords.length) return false;
    const ownerRaw = `${engin.proprietaire_nom || ''} ${engin.propriete || ''}`;
    const ownerNorm = String(ownerRaw)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim();
    if (!ownerNorm || ownerNorm.includes('EL HOUDA') || ownerNorm.includes('PROPRE')) return false;
    const ownerWords = new Set(ownerNorm.split(/\s+/).filter(Boolean));
    return targetWords.every(w => ownerWords.has(w)) || (targetWords.length === 1 && ownerWords.has(targetWords[0]));
  }

  window.v76RefreshChargeEngins = function(stId, preImm = '') {
    const selImm = document.getElementById('v75cImm');
    if (!selImm) return;
    const stList = Array.isArray(window._v75ST) ? window._v75ST : [];
    const flList = Array.isArray(window._v75Flotte) ? window._v75Flotte : [];
    const stObj = stList.find(s => Number(s.id) === Number(stId));
    const stNom = stObj ? stObj.nom : '';

    const owned = flList.filter(f => _v76BelongsToST(f, stNom));
    let htmlOpts = `<option value="">-- Engin de ${stNom || 'ce sous-traitant'} (optionnel) --</option>`;
    if (owned.length) {
      htmlOpts += owned.map(f => {
        const v = f.immatriculation || f.code || '';
        const lbl = `${f.code || ''} — ${f.marque || ''} ${f.capacite || ''} [${v}]`.replace(/\s+/g, ' ').trim();
        const selAttr = preImm && String(v).toUpperCase() === String(preImm).toUpperCase() ? 'selected' : '';
        return `<option value="${String(v).replace(/"/g, '&quot;')}" ${selAttr}>${lbl}</option>`;
      }).join('');
    } else {
      htmlOpts += `<option value="" disabled>Aucun engin enregistré au nom de ${stNom}</option>`;
    }
    selImm.innerHTML = htmlOpts;
  };

  const _origOpenCharge75 = window.openV75ChargeModal;
  if (_origOpenCharge75) {
    window.openV75ChargeModal = async function(stId, stNom, preCat = 'MAINTENANCE', preImm = '') {
      await _origOpenCharge75(stId, stNom, preCat, preImm);
      const stSel = document.getElementById('v75cStSel');
      if (stSel) {
        if (!stSel.dataset.v76Bound) {
          stSel.dataset.v76Bound = '1';
          stSel.addEventListener('change', () => v76RefreshChargeEngins(stSel.value, ''));
        }
        v76RefreshChargeEngins(stSel.value, preImm);
      }
    };
  }
})();



// === V78 ENGINE: LINK EVERY NON-COMPANY FLOTTE MACHINE TO ITS OWNING SOUS-TRAITANT ===
(function() {
  function _v78Norm(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  }

  function _v78IsExternalMachine(f) {
    const prop = _v78Norm(f.propriete);
    const pnom = _v78Norm(f.proprietaire_nom);
    if (prop.includes('INFRA')) return false;
    const isCompany = (prop.includes('PROPRE') && (!pnom || pnom.includes('EL HOUDA'))) ||
                      pnom === 'EL HOUDA' || pnom === 'EL HOUDA TRANS' || pnom === 'SARL EL HOUDA TRANS';
    return !isCompany;
  }

  window.v78GetEnginsForST = function(stNom, allFlotte) {
    const fl = Array.isArray(allFlotte) ? allFlotte : (CACHE.flotte || []);
    const ext = fl.filter(_v78IsExternalMachine);
    const target = _v78Norm(stNom);
    if (!target) return ext;
    const tWords = target.split(/\s+/).filter(w => w.length >= 2 && !['SARL','EURL','ETS','SPA','SNC','ST'].includes(w));
    return ext.filter(f => {
      const ow = _v78Norm(f.proprietaire_nom);
      if (!ow) return false;
      if (ow === target || ow.includes(target) || target.includes(ow)) return true;
      const oWords = new Set(ow.split(/\s+/).filter(Boolean));
      return tWords.length > 0 && tWords.every(w => oWords.has(w));
    });
  };

  // 1. Show linked equipment badges & owner name in Sous-Traitants table
  const _origViewST_v78 = typeof viewSousTraitants === 'function' ? viewSousTraitants : null;
  if (_origViewST_v78) {
    viewSousTraitants = async function() {
      await _origViewST_v78();
      const [sts, fls] = await Promise.all([
        api('/api/sous_traitants').catch(() => []),
        api('/api/flotte').catch(() => [])
      ]);
      if (Array.isArray(fls)) CACHE.flotte = fls;
      const stMap = new Map((sts || []).map(s => [String(s.nom || '').toUpperCase().trim(), s]));

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        const tds = tr.querySelectorAll('td');
        if (tds.length < 2) return;
        const rawNom = tds[1].textContent.trim();
        const stObj = stMap.get(rawNom.toUpperCase());
        const engs = (stObj && Array.isArray(stObj.engins_lies) && stObj.engins_lies.length)
          ? stObj.engins_lies
          : window.v78GetEnginsForST(rawNom, fls);
        if (!tds[1].querySelector('.v78-st-engs')) {
          const box = document.createElement('div');
          box.className = 'v78-st-engs';
          box.style.cssText = 'margin-top:4px;font-size:11px;color:#334155;line-height:1.35';
          if (engs.length) {
            box.innerHTML = `<span style="background:#dbeafe;color:#1e40af;padding:1px 6px;border-radius:99px;font-weight:800">${engs.length} Cnt</span> ` +
              engs.map(e => `<b>${e.code || ''}</b> ${e.marque || ''} ${e.capacite || ''} [${e.immatriculation || '-'}]`).join(' • ');
          } else {
            box.innerHTML = `<span style="color:#94a3b8">Aucun matériel lié dans Flotte</span>`;
          }
          tds[1].appendChild(box);
        }
      });
    };
  }

  // 2. Show linked equipment list in Statement modal header too
  const _origRefreshStmt_v78 = window.v63RefreshStmt;
  if (_origRefreshStmt_v78) {
    window.v63RefreshStmt = async function() {
      await _origRefreshStmt_v78();
      const body = document.getElementById('v63StmtBody');
      const stNom = document.getElementById('v63StSel')?.selectedOptions?.[0]?.textContent || '';
      if (body && !document.getElementById('v78StmtEngBar')) {
        const engs = window.v78GetEnginsForST(stNom.split('(')[0], CACHE.flotte || []);
        const bar = document.createElement('div');
        bar.id = 'v78StmtEngBar';
        bar.style.cssText = 'background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;margin-bottom:10px;font-size:11.5px;color:#1e293b';
        bar.innerHTML = engs.length
          ? `<b>🏗️ Matériel lié à ce sous-traitant (${engs.length}) :</b> ` + engs.map(e => `<span style="background:#e0e7ff;color:#1e3a8a;padding:1px 7px;border-radius:6px;margin-right:4px;font-weight:700">${e.code} — ${e.marque} ${e.capacite} [${e.immatriculation}]</span>`).join('')
          : `<b>🏗️ Matériel lié :</b> <span style="color:#64748b">Aucun matériel enregistré à son nom dans Flotte</span>`;
        body.insertBefore(bar, body.firstChild);
      }
    };
  }
})();



// === V79 ENGINE: RED STOP MARKER FOR UNLINKED SOUS-TRAITANT OR STOPPED EQUIPMENT ===
(function() {
  function _v79IsStopped(f) {
    const st = String(f.statut || '').toUpperCase().trim();
    return st.includes('ARR') || st.includes('STOP') || st.includes('PANNE') || st.includes('INACTIF') || st.includes('HORS');
  }

  const _origViewST_v79 = typeof viewSousTraitants === 'function' ? viewSousTraitants : null;
  if (_origViewST_v79) {
    viewSousTraitants = async function() {
      await _origViewST_v79();
      const [sts, fls] = await Promise.all([
        api('/api/sous_traitants').catch(() => []),
        api('/api/flotte').catch(() => [])
      ]);
      if (Array.isArray(fls)) CACHE.flotte = fls;
      const stMap = new Map((sts || []).map(s => [String(s.nom || '').toUpperCase().trim(), s]));

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        const tds = tr.querySelectorAll('td');
        if (tds.length < 2) return;
        const rawNom = tds[1].textContent.split('\n')[0].trim();
        const stObj = stMap.get(rawNom.toUpperCase());
        const engs = (stObj && Array.isArray(stObj.engins_lies) && stObj.engins_lies.length)
          ? stObj.engins_lies
          : (typeof window.v78GetEnginsForST === 'function' ? window.v78GetEnginsForST(rawNom, fls) : []);

        const hasEngins = Array.isArray(engs) && engs.length > 0;
        const stoppedEngs = hasEngins ? engs.filter(_v79IsStopped) : [];
        const allStopped = hasEngins && stoppedEngs.length === engs.length;

        const oldStop = tds[1].querySelector('.v79-stop-alert');
        if (oldStop) oldStop.remove();

        const alertDiv = document.createElement('div');
        alertDiv.className = 'v79-stop-alert';
        alertDiv.style.cssText = 'margin-top:4px;font-size:11px;font-weight:800;display:flex;align-items:center;gap:5px;flex-wrap:wrap';

        if (!hasEngins) {
          tr.style.background = tr.style.background || '#fef2f2';
          alertDiv.innerHTML = `<span style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:2px 7px;border-radius:999px">🛑 ARRÊT / NON LIÉ — Aucun matériel lié (vérifier liaison Flotte)</span>`;
          tds[1].appendChild(alertDiv);
        } else if (allStopped) {
          tr.style.background = tr.style.background || '#fef2f2';
          alertDiv.innerHTML = `<span style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:2px 7px;border-radius:999px">🛑 ARRÊT — Tout le matériel lié (${engs.length}) est à l'arrêt</span>`;
          tds[1].appendChild(alertDiv);
        } else if (stoppedEngs.length > 0) {
          alertDiv.innerHTML = `<span style="background:#fef3c7;color:#92400e;border:1px solid #fcd34d;padding:2px 7px;border-radius:999px">🛑 ${stoppedEngs.length}/${engs.length} matériel à l'arrêt (${stoppedEngs.map(x => x.immatriculation || x.code).join(', ')})</span>`;
          tds[1].appendChild(alertDiv);
        }
      });
    };
  }
})();



// === V80 ENGINE: ACCUMULATE UNPAID SUPPLIER INVOICES (E.G. ENTP GASOIL) & PAY BATCH ON DUE DATE ===
(function() {
  function _v80Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _v80Today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  window.v80AddSupplierInvoiceModal = function(preFourn = '') {
    document.getElementById('v80InvModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v80InvModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10750;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:540px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">🧾 Ajouter Facture Fournisseur (Sans Paiement Immédiat)</h3>
            <div style="font-size:11.5px;color:#64748b">S'accumule dans le compte du fournisseur pour un règlement groupé à la date voulue</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v80InvModal').remove()">✕</button>
        </div>

        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>
            <label>Fournisseur *</label>
            <select id="v80iFourn" style="width:100%;padding:7px">
              <option value="">-- Sélectionner un fournisseur --</option>
            </select>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div><label>N° Facture / Relevé *</label><input type="text" id="v80iNum" placeholder="Ex: FACT-ENTP-01..." style="width:100%;padding:7px"></div>
            <div><label>Date Facture (JJ/MM/AAAA) *</label><input type="text" id="v80iDt" value="${_v80Today()}" style="width:100%;padding:7px"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Nature / Rubrique</label>
              <select id="v80iCat" style="width:100%;padding:7px">
                <option value="GASOIL">GASOIL / CARBURANT</option>
                <option value="PIÈCES / MATÉRIEL">PIÈCES / MATÉRIEL</option>
                <option value="PRESTATION / SERVICE">PRESTATION / SERVICE</option>
                <option value="AUTRE">AUTRE</option>
              </select>
            </div>
            <div><label>Montant HT (DA) *</label><input type="number" step="any" id="v80iHt" value="0" oninput="v80RecalcInv()" style="width:100%;padding:7px;font-weight:700"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
            <div>
              <label>TVA ?</label>
              <select id="v80iTvaOn" onchange="v80SyncInvTva()" style="width:100%;padding:7px">
                <option value="0">Sans TVA</option>
                <option value="1">Avec TVA</option>
              </select>
            </div>
            <div id="v80iTvaRateWrap" style="display:none">
              <label>Taux TVA (%)</label>
              <input type="number" step="any" id="v80iTvaRate" value="19" disabled oninput="v80RecalcInv()" style="width:100%;padding:7px;background:#e2e8f0">
            </div>
            <div>
              <label>Montant TTC (DA)</label>
              <input type="number" step="any" id="v80iTtc" value="0" style="width:100%;padding:7px;font-weight:800;color:#1d4ed8">
            </div>
          </div>
          <div><label>Observation / Détail</label><input type="text" id="v80iObs" placeholder="Ex: Consommation gasoil sites ENTP..." style="width:100%;padding:7px"></div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v80InvModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v80SaveSupplierInvoice()">💾 Enregistrer en attente de règlement</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v80SyncInvTva = function() {
    const on = document.getElementById('v80iTvaOn')?.value === '1';
    const wrap = document.getElementById('v80iTvaRateWrap');
    const inp = document.getElementById('v80iTvaRate');
    if (!wrap || !inp) return;
    wrap.style.display = on ? 'block' : 'none';
    inp.disabled = !on;
    if (!on) inp.value = '0';
    else if (!Number(inp.value || 0)) inp.value = '19';
    v80RecalcInv();
  };

  window.v80RecalcInv = function() {
    const ht = Number(document.getElementById('v80iHt')?.value || 0);
    const on = document.getElementById('v80iTvaOn')?.value === '1';
    const rate = on ? Number(document.getElementById('v80iTvaRate')?.value || 0) : 0;
    const ttcEl = document.getElementById('v80iTtc');
    if (ttcEl) ttcEl.value = (ht + (on ? ht * rate / 100 : 0)).toFixed(2);
  };

  window.v80SaveSupplierInvoice = async function() {
    const fourn = (document.getElementById('v80iFourn')?.value || '').trim();
    const numF = (document.getElementById('v80iNum')?.value || '').trim();
    const ht = Number(document.getElementById('v80iHt')?.value || 0);
    const ttc = Number(document.getElementById('v80iTtc')?.value || 0);
    if (!fourn || !numF) { toast('Fournisseur et N° Facture obligatoires', true); return; }
    if ((ttc || ht) <= 0) { toast('Montant invalide (> 0)', true); return; }
    try {
      await api('/api/fournisseurs/factures', 'POST', {
        fournisseur: fourn,
        num_facture: numF,
        date_facture: document.getElementById('v80iDt')?.value || _v80Today(),
        categorie: document.getElementById('v80iCat')?.value || 'GASOIL',
        montant_ht: ht || ttc,
        tva_actif: document.getElementById('v80iTvaOn')?.value || '0',
        tva_taux: Number(document.getElementById('v80iTvaRate')?.value || 0),
        montant_ttc: ttc || ht,
        observation: document.getElementById('v80iObs')?.value || ''
      });
      document.getElementById('v80InvModal')?.remove();
      toast(`✅ Facture ${numF} ajoutée au compte ${fourn.toUpperCase()} (en attente de règlement)`);
      if (document.getElementById('efNom')) {
        document.getElementById('efNom').value = fourn.toUpperCase();
        if (typeof loadEF === 'function') await loadEF();
      }
    } catch (e) { toast(e.message, true); }
  };

  window.v80PaySelectedInvoices = async function() {
    const fourn = (document.getElementById('efNom')?.value || '').trim();
    const ids = Array.from(document.querySelectorAll('.v80-inv-chk:checked')).map(cb => Number(cb.value));
    if (!ids.length) { toast('Cochez au moins une facture à régler', true); return; }
    const dtP = prompt('Date de règlement (JJ/MM/AAAA) :', _v80Today()) || _v80Today();
    const modeP = prompt('Mode de paiement (VIREMENT BANCAIRE / CHÈQUE / ESPÈCES) :', 'VIREMENT BANCAIRE') || 'VIREMENT BANCAIRE';
    const refP = prompt('N° Référence / Chèque / Virement :', '-') || '-';
    try {
      const res = await api('/api/fournisseurs/factures/regler-lot', 'POST', {
        fournisseur: fourn,
        ids,
        date_paiement: dtP,
        mode_paiement: modeP,
        ref_paiement: refP
      });
      toast(`✅ Règlement groupé (${fmt(res.montant_ttc)} DA) enregistré pour ${res.nb_factures} facture(s) !`);
      if (typeof loadEF === 'function') await loadEF();
    } catch (e) { toast(e.message, true); }
  };

  const _origViewEF_v80 = typeof viewEtatFournisseur === 'function' ? viewEtatFournisseur : null;
  if (_origViewEF_v80) {
    viewEtatFournisseur = async function(initNom = null) {
      await _origViewEF_v80(initNom);
      const actDiv = document.querySelector('#mainView .card .actions');
      if (actDiv && !document.getElementById('v80AddInvBtn')) {
        const b = document.createElement('button');
        b.id = 'v80AddInvBtn';
        b.type = 'button';
        b.className = 'btn btn-primary';
        b.textContent = '🧾 + Facture à cumuler (Sans payer)';
        b.onclick = () => v80AddSupplierInvoiceModal(document.getElementById('efNom')?.value || '');
        actDiv.appendChild(b);
      }
    };
  }

  const _origLoadEF_v80 = typeof loadEF === 'function' ? loadEF : null;
  if (_origLoadEF_v80) {
    loadEF = async function() {
      await _origLoadEF_v80();
      const nom = (document.getElementById('efNom')?.value || '').trim();
      const box = document.getElementById('efBox');
      if (!nom || !box) return;
      try {
        const invs = await api(`/api/fournisseurs/factures?nom=${encodeURIComponent(nom)}`);
        if (!Array.isArray(invs)) return;
        const oldCard = document.getElementById('v80FournInvoicesCard');
        if (oldCard) oldCard.remove();
        const card = document.createElement('div');
        card.id = 'v80FournInvoicesCard';
        card.className = 'card';
        card.style.marginTop = '12px';
        const unpaidTot = invs.filter(x => String(x.statut_reglement || '').toUpperCase() !== 'PAYÉE').reduce((s, x) => s + Number(x.montant_ttc || 0), 0);
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
            <div>
              <h3 style="margin:0">🧾 Factures Reçues &amp; Cumulées — ${_v80Esc(nom)} (${invs.length})</h3>
              <div style="font-size:11.5px;color:#64748b">Non payées cumulées : <b style="color:#b91c1c">${fmt(unpaidTot)} DA</b> — Cochez les factures puis cliquez sur payer la sélection à la date voulue</div>
            </div>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-primary btn-sm" onclick="v80AddSupplierInvoiceModal('${_v80Esc(nom)}')">➕ Ajouter Facture</button>
              <button type="button" class="btn btn-success btn-sm" onclick="v80PaySelectedInvoices()">💳 Payer la sélection</button>
            </div>
          </div>
          <div class="tbl-wrap" style="max-height:240px"><table class="dt">
            <thead><tr><th>Sel.</th><th>N° Facture</th><th>Date</th><th>Rubrique</th><th class="num">Montant TTC</th><th>Statut</th><th>Réf. Paiement</th><th>Observation</th></tr></thead>
            <tbody>${invs.length ? invs.map(iv => {
              const isPaid = String(iv.statut_reglement || '').toUpperCase() === 'PAYÉE';
              return `<tr>
                <td>${!isPaid ? `<input type="checkbox" class="v80-inv-chk" value="${iv.id}" style="width:auto">` : '✔'}</td>
                <td><b>${_v80Esc(iv.num_facture)}</b></td>
                <td>${_v80Esc(iv.date_facture)}</td>
                <td>${_v80Esc(iv.categorie)}</td>
                <td class="num"><b>${fmt(iv.montant_ttc)}</b></td>
                <td><span class="bdg ${isPaid ? 'bdg-ok' : 'bdg-warn'}">${_v80Esc(iv.statut_reglement)}</span></td>
                <td>${_v80Esc(iv.ref_paiement || '-')}</td>
                <td>${_v80Esc(iv.observation || '')}</td>
              </tr>`;
            }).join('') : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:12px">Aucune facture enregistrée pour ce fournisseur</td></tr>`}</tbody>
          </table></div>`;
        box.appendChild(card);
      } catch (e) {}
    };
  }
})();



// === V81 ENGINE: GENERALIZE UNPAID SUPPLIER INVOICES & BATCH PAYMENT ACROSS ALL SUPPLIERS ===
(function() {
  const _origViewFrn_v81 = typeof viewFournisseurs === 'function' ? viewFournisseurs : null;
  if (_origViewFrn_v81) {
    viewFournisseurs = async function() {
      await _origViewFrn_v81();
      const hdrActs = document.querySelector('#mainView .view-header .actions');
      if (hdrActs && !document.getElementById('v81GlobalAddInvBtn')) {
        const b = document.createElement('button');
        b.id = 'v81GlobalAddInvBtn';
        b.type = 'button';
        b.className = 'btn btn-primary';
        b.textContent = '🧾 + Facture à cumuler (Tout Fournisseur)';
        b.onclick = () => {
          if (typeof v80AddSupplierInvoiceModal === 'function') v80AddSupplierInvoiceModal('');
        };
        hdrActs.insertBefore(b, hdrActs.firstChild);
      }

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v81-frn-inv-btn')) return;
        const btn = tr.querySelector('button[onclick^="navTo(\'etat_fournisseur\'"]');
        if (!btn) return;
        const m = btn.getAttribute('onclick').match(/navTo\('etat_fournisseur','([^']*)'/);
        if (!m) return;
        const fnm = m[1].replace(/\\'/g, "'");
        const ib = document.createElement('button');
        ib.type = 'button';
        ib.className = 'btn btn-gold btn-sm v81-frn-inv-btn';
        ib.style.cssText = 'padding:3px 7px;font-size:11px;margin-right:3px';
        ib.title = 'Ajouter une facture à cumuler sans paiement immédiat pour ce fournisseur';
        ib.textContent = '🧾 + Facture';
        ib.onclick = () => {
          if (typeof v80AddSupplierInvoiceModal === 'function') v80AddSupplierInvoiceModal(fnm);
        };
        btn.parentNode.insertBefore(ib, btn);
      });
    };
  }
})();



// === V82 ENGINE: STRICT SUPPLIER SELECT DROPDOWN IN FACTURE FOURNISSEUR MODAL ===
(function() {
  async function _v82PopulateFournSelect(preFourn = '') {
    const sel = document.getElementById('v80iFourn');
    if (!sel) return;
    let frns = Array.isArray(CACHE.fournisseurs) && CACHE.fournisseurs.length ? CACHE.fournisseurs : [];
    if (!frns.length) {
      try {
        const res = await api('/api/fournisseurs');
        if (Array.isArray(res)) {
          frns = res;
          CACHE.fournisseurs = res;
        }
      } catch (e) {}
    }
    const uniqueNames = [];
    const seen = new Set();
    frns.forEach(f => {
      const nm = String(f.nom || '').trim();
      if (!nm) return;
      const up = nm.toUpperCase();
      if (!seen.has(up)) {
        seen.add(up);
        uniqueNames.push(nm);
      }
    });
    uniqueNames.sort((a, b) => a.localeCompare(b, 'fr'));
    const targetUp = String(preFourn || '').trim().toUpperCase();
    sel.innerHTML = `<option value="">-- Sélectionner un fournisseur (${uniqueNames.length}) --</option>` +
      uniqueNames.map(nm => {
        const isSel = targetUp && nm.toUpperCase() === targetUp ? 'selected' : '';
        return `<option value="${nm.replace(/"/g, '&quot;')}" ${isSel}>${nm}</option>`;
      }).join('');
  }

  const _origOpenInv80 = window.v80AddSupplierInvoiceModal;
  if (_origOpenInv80) {
    window.v80AddSupplierInvoiceModal = function(preFourn = '') {
      _origOpenInv80(preFourn);
      _v82PopulateFournSelect(preFourn);
    };
  }
})();



// === V84 ENGINE: GUARANTEE VISIBILITY OF ACCUMULATED SUPPLIER INVOICES PANEL ===
(function() {
  function _v84Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  window.v84RenderAccumulatedPanel = async function() {
    const nom = (document.getElementById('efNom')?.value || '').trim();
    const box = document.getElementById('efBox');
    if (!nom || !box) return;

    let invs = [];
    try {
      const res = await api(`/api/fournisseurs/factures?nom=${encodeURIComponent(nom)}`);
      if (Array.isArray(res)) invs = res;
    } catch (e) {
      invs = [];
    }

    document.getElementById('v80FournInvoicesCard')?.remove();
    const card = document.createElement('div');
    card.id = 'v80FournInvoicesCard';
    card.className = 'card';
    card.style.cssText = 'margin-top:12px;border-top:3px solid #1d4ed8';

    const unpaid = invs.filter(x => String(x.statut_reglement || '').toUpperCase() !== 'PAYÉE');
    const unpaidTot = unpaid.reduce((s, x) => s + Number(x.montant_ttc || 0), 0);

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <div>
          <h3 style="margin:0">🧾 Factures Reçues &amp; Cumulées — ${_v84Esc(nom)} (${invs.length})</h3>
          <div style="font-size:11.5px;color:#64748b">
            Non payées cumulées : <b style="color:#b91c1c">${fmt(unpaidTot)} DA</b> —
            Cochez les factures puis cliquez sur <b>Payer la sélection</b> à la date voulue
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" onclick="v80AddSupplierInvoiceModal('${_v84Esc(nom)}')">➕ Ajouter Facture</button>
          <button type="button" class="btn btn-success btn-sm" onclick="v80PaySelectedInvoices()">💳 Payer la sélection</button>
        </div>
      </div>
      <div class="tbl-wrap" style="max-height:260px"><table class="dt">
        <thead><tr><th>Sel.</th><th>N° Facture</th><th>Date</th><th>Rubrique</th><th class="num">Montant TTC</th><th>Statut</th><th>Réf. Paiement</th><th>Observation</th></tr></thead>
        <tbody>${invs.length ? invs.map(iv => {
          const isPaid = String(iv.statut_reglement || '').toUpperCase() === 'PAYÉE';
          return `<tr>
            <td>${!isPaid ? `<input type="checkbox" class="v80-inv-chk" value="${iv.id}" style="width:auto">` : '✔'}</td>
            <td><b>${_v84Esc(iv.num_facture)}</b></td>
            <td>${_v84Esc(iv.date_facture)}</td>
            <td>${_v84Esc(iv.categorie)}</td>
            <td class="num"><b>${fmt(iv.montant_ttc)}</b></td>
            <td><span class="bdg ${isPaid ? 'bdg-ok' : 'bdg-warn'}">${_v84Esc(iv.statut_reglement)}</span></td>
            <td>${_v84Esc(iv.ref_paiement || '-')}</td>
            <td>${_v84Esc(iv.observation || '')}</td>
          </tr>`;
        }).join('') : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:12px">Aucune facture cumulée pour ce fournisseur</td></tr>`}</tbody>
      </table></div>`;
    box.appendChild(card);
  };

  const _origLoadEF_v84 = typeof loadEF === 'function' ? loadEF : null;
  if (_origLoadEF_v84) {
    loadEF = async function() {
      try { await _origLoadEF_v84(); } catch (e) {}
      await window.v84RenderAccumulatedPanel();
    };
  }
})();



// === V86 ENGINE: ENSURE GET /api/fournisseurs/factures LISTS ACCUMULATED INVOICES FOR SELECTION ===
(function() {
  const _origRender84 = window.v84RenderAccumulatedPanel;
  window.v84RenderAccumulatedPanel = async function() {
    if (typeof _origRender84 === 'function') {
      await _origRender84();
    }
    const nom = (document.getElementById('efNom')?.value || '').trim();
    const card = document.getElementById('v80FournInvoicesCard');
    if (!nom || !card) return;
    try {
      const invs = await api(`/api/fournisseurs/factures?nom=${encodeURIComponent(nom)}`);
      if (!Array.isArray(invs) || !invs.length) return;
      const unpaid = invs.filter(x => String(x.statut_reglement || '').toUpperCase() !== 'PAYÉE');
      const unpaidTot = unpaid.reduce((s, x) => s + Number(x.montant_ttc || 0), 0);
      const h3 = card.querySelector('h3');
      if (h3) h3.innerHTML = `🧾 Factures Reçues &amp; Cumulées — ${nom} (${invs.length})`;
      const sub = h3?.nextElementSibling;
      if (sub) {
        sub.innerHTML = `Non payées cumulées : <b style="color:#b91c1c">${fmt(unpaidTot)} DA</b> — Cochez les factures puis cliquez sur <b>Payer la sélection</b> à la date voulue`;
      }
      const tbody = card.querySelector('tbody');
      if (tbody) {
        tbody.innerHTML = invs.map(iv => {
          const isPaid = String(iv.statut_reglement || '').toUpperCase() === 'PAYÉE';
          return `<tr>
            <td>${!isPaid ? `<input type="checkbox" class="v80-inv-chk" value="${iv.id}" style="width:auto">` : '✔'}</td>
            <td><b>${iv.num_facture || ''}</b></td>
            <td>${iv.date_facture || ''}</td>
            <td>${iv.categorie || ''}</td>
            <td class="num"><b>${fmt(iv.montant_ttc)}</b></td>
            <td><span class="bdg ${isPaid ? 'bdg-ok' : 'bdg-warn'}">${iv.statut_reglement || 'NON PAYÉE'}</span></td>
            <td>${iv.ref_paiement || '-'}</td>
            <td>${iv.observation || ''}</td>
          </tr>`;
        }).join('');
      }
    } catch (e) {}
  };
})();



// === V87 ENGINE: EDIT & DELETE BUTTONS FOR ACCUMULATED SUPPLIER INVOICES ===
(function() {
  let _v87CacheInvs = [];

  function _v87Esc(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  window.v87OpenEditInvoiceModal = function(invId) {
    const iv = _v87CacheInvs.find(x => Number(x.id) === Number(invId));
    if (!iv) return;
    document.getElementById('v87EditModal')?.remove();
    const hasTva = Number(iv.tva_taux || 0) > 0 || Number(iv.montant_tva || 0) > 0;
    const m = document.createElement('div');
    m.id = 'v87EditModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10780;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:540px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">✏ Modifier Facture Fournisseur — ${_v87Esc(iv.fournisseur)}</h3>
            <div style="font-size:11.5px;color:#64748b">Mise à jour des données de la facture avant règlement</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v87EditModal').remove()">✕</button>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div><label>N° Facture / Relevé *</label><input type="text" id="v87eNum" value="${_v87Esc(iv.num_facture)}" style="width:100%;padding:7px"></div>
            <div><label>Date Facture (JJ/MM/AAAA) *</label><input type="text" id="v87eDt" value="${_v87Esc(iv.date_facture)}" style="width:100%;padding:7px"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label>Nature / Rubrique</label>
              <select id="v87eCat" style="width:100%;padding:7px">
                <option value="GASOIL" ${iv.categorie==='GASOIL'?'selected':''}>GASOIL / CARBURANT</option>
                <option value="PIÈCES / MATÉRIEL" ${iv.categorie==='PIÈCES / MATÉRIEL'?'selected':''}>PIÈCES / MATÉRIEL</option>
                <option value="PRESTATION / SERVICE" ${iv.categorie==='PRESTATION / SERVICE'?'selected':''}>PRESTATION / SERVICE</option>
                <option value="AUTRE" ${iv.categorie==='AUTRE'?'selected':''}>AUTRE</option>
              </select>
            </div>
            <div><label>Montant HT (DA) *</label><input type="number" step="any" id="v87eHt" value="${Number(iv.montant_ht || iv.montant_ttc || 0)}" oninput="v87RecalcEdit()" style="width:100%;padding:7px;font-weight:700"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
            <div>
              <label>TVA ?</label>
              <select id="v87eTvaOn" onchange="v87SyncEditTva()" style="width:100%;padding:7px">
                <option value="0" ${!hasTva?'selected':''}>Sans TVA</option>
                <option value="1" ${hasTva?'selected':''}>Avec TVA</option>
              </select>
            </div>
            <div id="v87eTvaRateWrap" style="display:${hasTva?'block':'none'}">
              <label>Taux TVA (%)</label>
              <input type="number" step="any" id="v87eTvaRate" value="${hasTva ? Number(iv.tva_taux || 19) : 0}" ${!hasTva?'disabled':''} oninput="v87RecalcEdit()" style="width:100%;padding:7px;background:${!hasTva?'#e2e8f0':'#fff'}">
            </div>
            <div>
              <label>Montant TTC (DA)</label>
              <input type="number" step="any" id="v87eTtc" value="${Number(iv.montant_ttc || 0)}" style="width:100%;padding:7px;font-weight:800;color:#1d4ed8">
            </div>
          </div>
          <div><label>Observation / Détail</label><input type="text" id="v87eObs" value="${_v87Esc(iv.observation || '')}" style="width:100%;padding:7px"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v87EditModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v87SaveEditInvoice(${iv.id})">💾 Enregistrer modifications</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v87SyncEditTva = function() {
    const on = document.getElementById('v87eTvaOn')?.value === '1';
    const wrap = document.getElementById('v87eTvaRateWrap');
    const inp = document.getElementById('v87eTvaRate');
    if (!wrap || !inp) return;
    wrap.style.display = on ? 'block' : 'none';
    inp.disabled = !on;
    inp.style.background = !on ? '#e2e8f0' : '#fff';
    if (!on) inp.value = '0';
    else if (!Number(inp.value || 0)) inp.value = '19';
    v87RecalcEdit();
  };

  window.v87RecalcEdit = function() {
    const ht = Number(document.getElementById('v87eHt')?.value || 0);
    const on = document.getElementById('v87eTvaOn')?.value === '1';
    const rate = on ? Number(document.getElementById('v87eTvaRate')?.value || 0) : 0;
    const ttcEl = document.getElementById('v87eTtc');
    if (ttcEl) ttcEl.value = (ht + (on ? ht * rate / 100 : 0)).toFixed(2);
  };

  window.v87SaveEditInvoice = async function(invId) {
    const numF = (document.getElementById('v87eNum')?.value || '').trim();
    const ht = Number(document.getElementById('v87eHt')?.value || 0);
    const ttc = Number(document.getElementById('v87eTtc')?.value || 0);
    if (!numF) { toast('N° Facture obligatoire', true); return; }
    if ((ttc || ht) <= 0) { toast('Montant invalide (> 0)', true); return; }
    try {
      await api('/api/fournisseurs/factures/update', 'POST', {
        id: invId,
        num_facture: numF,
        date_facture: document.getElementById('v87eDt')?.value || '',
        categorie: document.getElementById('v87eCat')?.value || 'GASOIL',
        montant_ht: ht || ttc,
        tva_actif: document.getElementById('v87eTvaOn')?.value || '0',
        tva_taux: Number(document.getElementById('v87eTvaRate')?.value || 0),
        montant_ttc: ttc || ht,
        observation: document.getElementById('v87eObs')?.value || ''
      });
      document.getElementById('v87EditModal')?.remove();
      toast('✅ Facture mise à jour !');
      if (typeof loadEF === 'function') await loadEF();
    } catch (e) { toast(e.message, true); }
  };

  window.v87DeleteInvoice = async function(invId, numF) {
    if (!confirm(`⚠️ Supprimer définitivement la facture « ${numF || ''} » ?`)) return;
    try {
      await api('/api/fournisseurs/factures/delete', 'POST', { id: invId });
      toast('🗑 Facture supprimée');
      if (typeof loadEF === 'function') await loadEF();
    } catch (e) { toast(e.message, true); }
  };

  const _origRender86 = window.v86RenderAccumulatedPanel || window.v84RenderAccumulatedPanel;
  window.v87EnhanceAccumulatedTable = async function() {
    const nom = (document.getElementById('efNom')?.value || '').trim();
    const card = document.getElementById('v80FournInvoicesCard');
    if (!nom || !card) return;
    try {
      const invs = await api(`/api/fournisseurs/factures?nom=${encodeURIComponent(nom)}`);
      if (!Array.isArray(invs)) return;
      _v87CacheInvs = invs;
      const theadRow = card.querySelector('thead tr');
      if (theadRow && !theadRow.querySelector('.v87-act-th')) {
        const th = document.createElement('th');
        th.className = 'v87-act-th';
        th.textContent = 'Actions';
        theadRow.appendChild(th);
      }
      const tbody = card.querySelector('tbody');
      if (tbody && invs.length) {
        tbody.innerHTML = invs.map(iv => {
          const isPaid = String(iv.statut_reglement || '').toUpperCase() === 'PAYÉE';
          const safeNum = String(iv.num_facture || '').replace(/'/g, "\\'");
          return `<tr>
            <td>${!isPaid ? `<input type="checkbox" class="v80-inv-chk" value="${iv.id}" style="width:auto">` : '✔'}</td>
            <td><b>${_v87Esc(iv.num_facture)}</b></td>
            <td>${_v87Esc(iv.date_facture)}</td>
            <td>${_v87Esc(iv.categorie)}</td>
            <td class="num"><b>${fmt(iv.montant_ttc)}</b></td>
            <td><span class="bdg ${isPaid ? 'bdg-ok' : 'bdg-warn'}">${_v87Esc(iv.statut_reglement)}</span></td>
            <td>${_v87Esc(iv.ref_paiement || '-')}</td>
            <td>${_v87Esc(iv.observation || '')}</td>
            <td style="white-space:nowrap">
              <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="v87OpenEditInvoiceModal(${iv.id})">✏ Modifier</button>
              <button type="button" class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v87DeleteInvoice(${iv.id}, '${safeNum}')">🗑 Supprimer</button>
            </td>
          </tr>`;
        }).join('');
      }
    } catch (e) {}
  };

  if (_origRender86) {
    const _baseRender = _origRender86;
    const targetFn = async function() {
      await _baseRender();
      await window.v87EnhanceAccumulatedTable();
    };
    window.v84RenderAccumulatedPanel = targetFn;
    window.v86RenderAccumulatedPanel = targetFn;
  }
})();



// === V91 ENGINE: FIX _v61CaisseEditId REFERENCE IN CAISSE ADMIN 2026 ===
(function() {
  if (typeof window._v61CaisseEditId === 'undefined') {
    window._v61CaisseEditId = null;
  }
})();




// === V130 ENGINE: DEDICATED CLEAN & FAST ÉTAT & PAIEMENTS FOURNISSEURS ===
(function() {
  const st130 = document.createElement('style');
  st130.id = 'v130-ef-css';
  st130.textContent = `
    .v130-th-wrap { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .v130-th-sort { cursor: pointer; }
    .v130-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 5px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42);
      background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10.5px; cursor: pointer; line-height: 1.2;
    }
    .v130-th-flt:hover, .v130-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v130ColMenu {
      position: fixed; z-index: 12200; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 290px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v130-dd-list {
      max-height: 215px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v130-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v130-dd-item:hover { background: #EFF6FF; }
    .v130-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st130);

  let _efData = null;
  // Filter state per table: { brs: { colKey: Set }, pays: { colKey: Set }, invs: { colKey: Set } }
  let _efFilters = { brs: {}, pays: {}, invs: {} };
  let _efSort = {
    brs: { key: 'date_br', dir: -1 },
    pays: { key: 'date_paiement', dir: -1 },
    invs: { key: 'date_facture', dir: -1 }
  };
  let _efMenuCtx = null; // { tblKey, colKey, label, values }

  const EF_SCHEMAS = {
    brs: [
      { key: 'num_br', label: 'N° BR', type: 'ref' },
      { key: 'date_br', label: 'Date', type: 'date' },
      { key: 'total_ttc', label: 'TTC (DA)', type: 'num' },
      { key: 'statut_validation', label: 'Validation', type: 'status' },
      { key: 'statut_paiement', label: 'Paiement', type: 'status' }
    ],
    pays: [
      { key: 'num_paiement', label: 'N° Paiement', type: 'ref' },
      { key: 'date_paiement', label: 'Date', type: 'date' },
      { key: 'montant', label: 'Montant (DA)', type: 'num' },
      { key: 'mode_paiement', label: 'Mode', type: 'cat' },
      { key: 'br_couverts', label: 'BR Couverts', type: 'ref' }
    ],
    invs: [
      { key: 'num_facture', label: 'N° Facture', type: 'ref' },
      { key: 'date_facture', label: 'Date', type: 'date' },
      { key: 'categorie', label: 'Rubrique', type: 'cat' },
      { key: 'montant_ttc', label: 'Montant TTC (DA)', type: 'num' },
      { key: 'statut_reglement', label: 'Statut', type: 'status' },
      { key: 'ref_paiement', label: 'Réf. Paiement', type: 'ref' },
      { key: 'observation', label: 'Observation', type: 'text' }
    ]
  };

  function _efValStr(row, col) {
    const raw = row[col.key];
    if (col.type === 'num') return fmt(Number(raw || 0));
    const s = String(raw ?? '').trim();
    return s || '-';
  }

  function _efParseDateNum(s) {
    const m = String(s || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? Number(m[3] + m[2] + m[1]) : 0;
  }

  function _efGetFilteredRows(tblKey) {
    if (!_efData) return [];
    const src = tblKey === 'brs' ? (_efData.brs || []) : (tblKey === 'pays' ? (_efData.paiements || []) : (_efData.factures_fournisseur || []));
    const cols = EF_SCHEMAS[tblKey];
    const fMap = _efFilters[tblKey] || {};

    let rows = src.filter(r => {
      for (const c of cols) {
        const set = fMap[c.key];
        if (set && set.size > 0) {
          if (!set.has(_efValStr(r, c))) return false;
        }
      }
      return true;
    });

    const st = _efSort[tblKey];
    if (st && st.key) {
      const colSpec = cols.find(c => c.key === st.key);
      rows = rows.slice().sort((a, b) => {
        if (colSpec && colSpec.type === 'num') {
          return (Number(a[st.key] || 0) - Number(b[st.key] || 0)) * st.dir;
        }
        if (colSpec && colSpec.type === 'date') {
          return (_efParseDateNum(a[st.key]) - _efParseDateNum(b[st.key])) * st.dir;
        }
        return String(a[st.key] ?? '').localeCompare(String(b[st.key] ?? ''), 'fr', { numeric: true }) * st.dir;
      });
    }
    return rows;
  }

  window.v130SortEFTable = function(tblKey, colKey) {
    const st = _efSort[tblKey];
    if (!st) return;
    if (st.key === colKey) st.dir *= -1;
    else { st.key = colKey; st.dir = 1; }
    _v130RenderAllTables();
  };

  window.v130ResetEFFilters = function(tblKey) {
    if (tblKey) _efFilters[tblKey] = {};
    else _efFilters = { brs: {}, pays: {}, invs: {} };
    _v130RenderAllTables();
  };

  window.v130OpenEFColMenu = function(tblKey, colKey, btnEl) {
    let menu = document.getElementById('v130ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v130ColMenu';
      document.body.appendChild(menu);
    }
    if (_efMenuCtx && _efMenuCtx.tblKey === tblKey && _efMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _efMenuCtx = null;
      return;
    }

    const col = EF_SCHEMAS[tblKey].find(c => c.key === colKey);
    const src = tblKey === 'brs' ? (_efData?.brs || []) : (tblKey === 'pays' ? (_efData?.paiements || []) : (_efData?.factures_fournisseur || []));
    const distinct = Array.from(new Set(src.map(r => _efValStr(r, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = (_efFilters[tblKey] && _efFilters[tblKey][colKey]) ? _efFilters[tblKey][colKey] : new Set();

    _efMenuCtx = { tblKey, colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v130ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v130MenuSearch" placeholder="Rechercher dans la liste..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v130-dd-list" id="v130MenuItems">
        ${distinct.length ? distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v130-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('') : '<div style="color:#64748B;padding:6px">Aucune valeur</div>'}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v130ClearEFCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v130ApplyEFCol()">Appliquer</button>
      </div>
    `;

    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 310, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v130MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v130-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v130ApplyEFCol = function() {
    const menu = document.getElementById('v130ColMenu');
    if (!menu || !_efMenuCtx) return;
    const { tblKey, colKey, values } = _efMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v130MenuItems input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (!_efFilters[tblKey]) _efFilters[tblKey] = {};
    if (chosen.size > 0) _efFilters[tblKey][colKey] = chosen;
    else delete _efFilters[tblKey][colKey];
    menu.style.display = 'none';
    _efMenuCtx = null;
    _v130RenderAllTables();
  };

  window.v130ClearEFCol = function() {
    const menu = document.getElementById('v130ColMenu');
    if (_efMenuCtx && _efFilters[_efMenuCtx.tblKey]) {
      delete _efFilters[_efMenuCtx.tblKey][_efMenuCtx.colKey];
      _v130RenderAllTables();
    }
    if (menu) menu.style.display = 'none';
    _efMenuCtx = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v130ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v130ColMenu') || e.target.closest('.v130-th-flt')) return;
    menu.style.display = 'none';
    _efMenuCtx = null;
  }, true);

  function _v130BuildThead(tblKey, prefixCols = '', suffixCols = '') {
    const cols = EF_SCHEMAS[tblKey];
    const fMap = _efFilters[tblKey] || {};
    const st = _efSort[tblKey] || {};
    return `<tr>${prefixCols}${cols.map(c => {
      const fCnt = (fMap[c.key] && fMap[c.key].size) ? fMap[c.key].size : 0;
      const arrow = st.key === c.key ? (st.dir === 1 ? '▲' : '▼') : '⇅';
      return `<th class="${c.type === 'num' ? 'num' : ''}">
        <span class="v130-th-wrap">
          <span class="v130-th-sort" onclick="v130SortEFTable('${tblKey}','${c.key}')">${c.label} ${arrow}</span>
          <button type="button" class="v130-th-flt ${fCnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v130OpenEFColMenu('${tblKey}','${c.key}',this)">${fCnt > 0 ? `▾(${fCnt})` : '▾'}</button>
        </span>
      </th>`;
    }).join('')}${suffixCols}</tr>`;
  }

  function _v130RenderAllTables() {
    if (!_efData) return;

    // 1. BRs Table
    const brHead = document.getElementById('v130BrHead');
    const brBody = document.getElementById('v130BrBody');
    const brRows = _efGetFilteredRows('brs');
    const brCntEl = document.getElementById('v130BrCnt');
    if (brCntEl) brCntEl.textContent = `${brRows.length} / ${(_efData.brs || []).length}`;
    if (brHead) brHead.innerHTML = _v130BuildThead('brs');
    if (brBody) {
      brBody.innerHTML = brRows.length ? brRows.map(b => {
        const sv = String(b.statut_validation || '');
        const sp = String(b.statut_paiement || '');
        return `<tr>
          <td><b>${b.num_br || ''}</b></td>
          <td>${b.date_br || '-'}</td>
          <td class="num"><b>${fmt(b.total_ttc)}</b></td>
          <td><span class="bdg ${sv.includes('FEU') || sv.includes('VALID') ? 'bdg-ok' : 'bdg-warn'}">${sv || 'EN ATTENTE'}</span></td>
          <td><span class="bdg ${sp === 'PAYÉ' ? 'bdg-ok' : 'bdg-err'}">${sp || 'NON PAYÉ'}</span></td>
        </tr>`;
      }).join('') : '<tr><td colspan="5" class="ctr" style="color:#64748B">Aucun Bon de Réception</td></tr>';
    }

    // 2. Paiements Table
    const payHead = document.getElementById('v130PayHead');
    const payBody = document.getElementById('v130PayBody');
    const payRows = _efGetFilteredRows('pays');
    const payCntEl = document.getElementById('v130PayCnt');
    if (payCntEl) payCntEl.textContent = `${payRows.length} / ${(_efData.paiements || []).length}`;
    if (payHead) payHead.innerHTML = _v130BuildThead('pays');
    if (payBody) {
      payBody.innerHTML = payRows.length ? payRows.map(p => `<tr>
        <td><b>${p.num_paiement || ''}</b></td>
        <td>${p.date_paiement || '-'}</td>
        <td class="num"><b>${fmt(p.montant)}</b></td>
        <td>${p.mode_paiement || '-'}</td>
        <td>${p.br_couverts || '-'}</td>
      </tr>`).join('') : '<tr><td colspan="5" class="ctr" style="color:#64748B">Aucun paiement enregistré</td></tr>';
    }

    // 3. Factures Reçues à Payer / Cumulées Table
    const invHead = document.getElementById('v130InvHead');
    const invBody = document.getElementById('v130InvBody');
    const invRows = _efGetFilteredRows('invs');
    const invCntEl = document.getElementById('v130InvCnt');
    if (invCntEl) invCntEl.textContent = `${invRows.length} / ${(_efData.factures_fournisseur || []).length}`;
    if (invHead) invHead.innerHTML = _v130BuildThead('invs', '<th style="width:36px">Sel.</th>', '<th>Action</th>');
    if (invBody) {
      invBody.innerHTML = invRows.length ? invRows.map(iv => {
        const isPaid = String(iv.statut_reglement || '').toUpperCase() === 'PAYÉE';
        const safeNum = String(iv.num_facture || '').replace(/'/g, "\\'");
        return `<tr>
          <td class="ctr">${!isPaid ? `<input type="checkbox" class="v80-inv-chk" value="${iv.id}" style="width:auto">` : '✔'}</td>
          <td><b>${iv.num_facture || ''}</b></td>
          <td>${iv.date_facture || '-'}</td>
          <td>${iv.categorie || '-'}</td>
          <td class="num"><b>${fmt(iv.montant_ttc)}</b></td>
          <td><span class="bdg ${isPaid ? 'bdg-ok' : 'bdg-warn'}">${iv.statut_reglement || 'EN ATTENTE'}</span></td>
          <td>${iv.ref_paiement || '-'}</td>
          <td>${iv.observation || ''}</td>
          <td style="white-space:nowrap">
            ${typeof v87OpenEditInvoiceModal === 'function' ? `<button type="button" class="btn btn-ghost btn-sm" onclick="v87OpenEditInvoiceModal(${iv.id})">Éditer</button>` : ''}
            ${typeof v87DeleteInvoice === 'function' ? `<button type="button" class="btn btn-danger btn-sm" onclick="v87DeleteInvoice(${iv.id}, '${safeNum}')">🗑</button>` : ''}
          </td>
        </tr>`;
      }).join('') : '<tr><td colspan="9" class="ctr" style="color:#64748B">Aucune facture reçue enregistrée pour ce fournisseur</td></tr>';
    }
  }

  // Override viewEtatFournisseur & loadEF cleanly (replaces stacked V80/V84/V86/V87 wrappers)
  window.viewEtatFournisseur = async function(initNom = null) {
    const list = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.fournisseurs) && CACHE.fournisseurs.length)
      ? CACHE.fournisseurs
      : await api('/api/fournisseurs');
    if (typeof CACHE !== 'undefined') CACHE.fournisseurs = list;

    const sortedFourns = list.slice().sort((a, b) => String(a.nom || '').localeCompare(String(b.nom || ''), 'fr'));
    const sel = initNom || (sortedFourns[0]?.nom || '');
    const modes = (typeof BOOT !== 'undefined' && BOOT.params && Array.isArray(BOOT.params.MODE_PAIEMENT))
      ? BOOT.params.MODE_PAIEMENT
      : ['CHÈQUE', 'VIREMENT BANCAIRE', 'ESPÈCES'];

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>État &amp; Paiements Fournisseur (Finance)</h1>
          <div class="sub">Suivi des achats (BR), factures reçues à payer et règlements fournisseurs</div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-gold" onclick="const n=document.getElementById('efNom').value; if(n) printDoc('ETAT_FRN',n); else toast('Choisissez un fournisseur',true)">Imprimer État A4</button>
        </div>
      </div>

      <div class="card">
        <div class="form-grid">
          <div style="grid-column:span 2">
            <label>CHOISIR UN FOURNISSEUR *</label>
            <select id="efNom" onchange="loadEF()">
              ${sortedFourns.map(f => {
                const n = String(f.nom || '').trim();
                return `<option value="${n.replace(/"/g, '&quot;')}" ${n.toUpperCase() === String(sel).toUpperCase() ? 'selected' : ''}>${n}</option>`;
              }).join('')}
            </select>
          </div>
          <div><label>MONTANT À PAYER (DA)</label><input type="number" step="any" id="efMnt" value="0"></div>
          <div><label>MODE PAIEMENT</label><select id="efMode">${modes.map(m => `<option>${m}</option>`).join('')}</select></div>
          <div><label>RÉF. (N° CHÈQUE / VIR)</label><input type="text" id="efRef" value="-"></div>
          <div><label>N° BR COUVERTS</label><input type="text" id="efBRs" value="AVANCE SUR COMPTE"></div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-gold" onclick="runSmartPay()">Paiement Intelligent (BR Feu Vert)</button>
          <button type="button" class="btn btn-success" onclick="savePayFourn()">Enregistrer le Paiement</button>
          <button type="button" class="btn btn-primary" onclick="if(typeof v80AddSupplierInvoiceModal==='function') v80AddSupplierInvoiceModal(document.getElementById('efNom').value)">Enregistrer Facture Reçue (Fournisseur)</button>
        </div>
      </div>

      <div id="efBox"></div>
    `;

    await loadEF();
  };

  window.loadEF = async function() {
    const nom = (document.getElementById('efNom')?.value || '').trim();
    const box = document.getElementById('efBox');
    if (!nom || !box) return;

    _efFilters = { brs: {}, pays: {}, invs: {} };
    _efData = await api(`/api/etat_fournisseur?nom=${encodeURIComponent(nom)}`);

    const invs = _efData.factures_fournisseur || [];
    const unpaidTot = invs
      .filter(x => String(x.statut_reglement || '').toUpperCase() !== 'PAYÉE')
      .reduce((s, x) => s + Number(x.montant_ttc || 0), 0);

    box.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-lbl">Total Achats TTC</div><div class="k-val">${fmt(_efData.total_achats)} DA</div></div>
        <div class="kpi green"><div class="k-lbl">Total Payé</div><div class="k-val">${fmt(_efData.total_paye)} DA</div></div>
        <div class="kpi red"><div class="k-lbl">Reste à Payer</div><div class="k-val">${fmt(_efData.reste_a_payer)} DA</div></div>
        <div class="kpi gold"><div class="k-lbl">Notre Avoir / Avance</div><div class="k-val">${fmt(_efData.avoir)} DA</div></div>
      </div>

      <div class="split">
        <div class="card">
          <h3>Bons de Réception (<span id="v130BrCnt">${(_efData.brs || []).length}</span>)
            <button type="button" class="btn btn-ghost btn-sm" onclick="v130ResetEFFilters('brs')">Reset filtres</button>
          </h3>
          <div class="tbl-wrap" style="max-height:310px">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead id="v130BrHead"></thead>
              <tbody id="v130BrBody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3>Historique Paiements (<span id="v130PayCnt">${(_efData.paiements || []).length}</span>)
            <button type="button" class="btn btn-ghost btn-sm" onclick="v130ResetEFFilters('pays')">Reset filtres</button>
          </h3>
          <div class="tbl-wrap" style="max-height:310px">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead id="v130PayHead"></thead>
              <tbody id="v130PayBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card" id="v80FournInvoicesCard" style="margin-top:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <div>
            <h3 style="margin:0">Factures Reçues à Payer / Cumulées (<span id="v130InvCnt">${invs.length}</span>)</h3>
            <div style="font-size:11.5px;color:#64748B">Non payées cumulées : <b style="color:#B91C1C">${fmt(unpaidTot)} DA</b></div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" onclick="v130ResetEFFilters('invs')">Reset filtres</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="if(typeof v80AddSupplierInvoiceModal==='function') v80AddSupplierInvoiceModal(document.getElementById('efNom').value)">+ Enregistrer Facture Reçue</button>
            <button type="button" class="btn btn-success btn-sm" onclick="if(typeof v80PaySelectedInvoices==='function') v80PaySelectedInvoices()">Payer la sélection</button>
          </div>
        </div>
        <div class="tbl-wrap" style="max-height:280px">
          <table class="dt" data-v38-custom="1" data-sort-init="1">
            <thead id="v130InvHead"></thead>
            <tbody id="v130InvBody"></tbody>
          </table>
        </div>
      </div>
    `;

    _v130RenderAllTables();
  };
})();






// === V155 ENGINE: ÉTAPE 4 — SOUS-TRAITANTS, FOURNISSEURS & ÉTAT PAIEMENTS (FILTRES MULTI-CHOIX, RECHERCHE, LIGNE FIXE & COLONNES) ===
(function() {
  const st155 = document.createElement('style');
  st155.id = 'v155-step4-css';
  st155.textContent = `
    .v155-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 7px 9px; margin-bottom: 8px;
    }
    .v155-bar input[type="text"] {
      flex: 1; min-width: 180px; padding: 5px 9px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 11.8px; background: #FFFFFF;
    }
    .v155-toggle {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.3px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v155-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v155-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 7px 9px; margin-bottom: 8px;
    }
    .v155-col-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .v155-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v155-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v155-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v155-pin {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 10px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.3px; font-weight: 700; color: #78350F;
    }
    .v155-pin.top { margin-bottom: 5px; }
    .v155-pin.bot { margin-top: 5px; }
    .v155-th-wrap { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .v155-th-sort { cursor: pointer; }
    .v155-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 4px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10px; cursor: pointer; line-height: 1.2;
    }
    .v155-th-flt:hover, .v155-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v155ColMenu {
      position: fixed; z-index: 12800; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v155-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v155-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v155-dd-item:hover { background: #EFF6FF; }
    .v155-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v155-sel > td { background: #FEF3C7 !important; border-top: 1.5px solid #D97706 !important; border-bottom: 1.5px solid #D97706 !important; }
    .v155-match > td { background: #EFF6FF !important; }
  `;
  document.head.appendChild(st155);

  function _norm155(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function _enhanceTableWithControls(tbl, opts) {
    if (!tbl || tbl.dataset.v155Init === '1') return;
    const tbody = tbl.querySelector('tbody');
    const thead = tbl.querySelector('thead');
    if (!tbody || !thead) return;
    const rawRows = Array.from(tbody.querySelectorAll('tr')).filter(tr => !(tr.children.length === 1 && tr.children[0].hasAttribute('colspan')));
    if (!rawRows.length) return;

    tbl.dataset.v155Init = '1';
    tbl.dataset.v38Custom = '1';
    tbl.dataset.sortInit = '1';

    const ths = Array.from(thead.querySelectorAll('th'));
    const cols = ths.map((th, idx) => ({
      idx,
      label: th.textContent.replace(/[⇅▲▼▾]/g, '').trim() || `Col ${idx + 1}`,
      isNum: th.classList.contains('num'),
      sticky: idx === 0,
      visible: true
    }));

    const state = {
      filters: {},
      sort: { key: -1, dir: 1 },
      q: '',
      doFilter: true,
      selIdx: -1
    };

    const rowData = rawRows.map((tr, rIdx) => {
      const cells = Array.from(tr.children).map(td => td.innerHTML);
      const texts = Array.from(tr.children).map(td => (td.textContent || '').trim());
      let numVal = 0;
      for (let i = texts.length - 1; i >= 0; i--) {
        const cleaned = texts[i].replace(/[^\d,.-]/g, '').replace(/\s+/g, '').replace(',', '.');
        const n = parseFloat(cleaned);
        if (!isNaN(n) && isFinite(n)) { numVal = n; break; }
      }
      return { rIdx, tr, cells, texts, numVal };
    });

    const wrap = tbl.parentElement;
    const uid = 'v155_' + Math.random().toString(36).slice(2, 8);
    if (wrap) wrap.id = uid + '_wrap';

    const topPin = document.createElement('div');
    topPin.className = 'v155-pin top';
    const botPin = document.createElement('div');
    botPin.className = 'v155-pin bot';

    const sBar = document.createElement('div');
    sBar.className = 'v155-bar';
    sBar.innerHTML = `
      <input type="text" placeholder="Recherche intelligente (${opts.title || 'Table'})..." class="${uid}_q">
      <label class="v155-toggle"><input type="checkbox" checked class="${uid}_flt"><span>Filtrer (sinon surligner)</span></label>
      <button type="button" class="btn btn-primary btn-sm ${uid}_colbtn">Colonnes</button>
      <button type="button" class="btn btn-ghost btn-sm ${uid}_rst">Reset</button>
    `;

    const cPanel = document.createElement('div');
    cPanel.className = 'v155-col-panel';
    cPanel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:11.5px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm ${uid}_allcols">Tout afficher</button></div><div class="v155-col-chips ${uid}_chips"></div>`;

    const sumBar = document.createElement('div');
    sumBar.style.cssText = 'font-size:11.5px;color:#1E293B;margin-bottom:6px;';

    if (wrap && wrap.parentNode) {
      wrap.parentNode.insertBefore(sBar, wrap);
      sBar.insertAdjacentElement('afterend', cPanel);
      cPanel.insertAdjacentElement('afterend', sumBar);
      sumBar.insertAdjacentElement('afterend', topPin);
      wrap.insertAdjacentElement('afterend', botPin);
    }

    function updatePins() {
      if (state.selIdx < 0 || !wrap) {
        topPin.style.display = 'none';
        botPin.style.display = 'none';
        return;
      }
      const curTr = tbody.querySelector(`tr[data-v155-r="${state.selIdx}"]`);
      if (!curTr) {
        topPin.style.display = 'none';
        botPin.style.display = 'none';
        return;
      }
      const item = rowData.find(x => x.rIdx === state.selIdx);
      const wRect = wrap.getBoundingClientRect();
      const rRect = curTr.getBoundingClientRect();
      const lbl = item ? item.texts.slice(0, 3).join(' — ') : '';
      if (rRect.bottom < wRect.top + 24) {
        topPin.style.display = 'flex';
        topPin.innerHTML = `<span>Ligne sélectionnée (au-dessus) : <b>${lbl}</b></span><button type="button" class="btn btn-primary btn-sm">Revenir</button>`;
        topPin.querySelector('button').onclick = () => { curTr.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(updatePins, 120); };
      } else topPin.style.display = 'none';

      if (rRect.top > wRect.bottom - 10) {
        botPin.style.display = 'flex';
        botPin.innerHTML = `<span>Ligne sélectionnée (en dessous) : <b>${lbl}</b></span><button type="button" class="btn btn-primary btn-sm">Revenir</button>`;
        botPin.querySelector('button').onclick = () => { curTr.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(updatePins, 120); };
      } else botPin.style.display = 'none';
    }

    function renderChips() {
      const box = cPanel.querySelector(`.${uid}_chips`);
      if (!box) return;
      box.innerHTML = cols.map((c, i) => `<label class="v155-chip ${c.visible ? 'on' : ''}">
        <input type="checkbox" ${c.visible ? 'checked' : ''}><span>${c.label}${c.sticky ? ' (Fixe)' : ''}</span>
      </label>`).join('');
      box.querySelectorAll('input[type="checkbox"]').forEach((chk, i) => {
        chk.onchange = () => { cols[i].visible = chk.checked; renderChips(); redraw(); };
      });
    }

    function openMenu(colIdx, btn) {
      let menu = document.getElementById('v155ColMenu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'v155ColMenu';
        document.body.appendChild(menu);
      }
      const distinct = Array.from(new Set(rowData.map(r => r.texts[colIdx] || '-'))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
      const curSet = state.filters[colIdx] || new Set();
      menu.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
          <b>Filtre : ${cols[colIdx].label}</b>
          <button type="button" class="v38-rst" onclick="document.getElementById('v155ColMenu').style.display='none'">✕</button>
        </div>
        <input type="text" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
        <div class="v155-dd-list">
          ${distinct.map((v, i) => `<label class="v155-dd-item"><input type="checkbox" value="${i}" ${curSet.has(v) ? 'checked' : ''}><span>${v.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span></label>`).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;gap:6px">
          <button type="button" class="btn btn-ghost btn-sm v155_clr">Effacer</button>
          <button type="button" class="btn btn-primary btn-sm v155_app">Appliquer</button>
        </div>
      `;
      const rect = btn.getBoundingClientRect();
      menu.style.left = Math.min(window.innerWidth - 300, Math.max(10, rect.left)) + 'px';
      menu.style.top = Math.min(window.innerHeight - 295, rect.bottom + 4) + 'px';
      menu.style.display = 'block';

      const sInp = menu.querySelector('input[type="text"]');
      if (sInp) {
        sInp.focus();
        sInp.oninput = () => {
          const q = sInp.value.trim().toLowerCase();
          menu.querySelectorAll('.v155-dd-item').forEach(lbl => {
            lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
          });
        };
      }
      menu.querySelector('.v155_app').onclick = () => {
        const chosen = new Set();
        menu.querySelectorAll('.v155-dd-list input[type="checkbox"]:checked').forEach(chk => {
          const v = distinct[Number(chk.value)];
          if (v !== undefined) chosen.add(v);
        });
        if (chosen.size > 0) state.filters[colIdx] = chosen;
        else delete state.filters[colIdx];
        menu.style.display = 'none';
        redraw();
      };
      menu.querySelector('.v155_clr').onclick = () => {
        delete state.filters[colIdx];
        menu.style.display = 'none';
        redraw();
      };
    }

    function matchesQ(r) {
      const q = _norm155(state.q);
      if (!q) return true;
      const toks = q.split(' ').filter(Boolean);
      const hay = _norm155(r.texts.join(' '));
      return toks.every(t => hay.includes(t));
    }

    function redraw() {
      const visCols = cols.filter(c => c.visible);
      thead.innerHTML = `<tr>${visCols.map(c => {
        const cnt = (state.filters[c.idx] && state.filters[c.idx].size) ? state.filters[c.idx].size : 0;
        const arr = state.sort.key === c.idx ? (state.sort.dir === 1 ? '▲' : '▼') : '⇅';
        const stStyle = c.sticky ? 'position:sticky;left:0;z-index:8;background:#1B263B;color:#FFF' : '';
        return `<th class="${c.isNum ? 'num' : ''}" style="${stStyle}">
          <span class="v155-th-wrap">
            <span class="v155-th-sort">${c.label} ${arr}</span>
            <button type="button" class="v155-th-flt ${cnt > 0 ? 'active' : ''}">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}</tr>`;

      thead.querySelectorAll('.v155-th-sort').forEach((el, i) => {
        const cIdx = visCols[i].idx;
        el.onclick = () => {
          if (state.sort.key === cIdx) state.sort.dir *= -1;
          else { state.sort.key = cIdx; state.sort.dir = 1; }
          redraw();
        };
      });
      thead.querySelectorAll('.v155-th-flt').forEach((btn, i) => {
        const cIdx = visCols[i].idx;
        btn.onclick = (e) => { e.stopPropagation(); openMenu(cIdx, btn); };
      });

      let filtered = rowData.filter(r => {
        for (const [kStr, set] of Object.entries(state.filters)) {
          const cIdx = Number(kStr);
          if (set && set.size > 0 && !set.has(r.texts[cIdx] || '-')) return false;
        }
        if (state.q && state.doFilter && !matchesQ(r)) return false;
        return true;
      });

      if (state.sort.key >= 0) {
        const k = state.sort.key;
        filtered.sort((a, b) => String(a.texts[k] || '').localeCompare(String(b.texts[k] || ''), 'fr', { numeric: true }) * state.sort.dir);
      }

      const calcRows = (state.q && !state.doFilter) ? filtered.filter(matchesQ) : filtered;
      const totNum = calcRows.reduce((s, r) => s + Number(r.numVal || 0), 0);
      sumBar.innerHTML = `Lignes affichées : <b>${calcRows.length} / ${rowData.length}</b> &nbsp;|&nbsp; Total Montants / Soldes : <b>${fmt(totNum)} DA</b>`;

      tbody.innerHTML = filtered.map(r => {
        const isSel = state.selIdx === r.rIdx;
        const isMatch = (state.q && !state.doFilter) && matchesQ(r);
        const cls = [isSel ? 'v155-sel' : '', isMatch ? 'v155-match' : ''].filter(Boolean).join(' ');
        const tds = visCols.map(c => {
          const stTd = c.sticky ? 'position:sticky;left:0;z-index:4;background:#FFF;box-shadow:2px 0 5px -2px rgba(15,23,42,0.14)' : '';
          return `<td class="${c.isNum ? 'num' : ''}" style="${stTd}">${r.cells[c.idx] || ''}</td>`;
        }).join('');
        return `<tr data-v155-r="${r.rIdx}" class="${cls}" style="cursor:pointer">${tds}</tr>`;
      }).join('');

      tbody.querySelectorAll('tr[data-v155-r]').forEach(tr => {
        tr.onclick = () => {
          state.selIdx = Number(tr.getAttribute('data-v155-r'));
          // Trigger any row button action like Éditer or Règlement if clicked on row
          redraw();
          updatePins();
        };
      });
      updatePins();
    }

    sBar.querySelector(`.${uid}_q`).oninput = (e) => { state.q = e.target.value; redraw(); };
    sBar.querySelector(`.${uid}_flt`).onchange = (e) => { state.doFilter = e.target.checked; redraw(); };
    sBar.querySelector(`.${uid}_colbtn`).onclick = () => {
      cPanel.style.display = cPanel.style.display === 'block' ? 'none' : 'block';
      if (cPanel.style.display === 'block') renderChips();
    };
    const allColsBtn = cPanel.querySelector(`.${uid}_allcols`); if (allColsBtn) allColsBtn.onclick = () => { cols.forEach(c => c.visible = true); renderChips(); redraw(); };
    sBar.querySelector(`.${uid}_rst`).onclick = () => {
      state.filters = {}; state.q = '';
      sBar.querySelector(`.${uid}_q`).value = '';
      redraw();
    };
    if (wrap) wrap.addEventListener('scroll', updatePins, { passive: true });
    window.addEventListener('scroll', updatePins, { passive: true });
    redraw();
  }

  function _applyStep4Enhancements(pageTitle) {
    document.querySelectorAll('#mainView table.dt').forEach(tbl => {
      _enhanceTableWithControls(tbl, { title: pageTitle });
    });
  }

  if (typeof window.viewSousTraitants === 'function') {
    const _oST = window.viewSousTraitants;
    window.viewSousTraitants = async function() { await _oST(); _applyStep4Enhancements('Sous-Traitants'); };
  }
  if (typeof window.viewFournisseurs === 'function') {
    const _oFR = window.viewFournisseurs;
    window.viewFournisseurs = async function() { await _oFR(); _applyStep4Enhancements('Fournisseurs'); };
  }
  if (typeof window.viewEtatFournisseur === 'function') {
    const _oEF = window.viewEtatFournisseur;
    window.viewEtatFournisseur = async function(initNom = null) { await _oEF(initNom); _applyStep4Enhancements('État & Paiements Fourn.'); };
  }

  document.addEventListener('click', e => {
    const menu = document.getElementById('v155ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v155ColMenu') || e.target.closest('.v155-th-flt')) return;
    menu.style.display = 'none';
  }, true);
})();




// === V159 ENGINE: REFONTE CAISSE ADMIN EN 3 VOLETS (CAISSE GÉNÉRALE + AVANCES EMPLOYÉS AUTO-PAIE + RÉGIE MAGASINIER / ÉCONOME) ===
(function() {
  const st159 = document.createElement('style');
  st159.id = 'v159-caisse-css';
  st159.textContent = `
    .v159-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .v159-tab {
      padding: 8px 14px; border-radius: 8px; border: 1px solid #CBD5E1;
      background: #FFFFFF; color: #1E293B; font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .v159-tab.active { background: #1B263B; color: #FFFFFF; border-color: #1B263B; }
    .v159-kpi-row {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 10px; margin-bottom: 12px;
    }
    .v159-kpi {
      background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 9px; padding: 10px 12px;
    }
    .v159-kpi .lbl { font-size: 11px; color: #64748B; font-weight: 700; text-transform: uppercase; }
    .v159-kpi .val { font-size: 16px; font-weight: 800; color: #0F172A; margin-top: 3px; }
  `;
  document.head.appendChild(st159);

  let _caisseTab159 = 'generale';
  let _caisseGenList = [];
  let _avancesEmpList = [];
  let _magOpsList = [];
  let _editAvanceId = null;
  let _editMagOpId = null;
  let _editGenId = null;

  function _esc159(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function _today159() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  window.v159SwitchCaisseTab = function(tab) {
    _caisseTab159 = tab;
    _renderCaisseV159();
  };

  window.v159ResetGenForm = function() {
    _editGenId = null;
    if (document.getElementById('v159GenDt')) document.getElementById('v159GenDt').value = _today159();
    if (document.getElementById('v159GenDes')) document.getElementById('v159GenDes').value = '';
    if (document.getElementById('v159GenDep')) document.getElementById('v159GenDep').value = 0;
    if (document.getElementById('v159GenRec')) document.getElementById('v159GenRec').value = 0;
    if (document.getElementById('v159GenObs')) document.getElementById('v159GenObs').value = '';
  };

  window.v159EditGen = function(id) {
    const r = _caisseGenList.find(x => Number(x.id) === Number(id));
    if (!r) return;
    _editGenId = r.id;
    if (document.getElementById('v159GenDt')) document.getElementById('v159GenDt').value = r.date_op || '';
    if (document.getElementById('v159GenDes')) document.getElementById('v159GenDes').value = r.designation || '';
    if (document.getElementById('v159GenDep')) document.getElementById('v159GenDep').value = r.depense || 0;
    if (document.getElementById('v159GenRec')) document.getElementById('v159GenRec').value = r.recette || 0;
    if (document.getElementById('v159GenObs')) document.getElementById('v159GenObs').value = r.observation || '';
  };

  window.v159SaveGen = async function() {
    const des = (document.getElementById('v159GenDes')?.value || '').trim();
    if (!des) return toast('Désignation obligatoire', true);
    try {
      await api('/api/admin/caisse', 'POST', {
        id: _editGenId,
        date_op: document.getElementById('v159GenDt')?.value || _today159(),
        designation: des,
        depense: Number(document.getElementById('v159GenDep')?.value || 0),
        recette: Number(document.getElementById('v159GenRec')?.value || 0),
        observation: document.getElementById('v159GenObs')?.value || ''
      });
      toast('Opération enregistrée');
      _editGenId = null;
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message || 'Erreur', true); }
  };

  window.v159DelGen = async function(id) {
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer cette opération ?', 'Confirmer la suppression de cette ligne de caisse ?', 'danger')
      : confirm('Supprimer cette opération ?');
    if (!ok) return;
    await api('/api/admin/caisse/delete', 'POST', { id });
    toast('Opération supprimée');
    await window.viewCaisseAdmin_v49();
  };

  // --- TAB 2: AVANCES, ACOMPTES & SERVICES EMPLOYÉS ---
  window.v159ResetAvanceForm = function() {
    _editAvanceId = null;
    if (document.getElementById('v159AvEmp')) document.getElementById('v159AvEmp').value = '';
    if (document.getElementById('v159AvType')) document.getElementById('v159AvType').value = 'AVANCE';
    if (document.getElementById('v159AvDt')) document.getElementById('v159AvDt').value = _today159();
    if (document.getElementById('v159AvMnt')) document.getElementById('v159AvMnt').value = 0;
    if (document.getElementById('v159AvDed')) document.getElementById('v159AvDed').value = 0;
    if (document.getElementById('v159AvObs')) document.getElementById('v159AvObs').value = '';
  };

  window.v159EditAvance = function(id) {
    const r = _avancesEmpList.find(x => Number(x.id) === Number(id));
    if (!r) return;
    _editAvanceId = r.id;
    if (document.getElementById('v159AvEmp')) document.getElementById('v159AvEmp').value = r.nom_complet || '';
    if (document.getElementById('v159AvType')) document.getElementById('v159AvType').value = r.type_avantage || 'AVANCE';
    if (document.getElementById('v159AvDt')) document.getElementById('v159AvDt').value = r.date_op || _today159();
    if (document.getElementById('v159AvMnt')) document.getElementById('v159AvMnt').value = r.montant_total || 0;
    if (document.getElementById('v159AvDed')) document.getElementById('v159AvDed').value = r.montant_deduit || 0;
    if (document.getElementById('v159AvObs')) document.getElementById('v159AvObs').value = r.observation || '';
  };

  window.v159SaveAvance = async function() {
    const nom = (document.getElementById('v159AvEmp')?.value || '').trim();
    const mnt = Number(document.getElementById('v159AvMnt')?.value || 0);
    if (!nom || mnt <= 0) return toast('Employé et montant > 0 obligatoires', true);
    const empObj = (CACHE?.rh || []).find(e => `${e.nom} ${e.prenom}`.trim().toUpperCase() === nom.toUpperCase());
    try {
      await api('/api/avances_employes', 'POST', {
        id: _editAvanceId,
        emp_id: empObj ? empObj.id : 0,
        matricule: empObj ? (empObj.matricule || '') : '',
        nom_complet: nom,
        type_avantage: document.getElementById('v159AvType')?.value || 'AVANCE',
        date_op: document.getElementById('v159AvDt')?.value || _today159(),
        montant_total: mnt,
        montant_deduit: Number(document.getElementById('v159AvDed')?.value || 0),
        observation: document.getElementById('v159AvObs')?.value || ''
      });
      toast('Avance / Service employé enregistré (déduction automatique active sur la Paie)');
      _editAvanceId = null;
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message || 'Erreur', true); }
  };

  window.v159DelAvance = async function(id) {
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer cette avance / service ?', 'Confirmer la suppression de cette écriture ?', 'danger')
      : confirm('Supprimer cette avance ?');
    if (!ok) return;
    await api('/api/avances_employes/delete', 'POST', { id });
    toast('Écriture supprimée');
    if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
    await window.viewCaisseAdmin_v49();
  };

  // --- TAB 3: CAISSE MAGASINIER / ÉCONOME ---
  window.v159ResetMagForm = function() {
    _editMagOpId = null;
    if (document.getElementById('v159MagType')) document.getElementById('v159MagType').value = 'REMISE_ECONOME';
    if (document.getElementById('v159MagDt')) document.getElementById('v159MagDt').value = _today159();
    if (document.getElementById('v159MagPer')) document.getElementById('v159MagPer').value = '';
    if (document.getElementById('v159MagDes')) document.getElementById('v159MagDes').value = '';
    if (document.getElementById('v159MagMnt')) document.getElementById('v159MagMnt').value = 0;
    if (document.getElementById('v159MagRef')) document.getElementById('v159MagRef').value = '';
    if (document.getElementById('v159MagEng')) document.getElementById('v159MagEng').value = '';
    if (document.getElementById('v159MagObs')) document.getElementById('v159MagObs').value = '';
  };

  window.v159EditMagOp = function(id) {
    const r = _magOpsList.find(x => Number(x.id) === Number(id));
    if (!r) return;
    _editMagOpId = r.id;
    if (document.getElementById('v159MagType')) document.getElementById('v159MagType').value = r.type_op || 'DEPENSE_JUSTIF';
    if (document.getElementById('v159MagDt')) document.getElementById('v159MagDt').value = r.date_op || _today159();
    if (document.getElementById('v159MagPer')) document.getElementById('v159MagPer').value = r.periode_label || '';
    if (document.getElementById('v159MagDes')) document.getElementById('v159MagDes').value = r.designation || '';
    if (document.getElementById('v159MagMnt')) document.getElementById('v159MagMnt').value = r.montant || 0;
    if (document.getElementById('v159MagRef')) document.getElementById('v159MagRef').value = r.ref_justif || '';
    if (document.getElementById('v159MagEng')) document.getElementById('v159MagEng').value = r.beneficiaire_engin || '';
    if (document.getElementById('v159MagObs')) document.getElementById('v159MagObs').value = r.observation || '';
  };

  window.v159SaveMagOp = async function() {
    const des = (document.getElementById('v159MagDes')?.value || '').trim();
    const mnt = Number(document.getElementById('v159MagMnt')?.value || 0);
    if (!des || mnt <= 0) return toast('Désignation et montant > 0 obligatoires', true);
    try {
      await api('/api/caisse_magasinier', 'POST', {
        id: _editMagOpId,
        type_op: document.getElementById('v159MagType')?.value || 'DEPENSE_JUSTIF',
        date_op: document.getElementById('v159MagDt')?.value || _today159(),
        periode_label: document.getElementById('v159MagPer')?.value || '',
        designation: des,
        montant: mnt,
        ref_justif: document.getElementById('v159MagRef')?.value || '',
        beneficiaire_engin: document.getElementById('v159MagEng')?.value || '',
        observation: document.getElementById('v159MagObs')?.value || ''
      });
      toast('Opération Régie Magasinier enregistrée');
      _editMagOpId = null;
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message || 'Erreur', true); }
  };

  window.v159DelMagOp = async function(id) {
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer cette opération ?', 'Confirmer la suppression de cette écriture ?', 'danger')
      : confirm('Supprimer cette opération ?');
    if (!ok) return;
    await api('/api/caisse_magasinier/delete', 'POST', { id });
    toast('Opération supprimée');
    if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
    await window.viewCaisseAdmin_v49();
  };

  window.v159CloturerMagPeriode = async function() {
    const per = (document.getElementById('v159MagPer')?.value || _today159()).trim();
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Arrêter et clôturer la période ?', `Clôturer les opérations ouvertes de la régie Magasinier / Économe pour la période « ${per} » ?`, 'warning')
      : confirm(`Clôturer la période ${per} ?`);
    if (!ok) return;
    await api('/api/caisse_magasinier/cloturer', 'POST', { periode_label: per });
    toast(`Période ${per} clôturée`);
    await window.viewCaisseAdmin_v49();
  };

  function _renderCaisseV159() {
    const mv = document.getElementById('mainView');
    if (!mv) return;

    const totRec = _caisseGenList.reduce((s, x) => s + Number(x.recette || 0), 0);
    const totDep = _caisseGenList.reduce((s, x) => s + Number(x.depense || 0), 0);
    const soldeGen = totRec - totDep;

    const totAvAcc = _avancesEmpList.reduce((s, x) => s + Number(x.montant_total || 0), 0);
    const totAvDed = _avancesEmpList.reduce((s, x) => s + Number(x.montant_deduit || 0), 0);
    const totAvReste = _avancesEmpList.reduce((s, x) => s + Number(x.reste_a_deduire || 0), 0);

    const magRemis = _magOpsList.filter(x => x.type_op === 'REMISE_ECONOME').reduce((s, x) => s + Number(x.montant || 0), 0);
    const magJustif = _magOpsList.filter(x => x.type_op === 'DEPENSE_JUSTIF').reduce((s, x) => s + Number(x.montant || 0), 0);
    const magRetour = _magOpsList.filter(x => x.type_op === 'RETOUR_ECONOME').reduce((s, x) => s + Number(x.montant || 0), 0);
    const magReliquat = magRemis - magJustif - magRetour;

    mv.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Caisse Admin, Avances Employés &amp; Régie Magasinier</h1>
          <div class="sub">Gestion séparée : Caisse Générale • Avances/Services déduits sur Paie • Fonds Économe / Magasinier (achats sans facture)</div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CAISSE','2026')">Imprimer État Caisse A4</button>
        </div>
      </div>

      <div class="v159-tabs">
        <button type="button" class="v159-tab ${_caisseTab159==='generale'?'active':''}" onclick="v159SwitchCaisseTab('generale')">1. Caisse Générale (${_caisseGenList.length})</button>
        <button type="button" class="v159-tab ${_caisseTab159==='avances_emp'?'active':''}" onclick="v159SwitchCaisseTab('avances_emp')">2. Avances &amp; Services Employés (${_avancesEmpList.length})</button>
        <button type="button" class="v159-tab ${_caisseTab159==='magasinier'?'active':''}" onclick="v159SwitchCaisseTab('magasinier')">3. Caisse Magasinier / Économe (${_magOpsList.length})</button>
      </div>

      ${_caisseTab159 === 'generale' ? `
        <div class="v159-kpi-row">
          <div class="v159-kpi"><div class="lbl">Total Recettes</div><div class="val" style="color:#15803D">${fmt(totRec)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Total Dépenses</div><div class="val" style="color:#B91C1C">${fmt(totDep)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Solde Caisse Générale</div><div class="val" style="color:#1D4ED8">${fmt(soldeGen)} DA</div></div>
        </div>
        <div class="card">
          <h3>Saisie Opération Caisse Générale</h3>
          <div class="form-grid">
            <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v159GenDt" value="${_today159()}"></div>
            <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v159GenDes" placeholder="Libellé de l'opération..."></div>
            <div><label>DÉPENSE (DA)</label><input type="number" step="any" min="0" id="v159GenDep" value="0"></div>
            <div><label>RECETTE (DA)</label><input type="number" step="any" min="0" id="v159GenRec" value="0"></div>
            <div><label>OBSERVATION</label><input type="text" id="v159GenObs"></div>
          </div>
          <div class="actions" style="margin-top:8px">
            <button type="button" class="btn btn-primary btn-sm" onclick="v159SaveGen()">Enregistrer Opération</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v159ResetGenForm()">Annuler / Vider</button>
          </div>
        </div>
        <div class="card">
          <div class="tbl-wrap" style="max-height:430px"><table class="dt" id="v159GenTbl">
            <thead><tr><th>Date</th><th>Désignation</th><th class="num">Dépense (DA)</th><th class="num">Recette (DA)</th><th>Observation</th><th>Actions</th></tr></thead>
            <tbody>${_caisseGenList.map(c => `<tr onclick="v159EditGen(${c.id})">
              <td>${_esc159(c.date_op)}</td>
              <td><b>${_esc159(c.designation)}</b></td>
              <td class="num" style="color:#B91C1C">${c.depense ? fmt(c.depense) : '-'}</td>
              <td class="num" style="color:#15803D">${c.recette ? fmt(c.recette) : '-'}</td>
              <td>${_esc159(c.observation || '')}</td>
              <td onclick="event.stopPropagation()" style="white-space:nowrap">
                <button type="button" class="btn btn-ghost btn-sm" onclick="v159EditGen(${c.id})">Éditer</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="v159DelGen(${c.id})">🗑</button>
              </td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>
      ` : ''}

      ${_caisseTab159 === 'avances_emp' ? `
        <div class="v159-kpi-row">
          <div class="v159-kpi"><div class="lbl">Total Accordé (Avances / Services)</div><div class="val">${fmt(totAvAcc)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Déjà Déduit sur Paie</div><div class="val" style="color:#15803D">${fmt(totAvDed)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Reste à Déduire Automatiquement</div><div class="val" style="color:#B91C1C">${fmt(totAvReste)} DA</div></div>
        </div>
        <div class="card">
          <h3>Avance, Acompte Espèces ou Service Employé (Déduction automatique sur la Paie Mensuelle)</h3>
          <div class="form-grid">
            <div style="grid-column:span 2"><label>EMPLOYÉ (RH) *</label><input type="text" id="v159AvEmp" list="dlEmployes" placeholder="Choisir un employé..."></div>
            <div><label>NATURE</label><select id="v159AvType"><option value="AVANCE">Avance sur salaire</option><option value="ACOMPTE_ESPECES">Acompte / Espèces</option><option value="SERVICE">Service / Prestation à retenir</option></select></div>
            <div><label>DATE</label><input type="text" id="v159AvDt" value="${_today159()}"></div>
            <div><label>MONTANT ACCORDÉ (DA) *</label><input type="number" step="any" min="0" id="v159AvMnt" value="0"></div>
            <div><label>DÉJÀ DÉDUIT (DA)</label><input type="number" step="any" min="0" id="v159AvDed" value="0"></div>
            <div style="grid-column:span 3"><label>OBSERVATION / MOTIF</label><input type="text" id="v159AvObs"></div>
          </div>
          <div class="actions" style="margin-top:8px">
            <button type="button" class="btn btn-primary btn-sm" onclick="v159SaveAvance()">Enregistrer Avance / Service</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v159ResetAvanceForm()">Annuler / Vider</button>
          </div>
        </div>
        <div class="card">
          <div class="tbl-wrap" style="max-height:430px"><table class="dt" id="v159AvTbl">
            <thead><tr><th>Employé</th><th>Nature</th><th>Date</th><th class="num">Accordé (DA)</th><th class="num">Déduit Paie (DA)</th><th class="num">Reste à Déduire</th><th>Statut</th><th>Observation</th><th>Actions</th></tr></thead>
            <tbody>${_avancesEmpList.map(a => `<tr onclick="v159EditAvance(${a.id})">
              <td><b>${_esc159(a.nom_complet)}</b></td>
              <td>${_esc159(a.type_avantage)}</td>
              <td>${_esc159(a.date_op)}</td>
              <td class="num">${fmt(a.montant_total)}</td>
              <td class="num" style="color:#15803D">${fmt(a.montant_deduit)}</td>
              <td class="num" style="color:#B91C1C"><b>${fmt(a.reste_a_deduire)}</b></td>
              <td><span class="bdg ${a.statut==='SOLDÉE'?'bdg-ok':'bdg-warn'}">${_esc159(a.statut)}</span></td>
              <td>${_esc159(a.observation || '')}</td>
              <td onclick="event.stopPropagation()" style="white-space:nowrap">
                <button type="button" class="btn btn-ghost btn-sm" onclick="v159EditAvance(${a.id})">Éditer</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="v159DelAvance(${a.id})">🗑</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="9" class="ctr">Aucune avance ou service enregistré</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}

      ${_caisseTab159 === 'magasinier' ? `
        <div class="v159-kpi-row">
          <div class="v159-kpi"><div class="lbl">Fonds Remis par l'Économe (+)</div><div class="val" style="color:#1D4ED8">${fmt(magRemis)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Dépenses &amp; Achats sans Facture (−)</div><div class="val" style="color:#B91C1C">${fmt(magJustif)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Espèces Rendues à l'Économe (−)</div><div class="val" style="color:#15803D">${fmt(magRetour)} DA</div></div>
          <div class="v159-kpi"><div class="lbl">Reliquat en Main Magasinier</div><div class="val" style="color:${magReliquat>=0?'#0F172A':'#B91C1C'}">${fmt(magReliquat)} DA</div></div>
        </div>
        <div class="card">
          <h3>Régie Économe ↔ Magasinier / Acheteur (Remise de fonds &amp; Paiements à la livraison sans facture)</h3>
          <div class="form-grid">
            <div>
              <label>TYPE D'OPÉRATION *</label>
              <select id="v159MagType">
                <option value="REMISE_ECONOME">1. Remise de fonds par l'Économe (+)</option>
                <option value="DEPENSE_JUSTIF">2. Dépense / Achat payé sans facture (−)</option>
                <option value="RETOUR_ECONOME">3. Restitution espèces à l'Économe (−)</option>
              </select>
            </div>
            <div><label>DATE</label><input type="text" id="v159MagDt" value="${_today159()}"></div>
            <div><label>PÉRIODE / LOT DE COMPTES</label><input type="text" id="v159MagPer" placeholder="Ex: DÉCEMBRE 2026"></div>
            <div style="grid-column:span 2"><label>DÉSIGNATION (SERVICE / PIÈCE / REMISE) *</label><input type="text" id="v159MagDes" placeholder="Ex: Remise avance 30 000 DA ou Achat joint / prestation sur place..."></div>
            <div><label>MONTANT (DA) *</label><input type="number" step="any" min="0" id="v159MagMnt" value="0"></div>
            <div><label>RÉF. JUSTIFICATIF / BON</label><input type="text" id="v159MagRef" placeholder="Bon caisse / Reçu..."></div>
            <div><label>ENGIN / BÉNÉFICIAIRE</label><input type="text" id="v159MagEng" list="dlFlotte"></div>
            <div><label>OBSERVATION</label><input type="text" id="v159MagObs"></div>
          </div>
          <div class="actions" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" onclick="v159SaveMagOp()">Enregistrer Opération</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v159ResetMagForm()">Annuler / Vider</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v159CloturerMagPeriode()">Arrêter &amp; Clôturer la Période</button>
          </div>
        </div>
        <div class="card">
          <div class="tbl-wrap" style="max-height:430px"><table class="dt" id="v159MagTbl">
            <thead><tr><th>Date</th><th>Période</th><th>Type</th><th>Désignation</th><th class="num">Entrée (+)</th><th class="num">Sortie / Justif (−)</th><th>Justificatif</th><th>Engin / Tiers</th><th>Statut</th><th>Observation</th><th>Actions</th></tr></thead>
            <tbody>${_magOpsList.map(m => {
              const isIn = m.type_op === 'REMISE_ECONOME';
              const lbl = isIn ? 'REMISE ÉCONOME' : (m.type_op === 'RETOUR_ECONOME' ? 'RETOUR ÉCONOME' : 'ACHAT SANS FACTURE');
              return `<tr onclick="v159EditMagOp(${m.id})">
                <td>${_esc159(m.date_op)}</td>
                <td>${_esc159(m.periode_label || '-')}</td>
                <td><span class="bdg ${isIn?'bdg-info':'bdg-warn'}">${lbl}</span></td>
                <td><b>${_esc159(m.designation)}</b></td>
                <td class="num" style="color:#1D4ED8">${isIn ? fmt(m.montant) : '-'}</td>
                <td class="num" style="color:#B91C1C">${!isIn ? fmt(m.montant) : '-'}</td>
                <td>${_esc159(m.ref_justif || '-')}</td>
                <td>${_esc159(m.beneficiaire_engin || '-')}</td>
                <td><span class="bdg ${m.statut==='CLÔTURÉ'?'bdg-ok':'bdg-warn'}">${_esc159(m.statut)}</span></td>
                <td>${_esc159(m.observation || '')}</td>
                <td onclick="event.stopPropagation()" style="white-space:nowrap">
                  <button type="button" class="btn btn-ghost btn-sm" onclick="v159EditMagOp(${m.id})">Éditer</button>
                  <button type="button" class="btn btn-danger btn-sm" onclick="v159DelMagOp(${m.id})">🗑</button>
                </td>
              </tr>`;
            }).join('') || '<tr><td colspan="11" class="ctr">Aucune opération enregistrée entre Économe et Magasinier</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}
    `;

    // Attach V158 unified table filters/search/columns/sticky-row to active table
    setTimeout(() => {
      document.querySelectorAll('#mainView table.dt').forEach(tbl => {
        if (typeof window._enhanceTable158 === 'function') window._enhanceTable158(tbl);
      });
    }, 25);
  }

  window.viewCaisseAdmin_v49 = async function() {
    const [cai, avs, mags] = await Promise.all([
      api('/api/admin/caisse').catch(() => []),
      api('/api/avances_employes').catch(() => []),
      api('/api/caisse_magasinier').catch(() => [])
    ]);
    _caisseGenList = Array.isArray(cai) ? cai : [];
    _avancesEmpList = Array.isArray(avs) ? avs : [];
    _magOpsList = Array.isArray(mags) ? mags : [];
    _renderCaisseV159();
  };

  // Auto-fetch pending employee advances when selecting/loading an employee in Paie Mensuelle
  if (typeof window.loadPaie === 'function') {
    const _origLoadPaie159 = window.loadPaie;
    window.loadPaie = async function(id) {
      await _origLoadPaie159(id);
      const nomEl = document.getElementById('pNom');
      const preEl = document.getElementById('pPre');
      const avEl = document.getElementById('pAv');
      if (nomEl && avEl && Number(avEl.value || 0) === 0) {
        const full = `${nomEl.value || ''} ${preEl?.value || ''}`.trim();
        if (full) {
          const res = await api('/api/avances_employes/en_cours?nom=' + encodeURIComponent(full)).catch(() => null);
          if (res && res.ok && Number(res.reste_total || 0) > 0) {
            avEl.value = res.reste_total;
            if (typeof calcPaieNet === 'function') calcPaieNet();
            toast(`Avance / Service en cours détecté pour ${full} : ${fmt(res.reste_total)} DA pré-rempli en déduction`);
          }
        }
      }
    };
  }
})();




// === V169 ENGINE: VÉRIFICATION FINALE CONNEXION + CAISSE ADMIN 3 ONGLETS + PAIE PCPAIE ===
(function() {
  function _v169EnsureLoginReady() {
    const ov = document.getElementById('loginOverlay');
    if (ov) {
      const btn = ov.querySelector('button');
      if (btn) {
        btn.type = 'button';
        btn.disabled = false;
      }
      const pass = document.getElementById('logPass');
      if (pass) {
        pass.disabled = false;
      }
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _v169EnsureLoginReady);
  } else {
    _v169EnsureLoginReady();
  }
})();





// === NAMESPACE REGISTRATION: window.ElHoudaERP.finance ===
(function() {
  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.finance = {
    viewFournisseurs,
    viewEtatFournisseur,
    viewSousTraitants,
    viewClients,
    viewFactures,
    viewContrats,
    viewPointage
  };
})();




// === FINANCE AUDIT, ARITHMETIC PRECISION & STRICT FRENCH A4 SUITE ===
(function() {
  function _r2(n) {
    const v = Number(n || 0);
    return Number.isFinite(v) ? Math.round((v + Number.EPSILON) * 100) / 100 : 0;
  }

  // 1. Fix V54 Formula Modal integration with Multi-Line Facturation (_facLines)
  window.v54ApplyToInvoice = function() {
    if (!window._v54LastCalc && typeof v54Recalc === 'function') v54Recalc();
    const calc = window._v54LastCalc || { ded: 0, newHT: 0, summary: '', isSetHT: false };
    const desEl = document.getElementById('facDes');

    if (calc.isSetHT) {
      const targetHT = _r2(calc.newHT);
      if (Array.isArray(window._facLines)) {
        if (_facLines.length === 0) {
          _facLines.push({
            description: (desEl && desEl.value.trim()) || 'LOCATION MATÉRIEL',
            quantite: 1,
            unite: 'Forfait',
            pu_ht: targetHT,
            montant_ht: targetHT
          });
        } else {
          const curSum = _r2(_facLines.reduce((s, l) => s + Number(l.montant_ht || 0), 0));
          const diff = _r2(targetHT - curSum);
          if (Math.abs(diff) > 0.009) {
            _facLines.push({
              description: calc.summary || 'AJUSTEMENT CONTRACTUEL HT',
              quantite: 1,
              unite: 'Forfait',
              pu_ht: diff,
              montant_ht: diff
            });
          }
        }
        if (typeof renderFacLines === 'function') renderFacLines();
      }
    } else if (Number(calc.ded || 0) > 0) {
      const penChk = document.getElementById('fColPen');
      const penMode = document.getElementById('facPenMode');
      const penVal = document.getElementById('facPenVal');
      const penLbl = document.getElementById('facPenLabel');
      if (penChk) penChk.checked = true;
      if (penMode) penMode.value = 'FORFAIT';
      if (penVal) penVal.value = _r2(calc.ded);
      if (penLbl && calc.summary) penLbl.value = calc.summary.slice(0, 70);
    }

    if (desEl && document.getElementById('v54AppendDes')?.checked && calc.summary) {
      desEl.value = (desEl.value.trim() ? desEl.value.trim() + ' | ' : '') + calc.summary;
    }
    if (typeof syncFacUI === 'function') syncFacUI();
    if (typeof recalcFac === 'function') recalcFac();
    document.getElementById('v54Modal')?.remove();
    toast('Formule appliquée et totaux de la facture recalculés');
  };

  // 2. Precision rounding & live SQLite sync for Facturation Clients
  if (typeof window.recalcFac === 'function') {
    const _prevRecalcFac = window.recalcFac;
    window.recalcFac = function(...args) {
      if (Array.isArray(window._facLines)) {
        _facLines.forEach(l => {
          l.quantite = _r2(l.quantite);
          l.pu_ht = _r2(l.pu_ht);
          l.montant_ht = _r2(l.quantite * l.pu_ht);
        });
      }
      return _prevRecalcFac.apply(this, args);
    };
  }

  if (typeof window.saveFac === 'function') {
    const _prevSaveFac = window.saveFac;
    window.saveFac = async function(...args) {
      const r = await _prevSaveFac.apply(this, args);
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      return r;
    };
  }

  // 3. Clean French Encaissement Client modal + SQLite & Undo sync
  window.encCli = function(id, nom) {
    document.getElementById('ehtEncCliModal')?.remove();
    const todayFr = new Date().toLocaleDateString('fr-FR');
    const m = document.createElement('div');
    m.id = 'ehtEncCliModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:10600;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:440px;max-width:95vw;box-shadow:0 20px 45px rgba(0,0,0,.3)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px;color:#1B263B">Encaissement Client — ${String(nom || '').replace(/</g, '&lt;')}</h3>
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('ehtEncCliModal').remove()">✕</button>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>
            <label style="font-weight:700;display:block;margin-bottom:4px">MONTANT ENCAISSÉ (DA) *</label>
            <input type="number" step="any" min="0" id="ehtEncMnt" placeholder="0.00" style="width:100%;padding:8px;font-weight:700">
          </div>
          <div>
            <label style="font-weight:700;display:block;margin-bottom:4px">MODE D'ENCAISSEMENT</label>
            <select id="ehtEncMode" style="width:100%;padding:8px">
              <option value="VIREMENT BANCAIRE">VIREMENT BANCAIRE</option>
              <option value="CHÈQUE">CHÈQUE</option>
              <option value="ESPÈCES">ESPÈCES</option>
            </select>
          </div>
          <div>
            <label style="font-weight:700;display:block;margin-bottom:4px">RÉFÉRENCE (N° VIREMENT / CHÈQUE / FACTURE)</label>
            <input type="text" id="ehtEncRef" value="VIREMENT - ${todayFr}" style="width:100%;padding:8px">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('ehtEncCliModal').remove()">Annuler</button>
          <button type="button" class="btn btn-success btn-sm" id="ehtEncSubmitBtn">Enregistrer l'encaissement</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    const inp = document.getElementById('ehtEncMnt');
    if (inp) inp.focus();
    document.getElementById('ehtEncSubmitBtn').onclick = async () => {
      const mnt = _r2(document.getElementById('ehtEncMnt')?.value || 0);
      if (mnt <= 0) return toast('Veuillez saisir un montant valide supérieur à 0', true);
      const mode = document.getElementById('ehtEncMode')?.value || 'VIREMENT';
      const ref = (document.getElementById('ehtEncRef')?.value || '').trim();
      try {
        await api('/api/clients/encaissement', 'POST', {
          id,
          montant: mnt,
          ref: `${mode}${ref ? ' — ' + ref : ''}`
        });
        document.getElementById('ehtEncCliModal')?.remove();
        toast(`Encaissement de ${fmt(mnt)} DA enregistré pour ${nom}`);
        if (typeof refreshBootstrap === 'function') await refreshBootstrap();
        if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
        if (typeof viewClients === 'function') await viewClients();
      } catch (e) {
        toast(e.message || "Erreur lors de l'enregistrement", true);
      }
    };
  };

  // 4. Ensure Sous-Traitants view displays clear French KPI summary (Prestations, Règlements, Reste à Payer, Avances) & Undo sync
  if (typeof window.viewSousTraitants === 'function') {
    const _prevViewST = window.viewSousTraitants;
    window.viewSousTraitants = async function(...args) {
      await _prevViewST.apply(this, args);
      const mv = document.getElementById('mainView');
      if (!mv) return;
      try {
        const sts = await api('/api/sous_traitants');
        if (Array.isArray(sts) && !document.getElementById('ehtStKpiGrid')) {
          const totPrest = _r2(sts.reduce((s, x) => s + Number(x.total_prestations || 0), 0));
          const totReg = _r2(sts.reduce((s, x) => s + Number(x.total_reglements || 0), 0));
          const totReste = _r2(sts.reduce((s, x) => s + Math.max(0, Number(x.total_prestations || 0) - Number(x.total_reglements || 0)), 0));
          const totAvance = _r2(sts.reduce((s, x) => s + Math.max(0, Number(x.total_reglements || 0) - Number(x.total_prestations || 0)), 0));
          const kpi = document.createElement('div');
          kpi.id = 'ehtStKpiGrid';
          kpi.className = 'kpi-grid';
          kpi.innerHTML = `
            <div class="kpi"><div class="k-lbl">Total Prestations S-T</div><div class="k-val">${fmt(totPrest)} DA</div><div class="k-sub">${sts.length} sous-traitants</div></div>
            <div class="kpi green"><div class="k-lbl">Total Règlements &amp; Déductions</div><div class="k-val">${fmt(totReg)} DA</div><div class="k-sub">Paiements + imputations</div></div>
            <div class="kpi red"><div class="k-lbl">Reste à Payer Cumulé</div><div class="k-val">${fmt(totReste)} DA</div><div class="k-sub">Solde net dû aux sous-traitants</div></div>
            <div class="kpi gold"><div class="k-lbl">Avances en Notre Faveur</div><div class="k-val">${fmt(totAvance)} DA</div><div class="k-sub">Trop-perçu / déductions à récupérer</div></div>
          `;
          const hdr = mv.querySelector('.view-header');
          if (hdr) hdr.insertAdjacentElement('afterend', kpi);
        }
      } catch (e) {}
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
    };
  }

  // 5. Normalize any mixed-language labels in Finance views to clean French
  function _enforceFrenchFinanceUI() {
    const root = document.getElementById('mainView');
    if (!root) return;
    const replacements = [
      ['Ajouter un sous-traitant', 'Nouveau sous-traitant'],
      ['Relevé / Situation S-T', 'Relevé par période'],
      ['Location Engin', 'Location engin'],
      ['Relevé Période', 'Relevé période'],
      ['Règlement Avancé (Tranches / TVA)', 'Règlement échelonné (Tranches / TVA)'],
      ['Enregistrer Contrat (Enregistrer)', 'Enregistrer le contrat'],
      ['Nouveau contrat', 'Nouveau contrat']
    ];
    root.querySelectorAll('button').forEach(btn => {
      let txt = btn.textContent || '';
      for (const [src, dst] of replacements) {
        if (txt.includes(src)) {
          btn.textContent = txt.replace(src, dst);
        }
      }
    });
  }

  const _origNavToFin = window.navTo;
  if (typeof _origNavToFin === 'function') {
    window.navTo = async function(viewId, extra = null) {
      const r = await _origNavToFin.apply(this, arguments);
      setTimeout(_enforceFrenchFinanceUI, 60);
      return r;
    };
  }
})();

// === EXPLICIT GLOBAL BINDINGS FOR COMMERCIAL & FINANCE VIEWS ===
window.viewFournisseurs = viewFournisseurs;
window.viewEtatFournisseur = viewEtatFournisseur;
window.viewSousTraitants = viewSousTraitants;
window.viewClients = viewClients;
window.viewFactures = viewFactures;
window.viewContrats = viewContrats;
window.viewPointage = viewPointage;


// === V192 ENGINE: SÉCURISATION FONCTIONS FINANCIÈRES, TARIFICATION CONTRATS -> FACTURATION & RAPPORTS PÉRIODIQUES (DU ... AU ...) ===
(function() {
  function _esc192(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function _fmt192(n) {
    const v = Number(n || 0);
    return (Number.isFinite(v) ? v : 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Ensure all key finance/contract view functions are safely bound on `window`
  const _fnMap = [
    'viewFournisseurs', 'saveFourn', 'viewEtatFournisseur', 'loadEF', 'runSmartPay', 'savePayFourn',
    'viewSousTraitants', 'regST', 'viewClients', 'encCli', 'viewFactures', 'renderFacList',
    'loadFac', 'newFac', 'saveFac', 'viewContrats', 'viewPointage', 'showOpsModal'
  ];
  _fnMap.forEach(fn => {
    try {
      const ref = eval(`typeof ${fn} === 'function' ? ${fn} : null`);
      if (ref && typeof window[fn] !== 'function') {
        window[fn] = ref;
      }
    } catch (_) {}
  });

  // Safe contract -> invoice pricing snapshot helper (does not mutate existing saved invoices)
  window.v192ApplyContractPricingToInvoice = async function() {
    const cliVal = (document.getElementById('facCli')?.value || '').trim().toUpperCase();
    const ctrVal = (document.getElementById('facCtr')?.value || '').trim().toUpperCase();
    if (!cliVal && !ctrVal) return;
    try {
      const ctrs = await api('/api/contrats');
      if (!Array.isArray(ctrs)) return;
      const match = ctrs.find(c =>
        (ctrVal && String(c.num_contrat || '').toUpperCase().includes(ctrVal)) ||
        (!ctrVal && cliVal && String(c.client || '').toUpperCase() === cliVal)
      );
      if (!match) return;

      if (match.num_contrat && document.getElementById('facCtr') && !ctrVal) {
        document.getElementById('facCtr').value = match.num_contrat;
      }
      if (match.site && document.getElementById('facSite') && !document.getElementById('facSite').value) {
        document.getElementById('facSite').value = match.site;
      }

      // Apply saved contract billing rules if present
      if (match.billing_rules_json) {
        try {
          const br = JSON.parse(match.billing_rules_json);
          if (typeof applyFacConfigToUI === 'function') {
            applyFacConfigToUI({
              tva: br.tva_mode === 'OUI',
              regime_rg: br.regime_rg || '0%',
              rg: (br.regime_rg || '0%') !== '0%',
              hs: br.hs_mode && br.hs_mode !== 'AUCUN',
              hs_mode: br.hs_mode || 'TARIF_HORAIRE',
              hs_rate: br.hs_rate || 0,
              pen: br.pen_mode && br.pen_mode !== 'AUCUN',
              pen_mode: br.pen_mode || 'POURCENTAGE_HT',
              pen_val: br.pen_val || 0,
              mode_paiement: br.mode_paiement || 'CHÈQUE OU VIREMENT'
            });
          }
        } catch (_) {}
      }

      // Only populate lines when starting a new invoice (`!_facCur`) and `_facLines` is empty
      if (typeof _facCur !== 'undefined' && !_facCur && typeof _facLines !== 'undefined' && Array.isArray(_facLines) && _facLines.length === 0) {
        const modeT = String(match.mode_tarif || 'PAR_ENGIN').toUpperCase();
        const forfVal = Number(match.tarif_forfait || 0);
        const uMap = { JOUR: 'Jour', HEURE: 'Heure', MOIS: 'Mois', FORFAIT: 'Forfait' };
        let added = 0;

        if (modeT === 'FORFAIT_GLOBAL' && forfVal > 0) {
          _facLines.push({
            description: `LOCATION MATÉRIEL — FORFAIT GLOBAL (${match.materiel || match.num_contrat})`,
            quantite: 1,
            unite: 'Forfait',
            pu_ht: forfVal,
            montant_ht: Math.round(forfVal * 100) / 100
          });
          added = 1;
        } else if (match.materiels_json) {
          try {
            const arr = JSON.parse(match.materiels_json);
            if (Array.isArray(arr)) {
              for (const m of arr) {
                const pu = Number(m.tarif_unitaire || 0);
                if (pu > 0) {
                  const qEng = Math.max(1, Number(m.qte || 1));
                  const uKey = String(m.unite_tarif || 'JOUR').toUpperCase();
                  const uTxt = uMap[uKey] || 'Jour';
                  const qtyU = uKey === 'FORFAIT' ? 1 : Math.max(1, Number(m.quantite_unites || 1));
                  const totQ = qEng * qtyU;
                  const lbl = `${qEng > 1 ? qEng + '× ' : ''}${m.label || 'ENGIN'}${m.immat ? ' [' + m.immat + ']' : ''}`;
                  _facLines.push({
                    description: `LOCATION ${lbl}`,
                    quantite: totQ,
                    unite: uTxt,
                    pu_ht: pu,
                    montant_ht: Math.round(totQ * pu * 100) / 100
                  });
                  added++;
                }
              }
            }
          } catch (_) {}
        }
        if (added > 0) {
          if (typeof renderFacLines === 'function') renderFacLines();
          if (typeof recalcFac === 'function') recalcFac();
          if (typeof toast === 'function') toast(`Tarification du contrat (${match.num_contrat}) appliquée`);
        }
      }
    } catch (_) {}
  };

  document.addEventListener('change', function(ev) {
    if (ev.target && (ev.target.id === 'facCli' || ev.target.id === 'facCtr')) {
      window.v192ApplyContractPricingToInvoice();
    }
  });

  // Period Reports Modal / Drawer (Du ... Au ...):
  // 1) Consommation pièces stock d'un sous-traitant sur une période + imputation liée au bouton Annuler
  // 2) Situation financière d'un fournisseur, d'un groupe de fournisseurs, ou de tous les fournisseurs sur une période + impression A4
  window.v192OpenPeriodReportsModal = async function(initialTab = 'st_conso') {
    document.getElementById('v192PeriodModal')?.remove();
    let sts = [], frns = [];
    try {
      [sts, frns] = await Promise.all([
        api('/api/sous_traitants').catch(() => []),
        api('/api/fournisseurs').catch(() => [])
      ]);
    } catch (_) {}

    const m = document.createElement('div');
    m.id = 'v192PeriodModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.62);z-index:12700;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:880px;max-width:97vw;max-height:92vh;overflow:auto;box-shadow:0 24px 55px rgba(0,0,0,0.32);font-size:12.5px">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px;color:#0f172a">Rapports Périodiques (Du ... Au ...) — Sous-Traitants &amp; Fournisseurs</h3>
            <div style="font-size:11.5px;color:#64748b">Consommation pièces magasin par sous-traitant &amp; situation financière fournisseurs (individuelle, groupe ou globale)</div>
          </div>
          <button type="button" class="v38-rst" onclick="document.getElementById('v192PeriodModal').remove()">✕</button>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:12px">
          <button type="button" class="btn btn-sm ${initialTab==='st_conso'?'btn-primary':'btn-ghost'}" id="v192TabSt" onclick="v192SwitchPeriodTab('st_conso')">Consommation Pièces Sous-Traitant</button>
          <button type="button" class="btn btn-sm ${initialTab==='frn_fin'?'btn-primary':'btn-ghost'}" id="v192TabFrn" onclick="v192SwitchPeriodTab('frn_fin')">Situation Financière Fournisseurs</button>
        </div>

        <!-- TAB 1: SOUS-TRAITANT STOCK CONSUMPTION -->
        <div id="v192PaneSt" style="display:${initialTab==='st_conso'?'block':'none'}">
          <div style="display:grid;grid-template-columns:1.5fr 1fr 1fr auto;gap:8px;align-items:end;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #cbd5e1;margin-bottom:10px">
            <div>
              <label>SOUS-TRAITANT *</label>
              <select id="v192StSel">
                ${(sts || []).map(s => `<option value="${_esc192(s.nom)}">${_esc192(s.nom)}</option>`).join('')}
              </select>
            </div>
            <div><label>DU (JJ/MM/AAAA)</label><input type="text" id="v192StDu" placeholder="01/11/2026"></div>
            <div><label>AU (JJ/MM/AAAA)</label><input type="text" id="v192StAu" placeholder="30/11/2026"></div>
            <button type="button" class="btn btn-primary btn-sm" onclick="v192RunStConso()">Afficher</button>
          </div>
          <div id="v192StResult"></div>
        </div>

        <!-- TAB 2: SUPPLIER FINANCIAL SITUATION (SINGLE / GROUP / ALL) -->
        <div id="v192PaneFrn" style="display:${initialTab==='frn_fin'?'block':'none'}">
          <div style="display:grid;grid-template-columns:1.2fr 1.6fr 1fr 1fr auto;gap:8px;align-items:end;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #cbd5e1;margin-bottom:10px">
            <div>
              <label>PÉRIMÈTRE</label>
              <select id="v192FrnScope" onchange="v192OnFrnScopeChange()">
                <option value="SINGLE">Un seul fournisseur</option>
                <option value="GROUP">Groupe de fournisseurs</option>
                <option value="ALL">Tous les fournisseurs</option>
              </select>
            </div>
            <div id="v192FrnSingleWrap">
              <label>FOURNISSEUR</label>
              <select id="v192FrnSingleSel">
                ${(frns || []).map(f => `<option value="${_esc192(f.nom)}">${_esc192(f.nom)}</option>`).join('')}
              </select>
            </div>
            <div id="v192FrnGroupWrap" style="display:none">
              <label>GROUPE (SÉPARÉ PAR VIRGULE)</label>
              <input type="text" id="v192FrnGroupInp" placeholder="Ex: NAFTAL, ENTP, LARCHI">
            </div>
            <div><label>DU (JJ/MM/AAAA)</label><input type="text" id="v192FrnDu" placeholder="01/01/2026"></div>
            <div><label>AU (JJ/MM/AAAA)</label><input type="text" id="v192FrnAu" placeholder="31/12/2026"></div>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-primary btn-sm" onclick="v192RunFrnFin()">Afficher</button>
              <button type="button" class="btn btn-gold btn-sm" onclick="v192PrintFrnFinA4()">Imprimer A4</button>
            </div>
          </div>
          <div id="v192FrnResult"></div>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    if (initialTab === 'st_conso') await v192RunStConso();
    else await v192RunFrnFin();
  };

  window.v192SwitchPeriodTab = async function(tab) {
    document.getElementById('v192PaneSt').style.display = tab === 'st_conso' ? 'block' : 'none';
    document.getElementById('v192PaneFrn').style.display = tab === 'frn_fin' ? 'block' : 'none';
    document.getElementById('v192TabSt').className = `btn btn-sm ${tab === 'st_conso' ? 'btn-primary' : 'btn-ghost'}`;
    document.getElementById('v192TabFrn').className = `btn btn-sm ${tab === 'frn_fin' ? 'btn-primary' : 'btn-ghost'}`;
    if (tab === 'st_conso') await v192RunStConso();
    else await v192RunFrnFin();
  };

  window.v192OnFrnScopeChange = function() {
    const sc = document.getElementById('v192FrnScope')?.value || 'SINGLE';
    document.getElementById('v192FrnSingleWrap').style.display = sc === 'SINGLE' ? 'block' : 'none';
    document.getElementById('v192FrnGroupWrap').style.display = sc === 'GROUP' ? 'block' : 'none';
  };

  window.v192RunStConso = async function() {
    const stNom = (document.getElementById('v192StSel')?.value || '').trim();
    const du = (document.getElementById('v192StDu')?.value || '').trim();
    const au = (document.getElementById('v192StAu')?.value || '').trim();
    const box = document.getElementById('v192StResult');
    if (!box) return;
    if (!stNom) {
      box.innerHTML = '<div style="color:#64748b;padding:10px">Sélectionnez un sous-traitant.</div>';
      return;
    }
    try {
      const d = await api(`/api/period-reports/st-consumption?sous_traitant=${encodeURIComponent(stNom)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);
      const lignes = d.lignes || [];
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;background:#eff6ff;border:1px solid #93c5fd;border-radius:8px;padding:10px;margin-bottom:10px">
          <div>
            <b>Sous-Traitant :</b> ${_esc192(stNom)} &nbsp;|&nbsp;
            <b>Période :</b> ${_esc192(du || 'Début')} → ${_esc192(au || 'Fin')} &nbsp;|&nbsp;
            <b>Total Consommé :</b> <span style="color:#b91c1c;font-weight:800">${_fmt192(d.total_valeur_da)} DA</span> (${lignes.length} ligne(s))
          </div>
          ${Number(d.total_valeur_da || 0) > 0 ? `<button type="button" class="btn btn-burg btn-sm" onclick="v192ImputerPeriodeST('${_esc192(stNom)}', ${Number(d.total_valeur_da || 0)}, '${_esc192(du)}', '${_esc192(au)}')">Imputer au compte (Annulable)</button>` : ''}
        </div>
        <div class="tbl-wrap" style="max-height:300px"><table class="dt">
          <thead><tr><th>N° BS</th><th>Date</th><th>Désignation Pièce</th><th>Engin</th><th>Site</th><th class="num">Qté</th><th class="num">P.U (DA)</th><th class="num">Valeur (DA)</th></tr></thead>
          <tbody>${lignes.length ? lignes.map(l => `<tr>
            <td><b>${_esc192(l.num_bs)}</b></td>
            <td>${_esc192(l.date_bs)}</td>
            <td>${_esc192(l.designation)}</td>
            <td>${_esc192(l.immatriculation)}</td>
            <td>${_esc192(l.site)}</td>
            <td class="num">${_fmt192(l.quantite)}</td>
            <td class="num">${_fmt192(l.pu_da)}</td>
            <td class="num"><b>${_fmt192(l.valeur_da)}</b></td>
          </tr>`).join('') : `<tr><td colspan="8" class="ctr" style="color:#64748b">Aucune consommation enregistrée sur cette période.</td></tr>`}</tbody>
        </table></div>
      `;
    } catch (e) {
      box.innerHTML = `<div style="color:#b91c1c">${_esc192(e.message)}</div>`;
    }
  };

  window.v192ImputerPeriodeST = async function(stNom, montant, du, au) {
    try {
      await api('/api/flotte/imputer_st', 'POST', {
        immatriculation: 'PÉRIODE',
        proprietaire_nom: stNom,
        montant,
        du,
        au
      });
      if (typeof toast === 'function') toast(`Montant ${_fmt192(montant)} DA imputé à ${stNom}`);
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      if (typeof viewSousTraitants === 'function') await viewSousTraitants();
    } catch (e) {
      if (typeof toast === 'function') toast(e.message, true);
    }
  };

  window.v192RunFrnFin = async function() {
    const scope = document.getElementById('v192FrnScope')?.value || 'SINGLE';
    const single = (document.getElementById('v192FrnSingleSel')?.value || '').trim();
    const group = (document.getElementById('v192FrnGroupInp')?.value || '').trim();
    const du = (document.getElementById('v192FrnDu')?.value || '').trim();
    const au = (document.getElementById('v192FrnAu')?.value || '').trim();
    const box = document.getElementById('v192FrnResult');
    if (!box) return;
    try {
      const d = await api(`/api/period-reports/suppliers-finance?scope=${encodeURIComponent(scope)}&nom=${encodeURIComponent(single)}&group=${encodeURIComponent(group)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);
      const items = d.items || [];
      box.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px">
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px"><b>Total Achats / Factures :</b> ${_fmt192(d.total_achats)} DA</div>
          <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:8px"><b>Total Réglé :</b> ${_fmt192(d.total_regle)} DA</div>
          <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px"><b>Solde Période :</b> ${_fmt192(d.solde)} DA</div>
        </div>
        <div class="tbl-wrap" style="max-height:300px"><table class="dt">
          <thead><tr><th>Fournisseur</th><th class="num">Achats / Factures (DA)</th><th class="num">Règlements (DA)</th><th class="num">Solde (DA)</th></tr></thead>
          <tbody>${items.length ? items.map(it => `<tr>
            <td><b>${_esc192(it.fournisseur)}</b></td>
            <td class="num">${_fmt192(it.achats)}</td>
            <td class="num">${_fmt192(it.regle)}</td>
            <td class="num"><b>${_fmt192(it.solde)}</b></td>
          </tr>`).join('') : `<tr><td colspan="4" class="ctr" style="color:#64748b">Aucune donnée financière sur cette période.</td></tr>`}</tbody>
        </table></div>
      `;
    } catch (e) {
      box.innerHTML = `<div style="color:#b91c1c">${_esc192(e.message)}</div>`;
    }
  };

  window.v192PrintFrnFinA4 = function() {
    const scope = document.getElementById('v192FrnScope')?.value || 'SINGLE';
    const single = (document.getElementById('v192FrnSingleSel')?.value || '').trim();
    const group = (document.getElementById('v192FrnGroupInp')?.value || '').trim();
    const du = (document.getElementById('v192FrnDu')?.value || '').trim();
    const au = (document.getElementById('v192FrnAu')?.value || '').trim();
    const arg = encodeURIComponent(`${scope}|${single}|${group}|${du}|${au}`);
    printDoc('ETAT_FRN_PERIODE', arg);
  };

  // Add shortcut button for Period Reports inside `viewFournisseurs` and `viewSousTraitants`
  if (typeof window.viewFournisseurs === 'function' && !window.viewFournisseurs._v192Wrapped) {
    const _oFrn = window.viewFournisseurs;
    window.viewFournisseurs = async function() {
      await _oFrn();
      const acts = document.querySelector('#mainView .view-header .actions');
      if (acts && !document.getElementById('v192BtnFrnPeriod')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'v192BtnFrnPeriod';
        b.className = 'btn btn-primary';
        b.textContent = 'Rapports Période (Du ... Au ...)';
        b.onclick = () => v192OpenPeriodReportsModal('frn_fin');
        acts.prepend(b);
      }
    };
    window.viewFournisseurs._v192Wrapped = true;
  }

  if (typeof window.viewSousTraitants === 'function' && !window.viewSousTraitants._v192Wrapped) {
    const _oSt = window.viewSousTraitants;
    window.viewSousTraitants = async function() {
      await _oSt();
      const acts = document.querySelector('#mainView .view-header .actions');
      if (acts && !document.getElementById('v192BtnStPeriod')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'v192BtnStPeriod';
        b.className = 'btn btn-primary';
        b.textContent = 'Conso. Pièces Période (Du ... Au ...)';
        b.onclick = () => v192OpenPeriodReportsModal('st_conso');
        acts.prepend(b);
      }
    };
    window.viewSousTraitants._v192Wrapped = true;
  }
})();


// === V193 ENGINE: ORGANISATION COMPLÈTE DES CAISSES (SOCIÉTÉ, AVANCES AUTO-PAIE, RESTAURANT, BASE DE VIE & RÉGIE MAGASINIER) ===
(function() {
  let _v193ActiveTab = 'societe';
  let _v193Data = null;
  let _v193Emps = [];

  function _esc(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function _today() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }
  function _fmt(n) {
    const x = Number(n || 0);
    return (Number.isFinite(x) ? x : 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  window.v193SwitchCaisseTab = function(tab) {
    _v193ActiveTab = tab;
    _renderV193Caisses();
  };

  window.viewCaisseAdmin_v49 = async function() {
    const [ov, emps] = await Promise.all([
      api('/api/caisses/overview'),
      api('/api/rh').catch(() => [])
    ]);
    _v193Data = ov;
    _v193Emps = Array.isArray(emps) ? emps : [];
    _renderV193Caisses();
  };

  function _renderV193Caisses() {
    const main = document.getElementById('mainView');
    if (!main || !_v193Data) return;

    const cs = _v193Data.caisse_societe || { recettes: 0, depenses: 0, solde: 0, items: [] };
    const av = _v193Data.avances_employes || { reste_total: 0, items: [] };
    const cr = _v193Data.compte_restaurant || { total: 0, items: [] };
    const bv = _v193Data.caisse_base_vie || { recettes: 0, depenses: 0, solde: 0, items: [] };
    const rg = _v193Data.regie_magasinier || { cycle_actif: 'CYCLE-001', fonds_remis: 0, justificatifs: 0, especes_rendues: 0, ecart_reliquat: 0, items: [] };

    const empOptions = `<option value="">-- Sélectionner un employé (Matricule conservé) --</option>` +
      _v193Emps.map(e => {
        const mat = String(e.matricule || '').trim();
        const full = `${e.nom || ''} ${e.prenom || ''}`.trim();
        return `<option value="${_esc(mat)}||${_esc(full)}">${_esc(mat)} — ${_esc(full)}</option>`;
      }).join('');

    let tabBody = '';

    if (_v193ActiveTab === 'societe') {
      tabBody = `
        <div class="card" style="border-top:3px solid #1B263B">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <h3 style="margin:0">Caisse Société — Dépenses &amp; Recettes</h3>
            <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CAISSE','2026')">Imprimer État Caisse Société A4</button>
          </div>
          <div class="form-grid">
            <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v193SocDt" value="${_today()}"></div>
            <div>
              <label>CATÉGORIE OPÉRATION</label>
              <select id="v193SocCat">
                <option value="FOURNISSEUR">Règlement Fournisseur</option>
                <option value="SERVICE">Prestation / Service</option>
                <option value="SALAIRE">Paiement Salaire</option>
                <option value="ELECTRICITE">Facture Électricité / Eau / Télécom</option>
                <option value="ALIMENTATION">Alimentation Caisse (Recette)</option>
                <option value="AUTRE">Autre Opération</option>
              </select>
            </div>
            <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v193SocDes" placeholder="Ex: Facture Sonelgaz, Règlement fournisseur..."></div>
            <div><label>DÉPENSE (DA)</label><input type="number" step="any" min="0" id="v193SocDep" value="0"></div>
            <div><label>RECETTE (DA)</label><input type="number" step="any" min="0" id="v193SocRec" value="0"></div>
            <div><label>RÉF. DOCUMENT</label><input type="text" id="v193SocRef" placeholder="N° Facture / Reçu"></div>
            <div><label>OBSERVATION</label><input type="text" id="v193SocObs"></div>
          </div>
          <button type="button" class="btn btn-primary" onclick="v193SaveCaisseSociete()">Enregistrer Opération Caisse Société</button>
        </div>

        <div class="card">
          <div class="tbl-wrap" style="max-height:420px"><table class="dt">
            <thead><tr><th>Date</th><th>Catégorie</th><th>Désignation</th><th class="num">Dépense (DA)</th><th class="num">Recette (DA)</th><th>Observation</th></tr></thead>
            <tbody>${(cs.items || []).slice(0, 300).map(r => `<tr>
              <td>${_esc(r.date_op)}</td>
              <td><span class="bdg bdg-info">${_esc(r.categorie || 'GENERAL')}</span></td>
              <td><b>${_esc(r.designation)}</b></td>
              <td class="num" style="color:#b91c1c">${Number(r.depense || 0) > 0 ? _fmt(r.depense) : '-'}</td>
              <td class="num" style="color:#15803d">${Number(r.recette || 0) > 0 ? _fmt(r.recette) : '-'}</td>
              <td>${_esc(r.observation || '')}</td>
            </tr>`).join('') || '<tr><td colspan="6" class="ctr">Aucune opération enregistrée</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } else if (_v193ActiveTab === 'avances') {
      tabBody = `
        <div class="card" style="border-top:3px solid #1d4ed8">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <h3 style="margin:0">Avances Employés &amp; Liaison Paie Mensuelle (PCPAIE)</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-success btn-sm" onclick="v193ChargerAvancesDansPaie()">Charger les avances dans la Paie du mois</button>
            </div>
          </div>
          <div class="form-grid">
            <div style="grid-column:span 2">
              <label>EMPLOYÉ *</label>
              <select id="v193AvEmp">${empOptions}</select>
            </div>
            <div><label>DATE OCTROI (JJ/MM/AAAA)</label><input type="text" id="v193AvDt" value="${_today()}"></div>
            <div><label>MONTANT AVANCE (DA) *</label><input type="number" step="any" min="0" id="v193AvMnt" value="0"></div>
            <div style="grid-column:span 2"><label>OBSERVATION</label><input type="text" id="v193AvObs" placeholder="Motif de l'avance..."></div>
            <div style="grid-column:span 2;display:flex;align-items:center">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0">
                <input type="checkbox" id="v193AvDebiterSoc" checked style="width:auto">
                <span>Débiter automatiquement le montant de la Caisse Société</span>
              </label>
            </div>
          </div>
          <button type="button" class="btn btn-primary" onclick="v193SaveAvanceEmploye()">Enregistrer Avance Employé</button>
        </div>

        <div class="card">
          <div class="tbl-wrap" style="max-height:420px"><table class="dt">
            <thead><tr><th>Date</th><th>Matricule</th><th>Employé</th><th class="num">Accordé (DA)</th><th class="num">Déduit Paie (DA)</th><th class="num">Reste à Déduire (DA)</th><th>Statut</th><th>Observation</th></tr></thead>
            <tbody>${(av.items || []).map(a => `<tr>
              <td>${_esc(a.date_op)}</td>
              <td><b>${_esc(a.matricule || '-')}</b></td>
              <td><b>${_esc(a.nom_complet)}</b></td>
              <td class="num">${_fmt(a.montant_total)}</td>
              <td class="num" style="color:#15803d">${_fmt(a.montant_deduit)}</td>
              <td class="num" style="color:#b91c1c"><b>${_fmt(a.reste_a_deduire)}</b></td>
              <td><span class="bdg ${a.statut === 'SOLDÉE' ? 'bdg-ok' : 'bdg-warn'}">${_esc(a.statut)}</span></td>
              <td>${_esc(a.observation || '')}</td>
            </tr>`).join('') || '<tr><td colspan="8" class="ctr">Aucune avance enregistrée</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } else if (_v193ActiveTab === 'restaurant') {
      tabBody = `
        <div class="card" style="border-top:3px solid #0f766e">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <h3 style="margin:0">Compte Restaurant — Suivi Séparé des Frais de Restauration</h3>
            <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_COMPTE_RESTAURANT','2026')">Imprimer État Restaurant A4</button>
          </div>
          <div class="form-grid">
            <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v193ResDt" value="${_today()}"></div>
            <div style="grid-column:span 2">
              <label>EMPLOYÉ CONCERNÉ (OPTIONNEL)</label>
              <select id="v193ResEmp">${empOptions}</select>
            </div>
            <div><label>SITE / CANTINE</label><input type="text" id="v193ResSite" value="BASE DE VIE HMD"></div>
            <div style="grid-column:span 2"><label>DÉSIGNATION / PRESTATION *</label><input type="text" id="v193ResDes" value="FRAIS RESTAURATION / REPAS"></div>
            <div><label>NOMBRE DE REPAS</label><input type="number" min="1" id="v193ResNb" value="1"></div>
            <div><label>MONTANT (DA) *</label><input type="number" step="any" min="0" id="v193ResMnt" value="0"></div>
            <div><label>RÉF. BON / FACTURE</label><input type="text" id="v193ResRef" placeholder="N° Bon restaurant"></div>
            <div><label>OBSERVATION</label><input type="text" id="v193ResObs"></div>
          </div>
          <button type="button" class="btn btn-primary" onclick="v193SaveRestaurant()">Enregistrer Dépense Restaurant</button>
        </div>

        <div class="card">
          <div class="tbl-wrap" style="max-height:420px"><table class="dt">
            <thead><tr><th>Date</th><th>Matricule</th><th>Employé / Site</th><th>Désignation</th><th class="ctr">Repas</th><th class="num">Montant (DA)</th><th>Réf.</th><th>Action</th></tr></thead>
            <tbody>${(cr.items || []).map(r => `<tr>
              <td>${_esc(r.date_op)}</td>
              <td><b>${_esc(r.employe_matricule || '-')}</b></td>
              <td><b>${_esc(r.employe_nom || r.site_affectation)}</b></td>
              <td>${_esc(r.designation)}</td>
              <td class="ctr">${r.nb_repas || 1}</td>
              <td class="num"><b>${_fmt(r.montant)}</b></td>
              <td>${_esc(r.ref_justif || '-')}</td>
              <td><button type="button" class="btn btn-danger btn-sm" onclick="v193DelRestaurant(${r.id})">Supprimer</button></td>
            </tr>`).join('') || '<tr><td colspan="8" class="ctr">Aucune dépense restaurant enregistrée</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } else if (_v193ActiveTab === 'base_vie') {
      tabBody = `
        <div class="card" style="border-top:3px solid #b45309">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <h3 style="margin:0">Caisse Base de Vie — Ventes Matières Réformées &amp; Développement</h3>
            <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CAISSE_BASE_VIE','2026')">Imprimer État Base de Vie A4</button>
          </div>
          <div class="form-grid">
            <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v193BvDt" value="${_today()}"></div>
            <div>
              <label>TYPE OPÉRATION *</label>
              <select id="v193BvType" onchange="v193OnBvTypeChange(this.value)">
                <option value="VENTE_REBUT">Recette : Vente Ferraille / Pneus Usés / Rebuts</option>
                <option value="DEVELOPPEMENT_BV">Dépense : Aménagement &amp; Développement Base de Vie</option>
              </select>
            </div>
            <div>
              <label>CATÉGORIE MATIÈRE / TRAVAUX</label>
              <select id="v193BvCat">
                <option value="FERRAILLE / ACIER">Ferraille / Acier réformé</option>
                <option value="PNEUS USÉS">Pneus usés / Pneumatiques</option>
                <option value="BATTERIES / PIÈCES HS">Batteries / Pièces usagées</option>
                <option value="AMÉNAGEMENT BASE DE VIE">Aménagement / Développement Base de Vie</option>
                <option value="AUTRE">Autre</option>
              </select>
            </div>
            <div><label>ACHETEUR / FOURNISSEUR</label><input type="text" id="v193BvTiers" placeholder="Nom acheteur ou prestataire"></div>
            <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v193BvDes" placeholder="Ex: Vente lot ferraille parc HMD ou Travaux chambres base de vie"></div>
            <div id="v193BvRecWrap"><label>RECETTE VENTE (DA)</label><input type="number" step="any" min="0" id="v193BvRec" value="0"></div>
            <div id="v193BvDepWrap" style="display:none"><label>DÉPENSE BASE DE VIE (DA)</label><input type="number" step="any" min="0" id="v193BvDep" value="0"></div>
            <div><label>RÉF. BON / REÇU</label><input type="text" id="v193BvRef"></div>
            <div><label>OBSERVATION</label><input type="text" id="v193BvObs"></div>
          </div>
          <button type="button" class="btn btn-primary" onclick="v193SaveBaseVie()">Enregistrer Opération Base de Vie</button>
        </div>

        <div class="card">
          <div class="tbl-wrap" style="max-height:420px"><table class="dt">
            <thead><tr><th>Date</th><th>Catégorie</th><th>Désignation</th><th>Tiers</th><th class="num">Recette (DA)</th><th class="num">Dépense (DA)</th><th>Action</th></tr></thead>
            <tbody>${(bv.items || []).map(r => `<tr>
              <td>${_esc(r.date_op)}</td>
              <td><span class="bdg bdg-info">${_esc(r.categorie_materiau)}</span></td>
              <td><b>${_esc(r.designation)}</b></td>
              <td>${_esc(r.tiers_nom || '-')}</td>
              <td class="num" style="color:#15803d">${Number(r.recette || 0) > 0 ? _fmt(r.recette) : '-'}</td>
              <td class="num" style="color:#b91c1c">${Number(r.depense || 0) > 0 ? _fmt(r.depense) : '-'}</td>
              <td><button type="button" class="btn btn-danger btn-sm" onclick="v193DelBaseVie(${r.id})">Supprimer</button></td>
            </tr>`).join('') || '<tr><td colspan="7" class="ctr">Aucune opération enregistrée dans la Caisse Base de Vie</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } else if (_v193ActiveTab === 'regie') {
      tabBody = `
        <div class="card" style="border-top:3px solid #7c3aed">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <div>
              <h3 style="margin:0">Régie Magasinier / Économe — Cycle Actif : ${_esc(rg.cycle_actif)}</h3>
              <div style="font-size:11.5px;color:#475569">Remis : <b>${_fmt(rg.fonds_remis)} DA</b> • Justificatifs : <b>${_fmt(rg.justificatifs)} DA</b> • Espèces rendues : <b>${_fmt(rg.especes_rendues)} DA</b> • Reliquat / Écart : <b style="color:#b91c1c">${_fmt(rg.ecart_reliquat)} DA</b></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('ETAT_REGIE_MAGASINIER','2026')">Imprimer Audit Régie A4</button>
              <button type="button" class="btn btn-burg btn-sm" onclick="v193CloturerEtOuvrirRegie()">Clôturer &amp; Ouvrir Nouvelle Régie</button>
            </div>
          </div>

          <div class="form-grid">
            <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v193MagDt" value="${_today()}"></div>
            <div>
              <label>TYPE MOUVEMENT *</label>
              <select id="v193MagType" onchange="v193OnMagTypeChange(this.value)">
                <option value="FONDS_REMIS">Remise de fonds au Magasinier (ex. 20 000,00 DA)</option>
                <option value="DEPENSE_JUSTIF">Dépense justifiée par bon / reçu</option>
                <option value="ESPECES_RENDUES">Espèces rendues en fin de cycle</option>
              </select>
            </div>
            <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v193MagDes" placeholder="Ex: Avance régie magasinier ou Achat urgent consommables..."></div>
            <div><label>MONTANT (DA) *</label><input type="number" step="any" min="0" id="v193MagMnt" value="0"></div>
            <div><label>N° BON / JUSTIFICATIF</label><input type="text" id="v193MagRef" placeholder="N° Reçu / Bon"></div>
            <div><label>CYCLE / PÉRIODE</label><input type="text" id="v193MagCycle" value="${_esc(rg.cycle_actif)}"></div>
            <div id="v193MagDebSocWrap" style="display:flex;align-items:center">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0">
                <input type="checkbox" id="v193MagDebSoc" checked style="width:auto">
                <span>Débiter la Caisse Société</span>
              </label>
            </div>
          </div>
          <button type="button" class="btn btn-primary" onclick="v193SaveRegieMagasinier()">Enregistrer Mouvement Régie</button>
        </div>

        <div class="card">
          <div class="tbl-wrap" style="max-height:420px"><table class="dt">
            <thead><tr><th>Date</th><th>Cycle</th><th>Type</th><th>Désignation</th><th class="num">Montant (DA)</th><th>Réf. Justif.</th><th>Statut</th></tr></thead>
            <tbody>${(rg.items || []).map(r => `<tr>
              <td>${_esc(r.date_op)}</td>
              <td><b>${_esc(r.cycle_id || 'CYCLE-001')}</b></td>
              <td><span class="bdg ${r.type_op === 'FONDS_REMIS' ? 'bdg-info' : (r.type_op === 'DEPENSE_JUSTIF' ? 'bdg-warn' : 'bdg-ok')}">${_esc(r.type_op)}</span></td>
              <td><b>${_esc(r.designation)}</b></td>
              <td class="num"><b>${_fmt(r.montant)}</b></td>
              <td>${_esc(r.ref_justif || '-')}</td>
              <td><span class="bdg ${r.statut === 'OUVERT' ? 'bdg-warn' : 'bdg-ok'}">${_esc(r.statut || 'OUVERT')}</span></td>
            </tr>`).join('') || '<tr><td colspan="7" class="ctr">Aucun mouvement de régie enregistré</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    }

    main.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Trésorerie, Caisses &amp; Régie Magasinier</h1>
          <div class="sub">Gestion séparée : Caisse Société • Avances Employés (Paie) • Compte Restaurant • Caisse Base de Vie • Régie Magasinier</div>
        </div>
      </div>

      <div class="v159-kpi-row">
        <div class="v159-kpi" style="border-left:4px solid #1B263B"><div class="lbl">Solde Caisse Société</div><div class="val" style="color:#1B263B">${_fmt(cs.solde)} DA</div></div>
        <div class="v159-kpi" style="border-left:4px solid #1d4ed8"><div class="lbl">Avances Employés en Cours</div><div class="val" style="color:#1d4ed8">${_fmt(av.reste_total)} DA</div></div>
        <div class="v159-kpi" style="border-left:4px solid #0f766e"><div class="lbl">Compte Restaurant Cumulé</div><div class="val" style="color:#0f766e">${_fmt(cr.total)} DA</div></div>
        <div class="v159-kpi" style="border-left:4px solid #b45309"><div class="lbl">Solde Caisse Base de Vie</div><div class="val" style="color:#b45309">${_fmt(bv.solde)} DA</div></div>
        <div class="v159-kpi" style="border-left:4px solid #7c3aed"><div class="lbl">Reliquat Régie Magasinier</div><div class="val" style="color:#7c3aed">${_fmt(rg.ecart_reliquat)} DA</div></div>
      </div>

      <div class="v159-tabs">
        <button type="button" class="v159-tab ${_v193ActiveTab === 'societe' ? 'active' : ''}" onclick="v193SwitchCaisseTab('societe')">Caisse Société</button>
        <button type="button" class="v159-tab ${_v193ActiveTab === 'avances' ? 'active' : ''}" onclick="v193SwitchCaisseTab('avances')">Avances Employés (Paie)</button>
        <button type="button" class="v159-tab ${_v193ActiveTab === 'restaurant' ? 'active' : ''}" onclick="v193SwitchCaisseTab('restaurant')">Compte Restaurant</button>
        <button type="button" class="v159-tab ${_v193ActiveTab === 'base_vie' ? 'active' : ''}" onclick="v193SwitchCaisseTab('base_vie')">Caisse Base de Vie</button>
        <button type="button" class="v159-tab ${_v193ActiveTab === 'regie' ? 'active' : ''}" onclick="v193SwitchCaisseTab('regie')">Régie Magasinier</button>
      </div>

      ${tabBody}
    `;
  }

  window.v193SaveCaisseSociete = async function() {
    try {
      await api('/api/admin/caisse', 'POST', {
        date_op: document.getElementById('v193SocDt')?.value || _today(),
        categorie: document.getElementById('v193SocCat')?.value || 'GENERAL',
        designation: document.getElementById('v193SocDes')?.value || '',
        depense: Number(document.getElementById('v193SocDep')?.value || 0),
        recette: Number(document.getElementById('v193SocRec')?.value || 0),
        ref_doc: document.getElementById('v193SocRef')?.value || '',
        observation: document.getElementById('v193SocObs')?.value || ''
      });
      toast('Opération Caisse Société enregistrée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193SaveAvanceEmploye = async function() {
    const raw = document.getElementById('v193AvEmp')?.value || '';
    const [mat, nom] = raw.split('||');
    if (!nom) return toast('Veuillez sélectionner un employé', true);
    try {
      await api('/api/avances_employes', 'POST', {
        matricule: mat || '',
        nom_complet: nom,
        date_op: document.getElementById('v193AvDt')?.value || _today(),
        montant_total: Number(document.getElementById('v193AvMnt')?.value || 0),
        observation: document.getElementById('v193AvObs')?.value || '',
        debiter_caisse: !!document.getElementById('v193AvDebiterSoc')?.checked
      });
      toast('Avance employé enregistrée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193ChargerAvancesDansPaie = async function() {
    const d = new Date();
    const defMois = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const mois = prompt('Saisissez le mois de paie cible (AAAA-MM) :', defMois);
    if (!mois || !mois.trim()) return;
    try {
      const r = await api('/api/pointage-paie/charger-avances', 'POST', { mois: mois.trim() });
      toast(`${r.updated} fiche(s) de paie mises à jour avec les avances en cours pour ${r.mois}`);
    } catch (e) { toast(e.message, true); }
  };

  window.v193SaveRestaurant = async function() {
    const raw = document.getElementById('v193ResEmp')?.value || '';
    const [mat, nom] = raw.split('||');
    try {
      await api('/api/caisses/restaurant', 'POST', {
        date_op: document.getElementById('v193ResDt')?.value || _today(),
        employe_matricule: mat || '',
        employe_nom: nom || '',
        site_affectation: document.getElementById('v193ResSite')?.value || 'BASE DE VIE HMD',
        designation: document.getElementById('v193ResDes')?.value || 'FRAIS RESTAURATION',
        nb_repas: Number(document.getElementById('v193ResNb')?.value || 1),
        montant: Number(document.getElementById('v193ResMnt')?.value || 0),
        ref_justif: document.getElementById('v193ResRef')?.value || '',
        observation: document.getElementById('v193ResObs')?.value || ''
      });
      toast('Dépense Compte Restaurant enregistrée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193DelRestaurant = async function(id) {
    if (!confirm('Supprimer cette ligne du Compte Restaurant ?')) return;
    try {
      await api('/api/caisses/restaurant/delete', 'POST', { id });
      toast('Opération supprimée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193OnBvTypeChange = function(t) {
    const isVente = t === 'VENTE_REBUT';
    if (document.getElementById('v193BvRecWrap')) document.getElementById('v193BvRecWrap').style.display = isVente ? 'block' : 'none';
    if (document.getElementById('v193BvDepWrap')) document.getElementById('v193BvDepWrap').style.display = isVente ? 'none' : 'block';
  };

  window.v193SaveBaseVie = async function() {
    const t = document.getElementById('v193BvType')?.value || 'VENTE_REBUT';
    try {
      await api('/api/caisses/base-vie', 'POST', {
        date_op: document.getElementById('v193BvDt')?.value || _today(),
        type_op: t,
        categorie_materiau: document.getElementById('v193BvCat')?.value || '',
        tiers_nom: document.getElementById('v193BvTiers')?.value || '',
        designation: document.getElementById('v193BvDes')?.value || '',
        recette: t === 'VENTE_REBUT' ? Number(document.getElementById('v193BvRec')?.value || 0) : 0,
        depense: t !== 'VENTE_REBUT' ? Number(document.getElementById('v193BvDep')?.value || 0) : 0,
        ref_doc: document.getElementById('v193BvRef')?.value || '',
        observation: document.getElementById('v193BvObs')?.value || ''
      });
      toast('Opération Caisse Base de Vie enregistrée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193DelBaseVie = async function(id) {
    if (!confirm('Supprimer cette opération de la Caisse Base de Vie ?')) return;
    try {
      await api('/api/caisses/base-vie/delete', 'POST', { id });
      toast('Opération supprimée');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193OnMagTypeChange = function(t) {
    const w = document.getElementById('v193MagDebSocWrap');
    if (w) w.style.display = t === 'FONDS_REMIS' ? 'flex' : 'none';
  };

  window.v193SaveRegieMagasinier = async function() {
    const t = document.getElementById('v193MagType')?.value || 'FONDS_REMIS';
    try {
      await api('/api/caisse_magasinier', 'POST', {
        date_op: document.getElementById('v193MagDt')?.value || _today(),
        type_op: t,
        designation: document.getElementById('v193MagDes')?.value || '',
        montant: Number(document.getElementById('v193MagMnt')?.value || 0),
        ref_justif: document.getElementById('v193MagRef')?.value || '',
        periode_label: document.getElementById('v193MagCycle')?.value || 'CYCLE-001',
        debiter_caisse: t === 'FONDS_REMIS' && !!document.getElementById('v193MagDebSoc')?.checked
      });
      toast('Mouvement Régie Magasinier enregistré');
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };

  window.v193CloturerEtOuvrirRegie = async function() {
    if (!confirm('Confirmez-vous la clôture et l\'audit du cycle actuel et l\'ouverture d\'une nouvelle régie ?')) return;
    try {
      const r = await api('/api/caisse_magasinier/cloturer', 'POST', {
        periode_label: document.getElementById('v193MagCycle')?.value || _today()
      });
      toast(`Cycle clôturé (Écart : ${_fmt(r.ecart)} DA). Nouveau cycle : ${r.nouveau_cycle}`);
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewCaisseAdmin_v49();
    } catch (e) { toast(e.message, true); }
  };
})();


// === V195 ENGINE: RAPPORTS PÉRIODIQUES UNIFIÉS (COMMERCIAL & FINANCE) + ACCÈS RAPIDE FOURNISSEURS / SOUS-TRAITANTS / CLIENTS ===
(function() {
  let _prType = 'ENGIN_CONSO';
  let _prScope = 'ALL';
  let _prSelected = new Set();
  let _prPretarget = '';
  let _prOptionsCache = { engins: [], sts: [], clients: [], fournisseurs: [] };

  function _esc195(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function _fmt195(n) {
    const v = Number(n || 0);
    return (Number.isFinite(v) ? v : 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function _isoToFr195(isoStr) {
    const s = String(isoStr || '').trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
  }

  async function _loadCatalogs195() {
    const [fls, sts, clis, frns] = await Promise.all([
      api('/api/flotte').catch(() => []),
      api('/api/sous_traitants').catch(() => []),
      api('/api/clients').catch(() => []),
      api('/api/fournisseurs').catch(() => [])
    ]);
    _prOptionsCache.engins = (Array.isArray(fls) ? fls : [])
      .filter(f => !String(f.propriete || '').toUpperCase().includes('INFRA'))
      .map(f => ({
        val: String(f.immatriculation || f.code || '').trim().toUpperCase(),
        lbl: `${f.immatriculation || f.code || ''} — ${f.nom_complet || f.marque || ''}`.trim()
      }))
      .filter(x => x.val);

    _prOptionsCache.sts = (Array.isArray(sts) ? sts : [])
      .map(s => ({ val: String(s.nom || '').trim().toUpperCase(), lbl: String(s.nom || '').trim() }))
      .filter(x => x.val);

    _prOptionsCache.clients = (Array.isArray(clis) ? clis : [])
      .map(c => ({ val: String(c.nom || '').trim().toUpperCase(), lbl: String(c.nom || '').trim() }))
      .filter(x => x.val);

    _prOptionsCache.fournisseurs = (Array.isArray(frns) ? frns : [])
      .map(f => ({ val: String(f.nom || '').trim().toUpperCase(), lbl: String(f.nom || '').trim() }))
      .filter(x => x.val);
  }

  function _getCurrentCatalog195() {
    if (_prType === 'ENGIN_CONSO') return _prOptionsCache.engins;
    if (_prType === 'ST_CONSO') return _prOptionsCache.sts;
    if (_prType === 'CLIENTS_FIN') return _prOptionsCache.clients;
    return _prOptionsCache.fournisseurs;
  }

  window.openRapportsPeriodiquesPreset = async function(reportType, scope = 'SINGLE', targetVal = '') {
    _prType = reportType || 'ENGIN_CONSO';
    _prScope = scope || 'ALL';
    _prSelected.clear();
    const tUp = String(targetVal || '').trim().toUpperCase();
    if (_prScope === 'SINGLE' && tUp) {
      _prPretarget = tUp;
    } else if (_prScope === 'MULTI' && tUp) {
      tUp.split(',').map(x => x.trim()).filter(Boolean).forEach(x => _prSelected.add(x));
      _prPretarget = '';
    } else {
      _prPretarget = '';
    }
    if (typeof navTo === 'function') {
      await navTo('rapports_periodiques');
    } else {
      await window.viewRapportsPeriodiques();
    }
  };

  window.viewRapportsPeriodiques = async function() {
    await _loadCatalogs195();
    const main = document.getElementById('mainView');
    if (!main) return;

    main.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Rapports Périodiques (Du ... Au ...) — Commercial &amp; Finance</h1>
          <div class="sub">Analyse périodique (un seul élément, sélection multiple ou tous) : consommation engins, sous-traitants et état financier clients / fournisseurs</div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-gold btn-sm" onclick="v195PrintRapportA4()">Imprimer Rapport A4</button>
        </div>
      </div>

      <div class="card" style="border-top:3px solid #1B263B">
        <div class="form-grid">
          <div>
            <label>TYPE DE RAPPORT *</label>
            <select id="v195TypeSel" onchange="v195OnTypeChange(this.value)">
              <option value="ENGIN_CONSO" ${_prType==='ENGIN_CONSO'?'selected':''}>Consommation par Engin</option>
              <option value="ST_CONSO" ${_prType==='ST_CONSO'?'selected':''}>Consommation par Sous-Traitant</option>
              <option value="CLIENTS_FIN" ${_prType==='CLIENTS_FIN'?'selected':''}>État Financier Clients</option>
              <option value="SUPPLIERS_FIN" ${_prType==='SUPPLIERS_FIN'?'selected':''}>État Financier Fournisseurs</option>
            </select>
          </div>
          <div>
            <label>NIVEAU DE SÉLECTION *</label>
            <select id="v195ScopeSel" onchange="v195OnScopeChange(this.value)">
              <option value="ALL" ${_prScope==='ALL'?'selected':''}>Tous</option>
              <option value="SINGLE" ${_prScope==='SINGLE'?'selected':''}>Un seul</option>
              <option value="MULTI" ${_prScope==='MULTI'?'selected':''}>Sélection multiple</option>
            </select>
          </div>
          <div><label>PÉRIODE : DU</label><input type="date" id="v195DuDate"></div>
          <div><label>PÉRIODE : AU</label><input type="date" id="v195AuDate"></div>
        </div>

        <div id="v195SingleBox" style="display:${_prScope==='SINGLE'?'block':'none'};margin-bottom:10px">
          <label>ÉLÉMENT SÉLECTIONNÉ *</label>
          <select id="v195SingleSel" onchange="v195RunRapport()"></select>
        </div>

        <div id="v195MultiBox" style="display:${_prScope==='MULTI'?'block':'none'};margin-bottom:10px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <b style="font-size:12px">Sélection multiple (<span id="v195MultiCnt">0</span> coché(s)) :</b>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-ghost btn-sm" onclick="v195MultiSelectAll(true)">Tout cocher</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="v195MultiSelectAll(false)">Tout décocher</button>
            </div>
          </div>
          <div id="v195MultiList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px;max-height:165px;overflow-y:auto"></div>
        </div>

        <div class="actions">
          <button type="button" class="btn btn-primary" onclick="v195RunRapport()">Générer le Rapport</button>
          <button type="button" class="btn btn-gold" onclick="v195PrintRapportA4()">Imprimer Rapport A4</button>
        </div>
      </div>

      <div id="v195RapportOutput"></div>
    `;

    _v195PopulateSelectors();
    await v195RunRapport();
  };

  function _v195PopulateSelectors() {
    const cat = _getCurrentCatalog195();
    const sSel = document.getElementById('v195SingleSel');
    if (sSel) {
      sSel.innerHTML = cat.length
        ? cat.map(it => {
            const isSel = _prPretarget && (it.val === _prPretarget || it.val.includes(_prPretarget) || _prPretarget.includes(it.val));
            return `<option value="${_esc195(it.val)}" ${isSel?'selected':''}>${_esc195(it.lbl)}</option>`;
          }).join('')
        : '<option value="">Aucun élément disponible</option>';
      if (_prPretarget && !sSel.value) {
        const opt = document.createElement('option');
        opt.value = _prPretarget;
        opt.textContent = _prPretarget;
        opt.selected = true;
        sSel.appendChild(opt);
      }
    }
    const mBox = document.getElementById('v195MultiList');
    if (mBox) {
      mBox.innerHTML = cat.map(it => {
        const chk = _prSelected.has(it.val) ? 'checked' : '';
        return `<label style="display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #E2E8F0;border-radius:6px;padding:5px 8px;font-size:11.8px;cursor:pointer">
          <input type="checkbox" value="${_esc195(it.val)}" ${chk} onchange="v195ToggleMultiItem(this.value, this.checked)" style="width:auto;margin:0">
          <span>${_esc195(it.lbl)}</span>
        </label>`;
      }).join('');
    }
    const cntEl = document.getElementById('v195MultiCnt');
    if (cntEl) cntEl.textContent = String(_prSelected.size);
  }

  window.v195OnTypeChange = function(newType) {
    _prType = newType || 'ENGIN_CONSO';
    _prPretarget = '';
    _prSelected.clear();
    _v195PopulateSelectors();
  };

  window.v195OnScopeChange = function(newScope) {
    _prScope = newScope || 'ALL';
    const sb = document.getElementById('v195SingleBox');
    const mb = document.getElementById('v195MultiBox');
    if (sb) sb.style.display = _prScope === 'SINGLE' ? 'block' : 'none';
    if (mb) mb.style.display = _prScope === 'MULTI' ? 'block' : 'none';
    _v195PopulateSelectors();
  };

  window.v195ToggleMultiItem = function(val, checked) {
    const k = String(val || '').trim().toUpperCase();
    if (!k) return;
    if (checked) _prSelected.add(k);
    else _prSelected.delete(k);
    const cntEl = document.getElementById('v195MultiCnt');
    if (cntEl) cntEl.textContent = String(_prSelected.size);
  };

  window.v195MultiSelectAll = function(checked) {
    _prSelected.clear();
    if (checked) {
      _getCurrentCatalog195().forEach(it => _prSelected.add(it.val));
    }
    _v195PopulateSelectors();
  };

  function _getTargetsParam195() {
    if (_prScope === 'SINGLE') {
      return (document.getElementById('v195SingleSel')?.value || _prPretarget || '').trim().toUpperCase();
    }
    if (_prScope === 'MULTI') {
      return Array.from(_prSelected).join(',');
    }
    return '';
  }

  window.v195RunRapport = async function() {
    const du = _isoToFr195(document.getElementById('v195DuDate')?.value || '');
    const au = _isoToFr195(document.getElementById('v195AuDate')?.value || '');
    const targets = _getTargetsParam195();
    const out = document.getElementById('v195RapportOutput');
    if (!out) return;

    try {
      const res = await api(`/api/period-reports/unified?report_type=${encodeURIComponent(_prType)}&scope=${encodeURIComponent(_prScope)}&targets=${encodeURIComponent(targets)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);

      if (_prType === 'ENGIN_CONSO' || _prType === 'ST_CONSO') {
        const isEng = _prType === 'ENGIN_CONSO';
        const sumRows = res.summary || [];
        const detRows = res.lignes || [];
        out.innerHTML = `
          <div class="kpi-grid">
            <div class="kpi"><div class="k-lbl">Éléments Analysés</div><div class="k-val">${sumRows.length}</div><div class="k-sub">${_esc195(du || 'Début')} → ${_esc195(au || 'Fin')}</div></div>
            <div class="kpi gold"><div class="k-lbl">Quantité Nette</div><div class="k-val">${Number(res.total_qte || 0).toLocaleString('fr-FR')}</div><div class="k-sub">Sorties − Retours</div></div>
            <div class="kpi red"><div class="k-lbl">Valeur Consommée</div><div class="k-val">${_fmt195(res.total_valeur_da)} DA</div><div class="k-sub">Période sélectionnée</div></div>
          </div>

          <div class="card">
            <h3>Synthèse par ${isEng ? 'Engin' : 'Sous-Traitant'} (${sumRows.length})</h3>
            <div class="tbl-wrap" style="max-height:300px"><table class="dt">
              <thead><tr><th>${isEng ? 'Engin / Immatriculation' : 'Sous-Traitant'}</th><th class="ctr">Opérations</th><th class="num">Quantité Nette</th><th class="num">Valeur Consommée (DA)</th></tr></thead>
              <tbody>${sumRows.length ? sumRows.map(r => `<tr>
                <td><b>${_esc195(isEng ? r.engin : r.sous_traitant)}</b></td>
                <td class="ctr">${r.nb_ops || 0}</td>
                <td class="num">${Number(r.qte_net || 0).toLocaleString('fr-FR')}</td>
                <td class="num"><b>${_fmt195(r.valeur_da)}</b></td>
              </tr>`).join('') : '<tr><td colspan="4" class="ctr" style="color:#64748b">Aucune consommation trouvée sur cette période.</td></tr>'}</tbody>
            </table></div>
          </div>

          <div class="card">
            <h3>Détail des Bons / Pièces (${detRows.length})</h3>
            <div class="tbl-wrap" style="max-height:340px"><table class="dt">
              <thead><tr><th>Date</th><th>N° Bon</th><th>${isEng ? 'Engin' : 'Sous-Traitant'}</th><th>Désignation Pièce</th><th class="num">Qté</th><th class="num">P.U (DA)</th><th class="num">Valeur (DA)</th></tr></thead>
              <tbody>${detRows.length ? detRows.map(l => `<tr>
                <td>${_esc195(l.date_op)}</td>
                <td><b>${_esc195(l.ref_doc)}</b></td>
                <td>${_esc195(isEng ? l.engin : l.sous_traitant)}</td>
                <td>${_esc195(l.designation)}</td>
                <td class="num">${Number(l.quantite || 0).toLocaleString('fr-FR')}</td>
                <td class="num">${_fmt195(l.pu_da)}</td>
                <td class="num"><b>${_fmt195(l.valeur_da)}</b></td>
              </tr>`).join('') : '<tr><td colspan="7" class="ctr" style="color:#64748b">Aucune ligne détaillée sur cette période.</td></tr>'}</tbody>
            </table></div>
          </div>
        `;
      } else {
        const isCli = _prType === 'CLIENTS_FIN';
        const items = res.items || [];
        out.innerHTML = `
          <div class="kpi-grid">
            <div class="kpi"><div class="k-lbl">Solde d'Ouverture</div><div class="k-val">${_fmt195(res.total_ouverture)} DA</div><div class="k-sub">Avant ${_esc195(du || 'début')}</div></div>
            <div class="kpi gold"><div class="k-lbl">${isCli ? 'Factures / Débits Période' : 'Achats / Factures Période'}</div><div class="k-val">${_fmt195(res.total_periode_debit)} DA</div><div class="k-sub">${_esc195(du || 'Début')} → ${_esc195(au || 'Fin')}</div></div>
            <div class="kpi green"><div class="k-lbl">${isCli ? 'Encaissements Période' : 'Règlements Période'}</div><div class="k-val">${_fmt195(res.total_periode_credit)} DA</div><div class="k-sub">Sur la période</div></div>
            <div class="kpi red"><div class="k-lbl">Solde Final</div><div class="k-val">${_fmt195(res.solde_final)} DA</div><div class="k-sub">À la fin de période</div></div>
          </div>

          <div class="card">
            <h3>État Financier (${isCli ? 'Clients' : 'Fournisseurs'} — ${items.length})</h3>
            <div class="tbl-wrap" style="max-height:380px"><table class="dt">
              <thead><tr>
                <th>${isCli ? 'Client' : 'Fournisseur'}</th>
                <th class="num">Solde Ouverture (DA)</th>
                <th class="num">${isCli ? 'Factures / Débits (DA)' : 'Achats Période (DA)'}</th>
                <th class="num">${isCli ? 'Encaissements (DA)' : 'Règlements (DA)'}</th>
                <th class="num">Solde Final (DA)</th>
              </tr></thead>
              <tbody>${items.length ? items.map(it => `<tr>
                <td><b>${_esc195(isCli ? it.client : it.fournisseur)}</b></td>
                <td class="num">${_fmt195(it.solde_ouverture)}</td>
                <td class="num">${_fmt195(isCli ? it.factures_periode : it.achats_periode)}</td>
                <td class="num" style="color:#15803d">${_fmt195(isCli ? it.encaissements_periode : it.reglements_periode)}</td>
                <td class="num"><b>${_fmt195(it.solde_final)}</b></td>
              </tr>`).join('') : '<tr><td colspan="5" class="ctr" style="color:#64748b">Aucune donnée trouvée pour ces critères.</td></tr>'}</tbody>
            </table></div>
          </div>
        `;
      }
    } catch (e) {
      out.innerHTML = `<div class="card" style="color:#b91c1c">${_esc195(e.message)}</div>`;
    }
  };

  window.v195PrintRapportA4 = function() {
    const du = _isoToFr195(document.getElementById('v195DuDate')?.value || '');
    const au = _isoToFr195(document.getElementById('v195AuDate')?.value || '');
    const targets = _getTargetsParam195();
    const arg = encodeURIComponent(`${_prType}|${_prScope}|${targets}|${du}|${au}`);
    printDoc('ETAT_RAPPORT_PERIODE', arg);
  };

  function _injectQuickPeriodBtns(reportType, defaultScope, extractTargetFromRow) {
    const hdrActs = document.querySelector('#mainView .view-header .actions');
    if (hdrActs && !document.getElementById(`v195QuickAll_${reportType}`)) {
      const bAll = document.createElement('button');
      bAll.id = `v195QuickAll_${reportType}`;
      bAll.type = 'button';
      bAll.className = 'btn btn-primary btn-sm';
      bAll.textContent = 'Rapports Périodiques';
      bAll.onclick = () => window.openRapportsPeriodiquesPreset(reportType, 'ALL', '');
      hdrActs.insertBefore(bAll, hdrActs.firstChild);
    }

    document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
      if (tr.querySelector('.v195-row-pr-btn')) return;
      const targetName = extractTargetFromRow(tr);
      if (!targetName) return;
      const lastTd = tr.lastElementChild;
      if (!lastTd) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm v195-row-pr-btn';
      btn.style.marginLeft = '4px';
      btn.title = 'Ouvrir dans Rapports Périodiques';
      btn.textContent = 'Période';
      btn.onclick = (ev) => {
        ev.stopPropagation();
        window.openRapportsPeriodiquesPreset(reportType, defaultScope, targetName);
      };
      lastTd.appendChild(btn);
    });
  }

  if (typeof window.viewFournisseurs === 'function') {
    const _oFrn195 = window.viewFournisseurs;
    window.viewFournisseurs = async function(...args) {
      await _oFrn195.apply(this, args);
      _injectQuickPeriodBtns('SUPPLIERS_FIN', 'SINGLE', tr => (tr.children[1]?.textContent || '').trim());
    };
  }

  if (typeof window.viewSousTraitants === 'function') {
    const _oSt195 = window.viewSousTraitants;
    window.viewSousTraitants = async function(...args) {
      await _oSt195.apply(this, args);
      _injectQuickPeriodBtns('ST_CONSO', 'SINGLE', tr => ((tr.children[1]?.textContent || '').split('\n')[0] || '').trim());
    };
  }

  if (typeof window.viewClients === 'function') {
    const _oCli195 = window.viewClients;
    window.viewClients = async function(...args) {
      await _oCli195.apply(this, args);
      _injectQuickPeriodBtns('CLIENTS_FIN', 'SINGLE', tr => ((tr.children[1]?.textContent || '').split('\n')[0] || '').trim());
    };
  }
})();



// === V196 ENGINE: RELEVÉ PÉRIODE (DU ... AU ...) GÉNÉRALISÉ POUR CLIENTS & FOURNISSEURS ===
(function() {
  let _v196Ctx = {
    kind: 'CLIENTS', // 'CLIENTS' | 'FOURNISSEURS'
    scope: 'SINGLE', // 'SINGLE' | 'MULTI' | 'ALL'
    mode: 'RANGE',   // 'ALL' | 'FROM' | 'RANGE'
    singleId: '',
    singleNom: '',
    multiSelected: new Set(),
    catalog: [],
    lastData: null
  };

  function _esc196(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function _todayFr196() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  function _firstOfMonthFr196() {
    const d = new Date();
    return '01/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  async function _loadCatalog196(kind) {
    if (kind === 'CLIENTS') {
      const list = await api('/api/clients').catch(() => []);
      _v196Ctx.catalog = (Array.isArray(list) ? list : [])
        .map(c => ({ id: c.id, code: c.code || '', nom: String(c.nom || '').trim().toUpperCase() }))
        .filter(x => x.nom)
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    } else {
      const list = await api('/api/fournisseurs').catch(() => []);
      _v196Ctx.catalog = (Array.isArray(list) ? list : [])
        .map(f => ({ id: f.id, code: f.code_prefixe || '', nom: String(f.nom || '').trim().toUpperCase() }))
        .filter(x => x.nom)
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    }
  }

  window.openV196PeriodStatementModal = async function(kind = 'CLIENTS', presetId = null, presetNom = '') {
    _v196Ctx.kind = kind === 'FOURNISSEURS' ? 'FOURNISSEURS' : 'CLIENTS';
    await _loadCatalog196(_v196Ctx.kind);

    _v196Ctx.multiSelected.clear();
    const pNomUp = String(presetNom || '').trim().toUpperCase();
    if (presetId || pNomUp) {
      _v196Ctx.scope = 'SINGLE';
      const found = _v196Ctx.catalog.find(x => (presetId && Number(x.id) === Number(presetId)) || (pNomUp && x.nom === pNomUp))
                 || _v196Ctx.catalog.find(x => pNomUp && x.nom.includes(pNomUp));
      _v196Ctx.singleId = found ? String(found.id) : '';
      _v196Ctx.singleNom = found ? found.nom : pNomUp;
      if (_v196Ctx.singleNom) _v196Ctx.multiSelected.add(_v196Ctx.singleNom);
    } else {
      _v196Ctx.scope = 'ALL';
      _v196Ctx.singleId = _v196Ctx.catalog[0] ? String(_v196Ctx.catalog[0].id) : '';
      _v196Ctx.singleNom = _v196Ctx.catalog[0] ? _v196Ctx.catalog[0].nom : '';
    }
    _v196Ctx.mode = 'RANGE';

    const isCli = _v196Ctx.kind === 'CLIENTS';
    const titleTxt = isCli
      ? 'Relevé Période Clients (Du ... Au ...)'
      : 'Relevé Période Fournisseurs (Du ... Au ...)';
    const subTxt = isCli
      ? 'Calcul automatique du solde d’ouverture, factures/créances, encaissements de la période & impression A4 officielle'
      : 'Calcul automatique du solde d’ouverture, achats/factures, règlements de la période & impression A4 officielle';
    const entityLabel = isCli ? 'Client' : 'Fournisseur';
    const allLabel = isCli ? 'Tous les clients' : 'Tous les fournisseurs';

    document.getElementById('v196StmtModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v196StmtModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10465;display:flex;align-items:center;justify-content:center;padding:10px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:990px;max-width:98vw;max-height:93vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:16px;color:#0f172a">${titleTxt}</h3>
            <div style="font-size:11.5px;color:#64748b">${subTxt}</div>
          </div>
          <button type="button" class="v38-rst" title="Fermer" onclick="document.getElementById('v196StmtModal').remove()">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:1.1fr 1.35fr 1.05fr 0.9fr 0.9fr auto;gap:8px;align-items:end;background:#f8fafc;padding:10px;border-radius:9px;border:1px solid #cbd5e1;font-size:12px;margin-bottom:10px">
          <div>
            <label>Périmètre</label>
            <select id="v196ScopeSel" onchange="v196OnScopeChange()" style="width:100%;padding:6px">
              <option value="SINGLE" ${_v196Ctx.scope === 'SINGLE' ? 'selected' : ''}>Un seul ${entityLabel.toLowerCase()}</option>
              <option value="MULTI" ${_v196Ctx.scope === 'MULTI' ? 'selected' : ''}>Plusieurs ${entityLabel.toLowerCase()}s</option>
              <option value="ALL" ${_v196Ctx.scope === 'ALL' ? 'selected' : ''}>${allLabel}</option>
            </select>
          </div>
          <div id="v196SingleWrap" style="display:${_v196Ctx.scope === 'SINGLE' ? 'block' : 'none'}">
            <label>${entityLabel}</label>
            <select id="v196SingleSel" onchange="v196RefreshStmt()" style="width:100%;padding:6px">
              ${_v196Ctx.catalog.map(it => `<option value="${_esc196(it.nom)}" ${it.nom === _v196Ctx.singleNom ? 'selected' : ''}>${_esc196(it.nom)}${it.code ? ' (' + _esc196(it.code) + ')' : ''}</option>`).join('')}
            </select>
          </div>
          <div id="v196MultiSummaryWrap" style="display:${_v196Ctx.scope === 'MULTI' ? 'block' : 'none'}">
            <label>Sélection multiple</label>
            <div style="padding:6px 8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;color:#1e3a8a">
              <span id="v196MultiCount">${_v196Ctx.multiSelected.size}</span> sélectionné(s)
            </div>
          </div>
          <div id="v196AllSummaryWrap" style="display:${_v196Ctx.scope === 'ALL' ? 'block' : 'none'}">
            <label>Couverture</label>
            <div style="padding:6px 8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;color:#0f172a">
              ${allLabel} (${_v196Ctx.catalog.length})
            </div>
          </div>
          <div>
            <label>Période</label>
            <select id="v196ModeSel" onchange="v196OnModeChange()" style="width:100%;padding:6px">
              <option value="RANGE" selected>Du ... Au ...</option>
              <option value="FROM">À partir d'une date</option>
              <option value="ALL">Tout l'historique</option>
            </select>
          </div>
          <div id="v196DuWrap"><label>Du (JJ/MM/AAAA)</label><input type="text" id="v196DuInp" value="${_firstOfMonthFr196()}" placeholder="01/11/2026" style="width:100%;padding:6px"></div>
          <div id="v196AuWrap"><label>Au (JJ/MM/AAAA)</label><input type="text" id="v196AuInp" value="${_todayFr196()}" placeholder="31/12/2026" style="width:100%;padding:6px"></div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-primary btn-sm" onclick="v196RefreshStmt()">Afficher</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v196PrintStmtA4()">Imprimer A4</button>
          </div>
        </div>

        <div id="v196MultiBox" style="display:${_v196Ctx.scope === 'MULTI' ? 'block' : 'none'};background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:10px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px">
            <input type="text" id="v196MultiSearch" placeholder="Rechercher dans la liste..." oninput="v196RenderMultiList()" style="max-width:260px;padding:5px 8px;font-size:12px">
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-ghost btn-sm" onclick="v196SelectAllMulti(true)">Tout cocher</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="v196SelectAllMulti(false)">Tout décocher</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="v196RefreshStmt()">Actualiser</button>
            </div>
          </div>
          <div id="v196MultiList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));gap:6px;max-height:150px;overflow-y:auto"></div>
        </div>

        <div id="v196StmtBody"></div>
      </div>`;
    document.body.appendChild(m);
    v196RenderMultiList();
    await v196RefreshStmt();
  };

  window.v196RenderMultiList = function() {
    const box = document.getElementById('v196MultiList');
    if (!box) return;
    const q = (document.getElementById('v196MultiSearch')?.value || '').trim().toUpperCase();
    const list = _v196Ctx.catalog.filter(it => !q || it.nom.includes(q) || it.code.includes(q));
    box.innerHTML = list.map(it => {
      const chk = _v196Ctx.multiSelected.has(it.nom) ? 'checked' : '';
      return `<label style="display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:5px 8px;font-size:11.5px;cursor:pointer">
        <input type="checkbox" value="${_esc196(it.nom)}" ${chk} onchange="v196ToggleMulti(this.value, this.checked)" style="width:auto;margin:0">
        <span><b>${_esc196(it.nom)}</b>${it.code ? ' <small style="color:#64748b">(' + _esc196(it.code) + ')</small>' : ''}</span>
      </label>`;
    }).join('');
    const cnt = document.getElementById('v196MultiCount');
    if (cnt) cnt.textContent = String(_v196Ctx.multiSelected.size);
  };

  window.v196ToggleMulti = function(nom, checked) {
    const k = String(nom || '').trim().toUpperCase();
    if (!k) return;
    if (checked) _v196Ctx.multiSelected.add(k);
    else _v196Ctx.multiSelected.delete(k);
    const cnt = document.getElementById('v196MultiCount');
    if (cnt) cnt.textContent = String(_v196Ctx.multiSelected.size);
  };

  window.v196SelectAllMulti = function(checked) {
    _v196Ctx.multiSelected.clear();
    if (checked) {
      _v196Ctx.catalog.forEach(it => _v196Ctx.multiSelected.add(it.nom));
    }
    v196RenderMultiList();
  };

  window.v196OnScopeChange = function() {
    const sc = document.getElementById('v196ScopeSel')?.value || 'SINGLE';
    _v196Ctx.scope = sc;
    document.getElementById('v196SingleWrap').style.display = sc === 'SINGLE' ? 'block' : 'none';
    document.getElementById('v196MultiSummaryWrap').style.display = sc === 'MULTI' ? 'block' : 'none';
    document.getElementById('v196AllSummaryWrap').style.display = sc === 'ALL' ? 'block' : 'none';
    document.getElementById('v196MultiBox').style.display = sc === 'MULTI' ? 'block' : 'none';
    v196RefreshStmt();
  };

  window.v196OnModeChange = function() {
    const md = document.getElementById('v196ModeSel')?.value || 'RANGE';
    _v196Ctx.mode = md;
    document.getElementById('v196DuWrap').style.display = (md === 'FROM' || md === 'RANGE') ? 'block' : 'none';
    document.getElementById('v196AuWrap').style.display = (md === 'RANGE') ? 'block' : 'none';
  };

  window.v196RefreshStmt = async function() {
    const body = document.getElementById('v196StmtBody');
    if (!body) return;
    const isCli = _v196Ctx.kind === 'CLIENTS';
    const sc = document.getElementById('v196ScopeSel')?.value || _v196Ctx.scope;
    const md = document.getElementById('v196ModeSel')?.value || _v196Ctx.mode;
    const du = (document.getElementById('v196DuInp')?.value || '').trim();
    const au = (document.getElementById('v196AuInp')?.value || '').trim();
    const singleNom = (document.getElementById('v196SingleSel')?.value || _v196Ctx.singleNom || '').trim();
    const targets = sc === 'MULTI' ? Array.from(_v196Ctx.multiSelected).join(',') : singleNom;

    if (sc === 'MULTI' && _v196Ctx.multiSelected.size === 0) {
      body.innerHTML = `<div style="padding:16px;text-align:center;color:#64748b;background:#f8fafc;border-radius:8px;border:1px dashed #cbd5e1">Cochez au moins un ${isCli ? 'client' : 'fournisseur'} ci-dessus puis cliquez sur <b>Actualiser</b>.</div>`;
      return;
    }

    const endpoint = isCli ? '/api/clients/statement' : '/api/fournisseurs/statement';
    try {
      const res = await api(`${endpoint}?scope=${encodeURIComponent(sc)}&nom=${encodeURIComponent(singleNom)}&targets=${encodeURIComponent(targets)}&mode=${encodeURIComponent(md)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);
      _v196Ctx.lastData = res;

      const soldeOuv = Number(res.solde_ouverture || 0);
      const perDebit = Number((isCli ? res.periode_debit : res.periode_achats) || 0);
      const perCredit = Number((isCli ? res.periode_credit : res.periode_reglements) || 0);
      const soldePer = Number(res.periode_net || 0);
      const soldeFin = Number(res.solde_final || 0);

      const lblDebit = isCli ? 'Factures / Créances Période (+)' : 'Achats / Factures Période (+)';
      const lblCredit = isCli ? 'Encaissements Période (−)' : 'Règlements Période (−)';

      const kpiHtml = `
        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:10px">
          <div class="kpi"><div class="k-lbl">Solde Ouverture</div><div class="k-val" style="font-size:15px">${fmt(soldeOuv)} DA</div></div>
          <div class="kpi"><div class="k-lbl">${lblDebit}</div><div class="k-val" style="font-size:15px;color:#1d4ed8">${fmt(perDebit)} DA</div></div>
          <div class="kpi green"><div class="k-lbl">${lblCredit}</div><div class="k-val" style="font-size:15px">${fmt(perCredit)} DA</div></div>
          <div class="kpi gold"><div class="k-lbl">Variation Période</div><div class="k-val" style="font-size:15px">${fmt(soldePer)} DA</div></div>
          <div class="kpi red"><div class="k-lbl">Solde Final</div><div class="k-val" style="font-size:16px">${fmt(soldeFin)} DA</div></div>
        </div>`;

      if (sc === 'SINGLE') {
        const ops = res.operations || [];
        let runS = soldeOuv;
        if (isCli) {
          body.innerHTML = kpiHtml + `
            <div class="tbl-wrap" style="max-height:52vh"><table class="dt">
              <thead><tr><th>Date</th><th>Description / N° Facture</th><th class="num">Factures / Débit (+)</th><th class="num">Encaissements (−)</th><th class="num">Solde Cumulé</th><th>Observation</th></tr></thead>
              <tbody>
                ${(md !== 'ALL' && Math.abs(soldeOuv) > 0.01) ? `<tr style="background:#fef9c3"><td colspan="4"><b>Solde d'ouverture avant le ${_esc196(du)}</b></td><td class="num"><b>${fmt(soldeOuv)}</b></td><td>Report antérieur</td></tr>` : ''}
                ${ops.length ? ops.map(o => {
                  const dv = Number(o.debit || 0), cv = Number(o.credit || 0);
                  runS += (dv - cv);
                  return `<tr>
                    <td style="white-space:nowrap">${_esc196(o.date_op || '-')}</td>
                    <td><b>${_esc196(o.description || '-')}</b></td>
                    <td class="num" style="color:#1d4ed8"><b>${dv ? fmt(dv) : '-'}</b></td>
                    <td class="num" style="color:#15803d"><b>${cv ? fmt(cv) : '-'}</b></td>
                    <td class="num"><b>${fmt(runS)}</b></td>
                    <td style="max-width:240px;white-space:normal;font-size:11px">${_esc196(o.observation || '')}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:16px">Aucune opération sur cette période</td></tr>`}
              </tbody>
              <tfoot>
                <tr style="background:#e2e8f0;font-weight:900;color:#0f172a;border-top:2px solid #334155">
                  <td>TOTAL</td>
                  <td>${ops.length} opération(s)</td>
                  <td class="num" style="color:#1d4ed8">${fmt(perDebit)}</td>
                  <td class="num" style="color:#15803d">${fmt(perCredit)}</td>
                  <td class="num" style="color:#b91c1c">${fmt(soldeFin)}</td>
                  <td>Var. période : ${fmt(soldePer)} DA</td>
                </tr>
              </tfoot>
            </table></div>`;
        } else {
          body.innerHTML = kpiHtml + `
            <div class="tbl-wrap" style="max-height:52vh"><table class="dt">
              <thead><tr><th>Date</th><th>N° Fact / BR / Pièce</th><th class="num">Montant HT</th><th class="num">TVA</th><th class="num">Achats TTC (+)</th><th class="num">Règlements (−)</th><th>Date Règl.</th><th class="num">Solde Cumulé</th><th>Observation</th></tr></thead>
              <tbody>
                ${(md !== 'ALL' && Math.abs(soldeOuv) > 0.01) ? `<tr style="background:#fef9c3"><td colspan="7"><b>Solde d'ouverture avant le ${_esc196(du)}</b></td><td class="num"><b>${fmt(soldeOuv)}</b></td><td>Report antérieur</td></tr>` : ''}
                ${ops.length ? ops.map(o => {
                  const av = Number(o.achats_ttc || 0), rv = Number(o.reglement || 0);
                  runS += (av - rv);
                  return `<tr>
                    <td style="white-space:nowrap">${_esc196(o.date_op || '-')}</td>
                    <td><b>${_esc196(o.num_piece || '-')}</b></td>
                    <td class="num">${o.montant_ht ? fmt(o.montant_ht) : '-'}</td>
                    <td class="num">${o.tva ? fmt(o.tva) : '-'}</td>
                    <td class="num" style="color:#1d4ed8"><b>${av ? fmt(av) : '-'}</b></td>
                    <td class="num" style="color:#15803d"><b>${rv ? fmt(rv) : '-'}</b></td>
                    <td style="white-space:nowrap">${_esc196(o.date_reglement || '-')}</td>
                    <td class="num"><b>${fmt(runS)}</b></td>
                    <td style="max-width:220px;white-space:normal;font-size:11px">${_esc196(o.observation || '')}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="9" style="text-align:center;color:#64748b;padding:16px">Aucune opération sur cette période</td></tr>`}
              </tbody>
              <tfoot>
                <tr style="background:#e2e8f0;font-weight:900;color:#0f172a;border-top:2px solid #334155">
                  <td>TOTAL</td>
                  <td>${ops.length} op.</td>
                  <td>—</td>
                  <td>—</td>
                  <td class="num" style="color:#1d4ed8">${fmt(perDebit)}</td>
                  <td class="num" style="color:#15803d">${fmt(perCredit)}</td>
                  <td>—</td>
                  <td class="num" style="color:#b91c1c">${fmt(soldeFin)}</td>
                  <td>Var. période : ${fmt(soldePer)} DA</td>
                </tr>
              </tfoot>
            </table></div>`;
        }
      } else {
        const items = res.items || [];
        body.innerHTML = kpiHtml + `
          <div class="tbl-wrap" style="max-height:52vh"><table class="dt">
            <thead><tr>
              <th>Code</th>
              <th>${isCli ? 'Client' : 'Fournisseur'}</th>
              <th class="num">Solde Ouverture (DA)</th>
              <th class="num">${isCli ? 'Factures Période (+)' : 'Achats Période (+)'}</th>
              <th class="num">${isCli ? 'Encaissements Période (−)' : 'Règlements Période (−)'}</th>
              <th class="num">Solde Final (DA)</th>
              <th>Action</th>
            </tr></thead>
            <tbody>
              ${items.length ? items.map(it => {
                const nm = isCli ? it.client : it.fournisseur;
                const deb = isCli ? it.factures_periode : it.achats_periode;
                const cred = isCli ? it.encaissements_periode : it.reglements_periode;
                return `<tr>
                  <td><b>${_esc196(it.code || '-')}</b></td>
                  <td><b>${_esc196(nm)}</b></td>
                  <td class="num">${fmt(it.solde_ouverture)}</td>
                  <td class="num" style="color:#1d4ed8"><b>${fmt(deb)}</b></td>
                  <td class="num" style="color:#15803d"><b>${fmt(cred)}</b></td>
                  <td class="num"><b>${fmt(it.solde_final)}</b></td>
                  <td><button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:11px" onclick="v196DrillSingle('${_esc196(nm).replace(/'/g, "\'")}')">Détail</button></td>
                </tr>`;
              }).join('') : `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:16px">Aucun enregistrement trouvé</td></tr>`}
            </tbody>
            <tfoot>
              <tr style="background:#e2e8f0;font-weight:900;color:#0f172a;border-top:2px solid #334155">
                <td>TOTAL</td>
                <td>${items.length} ${isCli ? 'client(s)' : 'fournisseur(s)'}</td>
                <td class="num">${fmt(soldeOuv)}</td>
                <td class="num" style="color:#1d4ed8">${fmt(perDebit)}</td>
                <td class="num" style="color:#15803d">${fmt(perCredit)}</td>
                <td class="num" style="color:#b91c1c">${fmt(soldeFin)}</td>
                <td>—</td>
              </tr>
            </tfoot>
          </table></div>`;
      }
    } catch (e) {
      body.innerHTML = `<div style="color:#b91c1c;padding:12px">${_esc196(e.message)}</div>`;
    }
  };

  window.v196DrillSingle = function(nom) {
    const scSel = document.getElementById('v196ScopeSel');
    const sgSel = document.getElementById('v196SingleSel');
    if (scSel) scSel.value = 'SINGLE';
    if (sgSel) sgSel.value = nom;
    _v196Ctx.scope = 'SINGLE';
    _v196Ctx.singleNom = nom;
    v196OnScopeChange();
  };

  window.v196PrintStmtA4 = function() {
    const isCli = _v196Ctx.kind === 'CLIENTS';
    const sc = document.getElementById('v196ScopeSel')?.value || _v196Ctx.scope;
    const md = document.getElementById('v196ModeSel')?.value || _v196Ctx.mode;
    const du = (document.getElementById('v196DuInp')?.value || '').trim();
    const au = (document.getElementById('v196AuInp')?.value || '').trim();
    const singleNom = (document.getElementById('v196SingleSel')?.value || _v196Ctx.singleNom || '').trim();
    const targets = sc === 'MULTI' ? Array.from(_v196Ctx.multiSelected).join(',') : singleNom;
    if (sc === 'MULTI' && !targets) {
      toast('Veuillez sélectionner au moins un élément avant impression', true);
      return;
    }
    const docType = isCli ? 'ETAT_CLI_PERIODE' : 'ETAT_FRN_PERIODE_V2';
    const docKey = `${sc}||${targets}||${md}||${du}||${au}`;
    printDoc(docType, docKey);
  };

  // 1. Hook viewClients (Suivi Clients & Créances)
  if (typeof window.viewClients === 'function') {
    const _origViewClients196 = window.viewClients;
    window.viewClients = async function(...args) {
      await _origViewClients196.apply(this, args);
      // Remove generic v195 button if present and add dedicated Relevé Période Clients button
      document.getElementById('v195QuickAll_CLIENTS_FIN')?.remove();
      const hdrActs = document.querySelector('#mainView .view-header .actions');
      if (hdrActs && !document.getElementById('v196TopCliStmtBtn')) {
        const b = document.createElement('button');
        b.id = 'v196TopCliStmtBtn';
        b.type = 'button';
        b.className = 'btn btn-primary btn-sm';
        b.style.marginRight = '6px';
        b.textContent = 'Relevé Période Clients';
        b.onclick = () => window.openV196PeriodStatementModal('CLIENTS', null, '');
        hdrActs.insertBefore(b, hdrActs.firstChild);
      }

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        tr.querySelectorAll('.v195-row-pr-btn').forEach(x => x.remove());
        if (tr.querySelector('.v196-cli-stmt-btn')) return;
        const encBtn = tr.querySelector('button[onclick^="encCli("]');
        let cid = null, cnom = '';
        if (encBtn) {
          const m = encBtn.getAttribute('onclick').match(/encCli\((\d+),'([^']*)'/);
          if (m) { cid = Number(m[1]); cnom = m[2].replace(/\'/g, "'"); }
        }
        if (!cnom) cnom = ((tr.children[1]?.textContent || '').split('
')[0] || '').trim();
        if (!cnom) return;
        const lastTd = tr.lastElementChild;
        if (!lastTd) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm v196-cli-stmt-btn';
        btn.style.cssText = 'padding:3px 7px;font-size:11px;margin-left:4px;background:#eef2ff;color:#1e3a8a;border:1px solid #93c5fd';
        btn.title = 'Extraire le relevé de compte client par période (Du ... Au ...)';
        btn.textContent = 'Relevé Période';
        btn.onclick = (ev) => {
          ev.stopPropagation();
          window.openV196PeriodStatementModal('CLIENTS', cid, cnom);
        };
        lastTd.appendChild(btn);
      });
    };
  }

  // 2. Hook viewFournisseurs (Répertoire Fournisseurs)
  if (typeof window.viewFournisseurs === 'function') {
    const _origViewFourn196 = window.viewFournisseurs;
    window.viewFournisseurs = async function(...args) {
      await _origViewFourn196.apply(this, args);
      document.getElementById('v195QuickAll_SUPPLIERS_FIN')?.remove();
      const hdrActs = document.querySelector('#mainView .view-header .actions');
      if (hdrActs && !document.getElementById('v196TopFrnStmtBtn')) {
        const b = document.createElement('button');
        b.id = 'v196TopFrnStmtBtn';
        b.type = 'button';
        b.className = 'btn btn-primary btn-sm';
        b.style.marginRight = '6px';
        b.textContent = 'Relevé Période Fournisseurs';
        b.onclick = () => window.openV196PeriodStatementModal('FOURNISSEURS', null, '');
        hdrActs.insertBefore(b, hdrActs.firstChild);
      }

      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        tr.querySelectorAll('.v195-row-pr-btn').forEach(x => x.remove());
        if (tr.querySelector('.v196-frn-stmt-btn')) return;
        const fnom = ((tr.children[1]?.textContent || '').split('
')[0] || '').trim();
        if (!fnom) return;
        const lastTd = tr.lastElementChild;
        if (!lastTd) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm v196-frn-stmt-btn';
        btn.style.cssText = 'padding:3px 7px;font-size:11px;margin-left:4px;background:#eef2ff;color:#1e3a8a;border:1px solid #93c5fd';
        btn.title = 'Extraire le relevé de compte fournisseur par période (Du ... Au ...)';
        btn.textContent = 'Relevé Période';
        btn.onclick = (ev) => {
          ev.stopPropagation();
          window.openV196PeriodStatementModal('FOURNISSEURS', null, fnom);
        };
        lastTd.appendChild(btn);
      });
    };
  }

  // 3. Hook viewEtatFournisseur (État & Paiements Fourn.)
  if (typeof window.viewEtatFournisseur === 'function') {
    const _origViewEF196 = window.viewEtatFournisseur;
    window.viewEtatFournisseur = async function(...args) {
      await _origViewEF196.apply(this, args);
      const hdrActs = document.querySelector('#mainView .view-header .actions');
      if (hdrActs && !document.getElementById('v196EfStmtBtn')) {
        const b = document.createElement('button');
        b.id = 'v196EfStmtBtn';
        b.type = 'button';
        b.className = 'btn btn-primary btn-sm';
        b.style.marginRight = '6px';
        b.textContent = 'Relevé Période Fournisseurs';
        b.onclick = () => {
          const curNom = (document.getElementById('efNom')?.value || '').trim();
          window.openV196PeriodStatementModal('FOURNISSEURS', null, curNom);
        };
        hdrActs.insertBefore(b, hdrActs.firstChild);
      }
    };
  }
})();



// === V197 ENGINE: HARMONISATION RAPPORTS PÉRIODIQUES UNIFIÉS (SOLDE OUVERTURE + DÉTAIL) & ACCÈS RAPIDES ===
(function() {
  function _esc197(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Upgrade v195RunRapport so CLIENTS_FIN & SUPPLIERS_FIN also display the detailed movement table when Single or Multi
  if (typeof window.v195RunRapport === 'function') {
    const _origRun195 = window.v195RunRapport;
    window.v195RunRapport = async function(...args) {
      await _origRun195.apply(this, args);
      const typeSel = document.getElementById('v195TypeSel')?.value || 'ENGIN_CONSO';
      if (typeSel !== 'CLIENTS_FIN' && typeSel !== 'SUPPLIERS_FIN') return;

      const out = document.getElementById('v195RapportOutput');
      if (!out) return;
      const scopeSel = document.getElementById('v195ScopeSel')?.value || 'ALL';
      const duRaw = document.getElementById('v195DuDate')?.value || '';
      const auRaw = document.getElementById('v195AuDate')?.value || '';
      const du = duRaw ? duRaw.split('-').reverse().join('/') : '';
      const au = auRaw ? auRaw.split('-').reverse().join('/') : '';
      let targets = '';
      if (scopeSel === 'SINGLE') {
        targets = (document.getElementById('v195SingleSel')?.value || '').trim().toUpperCase();
      } else if (scopeSel === 'MULTI') {
        targets = Array.from(document.querySelectorAll('#v195MultiList input[type="checkbox"]:checked'))
          .map(c => c.value.trim().toUpperCase()).filter(Boolean).join(',');
      }

      try {
        const res = await api(`/api/period-reports/unified?report_type=${encodeURIComponent(typeSel)}&scope=${encodeURIComponent(scopeSel)}&targets=${encodeURIComponent(targets)}&du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`);
        const ops = res.operations || [];
        if (!ops.length || document.getElementById('v197DetailOpsCard')) return;

        const isCli = typeSel === 'CLIENTS_FIN';
        const card = document.createElement('div');
        card.id = 'v197DetailOpsCard';
        card.className = 'card';
        card.innerHTML = isCli
          ? `<h3>Détail des Opérations Clients sur la Période (${ops.length})</h3>
             <div class="tbl-wrap" style="max-height:360px"><table class="dt">
               <thead><tr><th>Date</th><th>Client</th><th>Description / N° Facture</th><th class="num">Factures / Débit (DA)</th><th class="num">Encaissements (DA)</th><th class="num">Solde Cumulé (DA)</th><th>Observation</th></tr></thead>
               <tbody>${ops.map(o => `<tr>
                 <td style="white-space:nowrap">${_esc197(o.date_op || '-')}</td>
                 <td><b>${_esc197(o.client_nom || '-')}</b></td>
                 <td>${_esc197(o.description || '-')}</td>
                 <td class="num" style="color:#1d4ed8"><b>${Number(o.debit || 0) ? fmt(o.debit) : '-'}</b></td>
                 <td class="num" style="color:#15803d"><b>${Number(o.credit || 0) ? fmt(o.credit) : '-'}</b></td>
                 <td class="num"><b>${fmt(o.solde_cumule || 0)}</b></td>
                 <td style="font-size:11px">${_esc197(o.observation || '')}</td>
               </tr>`).join('')}</tbody>
             </table></div>`
          : `<h3>Détail des Achats &amp; Règlements Fournisseurs sur la Période (${ops.length})</h3>
             <div class="tbl-wrap" style="max-height:360px"><table class="dt">
               <thead><tr><th>Date</th><th>Fournisseur</th><th>N° Fact / BR / Pièce</th><th class="num">Montant HT</th><th class="num">TVA</th><th class="num">Achats TTC (DA)</th><th class="num">Règlements (DA)</th><th>Date Règl.</th><th class="num">Solde Cumulé (DA)</th><th>Observation</th></tr></thead>
               <tbody>${ops.map(o => `<tr>
                 <td style="white-space:nowrap">${_esc197(o.date_op || '-')}</td>
                 <td><b>${_esc197(o.fournisseur || '-')}</b></td>
                 <td><b>${_esc197(o.num_piece || '-')}</b></td>
                 <td class="num">${Number(o.montant_ht || 0) ? fmt(o.montant_ht) : '-'}</td>
                 <td class="num">${Number(o.tva || 0) ? fmt(o.tva) : '-'}</td>
                 <td class="num" style="color:#1d4ed8"><b>${Number(o.achats_ttc || 0) ? fmt(o.achats_ttc) : '-'}</b></td>
                 <td class="num" style="color:#15803d"><b>${Number(o.reglement || 0) ? fmt(o.reglement) : '-'}</b></td>
                 <td style="white-space:nowrap">${_esc197(o.date_reglement || '-')}</td>
                 <td class="num"><b>${fmt(o.solde_cumule || 0)}</b></td>
                 <td style="font-size:11px">${_esc197(o.observation || '')}</td>
               </tr>`).join('')}</tbody>
             </table></div>`;
        out.appendChild(card);
      } catch (e) {}
    };
  }

  // Ensure Sous-Traitants header also offers a quick link to Rapports Périodiques (Consommation par Sous-Traitant)
  if (typeof window.viewSousTraitants === 'function') {
    const _origViewST197 = window.viewSousTraitants;
    window.viewSousTraitants = async function(...args) {
      await _origViewST197.apply(this, args);
      const hdrActs = document.querySelector('#mainView .view-header .actions');
      if (hdrActs && !document.getElementById('v197StConsoPeriodeBtn')) {
        const b = document.createElement('button');
        b.id = 'v197StConsoPeriodeBtn';
        b.type = 'button';
        b.className = 'btn btn-ghost btn-sm';
        b.style.marginRight = '6px';
        b.textContent = 'Consommation Période (Du ... Au ...)';
        b.onclick = () => {
          if (typeof window.openRapportsPeriodiquesPreset === 'function') {
            window.openRapportsPeriodiquesPreset('ST_CONSO', 'ALL', '');
          }
        };
        hdrActs.insertBefore(b, hdrActs.firstChild);
      }
    };
  }
})();
