/* ============================================================================
   SARL EL HOUDA TRANS — ERP
   Module: static/js/atelier.js (Achats & Atelier : BC, BR, Feu Vert Magasin -> Finance, BS/Retours, OM)
   ============================================================================ */


// 5. BONS DE COMMANDE (BC) — MULTI-PIÈCES + RECHERCHE + PRINT
// ============================================================================
let _bcDocs = [], _bcCart = [], _bcCur = '';
async function viewBC() {
  _bcDocs = await api('/api/bc');
  _bcCart = []; _bcCur = '';
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Bons de Commande Fournisseurs (BC)</h1><div class="sub">Multi-pièces • Recherche intelligente • Modification &amp; Impression A4</div></div></div>
    <div class="split">
      <div class="card">
        <h3>Liste des BC (${_bcDocs.length})</h3>
        <input type="text" id="bcQ" placeholder="Rechercher N° BC, fournisseur..." oninput="renderBCList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:55vh"><table class="dt"><thead><tr><th>N° BC</th><th>Date</th><th>Fournisseur</th></tr></thead><tbody id="bcListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="bcTitle">Nouveau Bon de Commande <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newBC()">+ Nouveau</button><button class="btn btn-success btn-sm" onclick="if(_bcCur) navTo('br',{from_bc:_bcCur}); else toast('Sélectionnez ou enregistrez un BC',true)">📥 Réceptionner (Créer BR)</button><button class="btn btn-gold btn-sm" onclick="if(_bcCur) printDoc('BC',_bcCur); else toast('Sélectionnez ou enregistrez un BC',true)">🖨️ Imprimer BC</button></div></h3>
        <div class="form-grid">
          <div><label>FOURNISSEUR * <span id="bcNextBadge" class="bdg bdg-info" style="display:none;margin-left:4px"></span></label><input type="text" id="bcFourn" list="dlFournisseurs" oninput="previewNextBC(this.value)" onchange="previewNextBC(this.value)"></div>
          <div><label>DEMANDEUR</label><input type="text" id="bcDem" value="CHEF ATELIER"></div>
          <div><label>OBJET / MOTIF</label><input type="text" id="bcObj"></div>
        </div>
        <div class="form-grid" style="background:#f9fafb;padding:10px;border-radius:8px;border:1px solid var(--border)">
          <div style="grid-column:span 2"><label>PIÈCE (Tapez les 1ères lettres) *</label><input type="text" id="bcPiece" list="dlPieces"></div>
          <div><label>QTÉ *</label><input type="number" step="any" id="bcQte" value="1"></div>
          <div><label>REMARQUE</label><input type="text" id="bcRem"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-primary" onclick="addBCLine()">+ Ajouter Ligne</button></div>
        </div>
        <div class="tbl-wrap" style="max-height:220px;margin-bottom:12px"><table class="dt"><thead><tr><th>Pièce</th><th class="num">Qté</th><th>Remarque</th><th></th></tr></thead><tbody id="bcCartBody"></tbody></table></div>
        <button class="btn btn-burg" onclick="saveBC()">💾 Enregistrer le BC Complet</button>
      </div>
    </div>`;
  renderBCList(); renderBCCart();
}
function renderBCList() {
  const q = document.getElementById('bcQ').value;
  const rows = _bcDocs.filter(d => smartMatch(`${d.num_bc} ${d.date_bc} ${d.fournisseur} ${d.objet}`, q)).slice(0, 150);
  document.getElementById('bcListBody').innerHTML = rows.map(d => `<tr style="cursor:pointer" class="${d.num_bc===_bcCur?'selected':''}" onclick="loadBC('${d.num_bc}')"><td><b>${d.num_bc}</b></td><td>${d.date_bc}</td><td>${d.fournisseur}</td></tr>`).join('');
}
function loadBC(num) {
  const d = _bcDocs.find(x => x.num_bc === num); if (!d) return;
  _bcCur = d.num_bc; _bcCart = d.lignes.map(l => ({...l}));
  document.getElementById('bcTitle').firstChild.textContent = `Modifier BC : ${d.num_bc} `;
  document.getElementById('bcFourn').value = d.fournisseur; document.getElementById('bcDem').value = d.demandeur; document.getElementById('bcObj').value = d.objet;
  renderBCList(); renderBCCart();
}
function newBC() { _bcCur = ''; _bcCart = []; document.getElementById('bcTitle').firstChild.textContent = 'Nouveau Bon de Commande '; ['bcFourn','bcObj','bcPiece','bcRem'].forEach(i=>document.getElementById(i).value=''); renderBCList(); renderBCCart(); }
function addBCLine() {
  const p = document.getElementById('bcPiece').value.trim(), q = Number(document.getElementById('bcQte').value);
  if (!p || q <= 0) return toast('Pièce et quantité valide requises', true);
  _bcCart.push({ designation: p.toUpperCase(), quantite: q, remarque: document.getElementById('bcRem').value.toUpperCase() });
  document.getElementById('bcPiece').value = ''; document.getElementById('bcQte').value = 1; document.getElementById('bcRem').value = '';
  renderBCCart();
}
function renderBCCart() {
  document.getElementById('bcCartBody').innerHTML = _bcCart.map((l, i) => `<tr><td>${l.designation}</td><td class="num">${l.quantite}</td><td>${l.remarque||''}</td><td><button class="btn btn-danger btn-sm" onclick="_bcCart.splice(${i},1);renderBCCart()">✕</button></td></tr>`).join('');
}
async function saveBC() {
  try {
    const res = await api('/api/bc', 'POST', { num_bc: _bcCur, fournisseur: document.getElementById('bcFourn').value, demandeur: document.getElementById('bcDem').value, objet: document.getElementById('bcObj').value, lignes: _bcCart });
    toast(`BC enregistré : ${res.num_bc}`); _bcCur = res.num_bc;
    _bcDocs = await api('/api/bc'); renderBCList();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 6. BONS DE RÉCEPTION (BR) — AUTO-CANCEL TVA ON ESPÈCES + PRINT
// ============================================================================
let _brDocs = [], _brCart = [], _brCur = '';
async function viewBR() {
  _brDocs = await api('/api/br');
  _brCart = []; _brCur = '';
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Bons de Réception / Entrées Stock (BR)</h1><div class="sub">TVA annulée automatiquement en mode ESPÈCES • Mise à jour immédiate du stock</div></div></div>
    <div class="split">
      <div class="card">
        <h3>Liste des BR (${_brDocs.length})</h3>
        <input type="text" id="brQ" placeholder="Rechercher N° BR, fournisseur, BL..." oninput="renderBRList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:55vh"><table class="dt"><thead><tr><th>N° BR</th><th>Fournisseur</th><th class="num">TTC</th></tr></thead><tbody id="brListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="brTitle">Nouveau Bon de Réception <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newBR()">+ Nouveau</button><button class="btn btn-gold btn-sm" onclick="if(_brCur) printDoc('BR',_brCur); else toast('Sélectionnez ou enregistrez un BR',true)">🖨️ Imprimer BR</button></div></h3>
        <div class="form-grid">
          <div><label>FOURNISSEUR *</label><input type="text" id="brFourn" list="dlFournisseurs"></div>
          <div><label>N° BC</label><input type="text" id="brBC"></div>
          <div><label>N° BL / FACTURE</label><input type="text" id="brBL"></div>
          <div><label>MODE PAIEMENT</label><select id="brMode" onchange="toggleBRTVA()"><option value="FACTURE">FACTURE</option><option value="ESPÈCES">ESPÈCES</option></select></div>
          <div><label>TVA 19% ?</label><select id="brTVA"><option value="OUI">OUI</option><option value="NON">NON</option></select></div>
        </div>
        <div class="form-grid" style="background:#f9fafb;padding:10px;border-radius:8px;border:1px solid var(--border)">
          <div style="grid-column:span 2"><label>PIÈCE REÇUE *</label><input type="text" id="brPiece" list="dlPieces"></div>
          <div><label>QTÉ *</label><input type="number" step="any" id="brQte" value="1"></div>
          <div><label>P.U HT (DA)</label><input type="number" step="any" id="brPU" value="0"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-primary" onclick="addBRLine()">+ Ajouter</button></div>
        </div>
        <div class="tbl-wrap" style="max-height:220px;margin-bottom:12px"><table class="dt"><thead><tr><th>Pièce</th><th class="num">Qté</th><th class="num">P.U HT</th><th class="num">Total HT</th><th></th></tr></thead><tbody id="brCartBody"></tbody></table></div>
        <button class="btn btn-success" onclick="saveBR()">💾 Enregistrer BR &amp; MAJ Stock</button>
      </div>
    </div>`;
  renderBRList(); renderBRCart();
}
function toggleBRTVA() {
  const m = document.getElementById('brMode').value;
  const t = document.getElementById('brTVA');
  if (m === 'ESPÈCES') { t.value = 'NON'; t.disabled = true; } else { t.disabled = false; }
}
function renderBRList() {
  const q = document.getElementById('brQ').value;
  const rows = _brDocs.filter(d => smartMatch(`${d.num_br} ${d.fournisseur} ${d.num_bl} ${d.statut_validation}`, q)).slice(0, 150);
  document.getElementById('brListBody').innerHTML = rows.map(d => `<tr style="cursor:pointer" class="${d.num_br===_brCur?'selected':''}" onclick="loadBR('${d.num_br}')"><td><b>${d.num_br}</b></td><td>${d.fournisseur}</td><td class="num">${fmt(d.total_ttc)}</td></tr>`).join('');
}
function loadBR(num) {
  const d = _brDocs.find(x => x.num_br === num); if (!d) return;
  _brCur = d.num_br; _brCart = d.lignes.map(l => ({...l}));
  document.getElementById('brTitle').firstChild.textContent = `Modifier BR : ${d.num_br} `;
  document.getElementById('brFourn').value = d.fournisseur; document.getElementById('brBC').value = d.num_bc; document.getElementById('brBL').value = d.num_bl;
  document.getElementById('brMode').value = d.mode_paiement; document.getElementById('brTVA').value = d.tva_19; toggleBRTVA();
  renderBRList(); renderBRCart();
}
function newBR() { _brCur = ''; _brCart = []; document.getElementById('brTitle').firstChild.textContent = 'Nouveau Bon de Réception '; ['brFourn','brBC','brBL','brPiece'].forEach(i=>document.getElementById(i).value=''); renderBRList(); renderBRCart(); }
function addBRLine() {
  const p = document.getElementById('brPiece').value.trim(), q = Number(document.getElementById('brQte').value), pu = Number(document.getElementById('brPU').value);
  if (!p || q <= 0) return toast('Pièce et quantité requises', true);
  _brCart.push({ designation: p.toUpperCase(), quantite: q, pu_ht: pu });
  document.getElementById('brPiece').value = ''; document.getElementById('brQte').value = 1; document.getElementById('brPU').value = 0;
  renderBRCart();
}
function renderBRCart() {
  document.getElementById('brCartBody').innerHTML = _brCart.map((l, i) => `<tr><td>${l.designation}</td><td class="num">${l.quantite}</td><td class="num">${fmt(l.pu_ht)}</td><td class="num">${fmt(l.quantite*l.pu_ht)}</td><td><button class="btn btn-danger btn-sm" onclick="_brCart.splice(${i},1);renderBRCart()">✕</button></td></tr>`).join('');
}
async function saveBR() {
  try {
    const res = await api('/api/br', 'POST', {
      num_br: _brCur, fournisseur: document.getElementById('brFourn').value, num_bc: document.getElementById('brBC').value,
      num_bl: document.getElementById('brBL').value, mode_paiement: document.getElementById('brMode').value, tva_19: document.getElementById('brTVA').value, lignes: _brCart
    });
    toast(`BR enregistré : ${res.num_br}`); _brCur = res.num_br;
    _brDocs = await api('/api/br'); renderBRList();
  } catch (e) { toast(e.message, true); }
}

// ============================================================================
// 7. FEU VERT MAGASIN -> FINANCE
// ============================================================================
async function viewFeuVert() {
  const all = await api('/api/br');
  const att = all.filter(b => b.statut_validation === 'EN ATTENTE');
  const validated = all.filter(b => b.statut_validation === 'FEU VERT FINANCE').slice(0, 40);
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div>
        <h1>Feu Vert Magasin → Comptabilité &amp; Finance (${att.length} en attente)</h1>
        <div class="sub">Validation du BL / Facture et activation de la TVA 19% uniquement lors du transfert vers Comptabilité &amp; Finance</div>
      </div>
    </div>
    <div class="card">
      <h3>Bons de Réception en attente de Feu Vert Finance</h3>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>N° BR</th><th>Date</th><th>Fournisseur</th><th>Mode</th><th>N° BL / Facture</th><th class="num">Total HT (DA)</th><th>TVA 19% (Finance)</th><th class="num">Total TTC Finance (DA)</th><th>Action</th>
      </tr></thead><tbody>
        ${att.length ? att.map(b => {
          const htVal = (b.lignes || []).reduce((s, l) => s + Number(l.quantite||0)*Number(l.pu_ht||0), 0) || Number(b.total_ttc || 0);
          const defTva = (String(b.mode_paiement||'').toUpperCase() === 'ESPÈCES') ? 'NON' : 'OUI';
          const ttcPrev = defTva === 'OUI' ? htVal * 1.19 : htVal;
          return `<tr>
            <td><b>${b.num_br}</b></td>
            <td>${b.date_br}</td>
            <td>${b.fournisseur}</td>
            <td><span class="bdg">${b.mode_paiement || 'FACTURE'}</span></td>
            <td><input type="text" id="fv_bl_${b.num_br}" value="${b.num_bl||''}" style="width:135px" placeholder="N° BL / Facture"></td>
            <td class="num"><b>${fmt(htVal)}</b></td>
            <td>
              <select id="fv_tva_${b.num_br}" onchange="const ht=${htVal}; const v=this.value==='OUI'?ht*1.19:ht; const el=document.getElementById('fv_ttc_${b.num_br}'); if(el) el.textContent=fmt(v);">
                <option value="OUI" ${defTva==='OUI'?'selected':''}>OUI (19%)</option>
                <option value="NON" ${defTva==='NON'?'selected':''}>NON (0%)</option>
              </select>
            </td>
            <td class="num"><b id="fv_ttc_${b.num_br}" style="color:var(--emerald)">${fmt(ttcPrev)}</b></td>
            <td style="white-space:nowrap">
              <button class="btn btn-success btn-sm" onclick="validerBR('${b.num_br}','FEU VERT FINANCE')">✅ Feu Vert Finance</button>
              <button class="btn btn-danger btn-sm" onclick="validerBR('${b.num_br}','REJETÉ')">✕ Rejeter</button>
              <button class="btn btn-gold btn-sm" onclick="printDoc('BR','${b.num_br}')">🖨️</button>
            </td>
          </tr>`;
        }).join('') : '<tr><td colspan="9" class="ctr">Aucun BR en attente de validation.</td></tr>'}
      </tbody></table></div>
    </div>
    <div class="card">
      <h3>Derniers BR validés (Feu Vert Finance — TVA activée pour Finance)</h3>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>N° BR</th><th>Date</th><th>Fournisseur</th><th>N° BL / Facture</th><th>TVA 19%</th><th class="num">Total TTC (DA)</th><th>Action</th>
      </tr></thead><tbody>
        ${validated.length ? validated.map(b => `<tr>
          <td><b>${b.num_br}</b></td><td>${b.date_br}</td><td>${b.fournisseur}</td><td>${b.num_bl||'-'}</td>
          <td><span class="bdg ${b.tva_19==='OUI'?'bdg-ok':'bdg-warn'}">${b.tva_19||'NON'}</span></td>
          <td class="num"><b>${fmt(b.total_ttc)}</b></td>
          <td><button class="btn btn-gold btn-sm" onclick="printDoc('BR','${b.num_br}')">🖨️</button></td>
        </tr>`).join('') : '<tr><td colspan="7" class="ctr">Aucun BR validé récemment.</td></tr>'}
      </tbody></table></div>
    </div>`;
}
async function validerBR(num, stat) {
  const bl = document.getElementById(`fv_bl_${num}`)?.value || '';
  const tvaSel = document.getElementById(`fv_tva_${num}`)?.value || 'OUI';
  await api('/api/br/valider', 'POST', { num_br: num, statut: stat, num_bl: bl, tva_19: tvaSel });
  toast(`${num} → ${stat} (TVA 19%: ${stat === 'FEU VERT FINANCE' ? tvaSel : 'NON'})`);
  await refreshBootstrap(); renderSidebar(); await viewFeuVert();
}
// ============================================================================
// 8. BONS DE SORTIE (BS) — MULTI-ENGINS / MULTI-SITES + LINK TO OM
// ============================================================================
let _bsDocs = [], _bsCart = [], _bsCur = '';
async function viewBS() {
  _bsDocs = await api('/api/bs');
  _bsCart = []; _bsCur = '';
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Bons de Sortie Atelier (BS) — Multi-Pièces &amp; Multi-Engins</h1><div class="sub">Intervention terrain multi-engins • Génération automatique d'Ordre de Mission (+ OM)</div></div></div>
    <div class="split">
      <div class="card">
        <h3>Liste des BS (${_bsDocs.length})</h3>
        <input type="text" id="bsQ" placeholder="Rechercher N° BS, bénéficiaire, OM..." oninput="renderBSList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:55vh"><table class="dt"><thead><tr><th>N° BS</th><th>Date</th><th>Bénéficiaire</th></tr></thead><tbody id="bsListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="bsTitle">Nouveau Bon de Sortie <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newBS()">+ Nouveau</button><button class="btn btn-gold btn-sm" onclick="if(_bsCur) printDoc('BS',_bsCur); else toast('Sélectionnez ou enregistrez un BS',true)">🖨️ Imprimer BS</button></div></h3>
        <div class="form-grid">
          <div><label>TYPE</label><select id="bsType"><option value="SORTIE">SORTIE</option><option value="RETOUR">RETOUR</option></select></div>
          <div><label>BÉNÉFICIAIRE *</label><input type="text" id="bsBen" list="dlEmployes"></div>
          <div><label>N° ORDRE DE MISSION</label>
            <div style="display:flex;gap:5px"><input type="text" id="bsOM" list="dlOM" placeholder="-"><button class="btn btn-burg btn-sm" onclick="createOMFromBS()" title="Créer automatiquement un OM pré-rempli">+ OM</button></div>
          </div>
        </div>
        <div class="form-grid" style="background:#f9fafb;padding:10px;border-radius:8px;border:1px solid var(--border)">
          <div style="grid-column:span 2"><label>PIÈCE *</label><input type="text" id="bsPiece" list="dlPieces"></div>
          <div><label>QTÉ *</label><input type="number" step="any" id="bsQte" value="1"></div>
          <div style="grid-column:span 2"><label>NOM ENGIN (Tapez 01, 02, XCMG...)</label><input type="text" id="bsEnginNom" list="dlEnginNoms" placeholder="Ex: 01 - GRUE XCMG (50T) — EL HOUDA TRANS" onchange="autoFillFromEnginNom(this.value)"></div>
          <div><label>ENGIN / IMMAT *</label><input type="text" id="bsImm" list="dlEngins" onchange="autoFillBSSite(this.value)"><div id="bsEnginInfo" style="font-size:10.5px;font-weight:700;color:var(--navy);margin-top:3px"></div></div>
          <div><label>SITE D'INTERVENTION</label><input type="text" id="bsSite" list="dlSites"></div>
          <div><label>REMARQUE</label><input type="text" id="bsRem"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="addBSLine()">+ Ajouter Pièce</button></div>
        </div>
        <div class="tbl-wrap" style="max-height:220px;margin-bottom:12px"><table class="dt"><thead><tr><th>Pièce</th><th class="num">Qté</th><th>Immat. / Engin &amp; Propriétaire</th><th>Site</th><th>Remarque</th><th></th></tr></thead><tbody id="bsCartBody"></tbody></table></div>
        <button class="btn btn-primary" onclick="saveBS()">💾 Enregistrer le BS Complet</button>
      </div>
    </div>`;
  renderBSList(); renderBSCart();
}
function autoFillBSSite(imm) {
  const fl = CACHE.flotte.find(f => f.immatriculation === imm.toUpperCase().trim());
  if (fl) document.getElementById('bsSite').value = fl.site_actuel;
}
function renderBSList() {
  const q = document.getElementById('bsQ').value;
  const rows = _bsDocs.filter(d => smartMatch(`${d.num_bs} ${d.date_bs} ${d.beneficiaire} ${d.num_om}`, q)).slice(0, 150);
  document.getElementById('bsListBody').innerHTML = rows.map(d => `<tr style="cursor:pointer" class="${d.num_bs===_bsCur?'selected':''}" onclick="loadBS('${d.num_bs}')"><td><b>${d.num_bs}</b></td><td>${d.date_bs}</td><td>${d.beneficiaire}</td></tr>`).join('');
}
function loadBS(num) {
  const d = _bsDocs.find(x => x.num_bs === num); if (!d) return;
  _bsCur = d.num_bs; _bsCart = d.lignes.map(l => ({...l}));
  document.getElementById('bsTitle').firstChild.textContent = `Modifier BS : ${d.num_bs} `;
  document.getElementById('bsType').value = d.type_mvt; document.getElementById('bsBen').value = d.beneficiaire; document.getElementById('bsOM').value = d.num_om;
  renderBSList(); renderBSCart();
}
function newBS() { _bsCur = ''; _bsCart = []; document.getElementById('bsTitle').firstChild.textContent = 'Nouveau Bon de Sortie '; ['bsBen','bsOM','bsPiece','bsImm','bsSite','bsRem'].forEach(i=>document.getElementById(i).value=''); renderBSList(); renderBSCart(); }
function addBSLine() {
  const p = document.getElementById('bsPiece').value.trim(), q = Number(document.getElementById('bsQte').value), imm = document.getElementById('bsImm').value.trim();
  if (!p || q <= 0 || !imm) return toast('Pièce, quantité et immatriculation requises', true);
  _bsCart.push({ designation: p.toUpperCase(), quantite: q, immatriculation: imm.toUpperCase(), site: document.getElementById('bsSite').value.toUpperCase(), remarque: document.getElementById('bsRem').value.toUpperCase() });
  document.getElementById('bsPiece').value = ''; document.getElementById('bsQte').value = 1; document.getElementById('bsRem').value = '';
  renderBSCart();
}
function renderBSCart() {
  document.getElementById('bsCartBody').innerHTML = _bsCart.map((l, i) => `<tr><td>${l.designation}</td><td class="num">${l.quantite}</td><td>${l.immatriculation}</td><td>${l.site}</td><td>${l.remarque||''}</td><td><button class="btn btn-danger btn-sm" onclick="_bsCart.splice(${i},1);renderBSCart()">✕</button></td></tr>`).join('');
}
async function saveBS() {
  try {
    const res = await api('/api/bs', 'POST', {
      num_bs: _bsCur, type_mvt: document.getElementById('bsType').value, beneficiaire: document.getElementById('bsBen').value,
      num_om: document.getElementById('bsOM').value, lignes: _bsCart
    });
    toast(`BS enregistré : ${res.num_bs}`); _bsCur = res.num_bs;
    _bsDocs = await api('/api/bs'); renderBSList();
  } catch (e) { toast(e.message, true); }
}
function createOMFromBS() {
  const ben = document.getElementById('bsBen').value.trim();
  if (!ben) return toast('Saisissez d\'abord le bénéficiaire', true);
  const sites = [...new Set(_bsCart.map(l => l.site).filter(Boolean))].join(' / ');
  navTo('om', { nom: ben, dest: sites ? `HMD - ${sites} - HMD` : 'HMD - CHANTIER - HMD', objet: 'INTERVENTION / ENTRETIEN ATELIER', bs: _bsCur || 'NOUVEAU BS' });
}

// ============================================================================
// 9. ORDRES DE MISSION (OM)
// ============================================================================
let _omList = [], _omCur = null;
async function viewOM(prefill = null) {
  _omList = await api('/api/om');
  _omCur = null;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Ordres de Mission — Service Logistique (${_omList.length})</h1><div class="sub">Auto-remplissage Profession &amp; Mobile depuis RH • Impression A4 officielle</div></div></div>
    <div class="split">
      <div class="card">
        <h3>Liste des OM</h3>
        <input type="text" id="omQ" placeholder="Rechercher N° OM, nom, destination..." oninput="renderOMList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:55vh"><table class="dt"><thead><tr><th>N° OM</th><th>Date</th><th>Nom &amp; Prénom</th></tr></thead><tbody id="omListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="omTitle">Nouvel Ordre de Mission <div class="actions"><button class="btn btn-ghost btn-sm" onclick="newOM()">+ Nouveau</button><button class="btn btn-gold btn-sm" onclick="if(_omCur) printDoc('OM',_omCur.num_om); else toast('Sélectionnez ou enregistrez un OM',true)">🖨️ Imprimer OM</button></div></h3>
        <div class="form-grid">
          <div><label>NOM &amp; PRÉNOM * (Employé ou Externe)</label><input type="text" id="omNom" list="dlEmployes" placeholder="Choisir employé ou saisir externe..." onchange="autoFillOMEmp(this.value)"></div>
          <div><label>PROFESSION</label><input type="text" id="omProf" list="dlPostes"></div>
          <div><label>N° MOBILE</label><input type="text" id="omMob"></div>
          <div style="grid-column:span 2"><label>DESTINATION *</label><input type="text" id="omDest" list="dlSites"></div>
          <div style="grid-column:span 2"><label>ACCOMPAGNÉ DE (Employés société ou personnes externes — 1 ou plusieurs)</label>
            <div style="display:flex;gap:5px">
              <input type="text" id="omAccPicker" list="dlEmployes" placeholder="Choisir employé ou taper un nom externe + Entrée..." onchange="addOMCompanion(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();addOMCompanion(this.value);}">
              <button type="button" class="btn btn-primary btn-sm" onclick="addOMCompanion(document.getElementById('omAccPicker').value)" title="Ajouter cet accompagnant (interne ou externe)">+ Ajouter</button>
            </div>
            <input type="hidden" id="omAcc" value="-">
            <div id="omAccTags" class="acc-tags"></div>
          </div>
          <div style="grid-column:span 2"><label>OBJET DE MISSION *</label><input type="text" id="omObj" value="TRAVAIL"></div>
          <div><label>DATE DÉPART</label><input type="text" id="omDep" value="${new Date().toLocaleDateString('fr-FR')}"></div>
          <div><label>DATE RETOUR</label><input type="text" id="omRet" value="FIN DE MISSION"></div>
          <div><label>VÉHICULE / MATRICULE (Nom puis N°)</label><input type="text" id="omMat" list="dlVehOM" placeholder="Choisir véhicule (Nom — Matricule)..." onchange="autoFillOMVeh(this.value)"></div>
          <div><label>MOYEN TRANSPORT</label><input type="text" id="omTr"></div>
          <div><label>N° BS LIÉ (Liste déroulante)</label><input type="text" id="omBS" list="dlBS" value="-" placeholder="Choisir un BS..." onchange="onSelectOMBS(this.value)"><div id="omBSInfo" style="font-size:10.5px;font-weight:700;color:var(--emerald);margin-top:3px"></div></div>
        </div>
        <button class="btn btn-success" onclick="saveOM()">💾 Enregistrer / Modifier OM</button>
      </div>
    </div>`;
  renderOMList();
  if (prefill) {
    document.getElementById('omNom').value = prefill.nom; autoFillOMEmp(prefill.nom);
    document.getElementById('omDest').value = prefill.dest; document.getElementById('omObj').value = prefill.objet; document.getElementById('omBS').value = prefill.bs;
  }
}
function autoFillOMEmp(fullN) {
  const emp = CACHE.rh.find(e => `${e.nom} ${e.prenom}` === fullN.toUpperCase().trim());
  if (emp) { document.getElementById('omProf').value = emp.poste; document.getElementById('omMob').value = emp.telephone; }
}
function autoFillOMVeh(imm) {
  const fl = CACHE.flotte.find(f => f.immatriculation === imm.toUpperCase().trim());
  if (fl) document.getElementById('omTr').value = `${fl.marque} ${fl.capacite}`.trim();
}
function renderOMList() {
  const q = document.getElementById('omQ').value;
  const rows = _omList.filter(o => smartMatch(`${o.num_om} ${o.nom_prenom} ${o.destination} ${o.matricule}`, q)).slice(0, 180);
  document.getElementById('omListBody').innerHTML = rows.map(o => `<tr style="cursor:pointer" class="${_omCur&&_omCur.id===o.id?'selected':''}" onclick="loadOM(${o.id})"><td><b>${o.num_om}</b></td><td>${o.date_le}</td><td>${o.nom_prenom}</td></tr>`).join('');
}
function loadOM(id) {
  const o = _omList.find(x => x.id === id); if (!o) return;
  _omCur = o; document.getElementById('omTitle').firstChild.textContent = `Modifier OM : ${o.num_om} `;
  document.getElementById('omNom').value = o.nom_prenom; document.getElementById('omProf').value = o.profession; document.getElementById('omMob').value = o.mobile;
  document.getElementById('omDest').value = o.destination; document.getElementById('omAcc').value = o.accompagne; document.getElementById('omObj').value = o.objet;
  document.getElementById('omDep').value = o.date_depart; document.getElementById('omRet').value = o.date_retour; document.getElementById('omMat').value = o.matricule;
  document.getElementById('omTr').value = o.moyen_transport; document.getElementById('omBS').value = o.num_bs_lie;
  renderOMList();
}
function newOM() { _omCur = null; document.getElementById('omTitle').firstChild.textContent = 'Nouvel Ordre de Mission '; ['omNom','omProf','omMob','omDest','omMat','omTr'].forEach(i=>document.getElementById(i).value=''); document.getElementById('omAcc').value='-'; document.getElementById('omObj').value='TRAVAIL'; document.getElementById('omBS').value='-'; renderOMList(); }
async function saveOM() {
  try {
    const res = await api('/api/om', 'POST', {
      id: _omCur ? _omCur.id : null, num_om: _omCur ? _omCur.num_om : '',
      nom_prenom: document.getElementById('omNom').value, profession: document.getElementById('omProf').value,
      mobile: document.getElementById('omMob').value, destination: document.getElementById('omDest').value,
      accompagne: document.getElementById('omAcc').value, objet: document.getElementById('omObj').value,
      date_depart: document.getElementById('omDep').value, date_retour: document.getElementById('omRet').value,
      matricule: document.getElementById('omMat').value, moyen_transport: document.getElementById('omTr').value, num_bs_lie: document.getElementById('omBS').value
    });
    toast(`OM enregistré : ${res.num_om}`);
    _omList = await api('/api/om'); _omCur = _omList.find(x => x.num_om === res.num_om); renderOMList();
  } catch (e) { toast(e.message, true); }
}


// === V13 ENGINE: BS EQUIPMENT NAME & OWNER + FLOTTE CONSUMPTION BY PERIOD & S-T IMPUTATION ===
function findFlotteByImm(imm) {
  const k = String(imm || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!k) return null;
  return CACHE.flotte.find(f => String(f.immatriculation || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === k) || null;
}

autoFillBSSite = function(imm) {
  const fl = findFlotteByImm(imm);
  const infoEl = document.getElementById('bsEnginInfo');
  if (fl) {
    document.getElementById('bsSite').value = fl.site_actuel || '';
    const own = fl.proprietaire_nom || fl.propriete || '';
    if (infoEl) infoEl.innerHTML = `${fl.nom_complet || fl.marque} — <span style="color:${fl.propriete==='SOUS-TRAITANT'?'#B91C1C':'#1E5631'}">${own}</span>`;
  } else {
    if (infoEl) infoEl.innerHTML = '';
  }
};

addBSLine = function() {
  const p = document.getElementById('bsPiece').value.trim();
  const q = Number(document.getElementById('bsQte').value);
  const imm = document.getElementById('bsImm').value.trim();
  if (!p || q <= 0 || !imm) return toast('Pièce, quantité et immatriculation requises', true);
  const fl = findFlotteByImm(imm);
  _bsCart.push({
    designation: p.toUpperCase(),
    quantite: q,
    immatriculation: imm.toUpperCase(),
    engin_nom: fl ? (fl.nom_complet || fl.marque) : '',
    engin_proprietaire: fl ? (fl.proprietaire_nom || fl.propriete) : '',
    site: document.getElementById('bsSite').value.toUpperCase(),
    remarque: document.getElementById('bsRem').value.toUpperCase()
  });
  document.getElementById('bsPiece').value = '';
  document.getElementById('bsQte').value = 1;
  document.getElementById('bsRem').value = '';
  renderBSCart();
};

renderBSCart = function() {
  const tb = document.getElementById('bsCartBody');
  if (!tb) return;
  tb.innerHTML = _bsCart.map((l, i) => {
    const fl = (!l.engin_nom) ? findFlotteByImm(l.immatriculation) : null;
    const enom = l.engin_nom || (fl ? (fl.nom_complet || fl.marque) : '');
    const eown = l.engin_proprietaire || (fl ? (fl.proprietaire_nom || fl.propriete) : '');
    const immHtml = `<b>${l.immatriculation}</b>` + (enom ? `<div style="font-size:10.5px;color:#374151">${enom} — <b style="color:var(--navy)">${eown}</b></div>` : '');
    return `<tr><td>${l.designation}</td><td class="num">${l.quantite}</td><td>${immHtml}</td><td>${l.site||''}</td><td>${l.remarque||''}</td><td><button class="btn btn-danger btn-sm" onclick="_bsCart.splice(${i},1);renderBSCart()">✕</button></td></tr>`;
  }).join('');
};

let _consoActiveId = null;
async function openFlotteConso(flotteId, duVal = '', auVal = '') {
  const eng = _flList.find(x => x.id === flotteId);
  if (!eng) return;
  _consoActiveId = flotteId;
  const qs = `immat=${encodeURIComponent(eng.immatriculation)}&du=${encodeURIComponent(duVal)}&au=${encodeURIComponent(auVal)}`;
  const d = await api(`/api/flotte/consommation?${qs}`);
  const isST = String(eng.propriete || '').toUpperCase().includes('SOUS-TRAITANT');
  const panel = document.getElementById('flConsoPanel');
  panel.innerHTML = `
    <div class="card" style="border-left:4px solid var(--gold)">
      <h3>📊 Consommation Pièces &amp; Coût — ${eng.nom_complet || eng.marque} (${eng.immatriculation})
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('flConsoPanel').innerHTML=''">✕ Fermer</button>
      </h3>
      <div class="form-grid" style="background:#F9FAFB;padding:10px;border-radius:8px;border:1px solid var(--border);margin-bottom:10px">
        <div><label>DU (JJ/MM/AAAA)</label><input type="text" id="consoDu" value="${duVal}" placeholder="01/01/2026"></div>
        <div><label>AU (JJ/MM/AAAA)</label><input type="text" id="consoAu" value="${auVal}" placeholder="31/12/2026"></div>
        <div style="display:flex;align-items:end;gap:6px">
          <button class="btn btn-primary" onclick="openFlotteConso(${flotteId}, document.getElementById('consoDu').value, document.getElementById('consoAu').value)">🔍 Filtrer Période</button>
          <button class="btn btn-ghost" onclick="openFlotteConso(${flotteId}, '', '')">Tout</button>
        </div>
        ${isST && d.total_valeur_da > 0 ? `<div style="display:flex;align-items:end"><button class="btn btn-burg" onclick="imputerConsoST('${eng.immatriculation.replace(/'/g,"\\'")}','${(eng.proprietaire_nom||'').replace(/'/g,"\\'")}',${d.total_valeur_da},'${duVal}','${auVal}')">💸 Imputer au Sous-Traitant (${fmt(d.total_valeur_da)} DA)</button></div>` : ''}
      </div>
      <div class="kpi-grid" style="margin-bottom:10px">
        <div class="kpi"><div class="k-lbl">Propriétaire</div><div class="k-val" style="font-size:16px">${eng.proprietaire_nom || eng.propriete}</div></div>
        <div class="kpi gold"><div class="k-lbl">Total Pièces / Quantité</div><div class="k-val">${d.nb_lignes} op. (${d.total_qte})</div></div>
        <div class="kpi red"><div class="k-lbl">Valeur Consommée (Période)</div><div class="k-val">${fmt(d.total_valeur_da)} DA</div></div>
      </div>
      <div class="tbl-wrap" style="max-height:300px"><table class="dt"><thead><tr>
        <th>N° BS</th><th>Date</th><th>Type</th><th>Désignation Pièce</th><th class="num">Qté</th><th class="num">P.U (DA)</th><th class="num">Valeur (DA)</th><th>Bénéficiaire</th><th>Site</th>
      </tr></thead><tbody>
        ${d.lignes.length ? d.lignes.map(l => `<tr>
          <td><b>${l.num_bs}</b></td><td>${l.date_bs}</td><td><span class="bdg ${l.type_mvt==='RETOUR'?'bdg-ok':'bdg-info'}">${l.type_mvt}</span></td>
          <td>${l.designation}</td><td class="num">${l.quantite}</td><td class="num">${fmt(l.pu_da)}</td>
          <td class="num"><b>${fmt(l.valeur_da)}</b></td><td>${l.beneficiaire}</td><td>${l.site}</td>
        </tr>`).join('') : '<tr><td colspan="9" class="ctr">Aucune consommation enregistrée pour cet engin sur cette période.</td></tr>'}
      </tbody></table></div>
    </div>`;
  panel.scrollIntoView({ behavior: 'smooth' });
}

async function imputerConsoST(imm, stNom, montant, du, au) {
  const ok = await confirmAction(
    '💸 Imputer la Consommation au Sous-Traitant',
    `Engin : ${imm}\nSous-Traitant : ${stNom}\nMontant à déduire du solde : ${fmt(montant)} DA\nPériode : ${du || 'Début'} → ${au || 'Aujourd\'hui'}\n\nCette somme sera enregistrée dans les règlements/déductions du sous-traitant.`,
    '✅ Confirmer l\'Imputation',
    'warn'
  );
  if (!ok) return;
  try {
    const res = await api('/api/flotte/imputer_st', 'POST', { immatriculation: imm, proprietaire_nom: stNom, montant, du, au });
    toast(`Imputé avec succès : ${fmt(res.montant)} DA déduits de ${res.sous_traitant}`);
    refreshUndoBtn();
  } catch (e) { toast(e.message, true); }
}


function formatEnginLabel(fl) {
  return `${fl.nom_complet || fl.marque} — ${fl.proprietaire_nom || fl.propriete}`;
}

function autoFillFromEnginNom(val) {
  const v = String(val || '').trim();
  if (!v) return;
  const fl = CACHE.flotte.find(f => formatEnginLabel(f).toUpperCase() === v.toUpperCase())
          || CACHE.flotte.find(f => smartMatch(formatEnginLabel(f), v));
  if (fl) {
    const nomInp = document.getElementById('bsEnginNom');
    const immInp = document.getElementById('bsImm');
    if (nomInp) nomInp.value = formatEnginLabel(fl);
    if (immInp) immInp.value = fl.immatriculation;
    autoFillBSSite(fl.immatriculation);
  }
}

const _origAutoFillBSSite = autoFillBSSite;
autoFillBSSite = function(imm) {
  _origAutoFillBSSite(imm);
  const fl = findFlotteByImm(imm);
  const nomInp = document.getElementById('bsEnginNom');
  if (fl && nomInp) nomInp.value = formatEnginLabel(fl);
};

const _origNewBS = newBS;
newBS = function() {
  _origNewBS();
  const nomInp = document.getElementById('bsEnginNom');
  const infoEl = document.getElementById('bsEnginInfo');
  if (nomInp) nomInp.value = '';
  if (infoEl) infoEl.innerHTML = '';
};



// === V14 ENGINE: BR BASÉ SUR BC (CONFIRMATION / MODIFICATION DE BON DE COMMANDE) ===
let _brBcList = [];

function getStockPU(des) {
  const k = String(des || '').trim().toUpperCase();
  const it = (CACHE.stock || []).find(s => String(s.designation || '').trim().toUpperCase() === k);
  return it ? Number(it.pu_da || 0) : 0;
}

viewBR = async function(extra = null) {
  const [brs, bcs] = await Promise.all([api('/api/br'), api('/api/bc')]);
  _brDocs = brs;
  _brBcList = bcs;
  _brCart = [];
  _brCur = '';

  const pendingBCs = _brBcList.filter(b => String(b.statut || '').toUpperCase() !== 'REÇU');
  const otherBCs = _brBcList.filter(b => String(b.statut || '').toUpperCase() === 'REÇU');
  const bcOptions = [
    '<option value="">-- Choisir un Bon de Commande (BC) à confirmer / réceptionner --</option>',
    ...pendingBCs.map(b => `<option value="${b.num_bc}">⏳ ${b.num_bc} — ${b.fournisseur} (${b.date_bc} • ${b.lignes.length} art.) [${b.statut || 'EN ATTENTE'}]</option>`),
    ...otherBCs.slice(0, 50).map(b => `<option value="${b.num_bc}">✅ ${b.num_bc} — ${b.fournisseur} (${b.date_bc} • ${b.lignes.length} art.) [REÇU]</option>`)
  ].join('');

  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Bons de Réception / Entrées Stock (BR)</h1>
      <div class="sub">Réception basée sur Bon de Commande (BC) : confirmez ou modifiez les quantités, prix et articles avant validation</div></div>
    </div>
    <div class="split">
      <div class="card">
        <h3>Liste des BR (${_brDocs.length})</h3>
        <input type="text" id="brQ" placeholder="Rechercher N° BR, BC, fournisseur, BL..." oninput="renderBRList()" style="margin-bottom:8px">
        <div class="tbl-wrap" style="max-height:60vh"><table class="dt"><thead><tr><th>N° BR</th><th>Fournisseur</th><th class="num">TTC</th></tr></thead><tbody id="brListBody"></tbody></table></div>
      </div>
      <div class="card">
        <h3 id="brTitle">Nouveau Bon de Réception <div class="actions">
          <button class="btn btn-ghost btn-sm" onclick="newBR()">+ Nouveau</button>
          <button class="btn btn-gold btn-sm" onclick="if(_brCur) printDoc('BR',_brCur); else toast('Sélectionnez ou enregistrez un BR',true)">🖨️ Imprimer BR</button>
        </div></h3>

        <!-- BC CONFIRMATION BAR -->
        <div style="background:#EEF2FF;border:1.5px solid #818CF8;border-radius:8px;padding:10px 12px;margin-bottom:12px">
          <div style="font-size:11.5px;font-weight:800;color:var(--navy);margin-bottom:6px">📋 1. CONFIRMER UN BON DE COMMANDE (BC) — Charge automatiquement le fournisseur et les articles commandés :</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="brSelectBC" style="flex:1;min-width:240px" onchange="if(this.value) loadBCIntoBR(this.value)">${bcOptions}</select>
            <button type="button" class="btn btn-primary btn-sm" onclick="const v=document.getElementById('brSelectBC').value; if(v) loadBCIntoBR(v); else toast('Sélectionnez un BC dans la liste',true)">📥 Charger &amp; Confirmer BC</button>
          </div>
          <div id="brBcBanner" style="display:none;margin-top:7px;font-size:11.5px;font-weight:700;color:#1E40AF;background:#DBEAFE;padding:6px 10px;border-radius:6px"></div>
        </div>

        <div class="form-grid">
          <div><label>FOURNISSEUR *</label><input type="text" id="brFourn" list="dlFournisseurs"></div>
          <div><label>N° BC (LIÉ)</label><input type="text" id="brBC" placeholder="Ex: LAM-BC-001"></div>
          <div><label>N° BL / FACTURE</label><input type="text" id="brBL"></div>
          <div><label>MODE PAIEMENT</label><select id="brMode" onchange="toggleBRTVA();renderBRCart()"><option value="FACTURE">FACTURE</option><option value="ESPÈCES">ESPÈCES</option></select></div>
          <div><label>TVA 19% ?</label><select id="brTVA" onchange="renderBRCart()"><option value="OUI">OUI</option><option value="NON">NON</option></select></div>
        </div>

        <div class="form-grid" style="background:#f9fafb;padding:10px;border-radius:8px;border:1px solid var(--border)">
          <div style="grid-column:span 2"><label>AJOUTER UNE PIÈCE SUPPLÉMENTAIRE *</label><input type="text" id="brPiece" list="dlPieces" onchange="const p=getStockPU(this.value); if(p>0 && Number(document.getElementById('brPU').value||0)===0) document.getElementById('brPU').value=p;"></div>
          <div><label>QTÉ REÇUE *</label><input type="number" step="any" id="brQte" value="1"></div>
          <div><label>P.U HT (DA)</label><input type="number" step="any" id="brPU" value="0"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-primary" onclick="addBRLine()">+ Ajouter</button></div>
        </div>

        <div class="tbl-wrap" style="max-height:260px;margin-bottom:10px">
          <table class="dt">
            <thead><tr>
              <th>Désignation Pièce (Modifiable)</th>
              <th class="ctr" style="width:76px">Qté Cmd</th>
              <th class="ctr" style="width:92px">Qté Reçue *</th>
              <th class="num" style="width:115px">P.U HT (DA)</th>
              <th class="num" style="width:110px">Total HT</th>
              <th style="width:38px"></th>
            </tr></thead>
            <tbody id="brCartBody"></tbody>
          </table>
        </div>

        <div id="brTotalsBar" style="background:#FBF6E6;border:1px solid #D97706;border-radius:8px;padding:9px 13px;margin-bottom:12px;font-size:12.5px;font-weight:700;color:var(--navy)"></div>
        <button class="btn btn-success" onclick="saveBR()">✅ Confirmer &amp; Enregistrer BR + MAJ Stock</button>
      </div>
    </div>`;

  renderBRList();
  renderBRCart();

  if (extra && extra.from_bc) {
    const sel = document.getElementById('brSelectBC');
    if (sel) sel.value = extra.from_bc;
    loadBCIntoBR(extra.from_bc);
  }
};

function loadBCIntoBR(numBC) {
  const bc = _brBcList.find(b => b.num_bc === numBC);
  if (!bc) return toast('Bon de Commande introuvable', true);
  _brCur = '';
  document.getElementById('brTitle').firstChild.textContent = `Réception du BC : ${bc.num_bc} `;
  document.getElementById('brFourn').value = bc.fournisseur || '';
  document.getElementById('brBC').value = bc.num_bc;
  _brCart = bc.lignes.map(l => ({
    designation: l.designation,
    qte_cmd: Number(l.quantite || 0),
    quantite: Number(l.quantite || 0),
    pu_ht: getStockPU(l.designation)
  }));
  const ban = document.getElementById('brBcBanner');
  if (ban) {
    ban.innerHTML = `✅ BC <b>${bc.num_bc}</b> chargé (${bc.fournisseur} • ${bc.lignes.length} articles). Vérifiez ou modifiez les <b>Quantités Reçues</b> et les <b>Prix Unitaires HT</b> ci-dessous, puis cliquez sur <b>Confirmer &amp; Enregistrer BR</b>.`;
    ban.style.display = 'block';
  }
  markTabDirty(true);
  renderBRCart();
  toast(`BC ${bc.num_bc} chargé — vérifiez les quantités et prix`);
}

renderBRCart = function() {
  const tb = document.getElementById('brCartBody');
  if (!tb) return;
  tb.innerHTML = _brCart.length ? _brCart.map((l, i) => `<tr>
    <td><input type="text" value="${String(l.designation||'').replace(/"/g,'&quot;')}" onchange="_brCart[${i}].designation=this.value.trim().toUpperCase();markTabDirty(true)"></td>
    <td class="ctr" style="color:var(--muted);font-weight:700">${l.qte_cmd !== undefined ? l.qte_cmd : '-'}</td>
    <td class="ctr"><input type="number" step="any" min="0" style="text-align:center;font-weight:700" value="${l.quantite}" oninput="_brCart[${i}].quantite=Number(this.value||0);updateBRTotals();markTabDirty(true)"></td>
    <td class="num"><input type="number" step="any" min="0" style="text-align:right;font-weight:700" value="${l.pu_ht}" oninput="_brCart[${i}].pu_ht=Number(this.value||0);updateBRTotals();markTabDirty(true)"></td>
    <td class="num" id="brRowTot_${i}"><b>${fmt(Number(l.quantite||0)*Number(l.pu_ht||0))}</b></td>
    <td><button class="btn btn-danger btn-sm" onclick="_brCart.splice(${i},1);renderBRCart();markTabDirty(true)">✕</button></td>
  </tr>`).join('') : '<tr><td colspan="6" class="ctr" style="color:var(--muted)">Sélectionnez un Bon de Commande (BC) ci-dessus ou ajoutez des articles manuellement.</td></tr>';
  updateBRTotals();
};

function updateBRTotals() {
  let ht = 0;
  _brCart.forEach((l, i) => {
    const rt = Number(l.quantite || 0) * Number(l.pu_ht || 0);
    ht += rt;
    const cell = document.getElementById(`brRowTot_${i}`);
    if (cell) cell.innerHTML = `<b>${fmt(rt)}</b>`;
  });
  const mode = document.getElementById('brMode')?.value || 'FACTURE';
  const tvaFlag = (mode === 'ESPÈCES') ? 'NON' : (document.getElementById('brTVA')?.value || 'OUI');
  const tva = tvaFlag === 'OUI' ? ht * 0.19 : 0;
  const ttc = ht + tva;
  const bar = document.getElementById('brTotalsBar');
  if (bar) {
    bar.innerHTML = `TOTAL HT : ${fmt(ht)} DA &nbsp;|&nbsp; TVA 19% (${tvaFlag}) : ${fmt(tva)} DA &nbsp;|&nbsp; <span style="font-size:14px;color:var(--emerald)">TOTAL TTC : ${fmt(ttc)} DA</span>`;
  }
}

newBR = function() {
  _brCur = ''; _brCart = [];
  document.getElementById('brTitle').firstChild.textContent = 'Nouveau Bon de Réception ';
  ['brFourn','brBC','brBL','brPiece'].forEach(i => { const el=document.getElementById(i); if(el) el.value=''; });
  const sel = document.getElementById('brSelectBC'); if (sel) sel.value = '';
  const ban = document.getElementById('brBcBanner'); if (ban) ban.style.display = 'none';
  markTabDirty(false);
  renderBRList(); renderBRCart();
};

loadBR = function(num) {
  const d = _brDocs.find(x => x.num_br === num); if (!d) return;
  _brCur = d.num_br;
  _brCart = d.lignes.map(l => ({...l}));
  document.getElementById('brTitle').firstChild.textContent = `Modifier BR : ${d.num_br} `;
  document.getElementById('brFourn').value = d.fournisseur;
  document.getElementById('brBC').value = d.num_bc || '';
  document.getElementById('brBL').value = d.num_bl || '';
  document.getElementById('brMode').value = d.mode_paiement;
  document.getElementById('brTVA').value = d.tva_19;
  const ban = document.getElementById('brBcBanner'); if (ban) ban.style.display = 'none';
  toggleBRTVA();
  renderBRList(); renderBRCart();
};

saveBR = async function() {
  const fourn = document.getElementById('brFourn').value.trim();
  const numBC = document.getElementById('brBC').value.trim();
  const validLines = _brCart.filter(l => String(l.designation||'').trim() && Number(l.quantite||0) > 0);
  if (!fourn || !validLines.length) return toast('Fournisseur et au moins une ligne avec quantité > 0 requis', true);

  // Ask explicit confirmation when receiving from a BC (or creating a new BR)
  const htTot = validLines.reduce((s, l) => s + Number(l.quantite||0)*Number(l.pu_ht||0), 0);
  const mode = document.getElementById('brMode').value;
  const tvaF = mode === 'ESPÈCES' ? 'NON' : document.getElementById('brTVA').value;
  const ttcTot = tvaF === 'OUI' ? htTot * 1.19 : htTot;
  const summaryLines = validLines.slice(0, 6).map(l => `• ${l.designation} : Qté=${l.quantite}${l.qte_cmd!==undefined?` (Cmd:${l.qte_cmd})`:''} × ${fmt(l.pu_ht)} DA`).join('\n') + (validLines.length > 6 ? `\n... (+${validLines.length - 6} autres articles)` : '');

  const ok = await confirmAction(
    numBC ? `✅ Confirmer la Réception du BC ${numBC}` : '✅ Confirmer le Bon de Réception (BR)',
    `Fournisseur : ${fourn}\n${numBC ? `Bon de Commande : ${numBC}\n` : ''}Mode : ${mode} (TVA : ${tvaF})\nTotal TTC : ${fmt(ttcTot)} DA\n\nArticles à entrer en stock :\n${summaryLines}\n\nConfirmez-vous ces informations ?`,
    '✅ Confirmer & Enregistrer BR',
    'success'
  );
  if (!ok) return;

  try {
    const res = await api('/api/br', 'POST', {
      num_br: _brCur, fournisseur: fourn, num_bc: numBC,
      num_bl: document.getElementById('brBL').value,
      mode_paiement: mode, tva_19: tvaF, lignes: validLines
    });
    const bcMsg = res.bc_statut ? ` • BC ${numBC} → ${res.bc_statut}` : '';
    toast(`BR enregistré : ${res.num_br}${bcMsg}`);
    markTabDirty(false);
    _brCur = res.num_br;
    await refreshBootstrap();
    renderSidebar();
    const [brs, bcs] = await Promise.all([api('/api/br'), api('/api/bc')]);
    _brDocs = brs; _brBcList = bcs;
    renderBRList();
  } catch (e) { toast(e.message, true); }
};



// === V15 ENGINE: SUPPRESSION ENGIN FLOTTE AVEC CONFIRMATION / ANNULATION + UNDO ===
async function deleteFlotte(id) {
  const eng = _flList.find(x => x.id === id);
  if (!eng) return;
  const ok = await confirmAction(
    '🗑️ Confirmer la Suppression du Matériel',
    `Voulez-vous vraiment supprimer cet engin de la flotte ?\n\n• Code : ${eng.code}\n• Nom : ${eng.nom_complet || eng.marque}\n• Immatriculation : ${eng.immatriculation}\n• Propriétaire : ${eng.proprietaire_nom || eng.propriete}\n• Site : ${eng.site_actuel}\n\n(Vous pourrez annuler cette suppression avec le bouton ↩️ Annuler en haut.)`,
    '🗑️ Confirmer la Suppression',
    'danger'
  );
  if (!ok) return;
  try {
    await api('/api/flotte/delete', 'POST', { id });
    toast(`Engin supprimé : ${eng.immatriculation}`);
    await refreshBootstrap();
    await viewFlotte();
    refreshUndoBtn();
  } catch (e) { toast(e.message, true); }
}



// === V19 ENGINE: AUDIT COMPLET + RÉCUPÉRATION AUTO SOUS-TRAITANT (PIÈCES + M.O + TRANSPORT + AUTRES) ===
const _origViewBS_v19 = viewBS;
viewBS = async function() {
  await _origViewBS_v19();
  const saveBtn = document.querySelector('#mainView button.btn-primary[onclick="saveBS()"]');
  if (saveBtn) {
    const feesBox = document.createElement('div');
    feesBox.id = 'bsFeesSection';
    feesBox.style.cssText = 'background:#FEF3C7;border:1.5px solid #D97706;border-radius:8px;padding:10px 12px;margin-bottom:12px';
    feesBox.innerHTML = `
      <div style="font-size:11.5px;font-weight:800;color:#92400E;margin-bottom:6px">💸 FRAIS D'INTERVENTION (Main d'œuvre, Transport, Autres — Imputés automatiquement au Sous-Traitant si engin loué) :</div>
      <div class="form-grid" style="margin-bottom:6px">
        <div><label>MAIN D'ŒUVRE (DA)</label><input type="number" step="any" min="0" id="bsFraisMO" value="0" oninput="updateBSStBanner()"></div>
        <div><label>TRANSPORT / DÉPLACEMENT (DA)</label><input type="number" step="any" min="0" id="bsFraisTransp" value="0" oninput="updateBSStBanner()"></div>
        <div><label>AUTRES FRAIS (DA)</label><input type="number" step="any" min="0" id="bsFraisAutres" value="0" oninput="updateBSStBanner()"></div>
      </div>
      <div id="bsStAutoBanner" style="display:none;font-size:12px;font-weight:700;color:#991B1B;background:#FEE2E2;padding:7px 10px;border-radius:6px"></div>`;
    saveBtn.parentNode.insertBefore(feesBox, saveBtn);
  }
  updateBSStBanner();
};

function updateBSStBanner() {
  const ban = document.getElementById('bsStAutoBanner');
  if (!ban) return;
  const mo = Number(document.getElementById('bsFraisMO')?.value || 0);
  const tr = Number(document.getElementById('bsFraisTransp')?.value || 0);
  const au = Number(document.getElementById('bsFraisAutres')?.value || 0);
  const isRet = (document.getElementById('bsType')?.value || 'SORTIE') === 'RETOUR';
  const stOwners = new Set();
  let stPiecesVal = 0;
  (_bsCart || []).forEach(l => {
    const fl = findFlotteByImm(l.immatriculation);
    if (fl && String(fl.propriete || '').toUpperCase().includes('SOUS')) {
      stOwners.add(fl.proprietaire_nom || 'SOUS-TRAITANT');
      const pu = Number(l.pu_da || getStockPU(l.designation) || 0);
      stPiecesVal += (isRet ? -1 : 1) * Number(l.quantite || 0) * pu;
    }
  });
  if (stOwners.size > 0) {
    const tot = stPiecesVal + mo + tr + au;
    ban.innerHTML = `⚡ IMPUTATION AUTOMATIQUE SOUS-TRAITANT (${[...stOwners].join(', ')}) : Pièces = <b>${fmt(stPiecesVal)} DA</b> + M.O = <b>${fmt(mo)} DA</b> + Transport = <b>${fmt(tr)} DA</b> + Autres = <b>${fmt(au)} DA</b> &nbsp;→&nbsp; <span style="font-size:13.5px">TOTAL À RÉCUPÉRER : ${fmt(tot)} DA</span>`;
    ban.style.display = 'block';
  } else {
    ban.style.display = 'none';
  }
}

const _origRenderBSCart_v19 = renderBSCart;
renderBSCart = function() {
  _origRenderBSCart_v19();
  updateBSStBanner();
};

const _origLoadBS_v19 = loadBS;
loadBS = function(num) {
  _origLoadBS_v19(num);
  const d = _bsDocs.find(x => x.num_bs === num);
  if (d) {
    if (document.getElementById('bsFraisMO')) document.getElementById('bsFraisMO').value = d.frais_mo || 0;
    if (document.getElementById('bsFraisTransp')) document.getElementById('bsFraisTransp').value = d.frais_transport || 0;
    if (document.getElementById('bsFraisAutres')) document.getElementById('bsFraisAutres').value = d.frais_autres || 0;
  }
  updateBSStBanner();
};

const _origNewBS_v19 = newBS;
newBS = function() {
  _origNewBS_v19();
  ['bsFraisMO','bsFraisTransp','bsFraisAutres'].forEach(i => { const el=document.getElementById(i); if(el) el.value = 0; });
  markTabDirty(false);
  updateBSStBanner();
};

saveBS = async function() {
  try {
    const res = await api('/api/bs', 'POST', {
      num_bs: _bsCur,
      type_mvt: document.getElementById('bsType').value,
      beneficiaire: document.getElementById('bsBen').value,
      num_om: document.getElementById('bsOM').value,
      frais_mo: Number(document.getElementById('bsFraisMO')?.value || 0),
      frais_transport: Number(document.getElementById('bsFraisTransp')?.value || 0),
      frais_autres: Number(document.getElementById('bsFraisAutres')?.value || 0),
      lignes: _bsCart
    });
    const imp = (res.st_imputations || []).map(x => `${x.sous_traitant}: ${fmt(x.montant)} DA`).join(' | ');
    toast(`BS enregistré : ${res.num_bs}` + (imp ? ` • ⚡ Imputé auto → ${imp}` : ''));
    markTabDirty(false);
    _bsCur = res.num_bs;
    await refreshBootstrap();
    _bsDocs = await api('/api/bs');
    renderBSList();
  } catch (e) { toast(e.message, true); }
};

// Clear dirty indicator cleanly on saveBC, saveOM, saveStk, saveRH
['saveBC','saveOM','saveStk','saveRH'].forEach(fnName => {
  const orig = window[fnName];
  if (typeof orig === 'function') {
    window[fnName] = async function(...args) {
      const r = await orig.apply(this, args);
      markTabDirty(false);
      return r;
    };
  }
});



// === V23 ENGINE: LISTE DÉROULANTE INTELLIGENTE DES BS DANS ORDRES DE MISSION (OM) ===
let _omBsCache = [];

function formatBSOption(b) {
  const sites = [...new Set((b.lignes || []).map(l => l.site).filter(Boolean))].slice(0, 2).join('/');
  const nb = (b.lignes || []).length;
  return `${b.num_bs} — ${b.date_bs || ''} — ${b.beneficiaire || ''}${sites ? ' (' + sites + ')' : ''} [${nb} art.]`;
}

async function refreshBSDatalist() {
  try {
    _omBsCache = await api('/api/bs');
    fillDL('dlBS', ['-', ..._omBsCache.map(formatBSOption)]);
  } catch (e) {}
}

async function refreshOMDatalist() {
  try {
    const oms = await api('/api/om');
    fillDL('dlOM', ['-', ...oms.map(o => `${o.num_om} — ${o.date_le || ''} — ${o.nom_prenom || ''}`)]);
  } catch (e) {}
}

function onSelectOMBS(val) {
  const inp = document.getElementById('omBS');
  const info = document.getElementById('omBSInfo');
  const raw = String(val || '').trim();
  if (!raw || raw === '-') {
    if (info) info.innerHTML = '';
    return;
  }
  const code = raw.split('—')[0].split('|')[0].trim().toUpperCase();
  if (inp) inp.value = code;
  const bs = _omBsCache.find(x => String(x.num_bs || '').toUpperCase() === code);
  if (bs) {
    const sites = [...new Set((bs.lignes || []).map(l => l.site).filter(Boolean))];
    if (info) info.innerHTML = `✅ ${bs.num_bs} • ${bs.date_bs} • ${bs.beneficiaire} (${(bs.lignes||[]).length} pièce(s))`;
    const nomInp = document.getElementById('omNom');
    if (nomInp && !nomInp.value.trim() && bs.beneficiaire) {
      nomInp.value = bs.beneficiaire;
      autoFillOMEmp(bs.beneficiaire);
    }
    const destInp = document.getElementById('omDest');
    if (destInp && !destInp.value.trim() && sites.length) {
      destInp.value = `HMD - ${sites.join(' / ')} - HMD`;
    }
  } else {
    if (info) info.innerHTML = '';
  }
}

const _origViewOM_v23 = viewOM;
viewOM = async function(prefill = null) {
  await Promise.all([_origViewOM_v23(prefill), refreshBSDatalist()]);
  const curVal = document.getElementById('omBS')?.value;
  if (curVal && curVal !== '-') onSelectOMBS(curVal);
};

const _origLoadOM_v23 = loadOM;
loadOM = function(id) {
  _origLoadOM_v23(id);
  const curVal = document.getElementById('omBS')?.value;
  onSelectOMBS(curVal);
};

const _origNewOM_v23 = newOM;
newOM = function() {
  _origNewOM_v23();
  const info = document.getElementById('omBSInfo');
  if (info) info.innerHTML = '';
};

const _origViewBS_v23 = viewBS;
viewBS = async function() {
  await Promise.all([_origViewBS_v23(), refreshOMDatalist()]);
  const bsOmInp = document.getElementById('bsOM');
  if (bsOmInp) {
    bsOmInp.addEventListener('change', () => {
      const v = String(bsOmInp.value || '').trim();
      if (v.includes('—')) bsOmInp.value = v.split('—')[0].trim();
    });
  }
};



// === V24 ENGINE: MULTI-ACCOMPAGNANTS (EMPLOYÉS SOCIÉTÉ UNIQUEMENT) DANS OM ===
let _omAccList = [];

function isCompanyEmpName(name) {
  const v = String(name || '').trim().toUpperCase();
  return !!(CACHE.rh || []).find(e =>
    `${e.nom} ${e.prenom}`.trim().toUpperCase() === v ||
    `${e.prenom} ${e.nom}`.trim().toUpperCase() === v
  );
}

function syncOMAccUI() {
  const hid = document.getElementById('omAcc');
  const box = document.getElementById('omAccTags');
  if (hid) hid.value = _omAccList.length ? _omAccList.join(' / ') : '-';
  if (!box) return;
  if (!_omAccList.length) {
    box.innerHTML = '<span style="font-size:11px;color:var(--muted)">Aucun accompagnant sélectionné</span>';
    return;
  }
  box.innerHTML = _omAccList.map((name, idx) => {
    const ext = !isCompanyEmpName(name);
    const st = ext ? 'style="background:#FEF3C7;color:#92400E;border-color:#F59E0B"' : '';
    const tag = ext ? ' <small style="opacity:0.8">(Externe)</small>' : '';
    return `<span class="acc-chip" ${st}>${name}${tag}<button type="button" title="Retirer" onclick="removeOMCompanion(${idx})">✕</button></span>`;
  }).join('');
}

function addOMCompanion(rawVal) {
  const inp = document.getElementById('omAccPicker');
  const val = String(rawVal || '').trim().toUpperCase();
  if (!val || val === '-') return;
  const emp = (CACHE.rh || []).find(e => `${e.nom} ${e.prenom}`.trim().toUpperCase() === val)
           || (CACHE.rh || []).find(e => `${e.prenom} ${e.nom}`.trim().toUpperCase() === val);
  const finalName = emp ? `${emp.nom} ${emp.prenom}`.trim().toUpperCase() : val;
  if (!_omAccList.includes(finalName)) {
    _omAccList.push(finalName);
    markTabDirty(true);
  }
  if (inp) inp.value = '';
  syncOMAccUI();
}

function removeOMCompanion(idx) {
  _omAccList.splice(idx, 1);
  markTabDirty(true);
  syncOMAccUI();
}

function parseOMAccString(str) {
  const s = String(str || '').trim();
  if (!s || s === '-') return [];
  return s.split(/\s*(?:\/|,|\+|&|;)\s*/).map(x => x.trim().toUpperCase()).filter(x => x && x !== '-');
}

const _origViewOM_v24 = viewOM;
viewOM = async function(prefill = null) {
  _omAccList = [];
  await _origViewOM_v24(prefill);
  syncOMAccUI();
};

const _origLoadOM_v24 = loadOM;
loadOM = function(id) {
  _origLoadOM_v24(id);
  const o = _omList.find(x => x.id === id);
  _omAccList = parseOMAccString(o ? o.accompagne : '');
  const inp = document.getElementById('omAccPicker');
  if (inp) inp.value = '';
  syncOMAccUI();
};

const _origNewOM_v24 = newOM;
newOM = function() {
  _origNewOM_v24();
  _omAccList = [];
  const inp = document.getElementById('omAccPicker');
  if (inp) inp.value = '';
  syncOMAccUI();
};



// === V26 ENGINE: OM VÉHICULE (NOM PUIS MATRICULE) + ALERTE CLAIRE ANTI-DOUBLON ===
const _origRefreshBoot_v26 = refreshBootstrap;
refreshBootstrap = async function() {
  await _origRefreshBoot_v26();
  const vehOpts = (CACHE.flotte || [])
    .filter(f => !String(f.propriete || '').toUpperCase().includes('INFRA'))
    .map(f => `${f.nom_complet || f.marque} — ${f.immatriculation}`);
  fillDL('dlVehOM', vehOpts);
};

autoFillOMVeh = function(rawVal) {
  const v = String(rawVal || '').trim();
  if (!v) return;
  let imm = v;
  if (v.includes('—')) {
    imm = v.split('—').pop().trim();
  }
  const fl = findFlotteByImm(imm) || (CACHE.flotte || []).find(f =>
    `${f.nom_complet || f.marque} — ${f.immatriculation}`.toUpperCase() === v.toUpperCase()
  );
  const matInp = document.getElementById('omMat');
  const trInp = document.getElementById('omTr');
  if (fl) {
    if (matInp) matInp.value = fl.immatriculation;
    if (trInp) trInp.value = fl.nom_complet || `${fl.marque} ${fl.capacite}`.trim();
  } else if (v.includes('—') && matInp) {
    matInp.value = imm;
  }
};

// Show clear modal dialog when duplicate error occurs in saveStk or saveFl
const _origSaveStk_v26 = saveStk;
saveStk = async function() {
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
    markTabDirty(false);
    await viewStock();
  } catch (e) {
    if (String(e.message || '').includes('DOUBLON')) {
      await showModal({ title: '⚠️ Doublon détecté dans le Stock', message: e.message, type: 'warn', buttons: [{ label: 'Compris', value: true, cls: 'btn-primary' }] });
    } else {
      toast(e.message, true);
    }
  }
};

const _origSaveFl_v26 = saveFl;
saveFl = async function() {
  try {
    await api('/api/flotte', 'POST', {
      id: document.getElementById('flId').value || null,
      propriete: document.getElementById('flProp').value,
      proprietaire_nom: document.getElementById('flPropNom').value,
      immatriculation: document.getElementById('flImm').value,
      marque: document.getElementById('flMarq').value,
      capacite: document.getElementById('flCap').value,
      site_actuel: document.getElementById('flSite').value,
      statut: document.getElementById('flStat').value,
      ct_requis: document.getElementById('flCtReq').value,
      compagnie_assur: document.getElementById('flCompAss').value,
      num_assurance: document.getElementById('flNumAss').value,
      date_assur: document.getElementById('flAss').value,
      num_ct: document.getElementById('flNumCT').value,
      date_ct: document.getElementById('flCT').value,
      num_cabex: document.getElementById('flNumCab').value,
      date_cabex: document.getElementById('flCab').value
    });
    toast('Engin et documents enregistrés !');
    markTabDirty(false);
    await refreshBootstrap();
    await viewFlotte();
  } catch (e) {
    if (String(e.message || '').includes('DOUBLON')) {
      await showModal({ title: '⚠️ Doublon détecté dans la Flotte', message: e.message, type: 'warn', buttons: [{ label: 'Compris', value: true, cls: 'btn-primary' }] });
    } else {
      toast(e.message, true);
    }
  }
};



// === V40 ENGINE: BC SERVICES/RÉPARATIONS + PRIX UNITAIRE + MODE PAIEMENT & DASHBOARD SORTIES CUMULÉES ===
(function() {
  // 1. DASHBOARD: ADD "VALEUR SORTIES CUMULÉES (NOUVEAU STOCK)" KPI NEXT TO "VALEUR STOCK ACTUEL"
  const _origViewDash_v40 = viewDashboard;
  viewDashboard = async function() {
    await _origViewDash_v40();
    const k = (typeof BOOT !== 'undefined' && BOOT && BOOT.kpis) ? BOOT.kpis : null;
    const grid = document.querySelector('#mainView .kpi-grid');
    if (k && grid && !document.getElementById('v40KpiSorties')) {
      const firstKpi = grid.querySelector('.kpi');
      const card = document.createElement('div');
      card.id = 'v40KpiSorties';
      card.className = 'kpi';
      card.style.cssText = 'border-left:4px solid #d97706;background:#fffbeb;cursor:pointer;';
      card.title = 'Cliquez pour consulter les Bons de Sortie (BS)';
      card.onclick = () => navTo('bs');
      card.innerHTML = `
        <div class="k-lbl" style="color:#92400e">Sorties Cumulées (Nouveau Stock)</div>
        <div class="k-val" style="color:#b45309">${fmt(k.tot_sorties_val || 0)} DA</div>
        <div class="k-sub">${k.nb_bs_new || 0} BS (${k.nb_sorties_new || 0} sorties depuis inventaire initial)</div>
      `;
      if (firstKpi) firstKpi.insertAdjacentElement('afterend', card);
      else grid.prepend(card);
    }
  };

  // 2. BON DE COMMANDE (BC): SERVICES / RÉPARATIONS + PRIX UNITAIRE + NOTE MODE PAIEMENT
  viewBC = async function() {
    _bcDocs = await api('/api/bc');
    _bcCart = [];
    _bcCur = '';
    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Bons de Commande Fournisseurs &amp; Services (BC)</h1>
          <div class="sub">Pièces de rechange &amp; Prestations / Réparations • Prix unitaire &amp; Total • Mode de paiement • Impression A4</div>
        </div>
        <div class="actions">
          <a class="btn btn-success btn-sm" href="/api/export-xlsx/bc" download style="text-decoration:none">📊 Excel Formaté (.xlsx)</a>
        </div>
      </div>
      <div class="split">
        <div class="card">
          <h3>Liste des BC (${_bcDocs.length})</h3>
          <input type="text" id="bcQ" placeholder="Rechercher N° BC, fournisseur, objet..." oninput="renderBCList()" style="margin-bottom:8px">
          <div class="tbl-wrap" style="max-height:60vh">
            <table class="dt">
              <thead><tr><th>N° BC</th><th>Date</th><th>Fournisseur / Prestataire</th><th class="num">Total (DA)</th></tr></thead>
              <tbody id="bcListBody"></tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <h3 id="bcTitle">Nouveau Bon de Commande / Service <div class="actions">
            <button class="btn btn-ghost btn-sm" onclick="newBC()">+ Nouveau</button>
            <button class="btn btn-success btn-sm" onclick="if(_bcCur) navTo('br',{from_bc:_bcCur}); else toast('Sélectionnez ou enregistrez un BC',true)">📥 Réceptionner (Créer BR)</button>
            <button class="btn btn-gold btn-sm" onclick="if(_bcCur) printDoc('BC',_bcCur); else toast('Sélectionnez ou enregistrez un BC',true)">🖨️ Imprimer BC</button>
          </div></h3>

          <div class="form-grid">
            <div><label>FOURNISSEUR / PRESTATAIRE * <span id="bcNextBadge" class="bdg bdg-info" style="display:none;margin-left:4px"></span></label><input type="text" id="bcFourn" list="dlFournisseurs" oninput="previewNextBC(this.value)" onchange="previewNextBC(this.value)"></div>
            <div><label>DEMANDEUR</label><input type="text" id="bcDem" value="CHEF ATELIER"></div>
            <div><label>OBJET / MOTIF</label><input type="text" id="bcObj" placeholder="Ex: Réparation grue 80T / Achat pièces"></div>
            <div>
              <label>MODE DE PAIEMENT (NOTE)</label>
              <select id="bcPayPreset" onchange="applyBCPayPreset_v40(this.value)">
                <option value="Paiement traditionnel sur facture (Chèque / Virement)">📄 Paiement traditionnel sur facture</option>
                <option value="Paiement immédiat à la fin des travaux (Main d'œuvre / Prestataire)">⚡ Paiement immédiat fin des travaux</option>
                <option value="Paiement en espèces à la livraison / fin de service">💵 Espèces (Caisse)</option>
                <option value="CUSTOM">📝 Note personnalisée...</option>
              </select>
            </div>
            <div style="grid-column:span 2">
              <label>DÉTAIL / NOTE PAIEMENT (Apparaît sur le BC imprimé)</label>
              <input type="text" id="bcPayNote" value="Paiement traditionnel sur facture (Chèque / Virement)" placeholder="Ex: Règlement du mécanicien dès la fin de la réparation / Facture à 30j...">
            </div>
          </div>

          <div class="form-grid" style="background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #cbd5e1;margin-top:8px">
            <div>
              <label>TYPE DE LIGNE</label>
              <select id="bcTypeLigne" onchange="onBCTypeChange_v40(this.value)" style="font-weight:700">
                <option value="PIÈCE">🔩 Pièce / Article</option>
                <option value="SERVICE / RÉPARATION">🔧 Service / Réparation</option>
              </select>
            </div>
            <div style="grid-column:span 2">
              <label id="bcPieceLbl">PIÈCE / DESCRIPTION *</label>
              <input type="text" id="bcPiece" list="dlPieces" placeholder="Tapez une pièce ou décrivez le service / réparation...">
            </div>
            <div><label>QTÉ *</label><input type="number" step="any" id="bcQte" value="1"></div>
            <div><label>PRIX UNITAIRE (DA)</label><input type="number" step="any" id="bcPU" value="0" placeholder="0"></div>
            <div><label>REMARQUE</label><input type="text" id="bcRem" placeholder="Engin, site, détail..."></div>
            <div style="display:flex;align-items:end;grid-column:span 2">
              <button class="btn btn-primary" onclick="addBCLine()" style="width:100%">+ Ajouter Pièce ou Service</button>
            </div>
          </div>

          <div class="tbl-wrap" style="max-height:230px;margin:10px 0">
            <table class="dt" data-v38-custom="1">
              <thead><tr><th>Type</th><th>Désignation / Service</th><th class="num">Qté</th><th class="num">P.U (DA)</th><th class="num">Montant (DA)</th><th>Remarque</th><th></th></tr></thead>
              <tbody id="bcCartBody"></tbody>
            </table>
          </div>
          <div id="bcCartTotal" style="text-align:right;font-weight:800;font-size:14px;color:#1d4ed8;margin-bottom:10px">TOTAL ESTIMÉ BC : 0,00 DA</div>

          <button class="btn btn-primary" onclick="saveBC()" style="width:100%">💾 Enregistrer le Bon de Commande</button>
        </div>
      </div>
    `;
    renderBCList();
    renderBCCart();
  };

  window.applyBCPayPreset_v40 = function(val) {
    const inp = document.getElementById('bcPayNote');
    if (!inp) return;
    if (val === 'CUSTOM') { inp.value = ''; inp.focus(); }
    else { inp.value = val; }
  };

  window.onBCTypeChange_v40 = function(val) {
    const lbl = document.getElementById('bcPieceLbl');
    const inp = document.getElementById('bcPiece');
    if (!lbl || !inp) return;
    if (val === 'SERVICE / RÉPARATION') {
      lbl.textContent = 'DESCRIPTION DU SERVICE / RÉPARATION *';
      inp.removeAttribute('list');
      inp.placeholder = 'Ex: Réparation vérin hydraulique / Soudure flèche grue 50T...';
    } else {
      lbl.textContent = 'PIÈCE (Tapez les 1ères lettres) *';
      inp.setAttribute('list', 'dlPieces');
      inp.placeholder = 'Tapez une pièce...';
    }
  };

  renderBCList = function() {
    const q = (document.getElementById('bcQ')?.value || '').trim();
    const rows = (_bcDocs || []).filter(d => !q || smartMatch(`${d.num_bc} ${d.date_bc} ${d.fournisseur} ${d.objet} ${d.mode_paiement_note}`, q));
    const body = document.getElementById('bcListBody');
    if (!body) return;
    body.innerHTML = rows.slice(0, 200).map(d => `
      <tr style="cursor:pointer" class="${d.num_bc===_bcCur?'selected row-active':''}" onclick="loadBC('${d.num_bc}')">
        <td><b>${d.num_bc}</b></td>
        <td style="white-space:nowrap;font-size:11.5px">${d.date_bc||''}</td>
        <td>${d.fournisseur}${d.mode_paiement_note && d.mode_paiement_note.toLowerCase().includes('immédiat') ? ' <span class="v38-badge bs">⚡ Immédiat</span>' : ''}</td>
        <td class="num">${Number(d.total_ht||0)>0 ? fmt(d.total_ht) : '-'}</td>
      </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:12px">Aucun BC</td></tr>';
  };

  addBCLine = function() {
    const type_ligne = document.getElementById('bcTypeLigne')?.value || 'PIÈCE';
    const designation = (document.getElementById('bcPiece')?.value || '').trim();
    const quantite = Number(document.getElementById('bcQte')?.value || 0);
    const pu_ht = Number(document.getElementById('bcPU')?.value || 0);
    const remarque = (document.getElementById('bcRem')?.value || '').trim();
    if (!designation || quantite <= 0) return toast('Désignation et quantité > 0 requises', true);
    _bcCart.push({ type_ligne, designation, quantite, pu_ht, montant_ht: Math.round(quantite * pu_ht * 100) / 100, remarque });
    document.getElementById('bcPiece').value = '';
    document.getElementById('bcQte').value = '1';
    document.getElementById('bcPU').value = '0';
    document.getElementById('bcRem').value = '';
    renderBCCart();
  };

  renderBCCart = function() {
    const body = document.getElementById('bcCartBody');
    if (!body) return;
    let tot = 0;
    body.innerHTML = (_bcCart || []).map((l, i) => {
      const mht = Math.round(Number(l.quantite||0) * Number(l.pu_ht||0) * 100) / 100;
      tot += mht;
      const isSrv = String(l.type_ligne||'').includes('SERVICE');
      return `
        <tr>
          <td><span class="v38-badge ${isSrv?'bs':''}">${isSrv?'🔧 SERVICE':'🔩 PIÈCE'}</span></td>
          <td><b>${l.designation}</b></td>
          <td class="num">${l.quantite}</td>
          <td class="num">${Number(l.pu_ht||0)>0 ? fmt(l.pu_ht) : '-'}</td>
          <td class="num"><b>${mht>0 ? fmt(mht) : '-'}</b></td>
          <td>${l.remarque||''}</td>
          <td><button class="btn btn-danger btn-sm" style="padding:2px 6px" onclick="_bcCart.splice(${i},1);renderBCCart()">✕</button></td>
        </tr>`;
    }).join('') || '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:12px">Ajoutez des pièces ou services ci-dessus</td></tr>';
    const totEl = document.getElementById('bcCartTotal');
    if (totEl) totEl.textContent = `TOTAL ESTIMÉ BC : ${fmt(tot)} DA`;
  };

  loadBC = function(num) {
    const d = (_bcDocs || []).find(x => x.num_bc === num);
    if (!d) return;
    _bcCur = d.num_bc;
    _bcCart = (d.lignes || []).map(l => ({
      type_ligne: l.type_ligne || 'PIÈCE',
      designation: l.designation,
      quantite: Number(l.quantite || 0),
      pu_ht: Number(l.pu_ht || 0),
      montant_ht: Number(l.montant_ht || 0),
      remarque: l.remarque || ''
    }));
    const tEl = document.getElementById('bcTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier BC : ${d.num_bc} `;
    document.getElementById('bcFourn').value = d.fournisseur || '';
    document.getElementById('bcDem').value = d.demandeur || 'CHEF ATELIER';
    document.getElementById('bcObj').value = d.objet || '';
    const mp = d.mode_paiement_note || 'Paiement traditionnel sur facture (Chèque / Virement)';
    const mpInp = document.getElementById('bcPayNote');
    if (mpInp) mpInp.value = mp;
    const mpSel = document.getElementById('bcPayPreset');
    if (mpSel) {
      const opt = Array.from(mpSel.options).find(o => o.value === mp);
      mpSel.value = opt ? mp : 'CUSTOM';
    }
    renderBCList();
    renderBCCart();
  };

  newBC = function() {
    _bcCur = '';
    _bcCart = [];
    const tEl = document.getElementById('bcTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = 'Nouveau Bon de Commande / Service ';
    ['bcFourn','bcObj','bcPiece','bcRem'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    if (document.getElementById('bcDem')) document.getElementById('bcDem').value = 'CHEF ATELIER';
    if (document.getElementById('bcQte')) document.getElementById('bcQte').value = '1';
    if (document.getElementById('bcPU')) document.getElementById('bcPU').value = '0';
    if (document.getElementById('bcPayPreset')) document.getElementById('bcPayPreset').value = 'Paiement traditionnel sur facture (Chèque / Virement)';
    if (document.getElementById('bcPayNote')) document.getElementById('bcPayNote').value = 'Paiement traditionnel sur facture (Chèque / Virement)';
    renderBCList();
    renderBCCart();
  };

  saveBC = async function() {
    const fourn = (document.getElementById('bcFourn')?.value || '').trim();
    if (!fourn || !_bcCart.length) return toast('Fournisseur/Prestataire et au moins une ligne (pièce ou service) requis', true);
    try {
      const res = await api('/api/bc', 'POST', {
        num_bc: _bcCur,
        fournisseur: fourn,
        demandeur: document.getElementById('bcDem')?.value || 'CHEF ATELIER',
        objet: document.getElementById('bcObj')?.value || '',
        mode_paiement_note: document.getElementById('bcPayNote')?.value || '',
        lignes: _bcCart
      });
      toast(`✅ BC ${res.num_bc} enregistré !`);
      _bcDocs = await api('/api/bc');
      loadBC(res.num_bc);
    } catch (e) { toast(e.message, true); }
  };
})();



// === V43 ENGINE: BC SERVICE (PRESTATAIRE HORS LISTE) + SAUVEGARDE AUTOMATIQUE TOUS BONS ===
(function() {
  const st = document.createElement('style');
  st.textContent = `
    .v43-mode-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; padding:8px 10px; margin-bottom:10px; }
    .v43-mode-btn { padding:6px 12px; border-radius:6px; border:1px solid #cbd5e1; background:#fff; color:#334155; font-size:12px; font-weight:700; cursor:pointer; }
    .v43-mode-btn.active-piece { background:#1d4ed8; color:#fff; border-color:#1d4ed8; }
    .v43-mode-btn.active-srv { background:#d97706; color:#fff; border-color:#d97706; }
    .v43-autosave-pill { position:fixed; bottom:12px; right:16px; z-index:9000; background:#0f172a; color:#e2e8f0; padding:6px 12px; border-radius:999px; font-size:11.5px; font-weight:600; box-shadow:0 4px 14px rgba(0,0,0,.22); display:flex; align-items:center; gap:6px; opacity:.92; pointer-events:none; transition:all .25s; }
    .v43-autosave-pill.ok { background:#14532d; color:#dcfce7; }
    .v43-autosave-pill.draft { background:#1e3a8a; color:#dbeafe; }
  `;
  document.head.appendChild(st);

  // Floating Auto-Save status indicator
  let _asPill = null;
  function _setAutoSaveStatus(txt, cls = '') {
    if (!_asPill) {
      _asPill = document.createElement('div');
      _asPill.id = 'v43AutoSavePill';
      _asPill.className = 'v43-autosave-pill';
      document.body.appendChild(_asPill);
    }
    _asPill.className = 'v43-autosave-pill ' + cls;
    _asPill.textContent = txt;
  }
  _setAutoSaveStatus('💾 Sauvegarde auto : Active (SQLite + Brouillons)', 'ok');

  // =========================================================================
  // 1. BC SERVICE: PRESTATAIRE HORS LISTE AUTORISÉ (UNIQUEMENT POUR SERVICE)
  // =========================================================================
  let _bcIsServiceMode = false;

  const _origViewBC_v43 = viewBC;
  viewBC = async function() {
    await _origViewBC_v43();
    _bcIsServiceMode = false;

    const bcTitle = document.getElementById('bcTitle');
    if (bcTitle && !document.getElementById('v43BcModeBar')) {
      const bar = document.createElement('div');
      bar.id = 'v43BcModeBar';
      bar.className = 'v43-mode-bar';
      bar.innerHTML = `
        <span style="font-size:12px;font-weight:700;color:#0f172a">Type de Bon :</span>
        <button type="button" id="v43BtnPiece" class="v43-mode-btn active-piece" onclick="setBCMode_v43(false)">🔩 BC Pièces (Fournisseur enregistré)</button>
        <button type="button" id="v43BtnSrv" class="v43-mode-btn" onclick="setBCMode_v43(true)">🔧 BC Service / Réparation (Prestataire hors liste autorisé)</button>
        <span id="v43ModeHint" style="font-size:11px;color:#475569;margin-left:auto">Fournisseur obligatoire dans la liste principale</span>
      `;
      bcTitle.insertAdjacentElement('afterend', bar);

      // Upgrade Print button to auto-save before printing if unsaved lines exist
      const printBtn = Array.from(bcTitle.querySelectorAll('button')).find(b => b.textContent.includes('Imprimer BC'));
      if (printBtn) {
        printBtn.onclick = async () => {
          if (!_bcCur && _bcCart.length > 0 && document.getElementById('bcFourn')?.value.trim()) {
            await saveBC();
          }
          if (_bcCur) printDoc('BC', _bcCur);
          else toast('Sélectionnez ou enregistrez un BC d\'abord', true);
        };
      }
    }
    _restoreBCDraft_v43();
  };

  window.setBCMode_v43 = function(isSrv) {
    _bcIsServiceMode = !!isSrv;
    const bP = document.getElementById('v43BtnPiece');
    const bS = document.getElementById('v43BtnSrv');
    const hint = document.getElementById('v43ModeHint');
    const fInp = document.getElementById('bcFourn');
    const typeSel = document.getElementById('bcTypeLigne');

    if (bP) bP.className = 'v43-mode-btn' + (!_bcIsServiceMode ? ' active-piece' : '');
    if (bS) bS.className = 'v43-mode-btn' + (_bcIsServiceMode ? ' active-srv' : '');

    if (_bcIsServiceMode) {
      if (hint) { hint.textContent = '✅ Prestataire libre / hors liste autorisé (Service uniquement)'; hint.style.color = '#15803d'; }
      if (fInp) { fInp.placeholder = 'Tapez librement le nom du prestataire / mécanicien / atelier...'; }
      if (typeSel) { typeSel.value = 'SERVICE / RÉPARATION'; if (typeof onBCTypeChange_v40 === 'function') onBCTypeChange_v40('SERVICE / RÉPARATION'); }
    } else {
      if (hint) { hint.textContent = 'Fournisseur obligatoire dans la liste principale'; hint.style.color = '#475569'; }
      if (fInp) { fInp.placeholder = 'Choisir un fournisseur enregistré...'; }
      if (typeSel) { typeSel.value = 'PIÈCE'; if (typeof onBCTypeChange_v40 === 'function') onBCTypeChange_v40('PIÈCE'); }
    }
  };

  // Enhance renderBCList to show "Hors liste" badge when prestataire_libre == 1
  const _origRenderBCList_v43 = renderBCList;
  renderBCList = function() {
    const q = (document.getElementById('bcQ')?.value || '').trim();
    const rows = (_bcDocs || []).filter(d => !q || smartMatch(`${d.num_bc} ${d.date_bc} ${d.fournisseur} ${d.objet} ${d.mode_paiement_note}`, q));
    const body = document.getElementById('bcListBody');
    if (!body) return;
    body.innerHTML = rows.slice(0, 200).map(d => `
      <tr style="cursor:pointer" class="${d.num_bc===_bcCur?'selected row-active':''}" onclick="loadBC('${d.num_bc}')">
        <td><b>${d.num_bc}</b></td>
        <td style="white-space:nowrap;font-size:11.5px">${d.date_bc||''}</td>
        <td>${d.fournisseur}${d.prestataire_libre ? ' <span class="v38-badge om">Hors liste</span>' : ''}${d.mode_paiement_note && d.mode_paiement_note.toLowerCase().includes('immédiat') ? ' <span class="v38-badge bs">⚡ Immédiat</span>' : ''}</td>
        <td class="num">${Number(d.total_ht||0)>0 ? fmt(d.total_ht) : '-'}</td>
      </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:12px">Aucun BC</td></tr>';
  };

  const _origLoadBC_v43 = loadBC;
  loadBC = function(num) {
    _origLoadBC_v43(num);
    const d = (_bcDocs || []).find(x => x.num_bc === num);
    if (d) setBCMode_v43(!!d.is_service_bc || !!d.prestataire_libre);
  };

  const _origNewBC_v43 = newBC;
  newBC = function() {
    _origNewBC_v43();
    setBCMode_v43(false);
    localStorage.removeItem('v43_draft_bc');
  };

  saveBC = async function() {
    const fourn = (document.getElementById('bcFourn')?.value || '').trim();
    if (!fourn || !_bcCart.length) return toast('Fournisseur/Prestataire et au moins une ligne requis', true);
    try {
      const res = await api('/api/bc', 'POST', {
        num_bc: _bcCur,
        fournisseur: fourn,
        demandeur: document.getElementById('bcDem')?.value || 'CHEF ATELIER',
        objet: document.getElementById('bcObj')?.value || '',
        mode_paiement_note: document.getElementById('bcPayNote')?.value || '',
        is_service_bc: _bcIsServiceMode,
        lignes: _bcCart
      });
      localStorage.removeItem('v43_draft_bc');
      const nowT = new Date().toTimeString().slice(0, 8);
      _setAutoSaveStatus(`✅ BC ${res.num_bc} enregistré en base (${nowT})`, 'ok');
      toast(`✅ BC ${res.num_bc} enregistré automatiquement en base !`);
      _bcDocs = await api('/api/bc');
      loadBC(res.num_bc);
    } catch (e) { toast(e.message, true); }
  };

  function _saveBCDraft_v43() {
    if (!document.getElementById('bcFourn') || _bcCur) return;
    const fourn = document.getElementById('bcFourn')?.value || '';
    const obj = document.getElementById('bcObj')?.value || '';
    if (!fourn && !obj && !(_bcCart && _bcCart.length)) return;
    localStorage.setItem('v43_draft_bc', JSON.stringify({
      fourn, dem: document.getElementById('bcDem')?.value || 'CHEF ATELIER',
      obj, payNote: document.getElementById('bcPayNote')?.value || '',
      isSrv: _bcIsServiceMode, cart: _bcCart || []
    }));
    _setAutoSaveStatus(`💾 Brouillon BC sauvegardé (${new Date().toTimeString().slice(0,8)})`, 'draft');
  }

  function _restoreBCDraft_v43() {
    try {
      const raw = localStorage.getItem('v43_draft_bc');
      if (!raw || _bcCur) return;
      const d = JSON.parse(raw);
      if (!d || (!d.fourn && !(d.cart && d.cart.length))) return;
      if (document.getElementById('bcFourn')) document.getElementById('bcFourn').value = d.fourn || '';
      if (document.getElementById('bcDem')) document.getElementById('bcDem').value = d.dem || 'CHEF ATELIER';
      if (document.getElementById('bcObj')) document.getElementById('bcObj').value = d.obj || '';
      if (document.getElementById('bcPayNote') && d.payNote) document.getElementById('bcPayNote').value = d.payNote;
      setBCMode_v43(!!d.isSrv);
      if (Array.isArray(d.cart) && d.cart.length) { _bcCart = d.cart; renderBCCart(); }
      _setAutoSaveStatus('♻️ Brouillon BC restauré automatiquement', 'draft');
    } catch (e) {}
  }

  // =========================================================================
  // 2. UNIVERSAL AUTO-SAVE WATCHER FOR ALL VOUCHERS (BC, BR, BS, OM, FACTURES)
  // =========================================================================
  let _draftTimer = null;
  document.addEventListener('input', function(e) {
    if (!e.target || !e.target.closest('#mainView')) return;
    clearTimeout(_draftTimer);
    _draftTimer = setTimeout(() => {
      if (document.getElementById('bcFourn')) {
        _saveBCDraft_v43();
        return;
      }
      // Generic draft snapshot for BR / BS / OM / Factures
      const key = document.getElementById('brFourn') ? 'br'
                : document.getElementById('bsPiece') ? 'bs'
                : document.getElementById('omNom') ? 'om'
                : document.getElementById('facCli') ? 'fac' : '';
      if (!key) return;
      const snap = {};
      document.querySelectorAll('#mainView input[id], #mainView select[id], #mainView textarea[id]').forEach(el => {
        if (el.type === 'file' || el.type === 'password') return;
        snap[el.id] = el.type === 'checkbox' ? el.checked : el.value;
      });
      localStorage.setItem('v43_draft_' + key, JSON.stringify(snap));
      _setAutoSaveStatus(`💾 Brouillon ${key.toUpperCase()} sauvegardé (${new Date().toTimeString().slice(0,8)})`, 'draft');
    }, 600);
  }, true);

  // Intercept successful POST saves to SQLite and confirm on status pill
  const _origApi_v43 = api;
  api = async function(url, method = 'GET', body = null) {
    const res = await _origApi_v43(url, method, body);
    if (String(method).toUpperCase() === 'POST' && /^\/api\/(bc|br|bs|om|factures|pointage-paie)/.test(url)) {
      const m = url.match(/^\/api\/(bc|br|bs|om|factures|pointage-paie)/);
      if (m) localStorage.removeItem('v43_draft_' + (m[1] === 'factures' ? 'fac' : m[1]));
      const nowT = new Date().toTimeString().slice(0, 8);
      _setAutoSaveStatus(`✅ Document enregistré en base SQLite (${nowT})`, 'ok');
    }
    return res;
  };
})();



// === V44 ENGINE: SYNCHRONISATION EXACTE BC SERVICE / RÉPARATION -> BR (PU, TYPE, MODE PAIEMENT) ===
(function() {
  let _brPayNoteV44 = '';

  // Override loadBCIntoBR to preserve PU HT, type_ligne (SERVICE vs PIÈCE), and mode_paiement_note from BC
  loadBCIntoBR = function(numBC) {
    const bc = (_brBcList || []).find(b => b.num_bc === numBC);
    if (!bc) return toast('Bon de Commande introuvable', true);
    _brCur = '';
    _brPayNoteV44 = bc.mode_paiement_note || '';
    const isSrvBC = !!bc.is_service_bc || !!bc.prestataire_libre || (bc.lignes || []).some(l => String(l.type_ligne||'').toUpperCase().includes('SERVICE'));

    const titleEl = document.getElementById('brTitle');
    if (titleEl && titleEl.firstChild) {
      titleEl.firstChild.textContent = (isSrvBC ? `Réception Service BC : ${bc.num_bc} ` : `Réception du BC : ${bc.num_bc} `);
    }
    if (document.getElementById('brFourn')) document.getElementById('brFourn').value = bc.fournisseur || '';
    if (document.getElementById('brBC')) document.getElementById('brBC').value = bc.num_bc;

    // Sync payment mode & TVA automatically from BC payment note
    const mpLow = _brPayNoteV44.toLowerCase();
    const modeEl = document.getElementById('brMode');
    const tvaEl = document.getElementById('brTVA');
    if (modeEl) {
      if (mpLow.includes('immédiat') || mpLow.includes('espèces') || mpLow.includes('caisse') || mpLow.includes('main d')) {
        modeEl.value = 'ESPÈCES';
      } else {
        modeEl.value = 'FACTURE';
      }
      if (typeof toggleBRTVA === 'function') toggleBRTVA();
    }
    if (tvaEl && isSrvBC && mpLow.includes('immédiat')) {
      tvaEl.value = 'NON';
    }

    // Carry over exact PU HT & type_ligne from BC (fallback to stock PU only for PIÈCE with PU=0)
    _brCart = (bc.lignes || []).map(l => {
      const tLg = l.type_ligne || (isSrvBC ? 'SERVICE / RÉPARATION' : 'PIÈCE');
      const bcPU = Number(l.pu_ht || 0);
      const isSrv = String(tLg).toUpperCase().includes('SERVICE');
      const finalPU = bcPU > 0 ? bcPU : (isSrv ? 0 : (typeof getStockPU === 'function' ? getStockPU(l.designation) : 0));
      return {
        type_ligne: tLg,
        designation: l.designation,
        qte_cmd: Number(l.quantite || 0),
        quantite: Number(l.quantite || 0),
        pu_ht: finalPU
      };
    });

    const ban = document.getElementById('brBcBanner');
    if (ban) {
      const badge = isSrvBC
        ? '<span class="v38-badge bs" style="margin-right:6px">🔧 BC SERVICE / RÉPARATION</span>'
        : '<span class="v38-badge" style="margin-right:6px">🔩 BC PIÈCES</span>';
      const noteTxt = _brPayNoteV44 ? ` • 💳 <i>${_brPayNoteV44}</i>` : '';
      ban.innerHTML = `${badge}✅ BC <b>${bc.num_bc}</b> chargé (${bc.fournisseur} • ${bc.lignes.length} ligne(s))${noteTxt}. Les quantités et prix unitaires du BC ont été importés exactement.`;
      ban.style.display = 'block';
    }
    if (typeof markTabDirty === 'function') markTabDirty(true);
    renderBRCart();
    toast(`✅ BC ${bc.num_bc} chargé avec prix et services exacts !`);
  };

  // Override renderBRCart to display SERVICE / PIÈCE badge clearly
  renderBRCart = function() {
    const tb = document.getElementById('brCartBody');
    if (!tb) return;
    tb.innerHTML = _brCart.length ? _brCart.map((l, i) => {
      const isSrv = String(l.type_ligne || '').toUpperCase().includes('SERVICE');
      const bdg = isSrv
        ? '<span class="v38-badge bs" style="margin-right:5px;white-space:nowrap">🔧 SERVICE</span>'
        : '<span class="v38-badge" style="margin-right:5px;white-space:nowrap">🔩 PIÈCE</span>';
      return `<tr>
        <td><div style="display:flex;align-items:center;gap:4px">${bdg}<input type="text" style="flex:1" value="${String(l.designation||'').replace(/"/g,'&quot;')}" onchange="_brCart[${i}].designation=this.value.trim().toUpperCase();if(typeof markTabDirty==='function')markTabDirty(true)"></div></td>
        <td class="ctr" style="color:var(--muted);font-weight:700">${l.qte_cmd !== undefined ? l.qte_cmd : '-'}</td>
        <td class="ctr"><input type="number" step="any" min="0" style="text-align:center;font-weight:700" value="${l.quantite}" oninput="_brCart[${i}].quantite=Number(this.value||0);updateBRTotals();if(typeof markTabDirty==='function')markTabDirty(true)"></td>
        <td class="num"><input type="number" step="any" min="0" style="text-align:right;font-weight:700" value="${l.pu_ht}" oninput="_brCart[${i}].pu_ht=Number(this.value||0);updateBRTotals();if(typeof markTabDirty==='function')markTabDirty(true)"></td>
        <td class="num" id="brRowTot_${i}"><b>${fmt(Number(l.quantite||0)*Number(l.pu_ht||0))}</b></td>
        <td><button class="btn btn-danger btn-sm" onclick="_brCart.splice(${i},1);renderBRCart();if(typeof markTabDirty==='function')markTabDirty(true)">✕</button></td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="ctr" style="color:var(--muted)">Sélectionnez un Bon de Commande (BC) ci-dessus ou ajoutez des articles manuellement.</td></tr>';
    if (typeof updateBRTotals === 'function') updateBRTotals();
  };

  // Override saveBR to include type_ligne & mode_paiement_note
  const _origSaveBR_v44 = saveBR;
  saveBR = async function() {
    const fourn = (document.getElementById('brFourn')?.value || '').trim();
    if (!fourn || !_brCart.length) return toast('Fournisseur et au moins une ligne requis', true);
    try {
      const res = await api('/api/br', 'POST', {
        num_br: _brCur,
        fournisseur: fourn,
        num_bc: (document.getElementById('brBC')?.value || '').trim(),
        num_bl: (document.getElementById('brBL')?.value || '').trim(),
        mode_paiement: document.getElementById('brMode')?.value || 'FACTURE',
        tva_19: document.getElementById('brTVA')?.value || 'OUI',
        mode_paiement_note: _brPayNoteV44,
        lignes: _brCart.map(l => ({
          type_ligne: l.type_ligne || 'PIÈCE',
          designation: l.designation,
          quantite: Number(l.quantite || 0),
          pu_ht: Number(l.pu_ht || 0)
        }))
      });
      toast(`✅ BR ${res.num_br} enregistré avec succès !`);
      if (typeof markTabDirty === 'function') markTabDirty(false);
      await viewBR();
      loadBR(res.num_br);
    } catch (e) { toast(e.message, true); }
  };
})();



// === V88 ENGINE: DIRECTEUR-ONLY DELETE + BS 2 VISAS WITHOUT FRAME + AUTO-FILL EQUIPMENT FROM SITE ===
(function() {
  function _v88IsDirecteur() {
    const r = String((window.SESSION && SESSION.role) || (window.SESSION && SESSION.user) || '').toUpperCase().trim();
    return r === 'DIRECTEUR' || r.includes('DIRECTEUR');
  }

  function _v88HideDeleteForNonDirecteur() {
    if (_v88IsDirecteur()) return;
    document.querySelectorAll('#mainView button, #v80FournInvoicesCard button, #v87EditModal button, .modal button').forEach(btn => {
      const txt = String(btn.textContent || '').toUpperCase();
      const oc = String(btn.getAttribute('onclick') || '').toUpperCase();
      if (txt.includes('SUPPRIMER') || oc.includes('DELETEINVOICE') || oc.includes('DELBS') || oc.includes('DELETEBS') || oc.includes('/DELETE')) {
        btn.style.display = 'none';
      }
    });
  }

  // Auto-fill remaining equipment fields (bsImm & bsEnginNom) when site (bsSite) is selected in BS form
  async function _v88AutoFillEquipmentFromSite() {
    const siteEl = document.getElementById('bsSite');
    if (!siteEl) return;
    const siteVal = String(siteEl.value || '').trim().toUpperCase();
    if (!siteVal) return;

    let fls = Array.isArray(window.CACHE && CACHE.flotte) && CACHE.flotte.length ? CACHE.flotte : [];
    if (!fls.length) {
      try {
        const res = await api('/api/flotte');
        if (Array.isArray(res)) {
          fls = res;
          if (window.CACHE) CACHE.flotte = res;
        }
      } catch (e) {}
    }

    const match = fls.find(f => String(f.site_actuel || '').trim().toUpperCase() === siteVal) ||
                  fls.find(f => siteVal.length >= 3 && String(f.site_actuel || '').toUpperCase().includes(siteVal));
    if (!match) return;

    const immVal = String(match.immatriculation || match.code || '').trim();
    const nomEngVal = `${match.code ? match.code + ' - ' : ''}${match.marque || ''} ${match.capacite ? '(' + match.capacite + ')' : ''}${match.proprietaire_nom ? ' — ' + match.proprietaire_nom : ''}`.replace(/\s+/g, ' ').trim();

    const immEl = document.getElementById('bsImm');
    const nomEl = document.getElementById('bsEnginNom');
    if (immEl && immVal) {
      immEl.value = immVal;
      immEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (nomEl && nomEngVal) {
      nomEl.value = nomEngVal;
      nomEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  const _origRender87 = window.v87EnhanceAccumulatedTable || window.v86RenderAccumulatedPanel || window.v84RenderAccumulatedPanel;
  if (_origRender87) {
    const _prevFn = _origRender87;
    const _wrapped = async function() {
      await _prevFn();
      _v88HideDeleteForNonDirecteur();
    };
    window.v84RenderAccumulatedPanel = _wrapped;
    window.v86RenderAccumulatedPanel = _wrapped;
    window.v87EnhanceAccumulatedTable = _wrapped;
  }

  document.addEventListener('change', function(ev) {
    if (ev.target && ev.target.id === 'bsSite') {
      _v88AutoFillEquipmentFromSite();
    }
    _v88HideDeleteForNonDirecteur();
  });

  const _obs88 = new MutationObserver(() => {
    const siteEl = document.getElementById('bsSite');
    if (siteEl && !siteEl.dataset.v88Bound) {
      siteEl.dataset.v88Bound = '1';
      siteEl.addEventListener('change', _v88AutoFillEquipmentFromSite);
      siteEl.addEventListener('input', _v88AutoFillEquipmentFromSite);
    }
    _v88HideDeleteForNonDirecteur();
  });
  
})();



// === V89 ENGINE: RELIABLE SITE-TO-EQUIPMENT AUTOFILL IN BONS DE SORTIE (BS) ===
(function() {
  async function _v89GetFlotteList() {
    if (Array.isArray(window.CACHE && CACHE.flotte) && CACHE.flotte.length > 0) {
      return CACHE.flotte;
    }
    try {
      const res = await api('/api/flotte');
      if (Array.isArray(res)) {
        if (window.CACHE) CACHE.flotte = res;
        return res;
      }
    } catch (e) {}
    return [];
  }

  window.v89FillEquipmentBySite = async function() {
    const siteEl = document.getElementById('bsSite');
    if (!siteEl) return;
    const rawSite = String(siteEl.value || '').trim();
    const normSite = rawSite.toUpperCase().replace(/\s+/g, ' ');
    if (!normSite) return;

    const fls = await _v89GetFlotteList();
    if (!fls.length) return;

    // Exact match first, then substring match on site_actuel
    let match = fls.find(f => String(f.site_actuel || '').trim().toUpperCase().replace(/\s+/g, ' ') === normSite);
    if (!match && normSite.length >= 2) {
      match = fls.find(f => String(f.site_actuel || '').toUpperCase().includes(normSite));
    }
    if (!match) return;

    const immVal = String(match.immatriculation || match.code || '').trim();
    const capPart = match.capacite ? ` (${match.capacite})` : '';
    const ownPart = match.proprietaire_nom ? ` — ${match.proprietaire_nom}` : '';
    const nomEngVal = `${match.code ? match.code + ' - ' : ''}${match.marque || ''}${capPart}${ownPart}`.replace(/\s+/g, ' ').trim();

    const immEl = document.getElementById('bsImm');
    const nomEl = document.getElementById('bsEnginNom');
    const infoEl = document.getElementById('bsEnginInfo');

    if (immEl && immVal) {
      immEl.value = immVal;
    }
    if (nomEl && nomEngVal) {
      nomEl.value = nomEngVal;
    }
    if (infoEl) {
      const stTxt = match.statut ? ` • Statut: ${match.statut}` : '';
      infoEl.textContent = `Engin lié au site (${rawSite}): ${immVal} — ${match.marque || ''}${capPart}${ownPart}${stTxt}`.trim();
    }
  };

  function _v89BindSiteInput() {
    const siteEl = document.getElementById('bsSite');
    if (siteEl && !siteEl.dataset.v89Bound) {
      siteEl.dataset.v89Bound = '1';
      siteEl.addEventListener('change', () => window.v89FillEquipmentBySite());
      siteEl.addEventListener('input', () => window.v89FillEquipmentBySite());
      siteEl.addEventListener('blur', () => window.v89FillEquipmentBySite());
    }
  }

  const _obs89 = new MutationObserver(() => {
    _v89BindSiteInput();
  });
  

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _v89BindSiteInput);
  } else {
    _v89BindSiteInput();
  }
})();



// === V127 ENGINE: CLEAN, SIMPLE & RELIABLE ACHATS & ATELIER (BC & OM) ===
(function() {
  const st127 = document.createElement('style');
  st127.id = 'v127-aa-css';
  st127.textContent = `
    .v127-aa-banner {
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-left: 4px solid #1B263B;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
    }
  `;
  document.head.appendChild(st127);

  // Clean, direct Bons de Commande (BC) view
  window.viewBC = async function() {
    _bcDocs = await api('/api/bc');
    _bcCart = [];
    _bcCur = '';

    const fourns = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.fournisseurs)) ? CACHE.fournisseurs : [];
    const fournOpts = '<option value="">-- Choisir un fournisseur --</option>' +
      fourns.map(f => `<option value="${String(f.nom || '').replace(/"/g, '&quot;')}">${f.nom}</option>`).join('');

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Bons de Commande (BC) — Achats &amp; Atelier</h1>
          <div class="sub">Création, modification, réception vers BR et impression A4 officielle</div>
        </div>
      </div>

      <div class="v127-aa-banner">
        <div><b>Achats &amp; Atelier :</b> Bons de Commande (BC) • Bons de Réception (BR) • Bons de Sortie (BS) • Ordres de Mission (OM)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('br')">Aller à BR</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('bs')">Aller à BS</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('om')">Aller à OM</button>
        </div>
      </div>

      <div class="split">
        <div class="card">
          <h3>Liste des BC (${_bcDocs.length})</h3>
          <input type="text" id="bcQ" placeholder="Rechercher N° BC, fournisseur, objet..." oninput="v127RenderBCList()" style="margin-bottom:8px">
          <div class="tbl-wrap" style="max-height:60vh">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead><tr><th>N° BC</th><th>Date</th><th>Fournisseur</th></tr></thead>
              <tbody id="bcListBody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 id="bcTitle">Nouveau Bon de Commande
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-sm" onclick="v127NewBC()">+ Nouveau</button>
              <button type="button" class="btn btn-success btn-sm" onclick="if(_bcCur) navTo('br',{from_bc:_bcCur}); else toast('Sélectionnez ou enregistrez un BC',true)">Réceptionner (BR)</button>
              <button type="button" class="btn btn-gold btn-sm" onclick="if(_bcCur) printDoc('BC',_bcCur); else toast('Sélectionnez ou enregistrez un BC',true)">Imprimer BC</button>
            </div>
          </h3>

          <div class="form-grid">
            <div style="grid-column:span 2">
              <label>FOURNISSEUR *</label>
              <select id="bcFourn">${fournOpts}</select>
            </div>
            <div><label>OBJET / MOTIF</label><input type="text" id="bcObj" placeholder="Approvisionnement / Réparation..."></div>
            <div>
              <label>MODE DE PAIEMENT</label>
              <select id="bcModePay">
                <option value="FACTURE (À TERME)">FACTURE (À TERME)</option>
                <option value="CHÈQUE OU VIREMENT">CHÈQUE OU VIREMENT</option>
                <option value="ESPÈCES / CAISSE">ESPÈCES / CAISSE</option>
              </select>
            </div>
            <div style="grid-column:span 2">
              <label>NOTE / OBSERVATION</label>
              <input type="text" id="bcNote" placeholder="Observation / ملاحظة...">
            </div>
          </div>

          <div class="form-grid" style="background:#F8FAFC;padding:10px;border-radius:8px;border:1px solid #E2E8F0">
            <div>
              <label>TYPE LIGNE</label>
              <select id="bcTypeLg">
                <option value="PIÈCE">PIÈCE / ARTICLE</option>
                <option value="SERVICE / RÉPARATION">SERVICE / RÉPARATION</option>
              </select>
            </div>
            <div style="grid-column:span 2">
              <label>PIÈCE OU SERVICE *</label>
              <input type="text" id="bcPiece" placeholder="Nom, code ou catégorie (ex: PNEUX, FILTRE, STK-...)...">
            </div>
            <div><label>QTÉ *</label><input type="number" step="any" id="bcQte" value="1"></div>
            <div><label>P.U HT (DA)</label><input type="number" step="any" id="bcPU" value="0"></div>
            <div><label>REMARQUE</label><input type="text" id="bcRem" placeholder="Observation / ملاحظة..."></div>
            <div style="display:flex;align-items:end">
              <button type="button" class="btn btn-primary" onclick="v127AddBCLine()">+ Ajouter Ligne</button>
            </div>
          </div>

          <div class="tbl-wrap" style="max-height:220px;margin-bottom:10px">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead><tr>
                <th>Type</th><th>Désignation / Service</th><th class="num">Qté</th><th class="num">P.U HT</th><th class="num">Total HT</th><th>Remarque</th><th></th>
              </tr></thead>
              <tbody id="bcCartBody"></tbody>
            </table>
          </div>

          <div id="bcTotalBox" style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:8px 12px;margin-bottom:12px;font-weight:800;color:#0F172A"></div>
          <button type="button" class="btn btn-success" onclick="v127SaveBC()">Enregistrer le Bon de Commande</button>
        </div>
      </div>
    `;

    v127RenderBCList();
    v127RenderBCCart();
  };

  window.v127RenderBCList = function() {
    const q = (document.getElementById('bcQ')?.value || '').trim();
    const rows = (_bcDocs || []).filter(d => !q || smartMatch(`${d.num_bc} ${d.date_bc} ${d.fournisseur} ${d.objet}`, q));
    const tb = document.getElementById('bcListBody');
    if (!tb) return;
    tb.innerHTML = rows.map(d => `
      <tr style="cursor:pointer" class="${d.num_bc === _bcCur ? 'selected row-active' : ''}" onclick="v127LoadBC('${String(d.num_bc || '').replace(/'/g, "\\'")}')">
        <td><b>${d.num_bc || ''}</b></td>
        <td>${d.date_bc || ''}</td>
        <td>${d.fournisseur || ''}</td>
      </tr>
    `).join('') || '<tr><td colspan="3" class="ctr">Aucun BC trouvé</td></tr>';
  };

  window.v127LoadBC = function(num) {
    const d = (_bcDocs || []).find(x => x.num_bc === num);
    if (!d) return;
    _bcCur = d.num_bc;
    _bcCart = (d.lignes || []).map(l => ({ ...l }));
    const tEl = document.getElementById('bcTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier BC : ${d.num_bc} `;
    const fSel = document.getElementById('bcFourn');
    if (fSel) {
      const fv = String(d.fournisseur || '').trim().toUpperCase();
      if (fv && !Array.from(fSel.options).some(o => o.value.toUpperCase() === fv)) {
        const opt = document.createElement('option');
        opt.value = d.fournisseur; opt.textContent = d.fournisseur;
        fSel.appendChild(opt);
      }
      fSel.value = d.fournisseur || '';
    }
    if (document.getElementById('bcObj')) document.getElementById('bcObj').value = d.objet || '';
    if (document.getElementById('bcNote')) document.getElementById('bcNote').value = d.mode_paiement_note || '';
    v127RenderBCList();
    v127RenderBCCart();
  };

  window.v127NewBC = function() {
    _bcCur = '';
    _bcCart = [];
    const tEl = document.getElementById('bcTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = 'Nouveau Bon de Commande ';
    ['bcFourn', 'bcObj', 'bcNote', 'bcPiece', 'bcRem'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (document.getElementById('bcQte')) document.getElementById('bcQte').value = 1;
    if (document.getElementById('bcPU')) document.getElementById('bcPU').value = 0;
    v127RenderBCList();
    v127RenderBCCart();
  };

  window.v127AddBCLine = function() {
    const typeLg = document.getElementById('bcTypeLg')?.value || 'PIÈCE';
    const piece = (document.getElementById('bcPiece')?.value || '').trim().toUpperCase();
    const qte = Number(document.getElementById('bcQte')?.value || 0);
    const pu = Number(document.getElementById('bcPU')?.value || 0);
    const rem = (document.getElementById('bcRem')?.value || '').trim();
    if (!piece || qte <= 0) return toast('Désignation et quantité (> 0) obligatoires', true);
    _bcCart.push({
      type_ligne: typeLg,
      designation: piece,
      quantite: qte,
      pu_ht: pu,
      montant_ht: Math.round(qte * pu * 100) / 100,
      remarque: rem
    });
    if (document.getElementById('bcPiece')) document.getElementById('bcPiece').value = '';
    if (document.getElementById('bcQte')) document.getElementById('bcQte').value = 1;
    if (document.getElementById('bcPU')) document.getElementById('bcPU').value = 0;
    if (document.getElementById('bcRem')) document.getElementById('bcRem').value = '';
    v127RenderBCCart();
  };

  window.v127RenderBCCart = function() {
    const tb = document.getElementById('bcCartBody');
    if (!tb) return;
    let tot = 0;
    tb.innerHTML = _bcCart.length ? _bcCart.map((l, i) => {
      const q = Number(l.quantite || 0);
      const p = Number(l.pu_ht || 0);
      const m = q * p;
      tot += m;
      return `<tr>
        <td><span class="bdg">${l.type_ligne || 'PIÈCE'}</span></td>
        <td><b>${l.designation || ''}</b></td>
        <td class="num">${q}</td>
        <td class="num">${fmt(p)}</td>
        <td class="num"><b>${fmt(m)}</b></td>
        <td>${l.remarque || ''}</td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="_bcCart.splice(${i},1);v127RenderBCCart()">✕</button></td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="ctr" style="color:#64748B">Ajoutez des lignes au Bon de Commande ci-dessus.</td></tr>';

    const box = document.getElementById('bcTotalBox');
    if (box) box.textContent = `TOTAL ESTIMÉ BC (HT) : ${fmt(tot)} DA (${_bcCart.length} ligne(s))`;
  };

  window.v127SaveBC = async function() {
    const fourn = (document.getElementById('bcFourn')?.value || '').trim();
    if (!fourn || !_bcCart.length) return toast('Fournisseur et au moins une ligne obligatoires', true);
    try {
      const res = await api('/api/bc', 'POST', {
        num_bc: _bcCur,
        fournisseur: fourn,
        objet: (document.getElementById('bcObj')?.value || '').trim(),
        mode_paiement: document.getElementById('bcModePay')?.value || 'FACTURE (À TERME)',
        mode_paiement_note: (document.getElementById('bcNote')?.value || '').trim(),
        lignes: _bcCart
      });
      toast(`BC enregistré : ${res.num_bc}`);
      _bcCur = res.num_bc;
      _bcDocs = await api('/api/bc');
      v127RenderBCList();
    } catch (e) { toast(e.message, true); }
  };

  // Clean, direct Ordres de Mission (OM) view
  window.viewOM = async function(prefill = null) {
    _omList = await api('/api/om');
    _omCur = null;
    if (typeof _omAccList !== 'undefined') _omAccList = [];

    const rhList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.rh)) ? CACHE.rh : [];
    const flList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.flotte)) ? CACHE.flotte : [];

    const empOpts = '<option value="">-- Choisir un employé (ou saisir ci-dessous) --</option>' +
      rhList.map(e => {
        const fn = `${e.nom || ''} ${e.prenom || ''}`.trim();
        return `<option value="${fn.replace(/"/g, '&quot;')}">${fn} (${e.poste || '-'})</option>`;
      }).join('');

    const vehOpts = '<option value="">-- Choisir un véhicule / engin --</option>' +
      flList.map(f => {
        const lbl = `${f.nom_complet || f.marque || ''} — ${f.immatriculation || ''}`.trim();
        return `<option value="${String(f.immatriculation || '').replace(/"/g, '&quot;')}">${lbl}</option>`;
      }).join('');

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Ordres de Mission (OM) — Achats &amp; Atelier</h1>
          <div class="sub">Émission, suivi, accompagnants, véhicule et impression A4 officielle</div>
        </div>
      </div>

      <div class="v127-aa-banner">
        <div><b>Achats &amp; Atelier :</b> Bons de Commande (BC) • Bons de Réception (BR) • Bons de Sortie (BS) • Ordres de Mission (OM)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('bc')">Aller à BC</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('br')">Aller à BR</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="navTo('bs')">Aller à BS</button>
        </div>
      </div>

      <div class="split">
        <div class="card">
          <h3>Liste des OM (${_omList.length})</h3>
          <input type="text" id="omQ" placeholder="Rechercher N° OM, nom, destination..." oninput="v127RenderOMList()" style="margin-bottom:8px">
          <div class="tbl-wrap" style="max-height:60vh">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead><tr><th>N° OM</th><th>Date</th><th>Nom &amp; Prénom</th></tr></thead>
              <tbody id="omListBody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 id="omTitle">Nouvel Ordre de Mission
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-sm" onclick="v127NewOM()">+ Nouveau</button>
              <button type="button" class="btn btn-gold btn-sm" onclick="if(_omCur) printDoc('OM',_omCur.num_om); else toast('Sélectionnez ou enregistrez un OM',true)">Imprimer OM</button>
            </div>
          </h3>

          <div class="form-grid">
            <div>
              <label>SÉLECTION EMPLOYÉ</label>
              <select id="omEmpSel" onchange="if(this.value){document.getElementById('omNom').value=this.value;if(typeof autoFillOMEmp==='function')autoFillOMEmp(this.value);}">${empOpts}</select>
            </div>
            <div>
              <label>NOM &amp; PRÉNOM *</label>
              <input type="text" id="omNom" placeholder="Nom et prénom..." onchange="if(typeof autoFillOMEmp==='function')autoFillOMEmp(this.value)">
            </div>
            <div><label>PROFESSION</label><input type="text" id="omProf" list="dlPostes"></div>
            <div><label>N° MOBILE</label><input type="text" id="omMob"></div>
            <div style="grid-column:span 2"><label>DESTINATION *</label><input type="text" id="omDest" list="dlSites"></div>
            <div style="grid-column:span 2">
              <label>ACCOMPAGNÉ DE</label>
              <div style="display:flex;gap:6px">
                <input type="text" id="omAccPicker" placeholder="Nom accompagnant..." onkeydown="if(event.key==='Enter'){event.preventDefault();if(typeof addOMCompanion==='function')addOMCompanion(this.value);}">
                <button type="button" class="btn btn-primary btn-sm" onclick="if(typeof addOMCompanion==='function')addOMCompanion(document.getElementById('omAccPicker').value)">+ Ajouter</button>
              </div>
              <input type="hidden" id="omAcc" value="-">
              <div id="omAccTags" class="acc-tags"></div>
            </div>
            <div style="grid-column:span 2"><label>OBJET DE MISSION *</label><input type="text" id="omObj" value="TRAVAIL"></div>
            <div><label>DATE DÉPART</label><input type="text" id="omDep" value="${new Date().toLocaleDateString('fr-FR')}"></div>
            <div><label>DATE RETOUR</label><input type="text" id="omRet" value="FIN DE MISSION"></div>
            <div>
              <label>VÉHICULE / ENGIN</label>
              <select id="omVehSel" onchange="if(this.value){document.getElementById('omMat').value=this.value;if(typeof autoFillOMVeh==='function')autoFillOMVeh(this.value);}">${vehOpts}</select>
            </div>
            <div><label>MATRICULE</label><input type="text" id="omMat"></div>
            <div><label>MOYEN TRANSPORT</label><input type="text" id="omTr"></div>
            <div><label>N° BS LIÉ</label><input type="text" id="omBS" list="dlBS" value="-"></div>
          </div>

          <button type="button" class="btn btn-success" onclick="v127SaveOM()">Enregistrer / Modifier OM</button>
        </div>
      </div>
    `;

    v127RenderOMList();
    if (typeof syncOMAccUI === 'function') syncOMAccUI();
    if (prefill) {
      if (document.getElementById('omNom')) document.getElementById('omNom').value = prefill.nom || '';
      if (typeof autoFillOMEmp === 'function' && prefill.nom) autoFillOMEmp(prefill.nom);
      if (document.getElementById('omDest')) document.getElementById('omDest').value = prefill.dest || '';
      if (document.getElementById('omObj')) document.getElementById('omObj').value = prefill.objet || 'TRAVAIL';
      if (document.getElementById('omBS')) document.getElementById('omBS').value = prefill.bs || '-';
    }
  };

  window.v127RenderOMList = function() {
    const q = (document.getElementById('omQ')?.value || '').trim();
    const rows = (_omList || []).filter(o => !q || smartMatch(`${o.num_om} ${o.nom_prenom} ${o.destination} ${o.matricule}`, q));
    const tb = document.getElementById('omListBody');
    if (!tb) return;
    tb.innerHTML = rows.map(o => `
      <tr style="cursor:pointer" class="${_omCur && _omCur.id === o.id ? 'selected row-active' : ''}" onclick="v127LoadOM(${o.id})">
        <td><b>${o.num_om || ''}</b></td>
        <td>${o.date_le || ''}</td>
        <td>${o.nom_prenom || ''}</td>
      </tr>
    `).join('') || '<tr><td colspan="3" class="ctr">Aucun OM trouvé</td></tr>';
  };

  window.v127LoadOM = function(id) {
    const o = (_omList || []).find(x => Number(x.id) === Number(id));
    if (!o) return;
    _omCur = o;
    const tEl = document.getElementById('omTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier OM : ${o.num_om} `;
    if (document.getElementById('omNom')) document.getElementById('omNom').value = o.nom_prenom || '';
    if (document.getElementById('omProf')) document.getElementById('omProf').value = o.profession || '';
    if (document.getElementById('omMob')) document.getElementById('omMob').value = o.mobile || '';
    if (document.getElementById('omDest')) document.getElementById('omDest').value = o.destination || '';
    if (document.getElementById('omAcc')) document.getElementById('omAcc').value = o.accompagne || '-';
    if (typeof parseOMAccString === 'function' && typeof _omAccList !== 'undefined') {
      _omAccList = parseOMAccString(o.accompagne || '');
      if (typeof syncOMAccUI === 'function') syncOMAccUI();
    }
    if (document.getElementById('omObj')) document.getElementById('omObj').value = o.objet || 'TRAVAIL';
    if (document.getElementById('omDep')) document.getElementById('omDep').value = o.date_depart || '';
    if (document.getElementById('omRet')) document.getElementById('omRet').value = o.date_retour || '';
    if (document.getElementById('omMat')) document.getElementById('omMat').value = o.matricule || '';
    if (document.getElementById('omTr')) document.getElementById('omTr').value = o.moyen_transport || '';
    if (document.getElementById('omBS')) document.getElementById('omBS').value = o.num_bs_lie || '-';
    v127RenderOMList();
  };

  window.v127NewOM = function() {
    _omCur = null;
    if (typeof _omAccList !== 'undefined') _omAccList = [];
    const tEl = document.getElementById('omTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = 'Nouvel Ordre de Mission ';
    ['omNom', 'omProf', 'omMob', 'omDest', 'omMat', 'omTr', 'omAccPicker'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (document.getElementById('omAcc')) document.getElementById('omAcc').value = '-';
    if (document.getElementById('omObj')) document.getElementById('omObj').value = 'TRAVAIL';
    if (document.getElementById('omBS')) document.getElementById('omBS').value = '-';
    if (typeof syncOMAccUI === 'function') syncOMAccUI();
    v127RenderOMList();
  };

  window.v127SaveOM = async function() {
    try {
      const res = await api('/api/om', 'POST', {
        id: _omCur ? _omCur.id : null,
        num_om: _omCur ? _omCur.num_om : '',
        nom_prenom: document.getElementById('omNom')?.value || '',
        profession: document.getElementById('omProf')?.value || '',
        mobile: document.getElementById('omMob')?.value || '',
        destination: document.getElementById('omDest')?.value || '',
        accompagne: document.getElementById('omAcc')?.value || '-',
        objet: document.getElementById('omObj')?.value || 'TRAVAIL',
        date_depart: document.getElementById('omDep')?.value || '',
        date_retour: document.getElementById('omRet')?.value || 'FIN DE MISSION',
        matricule: document.getElementById('omMat')?.value || '',
        moyen_transport: document.getElementById('omTr')?.value || '',
        num_bs_lie: document.getElementById('omBS')?.value || '-'
      });
      toast(`OM enregistré : ${res.num_om}`);
      _omList = await api('/api/om');
      _omCur = _omList.find(x => x.num_om === res.num_om) || null;
      v127RenderOMList();
    } catch (e) { toast(e.message, true); }
  };
})();




// === V148 ENGINE: ACHATS & ATELIER (DESTINATION BS/RETOUR, COÛT COMPLET ENGIN, DÉDUCTION S-T/FOURN & IMPRESSION/CACHET) ===
(function() {
  const st148 = document.createElement('style');
  st148.id = 'v148-aa-css';
  st148.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v148-cost-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 8px;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 10px;
      margin: 10px 0;
    }
    .v148-cost-box {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 7px;
      padding: 7px 9px;
    }
    .v148-cost-box label { font-size: 10.5px; color: #475569; font-weight: 700; display: block; margin-bottom: 3px; }
    .v148-cost-box input { padding: 4px 6px; font-size: 11.8px; }
    .v148-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 8px 10px; margin-bottom: 10px;
    }
    .v148-smart-bar input[type="text"] {
      flex: 1; min-width: 220px; padding: 6px 10px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 12px; background: #FFFFFF;
    }
    .v148-toggle {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 11.8px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v148-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st148);

  const STAMP_KEY_148 = 'el_houda_stamp_config_v141';
  function _getStamp148() {
    try {
      const r = localStorage.getItem(STAMP_KEY_148);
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

  window.v148ComputeEnginCostSummary = function() {
    const gas = Number(document.getElementById('v148CostGasoil')?.value || 0);
    const pcs = Number(document.getElementById('v148CostPieces')?.value || 0);
    const mnt = Number(document.getElementById('v148CostMaint')?.value || 0);
    const drv = Number(document.getElementById('v148CostChauffeur')?.value || 0);
    const sup = Number(document.getElementById('v148CostSup')?.value || 0);
    const ret = Number(document.getElementById('v148CostRetours')?.value || 0);
    const total = Math.max(0, (gas + pcs + mnt + drv + sup) - ret);
    const lbl = document.getElementById('v148CostTotalLbl');
    if (lbl) {
      lbl.innerHTML = `Coût Net Engin (après Retours) : <b>${fmt(total)} DA</b> &nbsp;|&nbsp; Brut : <b>${fmt(gas + pcs + mnt + drv + sup)} DA</b> &nbsp;|&nbsp; Déduit Retours : <b>-${fmt(ret)} DA</b>`;
    }
    return total;
  };

  window.v148ApplyDeductionToParty = async function() {
    const totalDed = window.v148ComputeEnginCostSummary();
    const just = (document.getElementById('v148CostJust')?.value || '').trim();
    const partyNom = (document.getElementById('v148PartyNom')?.value || '').trim();
    const partyType = document.getElementById('v148PartyType')?.value || 'ST';
    const imm = (document.getElementById('bsImm')?.value || '').trim().toUpperCase();

    if (!partyNom) return toast('Sélectionnez un fournisseur ou sous-traitant (ex: loueur engin / ENTP)', true);
    if (totalDed <= 0) return toast('Le montant à imputer / déduire est nul', true);

    try {
      if (partyType === 'ST') {
        const stList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.sous_traitants)) ? CACHE.sous_traitants : await api('/api/sous_traitants');
        const match = stList.find(s => String(s.nom || '').trim().toUpperCase() === partyNom.toUpperCase());
        if (!match) return toast('Sous-traitant introuvable', true);
        await api('/api/flotte/imputer_st', 'POST', {
          sous_traitant_id: match.id,
          immatriculation: imm || 'ENGIN',
          montant: totalDed,
          periode: just || `BS / Coût Engin ${imm}`
        });
        toast(`Déduction de ${fmt(totalDed)} DA appliquée au compte sous-traitant : ${match.nom}`);
      } else {
        await api('/api/fournisseurs/ops', 'POST', {
          action: 'ADD_AVOIR',
          fournisseur: partyNom,
          montant: totalDed,
          motif: just || `Déduction BS / Retours Engin ${imm}`
        });
        toast(`Déduction / Avoir de ${fmt(totalDed)} DA enregistré pour : ${partyNom}`);
      }
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
    } catch (e) {
      toast(e.message || 'Erreur lors de la déduction financière', true);
    }
  };

  window.v148PrintBSWithStamp = function() {
    const cfg = _getStamp148();
    const curRole = (typeof SESSION !== 'undefined' && SESSION.role) ? String(SESSION.role).toUpperCase() : 'UTILISATEUR';
    const roles = cfg.authorizedRoles || ['DIRECTEUR'];
    const canStamp = cfg.enabled && (roles.includes('TOUS') || roles.includes(curRole));

    const numBs = (typeof _bsCur !== 'undefined' && _bsCur) ? _bsCur : 'NOUVEAU BS';
    const bType = document.getElementById('bsType')?.value || 'SORTIE';
    const destType = document.getElementById('v148DestType')?.value || 'ENGIN';
    const ben = document.getElementById('bsBen')?.value || '-';
    const imm = document.getElementById('bsImm')?.value || '-';
    const site = document.getElementById('bsSite')?.value || '-';
    const cart = (typeof _bsCart !== 'undefined' && Array.isArray(_bsCart)) ? _bsCart : [];

    const posStyle = cfg.position === 'bottom-left' ? 'left:20px;bottom:16px;' : (cfg.position === 'top-right' ? 'right:20px;top:95px;' : 'right:20px;bottom:16px;');
    const sc = Math.max(0.6, Math.min(1.6, Number(cfg.scale || 100) / 100));

    const w = window.open('', '_blank', 'width=1020,height=740');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${bType === 'RETOUR' ? 'Bon de Retour' : 'Bon de Sortie'} ${numBs}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 14px; background: #f3f4f6; }
  .sheet { position: relative; background: #fff; margin: 0 auto; padding: 14mm; min-height: 220mm; }
  .no-print { text-align: center; margin-bottom: 10px; }
  .no-print button { background: #1B263B; color: #fff; border: none; padding: 7px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; margin: 0 4px; }
  .lh { display: flex; align-items: center; border-bottom: 2px solid #1B263B; padding-bottom: 8px; margin-bottom: 10px; }
  .lh img { width: 60px; height: 60px; object-fit: contain; margin-right: 12px; }
  .lh-t { flex: 1; text-align: center; }
  .lh-t h1 { margin: 0; font-size: 16px; color: #1B263B; }
  .doc-title { background: #1B263B; color: #fff; text-align: center; padding: 6px; font-size: 13px; font-weight: 700; margin-bottom: 10px; }
  .meta { font-size: 11.5px; margin-bottom: 10px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { background: #1B263B; color: #fff; padding: 5px; border: 1px solid #1B263B; text-align: left; }
  td { border: 1px solid #d1d5db; padding: 4px 6px; }
  .num { text-align: right; }
  .stamp-box { position: absolute; ${posStyle} transform: scale(${sc}) rotate(-6deg); border: 2.5px solid #1E3A8A; color: #1E3A8A; padding: 8px 14px; border-radius: 8px; font-weight: 800; font-size: 11px; text-align: center; background: rgba(255,255,255,0.88); pointer-events: none; }
  @media print { body { background: #fff; padding: 0; } .sheet { padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">Imprimer / PDF A4</button><button onclick="window.close()">Fermer</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>${cfg.companyName || 'SARL EL HOUDA TRANS'}</h1><div style="font-size:10.5px;color:#475569">${cfg.companySub || ''}</div></div></div>
    <div class="doc-title">${bType === 'RETOUR' ? 'BON DE RETOUR MAGASIN (BR-RET)' : 'BON DE SORTIE ATELIER (BS)'} — ${numBs}</div>
    <div class="meta"><b>Bénéficiaire :</b> ${ben} &nbsp;|&nbsp; <b>Destination :</b> ${destType} &nbsp;|&nbsp; <b>Engin / Immat :</b> ${imm} &nbsp;|&nbsp; <b>Site :</b> ${site}</div>
    <table><thead><tr><th>Pièce</th><th class="num">Qté</th><th>Engin / Immat</th><th>Destination / Site</th><th>Observation</th></tr></thead><tbody>
      ${cart.map(c => `<tr><td>${c.designation || c.piece || ''}</td><td class="num">${c.quantite ?? c.qte ?? 0}</td><td>${c.immatriculation || imm}</td><td>${c.site || site}</td><td>${c.remarque || ''}</td></tr>`).join('')}
    </tbody></table>
    ${canStamp ? `<div class="stamp-box">${cfg.label}<br><span style="font-size:9.5px;font-weight:600">${new Date().toLocaleDateString('fr-FR')}</span></div>` : ''}
  </div>
</body></html>`);
    w.document.close();
  };

  const _origViewBS = window.viewBS;
  window.viewBS = async function() {
    await _origViewBS();
    const mv = document.getElementById('mainView');
    if (!mv || document.getElementById('v148BsCostPanel')) return;

    const bsTypeSel = document.getElementById('bsType');
    if (bsTypeSel) {
      const destWrap = document.createElement('div');
      destWrap.innerHTML = `<label>DESTINATION SORTIE / RETOUR</label>
        <select id="v148DestType" onchange="v148OnDestTypeChange(this.value)">
          <option value="ENGIN">ENGIN / MATÉRIEL</option>
          <option value="BASE_DE_VIE">BASE DE VIE</option>
          <option value="AUTRE">AUTRE AFFECTATION</option>
        </select>`;
      bsTypeSel.parentElement.insertAdjacentElement('afterend', destWrap);
    }

    const saveBtn = Array.from(mv.querySelectorAll('button')).find(b => (b.textContent || '').includes('Enregistrer le BS'));
    if (saveBtn) {
      const stList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.sous_traitants)) ? CACHE.sous_traitants : [];
      const frnList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.fournisseurs)) ? CACHE.fournisseurs : [];
      const partyOpts = '<option value="">-- Choisir Loueur / Fournisseur / S-T --</option>' +
        stList.map(s => `<option value="${String(s.nom || '').replace(/"/g, '&quot;')}">[S-T] ${s.nom}</option>`).join('') +
        frnList.map(f => `<option value="${String(f.nom || '').replace(/"/g, '&quot;')}">[FRN] ${f.nom}</option>`).join('');

      const panel = document.createElement('div');
      panel.id = 'v148BsCostPanel';
      panel.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:#1B263B;margin-top:10px">Coût Engin Complet &amp; Déduction Compte Loueur / Fournisseur (et Bons de Retours)</div>
        <div class="v148-cost-grid">
          <div class="v148-cost-box"><label>GASOIL (DA)</label><input type="number" step="any" id="v148CostGasoil" value="0" oninput="v148ComputeEnginCostSummary()"></div>
          <div class="v148-cost-box"><label>PIÈCES RECHANGE (DA)</label><input type="number" step="any" id="v148CostPieces" value="0" oninput="v148ComputeEnginCostSummary()"></div>
          <div class="v148-cost-box"><label>MAINTENANCE (DA)</label><input type="number" step="any" id="v148CostMaint" value="0" oninput="v148ComputeEnginCostSummary()"></div>
          <div class="v148-cost-box"><label>SALAIRE CHAUFFEUR (DA)</label><input type="number" step="any" id="v148CostChauffeur" value="0" oninput="v148ComputeEnginCostSummary()"></div>
          <div class="v148-cost-box"><label>MONTANT SUPP. (DA)</label><input type="number" step="any" id="v148CostSup" value="0" oninput="v148ComputeEnginCostSummary()"></div>
          <div class="v148-cost-box"><label>RETOURS À DÉDUIRE (DA)</label><input type="number" step="any" id="v148CostRetours" value="0" oninput="v148ComputeEnginCostSummary()"></div>
        </div>
        <div class="form-grid" style="margin-bottom:8px">
          <div><label>JUSTIFICATION MONTANT SUPP. / RETOUR</label><input type="text" id="v148CostJust" placeholder="Justification / ملاحظة أو تبرير..."></div>
          <div><label>TYPE COMPTE À DÉDUIRE</label><select id="v148PartyType"><option value="ST">Sous-Traitant / Loueur Engin</option><option value="FRN">Fournisseur</option></select></div>
          <div><label>PARTENAIRE / LOUEUR (EX: ENTP / FOURNISSEUR)</label><select id="v148PartyNom">${partyOpts}</select></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <div id="v148CostTotalLbl" style="font-size:12px;color:#0F172A"></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-gold btn-sm" onclick="v148ApplyDeductionToParty()">Déduire du Compte Loueur / Fournisseur</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="v148PrintBSWithStamp()">Imprimer BS / Retour &amp; Cachet A4</button>
          </div>
        </div>
      `;
      saveBtn.parentNode.insertBefore(panel, saveBtn);
      window.v148ComputeEnginCostSummary();
    }
  };

  window.v148OnDestTypeChange = function(destVal) {
    const siteInp = document.getElementById('bsSite');
    if (!siteInp) return;
    if (destVal === 'BASE_DE_VIE' && !siteInp.value.trim()) siteInp.value = 'BASE DE VIE';
  };
})();




// === V150 ENGINE: BONS DE COMMANDE (BC) — FILTRES MULTI-CHOIX, RECHERCHE INTELLIGENTE, AUTO-REMPLISSAGE, LIGNE FIXE, COLONNES & IMPRESSION/CACHET ===
(function() {
  const st149 = document.createElement('style');
  st149.id = 'v149-bc-css';
  st149.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v149-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 7px 8px; margin-bottom: 8px;
    }
    .v149-smart-bar input[type="text"] {
      flex: 1; min-width: 170px; padding: 5px 8px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 11.8px; background: #FFFFFF;
    }
    .v149-toggle {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.2px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v149-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v149-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 7px 8px; margin-bottom: 8px;
    }
    .v149-col-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .v149-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v149-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v149-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v149TblWrap th.v149-st1, #v149TblWrap td.v149-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 95px; background: #FFFFFF;
      box-shadow: 2px 0 5px -2px rgba(15,23,42,0.14);
    }
    #v149TblWrap thead th.v149-st1 { z-index: 8; background: #1B263B; color: #FFFFFF; }
    #v149TblWrap tbody tr.v149-match > td { background: #EFF6FF !important; }
    #v149TblWrap tbody tr.v149-sel > td,
    #v149TblWrap tbody tr.v149-sel > td.v149-st1 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }

    .v149-pin {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 10px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.2px; font-weight: 700; color: #78350F;
    }
    .v149-pin.top { margin-bottom: 5px; }
    .v149-pin.bot { margin-top: 5px; }

    .v149-th-wrap { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .v149-th-sort { cursor: pointer; }
    .v149-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 4px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10px; cursor: pointer; line-height: 1.2;
    }
    .v149-th-flt:hover, .v149-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v149ColMenu {
      position: fixed; z-index: 12600; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v149-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v149-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v149-dd-item:hover { background: #EFF6FF; }
    .v149-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st149);

  const STAMP_KEY_149 = 'el_houda_stamp_config_v141';
  function _getStamp149() {
    try {
      const r = localStorage.getItem(STAMP_KEY_149);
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

  let _bcCache = [];
  let _bcFilters = {};
  let _bcSort = { key: 'num_bc', dir: -1 };
  let _bcSmartQ = '';
  let _bcSmartFilter = true;
  let _bcSelectedNum = '';
  let _bcMenuCtx = null;

  const BC_COLS = [
    { key: 'num_bc', label: 'N° BC', type: 'ref', st: 1, visible: true },
    { key: 'date_bc', label: 'Date', type: 'date', visible: true },
    { key: 'fournisseur', label: 'Fournisseur', type: 'cat', visible: true },
    { key: 'objet', label: 'Objet', type: 'text', visible: true },
    { key: 'total_ht', label: 'Total HT (DA)', type: 'num', visible: true }
  ];

  function _normBC(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function _matchesBCSmart(d, qRaw) {
    const q = _normBC(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _normBC([d.num_bc, d.date_bc, d.fournisseur, d.objet, d.note].join(' '));
    return toks.every(t => hay.includes(t));
  }

  function _bcCellStr(d, col) {
    if (col.type === 'num') return fmt(Number(d[col.key] || 0));
    const s = String(d[col.key] ?? '').trim();
    return s || '-';
  }

  window.v149SortBC = function(key) {
    if (_bcSort.key === key) _bcSort.dir *= -1;
    else { _bcSort.key = key; _bcSort.dir = 1; }
    window.v127RenderBCList();
    window.v150RenderBCCart();
  };

  window.v149ToggleColPanel = function() {
    const p = document.getElementById('v149ColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderBCColChips();
  };

  window.v149ToggleColVis = function(idx, checked) {
    if (BC_COLS[idx]) BC_COLS[idx].visible = !!checked;
    _renderBCColChips();
    window.v127RenderBCList();
  };

  window.v149ShowAllCols = function() {
    BC_COLS.forEach(c => { c.visible = true; });
    _renderBCColChips();
    window.v127RenderBCList();
  };

  function _renderBCColChips() {
    const box = document.getElementById('v149ColChips');
    if (!box) return;
    box.innerHTML = BC_COLS.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v149-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v149ToggleColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  window.v149OpenColMenu = function(colKey, btnEl) {
    let menu = document.getElementById('v149ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v149ColMenu';
      document.body.appendChild(menu);
    }
    if (_bcMenuCtx && _bcMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _bcMenuCtx = null;
      return;
    }
    const col = BC_COLS.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set((_bcCache || []).map(d => _bcCellStr(d, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = _bcFilters[colKey] || new Set();
    _bcMenuCtx = { colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v149ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v149MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v149-dd-list" id="v149MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v149-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v149ClearCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v149ApplyCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 300, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v149MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v149-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v149ApplyCol = function() {
    const menu = document.getElementById('v149ColMenu');
    if (!menu || !_bcMenuCtx) return;
    const { colKey, values } = _bcMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v149MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (chosen.size > 0) _bcFilters[colKey] = chosen;
    else delete _bcFilters[colKey];
    menu.style.display = 'none';
    _bcMenuCtx = null;
    window.v127RenderBCList();
  };

  window.v149ClearCol = function() {
    const menu = document.getElementById('v149ColMenu');
    if (_bcMenuCtx) {
      delete _bcFilters[_bcMenuCtx.colKey];
      window.v127RenderBCList();
    }
    if (menu) menu.style.display = 'none';
    _bcMenuCtx = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v149ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v149ColMenu') || e.target.closest('.v149-th-flt')) return;
    menu.style.display = 'none';
    _bcMenuCtx = null;
  }, true);

  function _updateBCBidirectionalPins() {
    const topPin = document.getElementById('v149PinTop');
    const botPin = document.getElementById('v149PinBot');
    const wrap = document.getElementById('v149TblWrap');
    if (!topPin || !botPin || !wrap) return;

    if (!_bcSelectedNum) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const doc = (_bcCache || []).find(d => String(d.num_bc) === String(_bcSelectedNum));
    const tr = document.querySelector(`#bcListBody tr[data-bc-num="${CSS.escape(String(_bcSelectedNum))}"]`);
    if (!doc || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${doc.num_bc} — ${doc.fournisseur || ''} | Total HT: ${fmt(doc.total_ht || 0)} DA`;

    if (rRect.bottom < wRect.top + 24) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>BC sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v149ScrollToBC()">Revenir</button>`;
    } else {
      topPin.style.display = 'none';
    }

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>BC sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v149ScrollToBC()">Revenir</button>`;
    } else {
      botPin.style.display = 'none';
    }
  }

  window.v149ScrollToBC = function() {
    if (!_bcSelectedNum) return;
    const tr = document.querySelector(`#bcListBody tr[data-bc-num="${CSS.escape(String(_bcSelectedNum))}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateBCBidirectionalPins, 120);
    }
  };

  window.v149DeleteBC = async function(numBc) {
    if (!numBc) return;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer ce Bon de Commande ?', `Confirmer la suppression du BC « ${numBc} » ?`, 'danger')
      : confirm(`Supprimer le BC ${numBc} ?`);
    if (!ok) return;
    try {
      await api('/api/bc/delete', 'POST', { num_bc: numBc });
      toast(`BC supprimé : ${numBc}`);
      if (String(_bcSelectedNum) === String(numBc)) _bcSelectedNum = '';
      await window.viewBC();
    } catch (e) {
      toast(e.message || 'Erreur lors de la suppression du BC', true);
    }
  };

  window.v150RenderBCCart = function() {
    const tb = document.getElementById('bcCartBody');
    const box = document.getElementById('bcTotalBox');
    const cart = (typeof _bcCart !== 'undefined' && Array.isArray(_bcCart)) ? _bcCart : [];
    let tot = 0;
    if (tb) {
      tb.innerHTML = cart.length ? cart.map((l, i) => {
        const q = Number(l.quantite || 0);
        const pu = Number(l.pu_ht || 0);
        const m = Number(l.montant_ht) || (q * pu);
        tot += m;
        return `<tr>
          <td>${l.type_ligne || 'PIÈCE'}</td>
          <td>${l.designation || ''}</td>
          <td class="num">${q}</td>
          <td class="num">${fmt(pu)}</td>
          <td class="num"><b>${fmt(m)}</b></td>
          <td>${l.remarque || ''}</td>
          <td><button type="button" class="btn btn-danger btn-sm" onclick="_bcCart.splice(${i},1);v150RenderBCCart()">✕</button></td>
        </tr>`;
      }).join('') : '<tr><td colspan="7" class="ctr" style="color:#64748B">Ajoutez des lignes au Bon de Commande ci-dessus.</td></tr>';
    }
    if (box) box.textContent = `TOTAL ESTIMÉ BC (HT) : ${fmt(tot)} DA (${cart.length} ligne(s))`;
  };

  window.v150LoadBC = function(num) {
    const src = (_bcCache && _bcCache.length) ? _bcCache : ((typeof _bcDocs !== 'undefined') ? _bcDocs : []);
    const d = src.find(x => String(x.num_bc) === String(num));
    if (!d) return;
    _bcSelectedNum = d.num_bc;
    if (typeof _bcCur !== 'undefined') _bcCur = d.num_bc;
    if (typeof _bcCart !== 'undefined') {
      _bcCart = (d.lignes || []).map(l => ({
        type_ligne: l.type_ligne || 'PIÈCE',
        designation: l.designation || '',
        quantite: Number(l.quantite || 0),
        pu_ht: Number(l.pu_ht || 0),
        montant_ht: Number(l.montant_ht || (Number(l.quantite || 0) * Number(l.pu_ht || 0))),
        remarque: l.remarque || ''
      }));
    }
    const tEl = document.getElementById('bcTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier BC : ${d.num_bc} `;
    const fSel = document.getElementById('bcFourn');
    if (fSel && d.fournisseur) {
      const fv = String(d.fournisseur).trim();
      if (!Array.from(fSel.options).some(o => o.value === fv)) {
        const opt = document.createElement('option');
        opt.value = fv; opt.textContent = fv;
        fSel.appendChild(opt);
      }
      fSel.value = fv;
    }
    if (document.getElementById('bcObj')) document.getElementById('bcObj').value = d.objet || '';
    if (document.getElementById('bcNote')) document.getElementById('bcNote').value = d.note || d.mode_paiement_note || '';
    if (document.getElementById('bcModePay') && d.mode_paiement_note) {
      const mpOpt = Array.from(document.getElementById('bcModePay').options).find(o => o.value === d.mode_paiement_note);
      if (mpOpt) document.getElementById('bcModePay').value = d.mode_paiement_note;
    }
    window.v127RenderBCList();
    window.v150RenderBCCart();
    _updateBCBidirectionalPins();
  };

  window.v149PrintBCWithStamp = function() {
    const numBc = (typeof _bcCur !== 'undefined' && _bcCur) ? _bcCur : _bcSelectedNum;
    if (!numBc) return toast('Sélectionnez ou enregistrez un BC d\'abord', true);
    if (typeof printDoc === 'function') {
      printDoc('BC', numBc);
    } else {
      window.open(`/api/print/BC/${encodeURIComponent(numBc)}`, '_blank', 'width=980,height=780');
    }
  };

  window.v127RenderBCList = function() {
    const thead = document.getElementById('v149BCHead');
    const tbody = document.getElementById('bcListBody');
    if (!thead || !tbody) return;

    const visCols = BC_COLS.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_bcFilters[c.key] && _bcFilters[c.key].size) ? _bcFilters[c.key].size : 0;
        const arr = _bcSort.key === c.key ? (_bcSort.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v149-st${c.st}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
          <span class="v149-th-wrap">
            <span class="v149-th-sort" onclick="v149SortBC('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v149-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v149OpenColMenu('${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    let rows = (_bcCache || []).filter(d => {
      for (const c of BC_COLS) {
        const set = _bcFilters[c.key];
        if (set && set.size > 0 && !set.has(_bcCellStr(d, c))) return false;
      }
      if (_bcSmartQ && _bcSmartFilter && !_matchesBCSmart(d, _bcSmartQ)) return false;
      return true;
    });

    const sp = BC_COLS.find(c => c.key === _bcSort.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_bcSort.key] || 0) - Number(b[_bcSort.key] || 0)) * _bcSort.dir;
      return String(a[_bcSort.key] ?? '').localeCompare(String(b[_bcSort.key] ?? ''), 'fr', { numeric: true }) * _bcSort.dir;
    });

    const calcRows = (_bcSmartQ && !_bcSmartFilter) ? rows.filter(d => _matchesBCSmart(d, _bcSmartQ)) : rows;
    const totHtAll = calcRows.reduce((s, d) => s + Number(d.total_ht || 0), 0);
    const sumEl = document.getElementById('v149BCSummary');
    if (sumEl) {
      sumEl.innerHTML = `BC affichés : <b>${calcRows.length} / ${(_bcCache || []).length}</b> &nbsp;|&nbsp; Total HT : <b>${fmt(totHtAll)} DA</b>`;
    }

    tbody.innerHTML = rows.map(d => {
      const isSel = _bcSelectedNum && String(d.num_bc) === String(_bcSelectedNum);
      const isMatch = (_bcSmartQ && !_bcSmartFilter) && _matchesBCSmart(d, _bcSmartQ);
      const trCls = [isSel ? 'v149-sel' : '', isMatch ? 'v149-match' : ''].filter(Boolean).join(' ');
      const safeNum = String(d.num_bc || '').replace(/'/g, "\\'");

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v149-st${c.st}` : '';
        if (c.key === 'num_bc') return `<td class="${stColCls}"><b>${d.num_bc || ''}</b></td>`;
        if (c.key === 'total_ht') return `<td class="num"><b>${fmt(d.total_ht || 0)}</b></td>`;
        return `<td>${d[c.key] ?? '-'}</td>`;
      }).join('');

      return `<tr data-bc-num="${d.num_bc}" class="${trCls}" style="cursor:pointer" onclick="v150LoadBC('${safeNum}')">
        ${cells}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v150LoadBC('${safeNum}')">Éditer</button>
          <button type="button" class="btn btn-danger btn-sm" title="Supprimer" onclick="v149DeleteBC('${safeNum}')">🗑</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 1}" class="ctr">Aucun Bon de Commande trouvé</td></tr>`;

    _updateBCBidirectionalPins();
  };

  const _origViewBC = window.viewBC;
  window.viewBC = async function() {
    await _origViewBC();
    _bcCache = (typeof _bcDocs !== 'undefined' && Array.isArray(_bcDocs)) ? _bcDocs : [];
    _bcFilters = {};
    _bcSmartQ = '';
    _bcSelectedNum = '';

    const mv = document.getElementById('mainView');
    if (!mv) return;

    const tbl = mv.querySelector('table.dt');
    if (tbl) {
      tbl.dataset.v38Custom = '1';
      tbl.dataset.sortInit = '1';
      const head = tbl.querySelector('thead');
      if (head) head.id = 'v149BCHead';
      const wrap = tbl.parentElement;
      if (wrap && !document.getElementById('v149TblWrap')) {
        wrap.id = 'v149TblWrap';
        const topPin = document.createElement('div');
        topPin.id = 'v149PinTop';
        topPin.className = 'v149-pin top';
        const botPin = document.createElement('div');
        botPin.id = 'v149PinBot';
        botPin.className = 'v149-pin bot';
        wrap.parentNode.insertBefore(topPin, wrap);
        wrap.insertAdjacentElement('afterend', botPin);
        wrap.addEventListener('scroll', _updateBCBidirectionalPins, { passive: true });
      }

      const listCard = tbl.closest('.card');
      const oldSearch = document.getElementById('bcQ');
      if (oldSearch) oldSearch.style.display = 'none';
      if (listCard && !document.getElementById('v149BCSmartBar')) {
        const sBar = document.createElement('div');
        sBar.id = 'v149BCSmartBar';
        sBar.className = 'v149-smart-bar';
        sBar.innerHTML = `
          <input type="text" id="v149BCQ" placeholder="Recherche intelligente BC..." oninput="_bcSmartQ=this.value;v127RenderBCList()">
          <label class="v149-toggle">
            <input type="checkbox" ${_bcSmartFilter ? 'checked' : ''} onchange="_bcSmartFilter=this.checked;v127RenderBCList()">
            <span>Filtrer (sinon surligner)</span>
          </label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v149ToggleColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_bcFilters={};_bcSmartQ='';if(document.getElementById('v149BCQ'))document.getElementById('v149BCQ').value='';v127RenderBCList()">Reset</button>
        `;
        const cPanel = document.createElement('div');
        cPanel.id = 'v149ColPanel';
        cPanel.className = 'v149-col-panel';
        cPanel.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:11.5px">Colonnes :</b>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v149ShowAllCols()">Tout afficher</button>
          </div>
          <div id="v149ColChips" class="v149-col-chips"></div>
        `;
        const sumBar = document.createElement('div');
        sumBar.id = 'v149BCSummary';
        sumBar.style.cssText = 'font-size:11.5px;color:#1E293B;margin-bottom:6px;';

        const h3 = listCard.querySelector('h3');
        if (h3) {
          h3.insertAdjacentElement('afterend', sBar);
          sBar.insertAdjacentElement('afterend', cPanel);
          cPanel.insertAdjacentElement('afterend', sumBar);
        }
      }
    }

    const prtBtn = Array.from(mv.querySelectorAll('button')).find(b => (b.textContent || '').includes('Imprimer BC'));
    if (prtBtn) {
      prtBtn.textContent = 'Imprimer BC & Cachet A4';
      prtBtn.onclick = () => v149PrintBCWithStamp();
    }

    window.addEventListener('scroll', _updateBCBidirectionalPins, { passive: true });
    window.v127RenderBCList();
  };
})();




// === V152 ENGINE: ÉTAPE 2 — BONS DE RÉCEPTION (BR) & FEU VERT FINANCE (FILTRES MULTI-CHOIX, RECHERCHE, AUTO-REMPLISSAGE, LIGNE FIXE & COLONNES) ===
(function() {
  const st152 = document.createElement('style');
  st152.id = 'v152-br-fv-css';
  st152.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v152-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 7px 9px; margin-bottom: 8px;
    }
    .v152-smart-bar input[type="text"] {
      flex: 1; min-width: 180px; padding: 5px 9px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 11.8px; background: #FFFFFF;
    }
    .v152-toggle {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.3px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v152-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v152-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 7px 9px; margin-bottom: 8px;
    }
    .v152-col-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .v152-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v152-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v152-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v152BrTblWrap th.v152-st1, #v152BrTblWrap td.v152-st1,
    #v152FvTblWrap th.v152-st1, #v152FvTblWrap td.v152-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 96px; background: #FFFFFF;
      box-shadow: 2px 0 5px -2px rgba(15,23,42,0.14);
    }
    #v152BrTblWrap thead th.v152-st1, #v152FvTblWrap thead th.v152-st1 {
      z-index: 8; background: #1B263B; color: #FFFFFF;
    }
    #v152BrTblWrap tbody tr.v152-match > td,
    #v152FvTblWrap tbody tr.v152-match > td { background: #EFF6FF !important; }
    #v152BrTblWrap tbody tr.v152-sel > td,
    #v152BrTblWrap tbody tr.v152-sel > td.v152-st1,
    #v152FvTblWrap tbody tr.v152-sel > td,
    #v152FvTblWrap tbody tr.v152-sel > td.v152-st1 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }
    .v152-pin {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 10px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.3px; font-weight: 700; color: #78350F;
    }
    .v152-pin.top { margin-bottom: 5px; }
    .v152-pin.bot { margin-top: 5px; }
    .v152-th-wrap { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .v152-th-sort { cursor: pointer; }
    .v152-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 4px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10px; cursor: pointer; line-height: 1.2;
    }
    .v152-th-flt:hover, .v152-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v152ColMenu {
      position: fixed; z-index: 12700; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v152-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v152-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v152-dd-item:hover { background: #EFF6FF; }
    .v152-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st152);

  function _norm152(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  // --- PART A: BONS DE RÉCEPTION (BR) ---
  let _brFilters152 = {};
  let _brSort152 = { key: 'num_br', dir: -1 };
  let _brSmartQ152 = '';
  let _brSmartFilter152 = true;
  let _brSelNum152 = '';
  let _menuCtx152 = null;

  const BR_COLS_152 = [
    { key: 'num_br', label: 'N° BR', type: 'ref', st: 1, visible: true },
    { key: 'date_br', label: 'Date', type: 'date', visible: true },
    { key: 'fournisseur', label: 'Fournisseur', type: 'cat', visible: true },
    { key: 'num_bc', label: 'N° BC', type: 'ref', visible: true },
    { key: 'total_ttc', label: 'Total TTC (DA)', type: 'num', visible: true },
    { key: 'statut_validation', label: 'Statut Fin.', type: 'status', visible: true }
  ];

  function _brCellStr(d, col) {
    if (col.type === 'num') return fmt(Number(d[col.key] || 0));
    const s = String(d[col.key] ?? '').trim();
    return s || '-';
  }

  function _matchesBRSmart(d, qRaw) {
    const q = _norm152(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _norm152([d.num_br, d.date_br, d.fournisseur, d.num_bc, d.num_bl, d.statut_validation].join(' '));
    return toks.every(t => hay.includes(t));
  }

  window.v152SortBR = function(key) {
    if (_brSort152.key === key) _brSort152.dir *= -1;
    else { _brSort152.key = key; _brSort152.dir = 1; }
    window.renderBRList();
  };

  window.v152ToggleBRColPanel = function() {
    const p = document.getElementById('v152BRColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderBRColChips();
  };

  window.v152ToggleBRColVis = function(idx, checked) {
    if (BR_COLS_152[idx]) BR_COLS_152[idx].visible = !!checked;
    _renderBRColChips();
    window.renderBRList();
  };

  window.v152ShowAllBRCols = function() {
    BR_COLS_152.forEach(c => { c.visible = true; });
    _renderBRColChips();
    window.renderBRList();
  };

  function _renderBRColChips() {
    const box = document.getElementById('v152BRColChips');
    if (!box) return;
    box.innerHTML = BR_COLS_152.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v152-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v152ToggleBRColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  function _updateBRPins() {
    const topPin = document.getElementById('v152BrPinTop');
    const botPin = document.getElementById('v152BrPinBot');
    const wrap = document.getElementById('v152BrTblWrap');
    if (!topPin || !botPin || !wrap) return;
    if (!_brSelNum152) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const doc = (_brDocs || []).find(d => String(d.num_br) === String(_brSelNum152));
    const tr = document.querySelector(`#brListBody tr[data-br-num="${CSS.escape(String(_brSelNum152))}"]`);
    if (!doc || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${doc.num_br} — ${doc.fournisseur || ''} | TTC: ${fmt(doc.total_ttc || 0)} DA (${doc.statut_validation || ''})`;
    if (rRect.bottom < wRect.top + 24) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>BR sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v152ScrollToBR()">Revenir</button>`;
    } else topPin.style.display = 'none';

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>BR sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v152ScrollToBR()">Revenir</button>`;
    } else botPin.style.display = 'none';
  }

  window.v152ScrollToBR = function() {
    if (!_brSelNum152) return;
    const tr = document.querySelector(`#brListBody tr[data-br-num="${CSS.escape(String(_brSelNum152))}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateBRPins, 120);
    }
  };

  window.v152LoadBR = function(num) {
    const d = (_brDocs || []).find(x => String(x.num_br) === String(num));
    if (!d) return;
    _brSelNum152 = d.num_br;
    _brCur = d.num_br;
    _brCart = (d.lignes || []).map(l => ({
      designation: l.designation || '',
      qte_cmd: Number(l.quantite || 0),
      quantite: Number(l.quantite || 0),
      pu_ht: Number(l.pu_ht || 0),
      type_ligne: l.type_ligne || 'PIÈCE'
    }));
    const tEl = document.getElementById('brTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier BR : ${d.num_br} `;
    if (document.getElementById('brFourn')) document.getElementById('brFourn').value = d.fournisseur || '';
    if (document.getElementById('brBC')) document.getElementById('brBC').value = d.num_bc || '';
    if (document.getElementById('brBL')) document.getElementById('brBL').value = d.num_bl || '';
    if (document.getElementById('brMode')) document.getElementById('brMode').value = d.mode_paiement || 'FACTURE';
    if (document.getElementById('brTVA')) document.getElementById('brTVA').value = d.tva_19 || 'NON';
    const ban = document.getElementById('brBcBanner');
    if (ban) ban.style.display = 'none';
    if (typeof toggleBRTVA === 'function') toggleBRTVA();
    window.renderBRList();
    if (typeof renderBRCart === 'function') renderBRCart();
    _updateBRPins();
  };

  window.v152DeleteBR = async function(numBr) {
    if (!numBr) return;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer ce Bon de Réception ?', `Confirmer la suppression du BR « ${numBr} » ? (Annulation possible via Undo)`, 'danger')
      : confirm(`Supprimer le BR ${numBr} ?`);
    if (!ok) return;
    try {
      await api('/api/br/delete', 'POST', { num_br: numBr });
      toast(`BR supprimé : ${numBr}`);
      if (String(_brSelNum152) === String(numBr)) { _brSelNum152 = ''; _brCur = ''; _brCart = []; }
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewBR();
    } catch (e) {
      toast(e.message || 'Erreur lors de la suppression du BR', true);
    }
  };

  // --- PART B: FEU VERT FINANCE ---
  let _fvList152 = [];
  let _fvFilters152 = {};
  let _fvSort152 = { key: 'num_br', dir: -1 };
  let _fvSmartQ152 = '';
  let _fvSmartFilter152 = true;
  let _fvSelNum152 = '';

  const FV_COLS_152 = [
    { key: 'num_br', label: 'N° BR', type: 'ref', st: 1, visible: true },
    { key: 'date_br', label: 'Date', type: 'date', visible: true },
    { key: 'fournisseur', label: 'Fournisseur', type: 'cat', visible: true },
    { key: 'mode_paiement', label: 'Mode', type: 'cat', visible: true },
    { key: 'ht_val', label: 'Total HT (DA)', type: 'num', visible: true },
    { key: 'statut_validation', label: 'Statut', type: 'status', visible: true }
  ];

  function _fvCellStr(b, col) {
    if (col.type === 'num') return fmt(Number(b[col.key] || 0));
    const s = String(b[col.key] ?? '').trim();
    return s || '-';
  }

  function _matchesFVSmart(b, qRaw) {
    const q = _norm152(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _norm152([b.num_br, b.date_br, b.fournisseur, b.num_bl, b.mode_paiement, b.statut_validation].join(' '));
    return toks.every(t => hay.includes(t));
  }

  window.v152SortFV = function(key) {
    if (_fvSort152.key === key) _fvSort152.dir *= -1;
    else { _fvSort152.key = key; _fvSort152.dir = 1; }
    _renderFVTable152();
  };

  window.v152ToggleFVColPanel = function() {
    const p = document.getElementById('v152FVColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderFVColChips();
  };

  window.v152ToggleFVColVis = function(idx, checked) {
    if (FV_COLS_152[idx]) FV_COLS_152[idx].visible = !!checked;
    _renderFVColChips();
    _renderFVTable152();
  };

  window.v152ShowAllFVCols = function() {
    FV_COLS_152.forEach(c => { c.visible = true; });
    _renderFVColChips();
    _renderFVTable152();
  };

  function _renderFVColChips() {
    const box = document.getElementById('v152FVColChips');
    if (!box) return;
    box.innerHTML = FV_COLS_152.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v152-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v152ToggleFVColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  function _updateFVPins() {
    const topPin = document.getElementById('v152FvPinTop');
    const botPin = document.getElementById('v152FvPinBot');
    const wrap = document.getElementById('v152FvTblWrap');
    if (!topPin || !botPin || !wrap) return;
    if (!_fvSelNum152) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const doc = (_fvList152 || []).find(d => String(d.num_br) === String(_fvSelNum152));
    const tr = document.querySelector(`#v152FvBody tr[data-fv-num="${CSS.escape(String(_fvSelNum152))}"]`);
    if (!doc || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${doc.num_br} — ${doc.fournisseur || ''} | HT: ${fmt(doc.ht_val || 0)} DA (${doc.statut_validation || ''})`;
    if (rRect.bottom < wRect.top + 24) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>BR sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v152ScrollToFV()">Revenir</button>`;
    } else topPin.style.display = 'none';

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>BR sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v152ScrollToFV()">Revenir</button>`;
    } else botPin.style.display = 'none';
  }

  window.v152ScrollToFV = function() {
    if (!_fvSelNum152) return;
    const tr = document.querySelector(`#v152FvBody tr[data-fv-num="${CSS.escape(String(_fvSelNum152))}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateFVPins, 120);
    }
  };

  window.v152SelectFVRow = function(num) {
    const doc = (_fvList152 || []).find(x => String(x.num_br) === String(num));
    if (!doc) return;
    _fvSelNum152 = doc.num_br;
    document.querySelectorAll('#v152FvBody tr.v152-sel').forEach(r => r.classList.remove('v152-sel'));
    const cur = document.querySelector(`#v152FvBody tr[data-fv-num="${CSS.escape(String(doc.num_br))}"]`);
    if (cur) cur.classList.add('v152-sel');

    if (document.getElementById('v152FvEditNum')) document.getElementById('v152FvEditNum').value = doc.num_br;
    if (document.getElementById('v152FvEditFourn')) document.getElementById('v152FvEditFourn').value = `${doc.num_br} — ${doc.fournisseur || ''} (${fmt(doc.ht_val)} DA HT)`;
    if (document.getElementById('v152FvEditBL')) document.getElementById('v152FvEditBL').value = doc.num_bl || '';
    if (document.getElementById('v152FvEditTVA')) document.getElementById('v152FvEditTVA').value = (String(doc.mode_paiement || '').toUpperCase() === 'ESPÈCES') ? 'NON' : (doc.tva_19 || 'OUI');
    _updateFVPins();
  };

  window.v152ValidateSelectedFV = async function(stat) {
    const num = (document.getElementById('v152FvEditNum')?.value || '').trim();
    if (!num) return toast('Sélectionnez un BR dans le tableau d\'abord', true);
    const bl = document.getElementById('v152FvEditBL')?.value || '';
    const tvaSel = document.getElementById('v152FvEditTVA')?.value || 'OUI';
    await api('/api/br/valider', 'POST', { num_br: num, statut: stat, num_bl: bl, tva_19: tvaSel });
    toast(`${num} → ${stat}`);
    if (typeof refreshBootstrap === 'function') await refreshBootstrap();
    if (typeof renderSidebar === 'function') renderSidebar();
    await window.viewFeuVert();
  };

  // Shared multi-choice column filter menu for BR & Feu Vert
  window.v152OpenColMenu = function(scope, colKey, btnEl) {
    let menu = document.getElementById('v152ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v152ColMenu';
      document.body.appendChild(menu);
    }
    if (_menuCtx152 && _menuCtx152.scope === scope && _menuCtx152.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _menuCtx152 = null;
      return;
    }
    const cols = scope === 'br' ? BR_COLS_152 : FV_COLS_152;
    const src = scope === 'br' ? (_brDocs || []) : (_fvList152 || []);
    const col = cols.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set(src.map(r => scope === 'br' ? _brCellStr(r, col) : _fvCellStr(r, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const fMap = scope === 'br' ? _brFilters152 : _fvFilters152;
    const curSet = fMap[colKey] || new Set();
    _menuCtx152 = { scope, colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v152ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v152MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v152-dd-list" id="v152MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v152-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v152ClearCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v152ApplyCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 300, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v152MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v152-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v152ApplyCol = function() {
    const menu = document.getElementById('v152ColMenu');
    if (!menu || !_menuCtx152) return;
    const { scope, colKey, values } = _menuCtx152;
    const chosen = new Set();
    menu.querySelectorAll('#v152MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    const fMap = scope === 'br' ? _brFilters152 : _fvFilters152;
    if (chosen.size > 0) fMap[colKey] = chosen;
    else delete fMap[colKey];
    menu.style.display = 'none';
    _menuCtx152 = null;
    if (scope === 'br') window.renderBRList();
    else _renderFVTable152();
  };

  window.v152ClearCol = function() {
    const menu = document.getElementById('v152ColMenu');
    if (_menuCtx152) {
      const fMap = _menuCtx152.scope === 'br' ? _brFilters152 : _fvFilters152;
      delete fMap[_menuCtx152.colKey];
      if (_menuCtx152.scope === 'br') window.renderBRList();
      else _renderFVTable152();
    }
    if (menu) menu.style.display = 'none';
    _menuCtx152 = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v152ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v152ColMenu') || e.target.closest('.v152-th-flt')) return;
    menu.style.display = 'none';
    _menuCtx152 = null;
  }, true);

  window.renderBRList = function() {
    const thead = document.getElementById('v152BrHead');
    const tbody = document.getElementById('brListBody');
    if (!thead || !tbody) return;

    const visCols = BR_COLS_152.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_brFilters152[c.key] && _brFilters152[c.key].size) ? _brFilters152[c.key].size : 0;
        const arr = _brSort152.key === c.key ? (_brSort152.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v152-st${c.st}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
          <span class="v152-th-wrap">
            <span class="v152-th-sort" onclick="v152SortBR('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v152-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v152OpenColMenu('br','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    let rows = (_brDocs || []).filter(d => {
      for (const c of BR_COLS_152) {
        const set = _brFilters152[c.key];
        if (set && set.size > 0 && !set.has(_brCellStr(d, c))) return false;
      }
      if (_brSmartQ152 && _brSmartFilter152 && !_matchesBRSmart(d, _brSmartQ152)) return false;
      return true;
    });

    const sp = BR_COLS_152.find(c => c.key === _brSort152.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_brSort152.key] || 0) - Number(b[_brSort152.key] || 0)) * _brSort152.dir;
      return String(a[_brSort152.key] ?? '').localeCompare(String(b[_brSort152.key] ?? ''), 'fr', { numeric: true }) * _brSort152.dir;
    });

    const calcRows = (_brSmartQ152 && !_brSmartFilter152) ? rows.filter(d => _matchesBRSmart(d, _brSmartQ152)) : rows;
    const totTTC = calcRows.reduce((s, d) => s + Number(d.total_ttc || 0), 0);
    const sumEl = document.getElementById('v152BrSummary');
    if (sumEl) sumEl.innerHTML = `BR affichés : <b>${calcRows.length} / ${(_brDocs || []).length}</b> &nbsp;|&nbsp; Total TTC : <b>${fmt(totTTC)} DA</b>`;

    tbody.innerHTML = rows.map(d => {
      const isSel = _brSelNum152 && String(d.num_br) === String(_brSelNum152);
      const isMatch = (_brSmartQ152 && !_brSmartFilter152) && _matchesBRSmart(d, _brSmartQ152);
      const trCls = [isSel ? 'v152-sel' : '', isMatch ? 'v152-match' : ''].filter(Boolean).join(' ');
      const safeNum = String(d.num_br || '').replace(/'/g, "\\'");
      const stUpper = String(d.statut_validation || 'EN ATTENTE').toUpperCase();
      const stCls = stUpper.includes('FEU VERT') || stUpper.includes('VALID') ? 'bdg-ok' : (stUpper.includes('REJET') ? 'bdg-err' : 'bdg-warn');

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v152-st${c.st}` : '';
        if (c.key === 'num_br') return `<td class="${stColCls}"><b>${d.num_br || ''}</b></td>`;
        if (c.key === 'total_ttc') return `<td class="num"><b>${fmt(d.total_ttc || 0)}</b></td>`;
        if (c.key === 'statut_validation') return `<td><span class="bdg ${stCls}">${stUpper}</span></td>`;
        return `<td>${d[c.key] || '-'}</td>`;
      }).join('');

      return `<tr data-br-num="${d.num_br}" class="${trCls}" style="cursor:pointer" onclick="v152LoadBR('${safeNum}')">
        ${cells}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v152LoadBR('${safeNum}')">Éditer</button>
          <button type="button" class="btn btn-danger btn-sm" title="Supprimer" onclick="v152DeleteBR('${safeNum}')">🗑</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 1}" class="ctr">Aucun Bon de Réception trouvé</td></tr>`;

    _updateBRPins();
  };

  const _origViewBR152 = window.viewBR;
  window.viewBR = async function(extra = null) {
    await _origViewBR152(extra);
    _brFilters152 = {};
    _brSmartQ152 = '';
    _brSelNum152 = '';

    const mv = document.getElementById('mainView');
    if (!mv) return;
    const oldBar = document.getElementById('v38BrFilterBar');
    if (oldBar) oldBar.style.display = 'none';
    const oldQ = document.getElementById('brQ');
    if (oldQ) oldQ.style.display = 'none';

    const tbl = mv.querySelector('table.dt');
    if (tbl) {
      tbl.dataset.v38Custom = '1';
      tbl.dataset.sortInit = '1';
      const head = tbl.querySelector('thead');
      if (head) head.id = 'v152BrHead';
      const wrap = tbl.parentElement;
      if (wrap && !document.getElementById('v152BrTblWrap')) {
        wrap.id = 'v152BrTblWrap';
        const topPin = document.createElement('div');
        topPin.id = 'v152BrPinTop';
        topPin.className = 'v152-pin top';
        const botPin = document.createElement('div');
        botPin.id = 'v152BrPinBot';
        botPin.className = 'v152-pin bot';
        wrap.parentNode.insertBefore(topPin, wrap);
        wrap.insertAdjacentElement('afterend', botPin);
        wrap.addEventListener('scroll', _updateBRPins, { passive: true });
      }

      const listCard = tbl.closest('.card');
      if (listCard && !document.getElementById('v152BRSmartBar')) {
        const sBar = document.createElement('div');
        sBar.id = 'v152BRSmartBar';
        sBar.className = 'v152-smart-bar';
        sBar.innerHTML = `
          <input type="text" id="v152BRQ" placeholder="Recherche intelligente BR..." oninput="_brSmartQ152=this.value;renderBRList()">
          <label class="v152-toggle"><input type="checkbox" ${_brSmartFilter152?'checked':''} onchange="_brSmartFilter152=this.checked;renderBRList()"><span>Filtrer (sinon surligner)</span></label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v152ToggleBRColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_brFilters152={};_brSmartQ152='';if(document.getElementById('v152BRQ'))document.getElementById('v152BRQ').value='';renderBRList()">Reset</button>
        `;
        const cPanel = document.createElement('div');
        cPanel.id = 'v152BRColPanel';
        cPanel.className = 'v152-col-panel';
        cPanel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:11.5px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm" onclick="v152ShowAllBRCols()">Tout afficher</button></div><div id="v152BRColChips" class="v152-col-chips"></div>`;
        const sumBar = document.createElement('div');
        sumBar.id = 'v152BrSummary';
        sumBar.style.cssText = 'font-size:11.5px;color:#1E293B;margin-bottom:6px;';
        const h3 = listCard.querySelector('h3');
        if (h3) {
          h3.insertAdjacentElement('afterend', sBar);
          sBar.insertAdjacentElement('afterend', cPanel);
          cPanel.insertAdjacentElement('afterend', sumBar);
        }
      }
    }

    window.addEventListener('scroll', _updateBRPins, { passive: true });
    window.renderBRList();
  };

  function _renderFVTable152() {
    const thead = document.getElementById('v152FvHead');
    const tbody = document.getElementById('v152FvBody');
    if (!thead || !tbody) return;

    const visCols = FV_COLS_152.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_fvFilters152[c.key] && _fvFilters152[c.key].size) ? _fvFilters152[c.key].size : 0;
        const arr = _fvSort152.key === c.key ? (_fvSort152.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v152-st${c.st}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
          <span class="v152-th-wrap">
            <span class="v152-th-sort" onclick="v152SortFV('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v152-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v152OpenColMenu('fv','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>N° BL / Facture</th>
      <th>TVA 19%</th>
      <th class="num">Total TTC (DA)</th>
      <th>Actions</th>
    </tr>`;

    let rows = (_fvList152 || []).filter(b => {
      for (const c of FV_COLS_152) {
        const set = _fvFilters152[c.key];
        if (set && set.size > 0 && !set.has(_fvCellStr(b, c))) return false;
      }
      if (_fvSmartQ152 && _fvSmartFilter152 && !_matchesFVSmart(b, _fvSmartQ152)) return false;
      return true;
    });

    const sp = FV_COLS_152.find(c => c.key === _fvSort152.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_fvSort152.key] || 0) - Number(b[_fvSort152.key] || 0)) * _fvSort152.dir;
      return String(a[_fvSort152.key] ?? '').localeCompare(String(b[_fvSort152.key] ?? ''), 'fr', { numeric: true }) * _fvSort152.dir;
    });

    const calcRows = (_fvSmartQ152 && !_fvSmartFilter152) ? rows.filter(b => _matchesFVSmart(b, _fvSmartQ152)) : rows;
    const totHT = calcRows.reduce((s, b) => s + Number(b.ht_val || 0), 0);
    const sumEl = document.getElementById('v152FvSummary');
    if (sumEl) sumEl.innerHTML = `BR affichés : <b>${calcRows.length} / ${(_fvList152 || []).length}</b> &nbsp;|&nbsp; Total HT : <b>${fmt(totHT)} DA</b>`;

    tbody.innerHTML = rows.map(b => {
      const isSel = _fvSelNum152 && String(b.num_br) === String(_fvSelNum152);
      const isMatch = (_fvSmartQ152 && !_fvSmartFilter152) && _matchesFVSmart(b, _fvSmartQ152);
      const trCls = [isSel ? 'v152-sel' : '', isMatch ? 'v152-match' : ''].filter(Boolean).join(' ');
      const safeNum = String(b.num_br || '').replace(/'/g, "\\'");
      const htVal = Number(b.ht_val || 0);
      const defTva = (String(b.mode_paiement || '').toUpperCase() === 'ESPÈCES') ? 'NON' : (b.tva_19 || 'OUI');
      const ttcPrev = defTva === 'OUI' ? htVal * 1.19 : htVal;
      const stUpper = String(b.statut_validation || 'EN ATTENTE').toUpperCase();
      const stCls = stUpper.includes('FEU VERT') || stUpper.includes('VALID') ? 'bdg-ok' : (stUpper.includes('REJET') ? 'bdg-err' : 'bdg-warn');

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v152-st${c.st}` : '';
        if (c.key === 'num_br') return `<td class="${stColCls}"><b>${b.num_br}</b></td>`;
        if (c.key === 'ht_val') return `<td class="num"><b>${fmt(htVal)}</b></td>`;
        if (c.key === 'statut_validation') return `<td><span class="bdg ${stCls}">${stUpper}</span></td>`;
        return `<td>${b[c.key] || '-'}</td>`;
      }).join('');

      return `<tr data-fv-num="${b.num_br}" class="${trCls}" style="cursor:pointer" onclick="v152SelectFVRow('${safeNum}')">
        ${cells}
        <td onclick="event.stopPropagation()"><input type="text" id="fv_bl_${b.num_br}" value="${b.num_bl || ''}" style="width:125px" placeholder="N° BL / Facture"></td>
        <td onclick="event.stopPropagation()">
          <select id="fv_tva_${b.num_br}" onchange="const ht=${htVal};const v=this.value==='OUI'?ht*1.19:ht;const el=document.getElementById('fv_ttc_${b.num_br}');if(el)el.textContent=fmt(v);">
            <option value="OUI" ${defTva==='OUI'?'selected':''}>OUI (19%)</option>
            <option value="NON" ${defTva==='NON'?'selected':''}>NON (0%)</option>
          </select>
        </td>
        <td class="num"><b id="fv_ttc_${b.num_br}" style="color:var(--emerald)">${fmt(ttcPrev)}</b></td>
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-success btn-sm" onclick="validerBR('${safeNum}','FEU VERT FINANCE')">Feu Vert</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="validerBR('${safeNum}','REJETÉ')">Rejeter</button>
          <button type="button" class="btn btn-gold btn-sm" onclick="printDoc('BR','${safeNum}')">A4</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 4}" class="ctr">Aucun Bon de Réception trouvé</td></tr>`;

    _updateFVPins();
  }

  window.viewFeuVert = async function() {
    const all = await api('/api/br');
    _fvList152 = (all || []).map(b => {
      const htVal = (b.lignes || []).reduce((s, l) => s + Number(l.quantite || 0) * Number(l.pu_ht || 0), 0) || Number(b.total_ttc || 0);
      return { ...b, ht_val: htVal };
    });
    _fvFilters152 = {};
    _fvSmartQ152 = '';
    _fvSelNum152 = '';

    const nbAtt = _fvList152.filter(x => x.statut_validation === 'EN ATTENTE').length;
    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Feu Vert Magasin → Comptabilité &amp; Finance (${nbAtt} en attente)</h1>
          <div class="sub">Validation du BL / Facture, activation TVA 19% et apposition légale du cachet Finance</div>
        </div>
      </div>

      <div class="card">
        <h3>Formulaire de Validation Rapide (BR Sélectionné)</h3>
        <div class="form-grid">
          <div><label>N° BR SÉLECTIONNÉ</label><input type="text" id="v152FvEditNum" readonly class="ro" placeholder="Cliquez sur une ligne..."></div>
          <div style="grid-column:span 2"><label>FOURNISSEUR &amp; MONTANT HT</label><input type="text" id="v152FvEditFourn" readonly class="ro"></div>
          <div><label>N° BL / FACTURE</label><input type="text" id="v152FvEditBL" placeholder="N° BL / Facture"></div>
          <div><label>TVA 19% (FINANCE)</label><select id="v152FvEditTVA"><option value="OUI">OUI (19%)</option><option value="NON">NON (0%)</option></select></div>
          <div style="display:flex;align-items:end;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-success btn-sm" onclick="v152ValidateSelectedFV('FEU VERT FINANCE')">Accorder Feu Vert</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="v152ValidateSelectedFV('REJETÉ')">Rejeter</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>Contrôle &amp; Validation des Bons de Réception (${_fvList152.length})</h3>
        <div class="v152-smart-bar">
          <input type="text" id="v152FVQ" placeholder="Recherche intelligente (N° BR, fournisseur, BL, statut)..." oninput="_fvSmartQ152=this.value;_renderFVTable152()">
          <label class="v152-toggle"><input type="checkbox" ${_fvSmartFilter152?'checked':''} onchange="_fvSmartFilter152=this.checked;_renderFVTable152()"><span>Filtrer (sinon surligner)</span></label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v152ToggleFVColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_fvFilters152={};_fvSmartQ152='';if(document.getElementById('v152FVQ'))document.getElementById('v152FVQ').value='';_renderFVTable152()">Reset</button>
        </div>
        <div id="v152FVColPanel" class="v152-col-panel">
          <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm" onclick="v152ShowAllFVCols()">Tout afficher</button></div>
          <div id="v152FVColChips" class="v152-col-chips"></div>
        </div>
        <div id="v152FvSummary" style="font-size:12px;color:#1E293B;margin-bottom:8px"></div>
        <div id="v152FvPinTop" class="v152-pin top"></div>
        <div class="tbl-wrap" id="v152FvTblWrap" style="max-height:430px">
          <table class="dt" data-v38-custom="1" data-sort-init="1">
            <thead id="v152FvHead"></thead>
            <tbody id="v152FvBody"></tbody>
          </table>
        </div>
        <div id="v152FvPinBot" class="v152-pin bot"></div>
      </div>
    `;

    const tw = document.getElementById('v152FvTblWrap');
    if (tw) tw.addEventListener('scroll', _updateFVPins, { passive: true });
    window.addEventListener('scroll', _updateFVPins, { passive: true });
    _renderFVTable152();
  };
})();




// === V153 ENGINE: ÉTAPE 3 — BONS DE SORTIE & RETOURS (BS / BR-RET) & ORDRES DE MISSION (OM) ===
(function() {
  const st153 = document.createElement('style');
  st153.id = 'v153-bs-om-css';
  st153.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v153-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 7px 9px; margin-bottom: 8px;
    }
    .v153-smart-bar input[type="text"] {
      flex: 1; min-width: 175px; padding: 5px 9px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 11.8px; background: #FFFFFF;
    }
    .v153-toggle {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.3px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v153-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v153-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 7px 9px; margin-bottom: 8px;
    }
    .v153-col-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .v153-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v153-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v153-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v153BsTblWrap th.v153-st1, #v153BsTblWrap td.v153-st1,
    #v153OmTblWrap th.v153-st1, #v153OmTblWrap td.v153-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 96px; background: #FFFFFF;
      box-shadow: 2px 0 5px -2px rgba(15,23,42,0.14);
    }
    #v153BsTblWrap thead th.v153-st1, #v153OmTblWrap thead th.v153-st1 {
      z-index: 8; background: #1B263B; color: #FFFFFF;
    }
    #v153BsTblWrap tbody tr.v153-match > td,
    #v153OmTblWrap tbody tr.v153-match > td { background: #EFF6FF !important; }
    #v153BsTblWrap tbody tr.v153-sel > td,
    #v153BsTblWrap tbody tr.v153-sel > td.v153-st1,
    #v153OmTblWrap tbody tr.v153-sel > td,
    #v153OmTblWrap tbody tr.v153-sel > td.v153-st1 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }
    .v153-pin {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 10px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.3px; font-weight: 700; color: #78350F;
    }
    .v153-pin.top { margin-bottom: 5px; }
    .v153-pin.bot { margin-top: 5px; }
    .v153-th-wrap { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .v153-th-sort { cursor: pointer; }
    .v153-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 4px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10px; cursor: pointer; line-height: 1.2;
    }
    .v153-th-flt:hover, .v153-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v153ColMenu {
      position: fixed; z-index: 12750; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v153-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v153-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v153-dd-item:hover { background: #EFF6FF; }
    .v153-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st153);

  function _norm153(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  let _menuCtx153 = null;

  // --- PART A: BONS DE SORTIE & BONS DE RETOURS (BS / BR-RET) ---
  let _bsFilters153 = {};
  let _bsSort153 = { key: 'num_bs', dir: -1 };
  let _bsSmartQ153 = '';
  let _bsSmartFilter153 = true;
  let _bsSelNum153 = '';

  const BS_COLS_153 = [
    { key: 'num_bs', label: 'N° BS', type: 'ref', st: 1, visible: true },
    { key: 'date_bs', label: 'Date', type: 'date', visible: true },
    { key: 'type_mvt', label: 'Type', type: 'status', visible: true },
    { key: 'beneficiaire', label: 'Bénéficiaire', type: 'cat', visible: true },
    { key: 'engins_str', label: 'Engin(s) / Dest.', type: 'cat', visible: true },
    { key: 'valeur_tot', label: 'Valeur (DA)', type: 'num', visible: true }
  ];

  function _enrichBSRow(d) {
    const lgs = Array.isArray(d.lignes) ? d.lignes : [];
    const engins = Array.from(new Set(lgs.map(l => String(l.immatriculation || l.site || '').trim()).filter(Boolean)));
    const val = lgs.reduce((s, l) => {
      const pu = Number(l.pu_da || (typeof getStockPU === 'function' ? getStockPU(l.designation) : 0) || 0);
      return s + Number(l.quantite || 0) * pu;
    }, 0) + Number(d.frais_mo || 0) + Number(d.frais_transport || 0) + Number(d.frais_autres || 0);
    return {
      ...d,
      type_mvt: d.type_mvt || (lgs[0] && lgs[0].type_mvt) || 'SORTIE',
      engins_str: engins.join(', ') || '-',
      valeur_tot: Number(val.toFixed(2))
    };
  }

  function _bsCellStr(d, col) {
    if (col.type === 'num') return fmt(Number(d[col.key] || 0));
    const s = String(d[col.key] ?? '').trim();
    return s || '-';
  }

  function _matchesBSSmart(d, qRaw) {
    const q = _norm153(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const lgsTxt = (d.lignes || []).map(l => `${l.designation} ${l.immatriculation} ${l.site} ${l.remarque}`).join(' ');
    const hay = _norm153([d.num_bs, d.date_bs, d.type_mvt, d.beneficiaire, d.num_om, d.engins_str, lgsTxt].join(' '));
    return toks.every(t => hay.includes(t));
  }

  window.v153SortBS = function(key) {
    if (_bsSort153.key === key) _bsSort153.dir *= -1;
    else { _bsSort153.key = key; _bsSort153.dir = 1; }
    window.renderBSList();
  };

  window.v153ToggleBSColPanel = function() {
    const p = document.getElementById('v153BSColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderBSColChips();
  };

  window.v153ToggleBSColVis = function(idx, checked) {
    if (BS_COLS_153[idx]) BS_COLS_153[idx].visible = !!checked;
    _renderBSColChips();
    window.renderBSList();
  };

  window.v153ShowAllBSCols = function() {
    BS_COLS_153.forEach(c => { c.visible = true; });
    _renderBSColChips();
    window.renderBSList();
  };

  function _renderBSColChips() {
    const box = document.getElementById('v153BSColChips');
    if (!box) return;
    box.innerHTML = BS_COLS_153.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v153-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v153ToggleBSColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  function _updateBSPins() {
    const topPin = document.getElementById('v153BsPinTop');
    const botPin = document.getElementById('v153BsPinBot');
    const wrap = document.getElementById('v153BsTblWrap');
    if (!topPin || !botPin || !wrap) return;
    if (!_bsSelNum153) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const doc = (_bsDocs || []).map(_enrichBSRow).find(d => String(d.num_bs) === String(_bsSelNum153));
    const tr = document.querySelector(`#bsListBody tr[data-bs-num="${CSS.escape(String(_bsSelNum153))}"]`);
    if (!doc || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${doc.num_bs} (${doc.type_mvt}) — ${doc.beneficiaire || ''} | ${doc.engins_str} | ${fmt(doc.valeur_tot)} DA`;
    if (rRect.bottom < wRect.top + 24) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>BS sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v153ScrollToBS()">Revenir</button>`;
    } else topPin.style.display = 'none';

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>BS sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v153ScrollToBS()">Revenir</button>`;
    } else botPin.style.display = 'none';
  }

  window.v153ScrollToBS = function() {
    if (!_bsSelNum153) return;
    const tr = document.querySelector(`#bsListBody tr[data-bs-num="${CSS.escape(String(_bsSelNum153))}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateBSPins, 120);
    }
  };

  window.v153LoadBS = function(num) {
    const d = (_bsDocs || []).find(x => String(x.num_bs) === String(num));
    if (!d) return;
    _bsSelNum153 = d.num_bs;
    _bsCur = d.num_bs;
    _bsCart = (d.lignes || []).map(l => ({
      designation: l.designation || '',
      quantite: Number(l.quantite || 0),
      pu_da: Number(l.pu_da || 0),
      immatriculation: l.immatriculation || '',
      site: l.site || '',
      remarque: l.remarque || ''
    }));
    const tEl = document.getElementById('bsTitle');
    if (tEl && tEl.firstChild) tEl.firstChild.textContent = `Modifier BS : ${d.num_bs} `;
    if (document.getElementById('bsType')) document.getElementById('bsType').value = d.type_mvt || (d.lignes?.[0]?.type_mvt) || 'SORTIE';
    if (document.getElementById('bsBen')) document.getElementById('bsBen').value = d.beneficiaire || '';
    if (document.getElementById('bsOM')) document.getElementById('bsOM').value = d.num_om || '-';
    if (document.getElementById('bsFraisMO')) document.getElementById('bsFraisMO').value = d.frais_mo || 0;
    if (document.getElementById('bsFraisTransp')) document.getElementById('bsFraisTransp').value = d.frais_transport || 0;
    if (document.getElementById('bsFraisAutres')) document.getElementById('bsFraisAutres').value = d.frais_autres || 0;

    // Also sync V148 cost calculator fields if present
    const pcsVal = _bsCart.reduce((s, l) => s + Number(l.quantite || 0) * Number(l.pu_da || (typeof getStockPU === 'function' ? getStockPU(l.designation) : 0) || 0), 0);
    if ((d.type_mvt || '') === 'RETOUR') {
      if (document.getElementById('v148CostRetours')) document.getElementById('v148CostRetours').value = pcsVal.toFixed(2);
    } else {
      if (document.getElementById('v148CostPieces')) document.getElementById('v148CostPieces').value = pcsVal.toFixed(2);
    }
    if (document.getElementById('v148CostMaint')) document.getElementById('v148CostMaint').value = Number(d.frais_mo || 0);
    if (document.getElementById('v148CostSup')) document.getElementById('v148CostSup').value = Number(d.frais_transport || 0) + Number(d.frais_autres || 0);
    if (typeof v148ComputeEnginCostSummary === 'function') v148ComputeEnginCostSummary();

    window.renderBSList();
    if (typeof renderBSCart === 'function') renderBSCart();
    _updateBSPins();
  };

  window.v153DeleteBS = async function(numBs) {
    if (!numBs) return;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer ce Bon de Sortie / Retour ?', `Confirmer la suppression de « ${numBs} » ? (Les déductions sous-traitant liées seront ajustées et l'action reste annulable via Undo)`, 'danger')
      : confirm(`Supprimer ${numBs} ?`);
    if (!ok) return;
    try {
      await api('/api/bs/delete', 'POST', { num_bs: numBs });
      toast(`Supprimé : ${numBs}`);
      if (String(_bsSelNum153) === String(numBs)) { _bsSelNum153 = ''; _bsCur = ''; _bsCart = []; }
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewBS();
    } catch (e) {
      toast(e.message || 'Erreur lors de la suppression', true);
    }
  };

  // --- PART B: ORDRES DE MISSION (OM) ---
  let _omFilters153 = {};
  let _omSort153 = { key: 'num_om', dir: -1 };
  let _omSmartQ153 = '';
  let _omSmartFilter153 = true;
  let _omSelId153 = null;

  const OM_COLS_153 = [
    { key: 'num_om', label: 'N° OM', type: 'ref', st: 1, visible: true },
    { key: 'date_le', label: 'Date', type: 'date', visible: true },
    { key: 'nom_prenom', label: 'Agent / Chauffeur', type: 'cat', visible: true },
    { key: 'destination', label: 'Destination / Site', type: 'cat', visible: true },
    { key: 'matricule', label: 'Véhicule / Engin', type: 'ref', visible: true },
    { key: 'num_bs_lie', label: 'BS Lié', type: 'ref', visible: true }
  ];

  function _omCellStr(o, col) {
    const s = String(o[col.key] ?? '').trim();
    return s || '-';
  }

  function _matchesOMSmart(o, qRaw) {
    const q = _norm153(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _norm153([o.num_om, o.date_le, o.nom_prenom, o.profession, o.destination, o.matricule, o.objet, o.num_bs_lie, o.accompagne].join(' '));
    return toks.every(t => hay.includes(t));
  }

  window.v153SortOM = function(key) {
    if (_omSort153.key === key) _omSort153.dir *= -1;
    else { _omSort153.key = key; _omSort153.dir = 1; }
    window.renderOMList();
  };

  window.v153ToggleOMColPanel = function() {
    const p = document.getElementById('v153OMColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderOMColChips();
  };

  window.v153ToggleOMColVis = function(idx, checked) {
    if (OM_COLS_153[idx]) OM_COLS_153[idx].visible = !!checked;
    _renderOMColChips();
    window.renderOMList();
  };

  window.v153ShowAllOMCols = function() {
    OM_COLS_153.forEach(c => { c.visible = true; });
    _renderOMColChips();
    window.renderOMList();
  };

  function _renderOMColChips() {
    const box = document.getElementById('v153OMColChips');
    if (!box) return;
    box.innerHTML = OM_COLS_153.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v153-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v153ToggleOMColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  function _updateOMPins() {
    const topPin = document.getElementById('v153OmPinTop');
    const botPin = document.getElementById('v153OmPinBot');
    const wrap = document.getElementById('v153OmTblWrap');
    if (!topPin || !botPin || !wrap) return;
    if (!_omSelId153) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const om = (_omList || []).find(x => Number(x.id) === Number(_omSelId153));
    const tr = document.querySelector(`#omListBody tr[data-om-id="${_omSelId153}"]`);
    if (!om || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${om.num_om} — ${om.nom_prenom || ''} → ${om.destination || ''} (${om.matricule || '-'})`;
    if (rRect.bottom < wRect.top + 24) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>OM sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v153ScrollToOM()">Revenir</button>`;
    } else topPin.style.display = 'none';

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>OM sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v153ScrollToOM()">Revenir</button>`;
    } else botPin.style.display = 'none';
  }

  window.v153ScrollToOM = function() {
    if (!_omSelId153) return;
    const tr = document.querySelector(`#omListBody tr[data-om-id="${_omSelId153}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateOMPins, 120);
    }
  };

  window.v153DeleteOM = async function(id, numOm) {
    if (!id) return;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Supprimer cet Ordre de Mission ?', `Confirmer la suppression de l'OM « ${numOm || id} » ?`, 'danger')
      : confirm(`Supprimer l'OM ${numOm || id} ?`);
    if (!ok) return;
    try {
      await api('/api/om/delete', 'POST', { id, num_om: numOm });
      toast(`OM supprimé : ${numOm || id}`);
      if (Number(_omSelId153) === Number(id)) _omSelId153 = null;
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      await window.viewOM();
    } catch (e) {
      toast(e.message || 'Erreur lors de la suppression de l\'OM', true);
    }
  };

  // Shared multi-choice column menu for BS & OM
  window.v153OpenColMenu = function(scope, colKey, btnEl) {
    let menu = document.getElementById('v153ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v153ColMenu';
      document.body.appendChild(menu);
    }
    if (_menuCtx153 && _menuCtx153.scope === scope && _menuCtx153.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _menuCtx153 = null;
      return;
    }
    const cols = scope === 'bs' ? BS_COLS_153 : OM_COLS_153;
    const src = scope === 'bs' ? (_bsDocs || []).map(_enrichBSRow) : (_omList || []);
    const col = cols.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set(src.map(r => scope === 'bs' ? _bsCellStr(r, col) : _omCellStr(r, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const fMap = scope === 'bs' ? _bsFilters153 : _omFilters153;
    const curSet = fMap[colKey] || new Set();
    _menuCtx153 = { scope, colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v153ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v153MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v153-dd-list" id="v153MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v153-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v153ClearCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v153ApplyCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 300, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v153MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v153-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v153ApplyCol = function() {
    const menu = document.getElementById('v153ColMenu');
    if (!menu || !_menuCtx153) return;
    const { scope, colKey, values } = _menuCtx153;
    const chosen = new Set();
    menu.querySelectorAll('#v153MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    const fMap = scope === 'bs' ? _bsFilters153 : _omFilters153;
    if (chosen.size > 0) fMap[colKey] = chosen;
    else delete fMap[colKey];
    menu.style.display = 'none';
    _menuCtx153 = null;
    if (scope === 'bs') window.renderBSList();
    else window.renderOMList();
  };

  window.v153ClearCol = function() {
    const menu = document.getElementById('v153ColMenu');
    if (_menuCtx153) {
      const fMap = _menuCtx153.scope === 'bs' ? _bsFilters153 : _omFilters153;
      delete fMap[_menuCtx153.colKey];
      if (_menuCtx153.scope === 'bs') window.renderBSList();
      else window.renderOMList();
    }
    if (menu) menu.style.display = 'none';
    _menuCtx153 = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v153ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v153ColMenu') || e.target.closest('.v153-th-flt')) return;
    menu.style.display = 'none';
    _menuCtx153 = null;
  }, true);

  window.renderBSList = function() {
    const thead = document.getElementById('v153BsHead');
    const tbody = document.getElementById('bsListBody');
    if (!thead || !tbody) return;

    const visCols = BS_COLS_153.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_bsFilters153[c.key] && _bsFilters153[c.key].size) ? _bsFilters153[c.key].size : 0;
        const arr = _bsSort153.key === c.key ? (_bsSort153.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v153-st${c.st}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stCls}">
          <span class="v153-th-wrap">
            <span class="v153-th-sort" onclick="v153SortBS('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v153-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v153OpenColMenu('bs','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    const allEnriched = (_bsDocs || []).map(_enrichBSRow);
    let rows = allEnriched.filter(d => {
      for (const c of BS_COLS_153) {
        const set = _bsFilters153[c.key];
        if (set && set.size > 0 && !set.has(_bsCellStr(d, c))) return false;
      }
      if (_bsSmartQ153 && _bsSmartFilter153 && !_matchesBSSmart(d, _bsSmartQ153)) return false;
      return true;
    });

    const sp = BS_COLS_153.find(c => c.key === _bsSort153.key);
    rows.sort((a, b) => {
      if (sp && sp.type === 'num') return (Number(a[_bsSort153.key] || 0) - Number(b[_bsSort153.key] || 0)) * _bsSort153.dir;
      return String(a[_bsSort153.key] ?? '').localeCompare(String(b[_bsSort153.key] ?? ''), 'fr', { numeric: true }) * _bsSort153.dir;
    });

    const calcRows = (_bsSmartQ153 && !_bsSmartFilter153) ? rows.filter(d => _matchesBSSmart(d, _bsSmartQ153)) : rows;
    const totSorties = calcRows.filter(x => x.type_mvt !== 'RETOUR').reduce((s, d) => s + Number(d.valeur_tot || 0), 0);
    const totRetours = calcRows.filter(x => x.type_mvt === 'RETOUR').reduce((s, d) => s + Number(d.valeur_tot || 0), 0);
    const sumEl = document.getElementById('v153BsSummary');
    if (sumEl) {
      sumEl.innerHTML = `BS affichés : <b>${calcRows.length} / ${allEnriched.length}</b> &nbsp;|&nbsp; Sorties : <b>${fmt(totSorties)} DA</b> &nbsp;|&nbsp; Retours : <b>-${fmt(totRetours)} DA</b>`;
    }

    tbody.innerHTML = rows.map(d => {
      const isSel = _bsSelNum153 && String(d.num_bs) === String(_bsSelNum153);
      const isMatch = (_bsSmartQ153 && !_bsSmartFilter153) && _matchesBSSmart(d, _bsSmartQ153);
      const trCls = [isSel ? 'v153-sel' : '', isMatch ? 'v153-match' : ''].filter(Boolean).join(' ');
      const safeNum = String(d.num_bs || '').replace(/'/g, "\\'");
      const tCls = d.type_mvt === 'RETOUR' ? 'bdg-info' : 'bdg-warn';

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v153-st${c.st}` : '';
        if (c.key === 'num_bs') return `<td class="${stColCls}"><b>${d.num_bs || ''}</b></td>`;
        if (c.key === 'type_mvt') return `<td><span class="bdg ${tCls}">${d.type_mvt}</span></td>`;
        if (c.key === 'valeur_tot') return `<td class="num"><b>${fmt(d.valeur_tot || 0)}</b></td>`;
        return `<td>${d[c.key] || '-'}</td>`;
      }).join('');

      return `<tr data-bs-num="${d.num_bs}" class="${trCls}" style="cursor:pointer" onclick="v153LoadBS('${safeNum}')">
        ${cells}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v153LoadBS('${safeNum}')">Éditer</button>
          <button type="button" class="btn btn-danger btn-sm" title="Supprimer" onclick="v153DeleteBS('${safeNum}')">🗑</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 1}" class="ctr">Aucun Bon de Sortie / Retour trouvé</td></tr>`;

    _updateBSPins();
  };

  window.renderOMList = function() {
    const thead = document.getElementById('v153OmHead');
    const tbody = document.getElementById('omListBody');
    if (!thead || !tbody) return;

    const visCols = OM_COLS_153.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_omFilters153[c.key] && _omFilters153[c.key].size) ? _omFilters153[c.key].size : 0;
        const arr = _omSort153.key === c.key ? (_omSort153.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v153-st${c.st}` : '';
        return `<th class="${stCls}">
          <span class="v153-th-wrap">
            <span class="v153-th-sort" onclick="v153SortOM('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v153-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v153OpenColMenu('om','${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    let rows = (_omList || []).filter(o => {
      for (const c of OM_COLS_153) {
        const set = _omFilters153[c.key];
        if (set && set.size > 0 && !set.has(_omCellStr(o, c))) return false;
      }
      if (_omSmartQ153 && _omSmartFilter153 && !_matchesOMSmart(o, _omSmartQ153)) return false;
      return true;
    });

    rows.sort((a, b) => String(a[_omSort153.key] ?? '').localeCompare(String(b[_omSort153.key] ?? ''), 'fr', { numeric: true }) * _omSort153.dir);

    const calcRows = (_omSmartQ153 && !_omSmartFilter153) ? rows.filter(o => _matchesOMSmart(o, _omSmartQ153)) : rows;
    const sumEl = document.getElementById('v153OmSummary');
    if (sumEl) sumEl.innerHTML = `Ordres de Mission affichés : <b>${calcRows.length} / ${(_omList || []).length}</b>`;

    tbody.innerHTML = rows.map(o => {
      const isSel = _omSelId153 && Number(o.id) === Number(_omSelId153);
      const isMatch = (_omSmartQ153 && !_omSmartFilter153) && _matchesOMSmart(o, _omSmartQ153);
      const trCls = [isSel ? 'v153-sel' : '', isMatch ? 'v153-match' : ''].filter(Boolean).join(' ');
      const safeNum = String(o.num_om || '').replace(/'/g, "\\'");

      const cells = visCols.map(c => {
        const stColCls = c.st ? `v153-st${c.st}` : '';
        if (c.key === 'num_om') return `<td class="${stColCls}"><b>${o.num_om || ''}</b></td>`;
        return `<td>${o[c.key] || '-'}</td>`;
      }).join('');

      return `<tr data-om-id="${o.id}" class="${trCls}" style="cursor:pointer" onclick="_omSelId153=${o.id};if(typeof loadOM==='function')loadOM(${o.id});_updateOMPins()">
        ${cells}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="_omSelId153=${o.id};if(typeof loadOM==='function')loadOM(${o.id})">Éditer</button>
          <button type="button" class="btn btn-danger btn-sm" title="Supprimer" onclick="v153DeleteOM(${o.id}, '${safeNum}')">🗑</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="${visCols.length + 1}" class="ctr">Aucun Ordre de Mission trouvé</td></tr>`;

    _updateOMPins();
  };

  const _origViewBS153 = window.viewBS;
  window.viewBS = async function() {
    await _origViewBS153();
    _bsFilters153 = {};
    _bsSmartQ153 = '';
    _bsSelNum153 = '';

    const mv = document.getElementById('mainView');
    if (!mv) return;
    const oldQ = document.getElementById('bsQ');
    if (oldQ) oldQ.style.display = 'none';

    const tbl = mv.querySelector('table.dt');
    if (tbl) {
      tbl.dataset.v38Custom = '1';
      tbl.dataset.sortInit = '1';
      const head = tbl.querySelector('thead');
      if (head) head.id = 'v153BsHead';
      const wrap = tbl.parentElement;
      if (wrap && !document.getElementById('v153BsTblWrap')) {
        wrap.id = 'v153BsTblWrap';
        const topPin = document.createElement('div');
        topPin.id = 'v153BsPinTop';
        topPin.className = 'v153-pin top';
        const botPin = document.createElement('div');
        botPin.id = 'v153BsPinBot';
        botPin.className = 'v153-pin bot';
        wrap.parentNode.insertBefore(topPin, wrap);
        wrap.insertAdjacentElement('afterend', botPin);
        wrap.addEventListener('scroll', _updateBSPins, { passive: true });
      }

      const listCard = tbl.closest('.card');
      if (listCard && !document.getElementById('v153BSSmartBar')) {
        const sBar = document.createElement('div');
        sBar.id = 'v153BSSmartBar';
        sBar.className = 'v153-smart-bar';
        sBar.innerHTML = `
          <input type="text" id="v153BSQ" placeholder="Recherche intelligente BS / Retours..." oninput="_bsSmartQ153=this.value;renderBSList()">
          <label class="v153-toggle"><input type="checkbox" ${_bsSmartFilter153?'checked':''} onchange="_bsSmartFilter153=this.checked;renderBSList()"><span>Filtrer (sinon surligner)</span></label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v153ToggleBSColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_bsFilters153={};_bsSmartQ153='';if(document.getElementById('v153BSQ'))document.getElementById('v153BSQ').value='';renderBSList()">Reset</button>
        `;
        const cPanel = document.createElement('div');
        cPanel.id = 'v153BSColPanel';
        cPanel.className = 'v153-col-panel';
        cPanel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:11.5px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm" onclick="v153ShowAllBSCols()">Tout afficher</button></div><div id="v153BSColChips" class="v153-col-chips"></div>`;
        const sumBar = document.createElement('div');
        sumBar.id = 'v153BsSummary';
        sumBar.style.cssText = 'font-size:11.5px;color:#1E293B;margin-bottom:6px;';
        const h3 = listCard.querySelector('h3');
        if (h3) {
          h3.insertAdjacentElement('afterend', sBar);
          sBar.insertAdjacentElement('afterend', cPanel);
          cPanel.insertAdjacentElement('afterend', sumBar);
        }
      }
    }

    window.addEventListener('scroll', _updateBSPins, { passive: true });
    window.renderBSList();
  };

  const _origViewOM153 = window.viewOM;
  window.viewOM = async function(prefill = null) {
    await _origViewOM153(prefill);
    _omFilters153 = {};
    _omSmartQ153 = '';
    _omSelId153 = null;

    const mv = document.getElementById('mainView');
    if (!mv) return;
    const oldQ = document.getElementById('omQ');
    if (oldQ) oldQ.style.display = 'none';

    const tbl = mv.querySelector('table.dt');
    if (tbl) {
      tbl.dataset.v38Custom = '1';
      tbl.dataset.sortInit = '1';
      const head = tbl.querySelector('thead');
      if (head) head.id = 'v153OmHead';
      const wrap = tbl.parentElement;
      if (wrap && !document.getElementById('v153OmTblWrap')) {
        wrap.id = 'v153OmTblWrap';
        const topPin = document.createElement('div');
        topPin.id = 'v153OmPinTop';
        topPin.className = 'v153-pin top';
        const botPin = document.createElement('div');
        botPin.id = 'v153OmPinBot';
        botPin.className = 'v153-pin bot';
        wrap.parentNode.insertBefore(topPin, wrap);
        wrap.insertAdjacentElement('afterend', botPin);
        wrap.addEventListener('scroll', _updateOMPins, { passive: true });
      }

      const listCard = tbl.closest('.card');
      if (listCard && !document.getElementById('v153OMSmartBar')) {
        const sBar = document.createElement('div');
        sBar.id = 'v153OMSmartBar';
        sBar.className = 'v153-smart-bar';
        sBar.innerHTML = `
          <input type="text" id="v153OMQ" placeholder="Recherche intelligente OM..." oninput="_omSmartQ153=this.value;renderOMList()">
          <label class="v153-toggle"><input type="checkbox" ${_omSmartFilter153?'checked':''} onchange="_omSmartFilter153=this.checked;renderOMList()"><span>Filtrer (sinon surligner)</span></label>
          <button type="button" class="btn btn-primary btn-sm" onclick="v153ToggleOMColPanel()">Colonnes</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_omFilters153={};_omSmartQ153='';if(document.getElementById('v153OMQ'))document.getElementById('v153OMQ').value='';renderOMList()">Reset</button>
        `;
        const cPanel = document.createElement('div');
        cPanel.id = 'v153OMColPanel';
        cPanel.className = 'v153-col-panel';
        cPanel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:11.5px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm" onclick="v153ShowAllOMCols()">Tout afficher</button></div><div id="v153OMColChips" class="v153-col-chips"></div>`;
        const sumBar = document.createElement('div');
        sumBar.id = 'v153OmSummary';
        sumBar.style.cssText = 'font-size:11.5px;color:#1E293B;margin-bottom:6px;';
        const h3 = listCard.querySelector('h3');
        if (h3) {
          h3.insertAdjacentElement('afterend', sBar);
          sBar.insertAdjacentElement('afterend', cPanel);
          cPanel.insertAdjacentElement('afterend', sumBar);
        }
      }
    }

    window.addEventListener('scroll', _updateOMPins, { passive: true });
    window.renderOMList();
  };
})();




// === V154 ENGINE: CONTRÔLE STOCK DISPONIBLE SUR BS + 3 TYPES DE RETOURS + ÉTAPE 4 (SOUS-TRAITANTS & FOURNISSEURS) ===
(function() {
  const st154 = document.createElement('style');
  st154.id = 'v154-css';
  st154.textContent = `
    .v154-retour-box {
      display: none;
      background: #EFF6FF;
      border: 1.5px solid #2563EB;
      border-radius: 8px;
      padding: 9px 11px;
      margin: 8px 0;
    }
    .v154-stk-badge {
      display: inline-block;
      margin-top: 4px;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 5px;
    }
    .v154-stk-ok { background: #DCFCE7; color: #166534; }
    .v154-stk-low { background: #FEE2E2; color: #991B1B; }
  `;
  document.head.appendChild(st154);

  function _getLiveStockAvail(pieceName) {
    const key = String(pieceName || '').trim().toUpperCase();
    if (!key) return null;
    const stkList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.stock)) ? CACHE.stock : [];
    const found = stkList.find(s => String(s.designation || '').trim().toUpperCase() === key);
    if (!found) return 0;
    let avail = Number(found.stock_final ?? found.quantite ?? 0);
    // If editing an existing BS, add back its previous sortie quantity for this piece
    if (typeof _bsCur !== 'undefined' && _bsCur && Array.isArray(_bsDocs)) {
      const origDoc = _bsDocs.find(d => String(d.num_bs) === String(_bsCur));
      if (origDoc && Array.isArray(origDoc.lignes) && (origDoc.type_mvt || 'SORTIE') !== 'RETOUR') {
        const prevQ = origDoc.lignes
          .filter(l => String(l.designation || '').trim().toUpperCase() === key)
          .reduce((s, l) => s + Number(l.quantite || 0), 0);
        avail += prevQ;
      }
    }
    // Subtract quantity already in current _bsCart
    const inCart = (_bsCart || [])
      .filter(l => String(l.designation || '').trim().toUpperCase() === key)
      .reduce((s, l) => s + Number(l.quantite || 0), 0);
    return Math.max(0, avail - inCart);
  }

  window.v154UpdatePieceStockHint = function() {
    const pInp = document.getElementById('bsPiece');
    const hint = document.getElementById('v154BsPieceStockHint');
    if (!pInp || !hint) return;
    const val = pInp.value.trim();
    if (!val) { hint.innerHTML = ''; return; }
    const isRet = (document.getElementById('bsType')?.value || 'SORTIE') === 'RETOUR';
    const avail = _getLiveStockAvail(val);
    if (isRet) {
      hint.innerHTML = `<span class="v154-stk-badge v154-stk-ok">Mode RETOUR : réintégration magasin (Stock actuel : ${avail})</span>`;
    } else if (avail <= 0) {
      hint.innerHTML = `<span class="v154-stk-badge v154-stk-low">⚠️ Rupture magasin : 0 disponible — sortie bloquée</span>`;
    } else {
      hint.innerHTML = `<span class="v154-stk-badge v154-stk-ok">Stock disponible en magasin : ${avail}</span>`;
    }
  };

  window.v154OnBsTypeOrRetourChange = function() {
    const bType = document.getElementById('bsType')?.value || 'SORTIE';
    const box = document.getElementById('v154RetourPanel');
    const rType = document.getElementById('v154RetourType')?.value || 'RETOUR_NEUF_BS';
    const refLbl = document.getElementById('v154RetourRefLbl');
    const infoEl = document.getElementById('v154RetourInfo');
    if (box) box.style.display = (bType === 'RETOUR') ? 'block' : 'none';
    if (refLbl && infoEl) {
      if (rType === 'RETOUR_NEUF_BS') {
        refLbl.textContent = 'N° BS D\'ORIGINE (SORTIE INITIALE) *';
        infoEl.textContent = 'Pièce neuve non montée à l\'atelier : réintégrée au stock avec sa valeur d\'origine et déduite du coût engin / loueur.';
      } else if (rType === 'RETOUR_OCCASION_OM') {
        refLbl.textContent = 'N° ORDRE DE MISSION (OM) D\'INTERVENTION *';
        infoEl.textContent = 'Pièce déposée et reconditionnée : conservée en stock avec historique (Occasion/Service), valeur comptable 0,00 DA (ne gonfle pas la valeur stock ni la déduction pièce neuve).';
      } else {
        refLbl.textContent = 'N° BS OU OM ANNULÉ *';
        infoEl.textContent = 'Annulation de mission ou de quantité : ajuste les quantités et annule l\'imputation correspondante sans doublon.';
      }
    }
    window.v154UpdatePieceStockHint();
  };

  // Guard addBSLine so a SORTIE cannot exceed available stock
  const _origAddBSLine154 = window.addBSLine;
  window.addBSLine = function() {
    const bType = document.getElementById('bsType')?.value || 'SORTIE';
    const p = (document.getElementById('bsPiece')?.value || '').trim();
    const q = Number(document.getElementById('bsQte')?.value || 0);
    if (bType !== 'RETOUR' && p && q > 0) {
      const avail = _getLiveStockAvail(p);
      if (avail !== null && q > avail + 1e-6) {
        return toast(`Quantité refusée : '${p}' dispose uniquement de ${avail} unité(s) en magasin.`, true);
      }
    }
    if (bType === 'RETOUR') {
      const rType = document.getElementById('v154RetourType')?.value || 'RETOUR_NEUF_BS';
      const refDoc = (document.getElementById('v154RetourRef')?.value || '').trim();
      if (!refDoc) {
        return toast('Veuillez saisir la référence liée au retour (N° BS ou N° OM)', true);
      }
    }
    const prevLen = (_bsCart || []).length;
    _origAddBSLine154();
    if ((_bsCart || []).length > prevLen && bType === 'RETOUR') {
      const rType = document.getElementById('v154RetourType')?.value || 'RETOUR_NEUF_BS';
      if (rType === 'RETOUR_OCCASION_OM') {
        _bsCart[_bsCart.length - 1].pu_da = 0;
        if (typeof renderBSCart === 'function') renderBSCart();
      }
    }
    window.v154UpdatePieceStockHint();
  };

  // Override saveBS to pass retour_type & ref_doc_lie and enforce stock guard before POST
  const _origSaveBS154 = window.saveBS;
  window.saveBS = async function() {
    const bType = document.getElementById('bsType')?.value || 'SORTIE';
    const rType = document.getElementById('v154RetourType')?.value || '';
    const refDoc = (document.getElementById('v154RetourRef')?.value || '').trim();
    if (bType === 'RETOUR' && !refDoc) {
      return toast('Référence obligatoire pour le Bon de Retour (N° BS d\'origine ou N° OM)', true);
    }
    if (bType !== 'RETOUR') {
      // Check total per designation in cart against stock
      const stkList = (typeof CACHE !== 'undefined' && Array.isArray(CACHE.stock)) ? CACHE.stock : [];
      const totals = {};
      (_bsCart || []).forEach(l => {
        const k = String(l.designation || '').trim().toUpperCase();
        totals[k] = (totals[k] || 0) + Number(l.quantite || 0);
      });
      for (const [k, qTot] of Object.entries(totals)) {
        const found = stkList.find(s => String(s.designation || '').trim().toUpperCase() === k);
        let avail = found ? Number(found.stock_final ?? found.quantite ?? 0) : 0;
        if (_bsCur && Array.isArray(_bsDocs)) {
          const origDoc = _bsDocs.find(d => String(d.num_bs) === String(_bsCur));
          if (origDoc && Array.isArray(origDoc.lignes) && (origDoc.type_mvt || 'SORTIE') !== 'RETOUR') {
            avail += origDoc.lignes.filter(l => String(l.designation || '').trim().toUpperCase() === k).reduce((s, l) => s + Number(l.quantite || 0), 0);
          }
        }
        if (qTot > avail + 1e-6) {
          return toast(`Enregistrement bloqué : '${k}' dépasse le stock disponible (${avail}).`, true);
        }
      }
    }

    try {
      const res = await api('/api/bs', 'POST', {
        num_bs: _bsCur,
        type_mvt: bType,
        retour_type: bType === 'RETOUR' ? rType : '',
        ref_doc_lie: bType === 'RETOUR' ? refDoc : '',
        beneficiaire: document.getElementById('bsBen')?.value || '',
        num_om: document.getElementById('bsOM')?.value || '-',
        frais_mo: Number(document.getElementById('bsFraisMO')?.value || 0),
        frais_transport: Number(document.getElementById('bsFraisTransp')?.value || 0),
        frais_autres: Number(document.getElementById('bsFraisAutres')?.value || 0),
        lignes: (_bsCart || []).map(l => ({
          ...l,
          pu_da: (bType === 'RETOUR' && rType === 'RETOUR_OCCASION_OM') ? 0 : (l.pu_da || 0)
        }))
      });
      toast(`Enregistré : ${res.num_bs}`);
      _bsCur = res.num_bs;
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      _bsDocs = await api('/api/bs');
      if (typeof renderBSList === 'function') renderBSList();
    } catch (e) {
      toast(e.message || 'Erreur lors de l\'enregistrement', true);
    }
  };

  // Inject structured 3-type Retour UI & live stock hint when viewBS loads
  const _origViewBS154 = window.viewBS;
  window.viewBS = async function() {
    await _origViewBS154();
    const bsTypeSel = document.getElementById('bsType');
    if (bsTypeSel && !document.getElementById('v154RetourPanel')) {
      bsTypeSel.addEventListener('change', window.v154OnBsTypeOrRetourChange);
      const grid = bsTypeSel.closest('.form-grid');
      if (grid) {
        const panel = document.createElement('div');
        panel.id = 'v154RetourPanel';
        panel.className = 'v154-retour-box';
        panel.innerHTML = `
          <div style="font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:6px">Qualification du Bon de Retour (3 types normalisés) :</div>
          <div class="form-grid" style="margin-bottom:4px">
            <div>
              <label>TYPE DE RETOUR *</label>
              <select id="v154RetourType" onchange="v154OnBsTypeOrRetourChange()">
                <option value="RETOUR_NEUF_BS">1. Pièce neuve non montée (Liée au BS de sortie)</option>
                <option value="RETOUR_OCCASION_OM">2. Pièce déposée &amp; reconditionnée (Liée à l'OM — Valeur 0 DA / Service)</option>
                <option value="RETOUR_ANNULATION">3. Annulation de mission (OM) ou de quantité BS</option>
              </select>
            </div>
            <div>
              <label id="v154RetourRefLbl">N° BS D'ORIGINE (SORTIE INITIALE) *</label>
              <input type="text" id="v154RetourRef" placeholder="Ex: BS-558 ou OM-120">
            </div>
          </div>
          <div id="v154RetourInfo" style="font-size:11px;color:#1E40AF"></div>
        `;
        grid.insertAdjacentElement('afterend', panel);
      }
    }
    const pInp = document.getElementById('bsPiece');
    if (pInp && !document.getElementById('v154BsPieceStockHint')) {
      const hint = document.createElement('div');
      hint.id = 'v154BsPieceStockHint';
      pInp.insertAdjacentElement('afterend', hint);
      pInp.addEventListener('input', window.v154UpdatePieceStockHint);
      pInp.addEventListener('change', window.v154UpdatePieceStockHint);
    }
    window.v154OnBsTypeOrRetourChange();
  };
})();





// === NAMESPACE REGISTRATION: window.ElHoudaERP.atelier ===
(function() {
  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.atelier = {
    viewBC,
    viewBR,
    viewFeuVert,
    viewBS,
    viewOM
  };
})();




// === SAISIE LIBRE ENGINE (BC: FOURNISSEUR, BR: FOURNISSEUR, BS: BÉNÉFICIAIRE) ===
(function() {
  const stSL = document.createElement('style');
  stSL.id = 'eht-saisie-libre-css';
  stSL.textContent = `
    .sl-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: 6px;
      padding: 1px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 800;
      background: #FEF3C7;
      color: #92400E;
      border: 1px solid #F59E0B;
      vertical-align: middle;
    }
    .sl-badge.known {
      background: #DCFCE7;
      color: #166534;
      border-color: #86EFAC;
    }
    .sl-hint-row {
      margin-top: 3px;
      font-size: 11px;
      font-weight: 700;
      min-height: 15px;
    }
  `;
  document.head.appendChild(stSL);

  function _normSL(v) {
    return String(v || '').trim().toUpperCase();
  }

  function _getKnownFournisseurs() {
    const set = new Set();
    (Array.isArray(window.CACHE?.fournisseurs) ? CACHE.fournisseurs : []).forEach(f => {
      if (f && f.nom) set.add(_normSL(f.nom));
    });
    return set;
  }

  function _getKnownEmployes() {
    const set = new Set();
    (Array.isArray(window.CACHE?.rh) ? CACHE.rh : []).forEach(e => {
      if (!e) return;
      const full1 = _normSL(`${e.nom || ''} ${e.prenom || ''}`);
      const full2 = _normSL(`${e.prenom || ''} ${e.nom || ''}`);
      if (full1) set.add(full1);
      if (full2) set.add(full2);
    });
    return set;
  }

  function syncFreeSuggestions() {
    // 1. Merge saved free-text Fournisseurs into #dlFournisseurs
    const fournSet = _getKnownFournisseurs();
    (Array.isArray(window.BOOT?.free_fournisseurs) ? BOOT.free_fournisseurs : []).forEach(n => {
      if (_normSL(n)) fournSet.add(_normSL(n));
    });
    (Array.isArray(window._bcDocs) ? _bcDocs : []).forEach(d => {
      if (_normSL(d?.fournisseur)) fournSet.add(_normSL(d.fournisseur));
    });
    (Array.isArray(window._brDocs) ? _brDocs : []).forEach(d => {
      if (_normSL(d?.fournisseur)) fournSet.add(_normSL(d.fournisseur));
    });
    if (typeof fillDL === 'function' && fournSet.size > 0) {
      fillDL('dlFournisseurs', Array.from(fournSet).sort((a, b) => a.localeCompare(b, 'fr')));
    }

    // 2. Merge saved free-text Bénéficiaires into #dlEmployes
    const empSet = new Set();
    (Array.isArray(window.CACHE?.rh) ? CACHE.rh : []).forEach(e => {
      const fn = _normSL(`${e.nom || ''} ${e.prenom || ''}`);
      if (fn) empSet.add(fn);
    });
    (Array.isArray(window.BOOT?.free_beneficiaires) ? BOOT.free_beneficiaires : []).forEach(n => {
      if (_normSL(n)) empSet.add(_normSL(n));
    });
    (Array.isArray(window._bsDocs) ? _bsDocs : []).forEach(d => {
      if (_normSL(d?.beneficiaire)) empSet.add(_normSL(d.beneficiaire));
    });
    if (typeof fillDL === 'function' && empSet.size > 0) {
      fillDL('dlEmployes', Array.from(empSet).sort((a, b) => a.localeCompare(b, 'fr')));
    }
  }

  function _updateFreeIndicator(inp, knownSet, entityLabel) {
    if (!inp) return;
    const val = _normSL(inp.value);
    const wrap = inp.closest('div') || inp.parentElement;
    if (!wrap) return;
    let hint = wrap.querySelector('.sl-hint-row');
    if (!hint) {
      hint = document.createElement('div');
      hint.className = 'sl-hint-row';
      inp.insertAdjacentElement('afterend', hint);
    }
    if (!val) {
      hint.innerHTML = '';
      return;
    }
    if (knownSet.has(val)) {
      hint.innerHTML = `<span class="sl-badge known">✓ ${entityLabel} enregistré</span>`;
    } else {
      hint.innerHTML = `<span class="sl-badge">✍️ Saisie libre (nouveau ${entityLabel.toLowerCase()})</span>`;
    }
  }

  function _ensureBcFournIsFlexibleInput() {
    const el = document.getElementById('bcFourn');
    if (!el) return null;
    if (el.tagName === 'SELECT') {
      const curVal = el.value || '';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.id = 'bcFourn';
      inp.value = curVal;
      inp.placeholder = 'Choisir un fournisseur ou saisir librement...';
      inp.setAttribute('list', 'dlFournisseurs');
      inp.setAttribute('autocomplete', 'off');
      el.replaceWith(inp);
      return inp;
    }
    if (!el.getAttribute('list') && !el.dataset.smartList) {
      el.setAttribute('list', 'dlFournisseurs');
    }
    el.placeholder = 'Choisir un fournisseur ou saisir librement...';
    return el;
  }

  function bindAllSaisieLibreFields() {
    syncFreeSuggestions();

    // 1. BC Fournisseur
    const bcInp = _ensureBcFournIsFlexibleInput();
    if (bcInp && !bcInp.dataset.slBound) {
      bcInp.dataset.slBound = '1';
      const onBcChange = () => {
        if (typeof previewNextBC === 'function') previewNextBC(bcInp.value);
        _updateFreeIndicator(bcInp, _getKnownFournisseurs(), 'Fournisseur');
      };
      bcInp.addEventListener('input', onBcChange);
      bcInp.addEventListener('change', onBcChange);
    }
    if (bcInp) _updateFreeIndicator(bcInp, _getKnownFournisseurs(), 'Fournisseur');

    // 2. BR Fournisseur
    const brInp = document.getElementById('brFourn');
    if (brInp) {
      if (!brInp.getAttribute('list') && !brInp.dataset.smartList) {
        brInp.setAttribute('list', 'dlFournisseurs');
      }
      brInp.placeholder = 'Choisir un fournisseur ou saisir librement...';
      if (!brInp.dataset.slBound) {
        brInp.dataset.slBound = '1';
        const onBrChange = () => _updateFreeIndicator(brInp, _getKnownFournisseurs(), 'Fournisseur');
        brInp.addEventListener('input', onBrChange);
        brInp.addEventListener('change', onBrChange);
      }
      _updateFreeIndicator(brInp, _getKnownFournisseurs(), 'Fournisseur');
    }

    // 3. BS Bénéficiaire
    const bsInp = document.getElementById('bsBen');
    if (bsInp) {
      if (!bsInp.getAttribute('list') && !bsInp.dataset.smartList) {
        bsInp.setAttribute('list', 'dlEmployes');
      }
      bsInp.placeholder = 'Choisir un employé ou saisir un bénéficiaire libre...';
      if (!bsInp.dataset.slBound) {
        bsInp.dataset.slBound = '1';
        const onBsChange = () => _updateFreeIndicator(bsInp, _getKnownEmployes(), 'Employé');
        bsInp.addEventListener('input', onBsChange);
        bsInp.addEventListener('change', onBsChange);
      }
      _updateFreeIndicator(bsInp, _getKnownEmployes(), 'Employé');
    }
  }

  // Wrap viewBC, loadBC, newBC, v127LoadBC, v127NewBC, v150LoadBC, v127SaveBC
  if (typeof window.viewBC === 'function') {
    const _prevViewBC = window.viewBC;
    window.viewBC = async function(...args) {
      const r = await _prevViewBC.apply(this, args);
      bindAllSaisieLibreFields();
      return r;
    };
  }
  ['loadBC', 'newBC', 'v127LoadBC', 'v127NewBC', 'v150LoadBC'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function(...args) {
        const r = orig.apply(this, args);
        bindAllSaisieLibreFields();
        return r;
      };
    }
  });
  if (typeof window.v127SaveBC === 'function') {
    const _prevSaveBC127 = window.v127SaveBC;
    window.v127SaveBC = async function(...args) {
      const r = await _prevSaveBC127.apply(this, args);
      syncFreeSuggestions();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      return r;
    };
  }
  if (typeof window.saveBC === 'function') {
    const _prevSaveBC = window.saveBC;
    window.saveBC = async function(...args) {
      const r = await _prevSaveBC.apply(this, args);
      syncFreeSuggestions();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      return r;
    };
  }

  // Wrap viewBR, loadBR, newBR, v152LoadBR, saveBR
  if (typeof window.viewBR === 'function') {
    const _prevViewBR = window.viewBR;
    window.viewBR = async function(...args) {
      const r = await _prevViewBR.apply(this, args);
      bindAllSaisieLibreFields();
      return r;
    };
  }
  ['loadBR', 'newBR', 'v152LoadBR'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function(...args) {
        const r = orig.apply(this, args);
        bindAllSaisieLibreFields();
        return r;
      };
    }
  });
  if (typeof window.saveBR === 'function') {
    const _prevSaveBR = window.saveBR;
    window.saveBR = async function(...args) {
      const r = await _prevSaveBR.apply(this, args);
      syncFreeSuggestions();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      return r;
    };
  }

  // Wrap viewBS, loadBS, newBS, v153LoadBS, saveBS
  if (typeof window.viewBS === 'function') {
    const _prevViewBS = window.viewBS;
    window.viewBS = async function(...args) {
      const r = await _prevViewBS.apply(this, args);
      bindAllSaisieLibreFields();
      return r;
    };
  }
  ['loadBS', 'newBS', 'v153LoadBS'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      const orig = window[fn];
      window[fn] = function(...args) {
        const r = orig.apply(this, args);
        bindAllSaisieLibreFields();
        return r;
      };
    }
  });
  if (typeof window.saveBS === 'function') {
    const _prevSaveBS = window.saveBS;
    window.saveBS = async function(...args) {
      const r = await _prevSaveBS.apply(this, args);
      syncFreeSuggestions();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      return r;
    };
  }

  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.saisieLibre = {
    bindAllSaisieLibreFields,
    syncFreeSuggestions
  };
})();

