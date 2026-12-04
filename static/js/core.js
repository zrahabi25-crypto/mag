/* ============================================================================
   SARL EL HOUDA TRANS — ERP
   Module: static/js/core.js (État Global, Auth, API, Onglets, Undo, Dashboard)
   ============================================================================ */


// === STATE & SMART TYPO/ACCENT-INSENSITIVE MATCHER ===
let SESSION = { user: '', role: '', modules: [] };
let BOOT = { params: {}, kpis: {} };
let CACHE = { stock: [], flotte: [], fournisseurs: [], rh: [], clients: [] };
let CURRENT_VIEW = 'dashboard';

function normTxt(s) {
  let r = String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let out = '', prev = '';
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch >= 'A' && ch <= 'Z') {
      if (ch !== prev) out += ch;
    } else {
      out += ch;
    }
    prev = ch;
  }
  return out;
}

function smartMatch(target, query) {
  const q = normTxt(query).trim();
  if (!q) return true;
  const t = normTxt(target);
  return q.split(/\s+/).every(tok => !tok || t.includes(tok));
}

function fmt(n) {
  return Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toast(msg, isErr = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.background = isErr ? '#991B1B' : '#1E5631';
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3200);
}

async function api(url, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-User': encodeURIComponent(SESSION.user || ''),
      'X-Role': encodeURIComponent(SESSION.role || '')
    }
  };
  if (body !== null) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const txt = await res.text();
  let data = null;
  try {
    data = JSON.parse(txt);
  } catch (e) {
    throw new Error(`Réponse inattendue du serveur (${res.status}) sur ${url}`);
  }
  if (!res.ok) throw new Error(data.error || 'Erreur serveur');
  return data;
}

function printDoc(type, id) {
  window.open(`/api/print/${type}/${encodeURIComponent(id)}`, '_blank', 'width=960,height=780');
}

// === LOGIN & NAVIGATION ===
function openLogin() {
  document.getElementById('logErr').textContent = '';
  document.getElementById('loginOverlay').style.display = 'flex';
}

async function doLogin() {
  const u = document.getElementById('logUser').value;
  const p = document.getElementById('logPass').value;
  try {
    const res = await api('/api/login', 'POST', { utilisateur: u, mot_de_passe: p });
    SESSION = { user: res.utilisateur, role: res.role, modules: res.modules };
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('tbUserPill').textContent = `${SESSION.user} (${SESSION.role})`;
    await refreshBootstrap();
    renderSidebar();
    navTo('dashboard');
    toast(`Bienvenue ${SESSION.user}`);
  } catch (e) {
    document.getElementById('logErr').textContent = e.message;
  }
}

async function refreshBootstrap() {
  BOOT = await api('/api/bootstrap');
  const [stk, fl, frn, rh, cli, sts] = await Promise.all([
    api('/api/stock'), api('/api/flotte'), api('/api/fournisseurs'), api('/api/rh'), api('/api/clients'), api('/api/sous_traitants')
  ]);
  CACHE = { stock: stk, flotte: fl, fournisseurs: frn, rh, clients: cli };
  fillDL('dlPieces', stk.map(x => x.designation));
  fillDL('dlFournisseurs', frn.map(x => x.nom));
  fillDL('dlEngins', fl.map(x => x.immatriculation));
  fillDL('dlEnginNoms', fl.map(x => `${x.nom_complet || x.marque} — ${x.proprietaire_nom || x.propriete}`));
  fillDL('dlSites', BOOT.params.SITE || []);
  fillDL('dlEmployes', rh.map(x => `${x.nom} ${x.prenom}`));
  fillDL('dlPostes', BOOT.params.POSTE || []);
  fillDL('dlClients', cli.map(x => x.nom));
  fillDL('dlSousTraitants', ['EL HOUDA TRANS', ...sts.map(x => x.nom), ...fl.map(x => x.proprietaire_nom).filter(Boolean)]);
  fillDL('dlZones', BOOT.params.ZONE || []);
  fillDL('dlCategories', BOOT.params.CATEGORIE || []);
}

function fillDL(id, arr) {
  const dl = document.getElementById(id);
  if (!dl) return;
  const uniq = [...new Set(arr.filter(Boolean))];
  dl.innerHTML = uniq.map(v => `<option value="${String(v).replace(/"/g, '&quot;')}"></option>`).join('');
}

const NAV_GROUPS = [
  { label: 'Pilotage', items: [{ id: 'dashboard', icon: '📊', name: 'Tableau de Bord' }, { id: 'impressions', icon: '🖨️', name: 'Centre d\'Impressions A4' }] },
  { label: 'Magasin & Inventaire', items: [
    { id: 'stock', icon: '📦', name: 'Stock & Pièces (Nouveau)' },
    { id: 'archive_stock', icon: '🗄️', name: 'Archive Stock 2026 (Contrôle)' },
    { id: 'inventaire', icon: '📋', name: 'Inventaire Annuel' },
    { id: 'flotte', icon: '🏗️', name: 'Flotte Matériel' },
  ]},
  { label: 'Achats & Atelier', items: [
    { id: 'bc', icon: '📝', name: 'Bons de Commande (BC)' },
    { id: 'br', icon: '📥', name: 'Bons de Réception (BR)' },
    { id: 'feu_vert', icon: '✅', name: 'Feu Vert Magasin → Fin.' },
    { id: 'bs', icon: '🔧', name: 'Bons de Sortie (BS)' },
    { id: 'om', icon: '🚗', name: 'Ordres de Mission (OM)' },
  ]},
  { label: 'Commercial & Finance', items: [
    { id: 'fournisseurs', icon: '🏪', name: 'Fournisseurs' },
    { id: 'etat_fournisseur', icon: '💳', name: 'État & Paiements Fourn.' },
    { id: 'sous_traitants', icon: '🤝', name: 'Sous-Traitants' },
    { id: 'clients', icon: '🏢', name: 'Suivi Clients & Créances' },
    { id: 'factures', icon: '🧾', name: 'Facturation Clients' },
    { id: 'penalites_entp', icon: '⚖️', name: 'Pénalités ENTP & Formules' },
    { id: 'contrats', icon: '📑', name: 'Contrats & Alertes' },
    { id: 'pointage', icon: '⏱️', name: 'Pointage Clients (ENTP)' },
  ]},
  { label: 'Ressources Humaines', items: [
    { id: 'rh', icon: '👥', name: 'Personnel RH (PCPAIE)' },
    { id: 'transfert_rh', icon: '🔄', name: 'Transfert Employé' },
    { id: 'paie', icon: '💰', name: 'Paie Mensuelle & CCP' },
    { id: 'badges_rh', icon: '🪪', name: 'Badges Employés' },
    { id: 'tenues_rh', icon: '🦺', name: 'Tenues Sécurité (EPI)' },
    { id: 'releves_rh', icon: '🔄', name: 'Relèves Grutiers' },
    { id: 'caisse_admin', icon: '💰', name: 'Caisse Admin 2026' },
  ]},
  { label: 'Direction & Sécurité', items: [
    { id: 'audit', icon: '🛡️', name: 'Monitoring & Audit' },
    { id: 'sauvegardes', icon: '💾', name: 'Sauvegardes Auto (BDD)' },
    { id: 'utilisateurs', icon: '🔐', name: 'Utilisateurs & Rôles' },
  ]}
];

function renderSidebar() {
  const sb = document.getElementById('sidebar');
  let html = '';
  for (const grp of NAV_GROUPS) {
    const allowed = grp.items.filter(it => SESSION.modules.includes(it.id));
    if (!allowed.length) continue;
    html += `<div class="nav-grp">${grp.label}</div>`;
    for (const it of allowed) {
      let badge = '';
      if (it.id === 'feu_vert' && BOOT.kpis.br_attente > 0) badge = `<span class="nav-badge">${BOOT.kpis.br_attente}</span>`;
      if (it.id === 'etat_fournisseur' && BOOT.kpis.br_feu_vert > 0) badge = `<span class="nav-badge" style="background:#1E5631">${BOOT.kpis.br_feu_vert}</span>`;
      html += `<div class="nav-item ${CURRENT_VIEW === it.id ? 'active' : ''}" onclick="navTo('${it.id}')"><span>${it.icon}</span><span>${it.name}</span>${badge}</div>`;
    }
  }
  sb.innerHTML = html;
}

async function navTo(viewId, extra = null) {
  if (!SESSION.modules.includes(viewId)) {
    toast('Accès non autorisé pour votre rôle', true);
    return;
  }
  CURRENT_VIEW = viewId;
  renderSidebar();
  const main = document.getElementById('mainView');
  main.innerHTML = '<div class="card">Chargement...</div>';
  try {
    if (viewId === 'dashboard') await viewDashboard();
    else if (viewId === 'impressions') await viewImpressions();
    else if (viewId === 'stock') await viewStock();
    else if (viewId === 'archive_stock') await viewArchiveStock();
    else if (viewId === 'inventaire') await viewInventaire();
    else if (viewId === 'flotte') await viewFlotte();
    else if (viewId === 'bc') await viewBC();
    else if (viewId === 'br') await viewBR(extra);
    else if (viewId === 'feu_vert') await viewFeuVert();
    else if (viewId === 'bs') await viewBS();
    else if (viewId === 'om') await viewOM(extra);
    else if (viewId === 'fournisseurs') await viewFournisseurs();
    else if (viewId === 'etat_fournisseur') await viewEtatFournisseur(extra);
    else if (viewId === 'sous_traitants') await viewSousTraitants();
    else if (viewId === 'clients') await viewClients();
    else if (viewId === 'factures') await viewFactures();
    else if (viewId === 'contrats') await viewContrats();
    else if (viewId === 'pointage') await viewPointage();
    else if (viewId === 'rh') await viewRH();
    else if (viewId === 'transfert_rh') await viewTransfertRH();
    else if (viewId === 'paie') await viewPaie();
    else if (viewId === 'badges_rh') await window.viewBadgesRH_v49();
    else if (viewId === 'tenues_rh') await window.viewTenuesRH_v49();
    else if (viewId === 'releves_rh') await window.viewRelevesRH_v49();
    else if (viewId === 'caisse_admin') await window.viewCaisseAdmin_v49();
    else if (viewId === 'penalites_entp') { if (typeof openV54FormulaModal === 'function') openV54FormulaModal(false); }
    else if (viewId === 'audit') await viewAudit();
    else if (viewId === 'sauvegardes') await viewSauvegardes();
    else if (viewId === 'utilisateurs') await viewUtilisateurs();
  } catch (e) {
    main.innerHTML = `<div class="card" style="color:#b91c1c">Erreur : ${e.message}</div>`;
  }
}

// ============================================================================
// 1. DASHBOARD
// ============================================================================
async function viewDashboard() {
  BOOT = await api('/api/bootstrap');
  const k = BOOT.kpis;
  const maxZ = Math.max(...(k.zones_val.map(z => z[1]) || [1]), 1);
  const bars = k.zones_val.map(([z, v]) => `
    <div class="bar-row">
      <div class="bar-lbl">${z}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, Math.min(100, (v/maxZ)*100))}%"></div></div>
      <div class="bar-val">${fmt(v)} DA</div>
    </div>`).join('');

  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Tableau de Bord — SARL EL HOUDA TRANS</h1><div class="sub">Base Hassi Messaoud • Données centralisées en temps réel (SQLite)</div></div>
      <div class="actions">
        <button class="btn btn-primary" onclick="navTo('inventaire')">📋 Inventaire Nouvel An</button>
        <button class="btn btn-success" onclick="navTo('bs')">🔧 Nouveau Bon de Sortie</button>
        <button class="btn btn-burg" onclick="navTo('factures')">🧾 Nouvelle Facture</button>
      </div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Valeur Stock Actuel</div><div class="k-val">${fmt(k.tot_stock_val)} DA</div><div class="k-sub">${k.nb_stock} articles (${k.low_stock} en alerte/rupture)</div></div>
      <div class="kpi green"><div class="k-lbl">Facturation Clients 2026</div><div class="k-val">${fmt(k.fac_total)} DA</div><div class="k-sub">Créances clients : ${fmt(k.cli_solde)} DA</div></div>
      <div class="kpi red"><div class="k-lbl">BR en Attente / Feu Vert</div><div class="k-val">${k.br_attente} / ${k.br_feu_vert}</div><div class="k-sub">Attente Magasin / Prêts à payer Finance</div></div>
      <div class="kpi gold"><div class="k-lbl">Flotte &amp; Personnel</div><div class="k-val">${k.nb_flotte} Engins • ${k.nb_emp} Emp.</div><div class="k-sub">${k.nb_bs} BS • ${k.nb_om} Ordres de Mission</div></div>
      <div class="kpi"><div class="k-lbl">Solde Sous-Traitants</div><div class="k-val">${fmt(k.st_solde)} DA</div><div class="k-sub">Reste à payer cumulé</div></div>
      <div class="kpi green"><div class="k-lbl">Masse Salariale Mensuelle</div><div class="k-val">${fmt(k.paie_total)} DA</div><div class="k-sub">Net à payer (Base + Grutiers)</div></div>
    </div>
    <div class="card">
      <h3>Répartition de la Valeur du Stock par Zone</h3>
      ${bars || '<p>Aucune donnée</p>'}
    </div>`;
}

// ============================================================================

// === V2 ENGINE: ACCORDION SIDEBAR, MULTI-TAB WORKSPACE, DIRTY TRACKING, SMART MODALS & UNDO ===
let OPEN_GROUPS = { 'Pilotage': true };
let TABS = []; // { id, viewId, title, dirty, extra }
let ACTIVE_TAB_ID = null;

function showModal({ title, message, type = 'info', buttons = [] }) {
  return new Promise(resolve => {
    const ov = document.getElementById('modalOverlay');
    const hdr = document.getElementById('modalHdr');
    hdr.className = 'modal-hdr ' + (type || '');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').textContent = message;
    const foot = document.getElementById('modalFoot');
    foot.innerHTML = '';
    buttons.forEach(b => {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (b.cls || 'btn-ghost');
      btn.textContent = b.label;
      btn.onclick = () => { ov.style.display = 'none'; resolve(b.value); };
      foot.appendChild(btn);
    });
    ov.style.display = 'flex';
  });
}

async function confirmAction(title, message, confirmLabel = '✅ Confirmer', type = 'info') {
  const res = await showModal({
    title, message, type,
    buttons: [
      { label: '✕ Annuler', value: false, cls: 'btn-ghost' },
      { label: confirmLabel, value: true, cls: type === 'danger' ? 'btn-danger' : 'btn-success' }
    ]
  });
  return res === true;
}

async function refreshUndoBtn() {
  try {
    const res = await api('/api/undo/last');
    const btn = document.getElementById('btnUndoTop');
    if (res.has_undo && res.item) {
      btn.style.display = 'inline-flex';
      btn.title = `Annuler : ${res.item.action_label} (${res.item.date_heure})`;
      btn.textContent = `↩️ Annuler : ${res.item.action_label.slice(0, 28)}`;
    } else {
      btn.style.display = 'none';
    }
  } catch (e) {}
}

async function doUndo() {
  try {
    const last = await api('/api/undo/last');
    if (!last.has_undo || !last.item) return toast('Aucune action récente à annuler', true);
    const ok = await confirmAction(
      '↩️ Annuler la dernière action (Tراجع)',
      `Voulez-vous vraiment annuler l'opération suivante ?\n\n• Action : ${last.item.action_label}\n• Date : ${last.item.date_heure}\n• Par : ${last.item.utilisateur}\n\nLes données précédentes seront restaurées automatiquement.`,
      '↩️ Oui, Annuler cette action',
      'warn'
    );
    if (!ok) return;
    const res = await api('/api/undo', 'POST', {});
    toast(`Action annulée : ${res.reverted}`);
    await refreshBootstrap();
    await refreshUndoBtn();
    await navTo(CURRENT_VIEW);
  } catch (e) { toast(e.message, true); }
}

function markTabDirty(isDirty = true) {
  const t = TABS.find(x => x.id === ACTIVE_TAB_ID);
  if (t && t.dirty !== isDirty) {
    t.dirty = isDirty;
    renderTabBar();
  }
}

document.addEventListener('input', e => {
  if (CURRENT_VIEW === 'impressions' || e.target.closest('#tableStudioContainer')) return;
  if (e.target.closest('#mainView') && !e.target.id.endsWith('Q') && e.target.id !== 'stkZoneF' && e.target.id !== 'stkAlF') {
    markTabDirty(true);
  }
});

window.addEventListener('beforeunload', e => {
  if (TABS.some(t => t.dirty)) {
    e.preventDefault();
    e.returnValue = 'Vous avez des modifications non enregistrées.';
  }
});

function toggleGroup(lbl) {
  OPEN_GROUPS[lbl] = !OPEN_GROUPS[lbl];
  renderSidebar();
}

function popoutView(viewId, e) {
  if (e) e.stopPropagation();
  const url = `${window.location.origin}/?view=${encodeURIComponent(viewId)}&u=${encodeURIComponent(SESSION.user)}&r=${encodeURIComponent(SESSION.role)}`;
  window.open(url, '_blank', 'width=1220,height=800,resizable=yes,scrollbars=yes');
}

function renderTabBar() {
  const bar = document.getElementById('tabBar');
  if (!bar) return;
  bar.innerHTML = TABS.map(t => `
    <div class="tab-pill ${t.id===ACTIVE_TAB_ID?'active':''} ${t.dirty?'dirty':''}" onclick="switchTab('${t.id}')">
      <span>${t.title}</span>
      <span class="tab-dirty" title="Modifications non enregistrées">●</span>
      <button class="tab-close" title="Fermer cet onglet" onclick="closeTab('${t.id}', event)">✕</button>
    </div>`).join('');
}

async function switchTab(tabId) {
  const t = TABS.find(x => x.id === tabId);
  if (!t) return;
  ACTIVE_TAB_ID = tabId;
  CURRENT_VIEW = t.viewId;
  renderTabBar();
  renderSidebar();
  await _renderViewDirect(t.viewId, t.extra);
}

async function closeTab(tabId, e) {
  if (e) e.stopPropagation();
  const idx = TABS.findIndex(x => x.id === tabId);
  if (idx < 0) return;
  const t = TABS[idx];
  if (t.dirty) {
    const choice = await showModal({
      title: '⚠️ Modifications non enregistrées',
      message: `L'onglet "${t.title}" contient des données saisies non encore enregistrées.\nQue souhaitez-vous faire ?`,
      type: 'warn',
      buttons: [
        { label: '↩️ Annuler (Rester)', value: 'stay', cls: 'btn-ghost' },
        { label: '🗑️ Fermer sans enregistrer', value: 'discard', cls: 'btn-danger' }
      ]
    });
    if (choice !== 'discard') return;
  } else if (t.viewId === 'inventaire') {
    const ok = await confirmAction('Fermer Inventaire', 'Voulez-vous fermer l\'onglet Inventaire ? (Vous pourrez le rouvrir à tout moment sans perte de données.)', 'Fermer l\'onglet', 'info');
    if (!ok) return;
  }
  TABS.splice(idx, 1);
  if (TABS.length === 0) {
    await navTo('dashboard');
  } else if (ACTIVE_TAB_ID === tabId) {
    const next = TABS[Math.max(0, idx - 1)];
    await switchTab(next.id);
  } else {
    renderTabBar();
  }
}

// Override renderSidebar for Accordion style + popout new window button
renderSidebar = function() {
  const sb = document.getElementById('sidebar');
  let html = '';
  for (const grp of NAV_GROUPS) {
    const allowed = grp.items.filter(it => SESSION.modules.includes(it.id));
    if (!allowed.length) continue;
    const isOpen = !!OPEN_GROUPS[grp.label];
    html += `<button class="nav-grp-btn" onclick="toggleGroup('${grp.label.replace(/'/g,"\\'")}')"><span>${grp.label}</span><span>${isOpen ? '▾' : '▸'}</span></button>`;
    html += `<div class="nav-grp-items ${isOpen ? 'open' : ''}">`;
    for (const it of allowed) {
      let badge = '';
      if (it.id === 'feu_vert' && BOOT.kpis.br_attente > 0) badge = `<span class="nav-badge">${BOOT.kpis.br_attente}</span>`;
      if (it.id === 'etat_fournisseur' && BOOT.kpis.br_feu_vert > 0) badge = `<span class="nav-badge" style="background:#1E5631">${BOOT.kpis.br_feu_vert}</span>`;
      html += `<div class="nav-item ${CURRENT_VIEW === it.id ? 'active' : ''}" onclick="navTo('${it.id}')">
        <span>${it.icon}</span><span style="flex:1">${it.name}</span>${badge}
        <button class="nav-pop" title="Ouvrir dans une nouvelle fenêtre" onclick="popoutView('${it.id}', event)">↗</button>
      </div>`;
    }
    html += `</div>`;
  }
  sb.innerHTML = html;
};

// Wrap navTo with Multi-Tab support
const _origNavTo = navTo;
async function _renderViewDirect(viewId, extra = null) {
  await _origNavTo(viewId, extra);
  markTabDirty(false);
  refreshUndoBtn();
}

navTo = async function(viewId, extra = null) {
  if (!SESSION.modules.includes(viewId)) return toast('Accès non autorisé pour votre rôle', true);
  let title = viewId.toUpperCase();
  for (const g of NAV_GROUPS) {
    const found = g.items.find(i => i.id === viewId);
    if (found) { title = `${found.icon} ${found.name}`; OPEN_GROUPS[g.label] = true; break; }
  }
  let tab = TABS.find(t => t.viewId === viewId && !extra);
  if (!tab) {
    tab = { id: 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2,6), viewId, title, dirty: false, extra };
    TABS.push(tab);
  }
  ACTIVE_TAB_ID = tab.id;
  CURRENT_VIEW = viewId;
  renderTabBar();
  renderSidebar();
  await _renderViewDirect(viewId, extra);
};

// Wrap openLogin with dirty check
const _origOpenLogin = openLogin;
openLogin = async function() {
  if (TABS.some(t => t.dirty)) {
    const ok = await confirmAction('⚠️ Changement d\'utilisateur', 'Vous avez des modifications non enregistrées dans un ou plusieurs onglets.\nVoulez-vous vraiment changer d\'utilisateur ?', 'Changer d\'utilisateur', 'warn');
    if (!ok) return;
  }
  _origOpenLogin();
};

// Wrap execTrRH with Confirmation + Reset/Cancel button
const _origViewTransfertRH = viewTransfertRH;
viewTransfertRH = async function() {
  await _origViewTransfertRH();
  const btn = document.querySelector('#mainView button.btn-success');
  if (btn) {
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-ghost';
    cancelBtn.style.marginLeft = '8px';
    cancelBtn.textContent = '✕ Annuler / Réinitialiser';
    cancelBtn.onclick = () => { viewTransfertRH(); markTabDirty(false); toast('Formulaire réinitialisé'); };
    btn.parentNode.appendChild(cancelBtn);
  }
};

const _origExecTrRH = execTrRH;
execTrRH = async function() {
  const emp = document.getElementById('trEmp')?.value || '';
  const oldS = document.getElementById('trCurSite')?.value || '';
  const newS = document.getElementById('trNewSite')?.value || '';
  const newP = document.getElementById('trNewPoste')?.value || '';
  if (!document.getElementById('trEmpId')?.value) return toast('Sélectionnez un employé dans la liste', true);
  const ok = await confirmAction(
    'Confirmer le Transfert Employé',
    `Employé : ${emp}\nSite : ${oldS}  →  ${newS}\nMétier / Poste : ${newP}\n\nConfirmez-vous cette modification ?`,
    '✅ Confirmer le Transfert',
    'success'
  );
  if (!ok) return;
  await _origExecTrRH();
  markTabDirty(false);
  refreshUndoBtn();
};

// Wrap validerBR with Confirmation
const _origValiderBR = validerBR;
validerBR = async function(num, stat) {
  const isRej = stat === 'REJETÉ';
  const ok = await confirmAction(
    isRej ? '⚠️ Confirmer le Rejet' : '✅ Confirmer le Feu Vert Finance',
    `Bon de Réception : ${num}\nNouveau statut : ${stat}\n\nVoulez-vous confirmer cette décision ?`,
    isRej ? '✕ Confirmer Rejet' : '✅ Donner le Feu Vert',
    isRej ? 'danger' : 'success'
  );
  if (!ok) return;
  await _origValiderBR(num, stat);
  refreshUndoBtn();
};

// Auto-open popout window directly if URL has ?view=...&u=...&r=...
window.addEventListener('DOMContentLoaded', async () => {
  const sp = new URLSearchParams(window.location.search);
  const v = sp.get('view'), u = sp.get('u'), r = sp.get('r');
  if (v && u && r) {
    SESSION = { user: u, role: r, modules: ['dashboard','stock','archive_stock','inventaire','flotte','bc','br','feu_vert','bs','om','fournisseurs','etat_fournisseur','sous_traitants','clients','factures','contrats','pointage','rh','transfert_rh','paie','audit','sauvegardes','utilisateurs'] };
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('tbUserPill').textContent = `${u} (${r})`;
    await refreshBootstrap();
    await navTo(v);
  }
});



// === V4 ENGINE: UNIVERSAL TABLE SORTING + FLOTTE COMPLIANCE & PHOTO/PDF DOCS ===
function parseSortVal(txt) {
  const s = String(txt || '').trim();
  if (!s || s === '-' || s === '/' || s === 'N/A' || s === 'À RENSEIGNER') return { type: 3, val: '' };
  // 1. Date JJ/MM/AAAA (with optional time or trailing badge text like "(12j)")
  const dm = s.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})/);
  if (dm) return { type: 1, val: Number(dm[3] + dm[2] + dm[1]) };
  // 2. Date ISO AAAA-MM-JJ
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { type: 1, val: Number(iso[1] + iso[2] + iso[3]) };
  // 3. Document Number with Year: NNN/YYYY or NNN/YY (Factures, OM, etc.) -> sort by (Year, Number)
  const docY = s.match(/^(\d{1,6})\s*\/\s*(\d{2,4})/);
  if (docY) {
    const yr = docY[2].length === 2 ? (2000 + Number(docY[2])) : Number(docY[2]);
    return { type: 1, val: yr * 1000000 + Number(docY[1]) };
  }
  // 4. French number / currency / percentage (strip all spaces including NBSP/NNBSP)
  const numStr = s.replace(/[\s\u00A0\u202F]|DA|DZD|%|j\b/gi, '').replace(',', '.');
  if (/^[+-]?\d+(\.\d+)?$/.test(numStr)) return { type: 1, val: parseFloat(numStr) };
  // 5. Natural alphanumeric text (handles codes like LAM-BC-002, EHT-010, STK-0042 properly)
  return { type: 2, val: s.toUpperCase() };
}

function attachTableSorting(tbl) {
  if (!tbl || tbl.dataset.sortInit) return;
  tbl.dataset.sortInit = '1';
  const ths = tbl.querySelectorAll('thead th');
  ths.forEach((th, colIdx) => {
    const lbl = th.textContent.trim().toUpperCase();
    if (!lbl || lbl === 'ACTION' || lbl === 'ACTIONS') return;
    th.classList.add('sortable');
    th.title = 'Cliquer pour trier (Croissant / Décroissant)';
    th.innerHTML = `${th.innerHTML}<span class="sort-ico">⇅</span>`;
    th.addEventListener('click', () => {
      const tbody = tbl.querySelector('tbody');
      if (!tbody) return;
      const asc = !th.classList.contains('sort-asc');
      ths.forEach(h => {
        h.classList.remove('sort-asc', 'sort-desc');
        const ic = h.querySelector('.sort-ico');
        if (ic) ic.textContent = '⇅';
      });
      th.classList.add(asc ? 'sort-asc' : 'sort-desc');
      const ic = th.querySelector('.sort-ico');
      if (ic) ic.textContent = asc ? '▲' : '▼';
      const rows = Array.from(tbody.querySelectorAll('tr'));
      rows.sort((ra, rb) => {
        const ca = ra.children[colIdx]?.innerText || '';
        const cb = rb.children[colIdx]?.innerText || '';
        const va = parseSortVal(ca), vb = parseSortVal(cb);
        // Always push empty/placeholder values to the bottom
        if (va.type === 3 && vb.type === 3) return 0;
        if (va.type === 3) return 1;
        if (vb.type === 3) return -1;
        let cmp = 0;
        if (va.type === 1 && vb.type === 1) cmp = va.val - vb.val;
        else cmp = String(va.val).localeCompare(String(vb.val), 'fr', { numeric: true, sensitivity: 'base' });
        return asc ? cmp : -cmp;
      });
      rows.forEach(r => tbody.appendChild(r));
    });
  });
}

// Auto-attach sorting to every table.dt dynamically (debounced to prevent CPU lockups)
let _sortObsTimer = null;
const _sortObs = new MutationObserver(() => {
  clearTimeout(_sortObsTimer);
  _sortObsTimer = setTimeout(() => {
    document.querySelectorAll('table.dt').forEach(attachTableSorting);
  }, 180);
});
_sortObs.observe(document.getElementById('mainView') || document.body, { childList: true, subtree: true });

function renderDocBadge(stObj, dateVal) {
  if (!stObj) return '<span class="bdg bdg-muted">-</span>';
  const st = stObj.statut;
  if (st === 'NON SOUMIS') return '<span class="bdg bdg-muted">NON SOUMIS</span>';
  if (st === 'NON RENSEIGNÉ') return '<span class="bdg bdg-muted">À RENSEIGNER</span>';
  const j = stObj.jours !== null && stObj.jours !== undefined ? ` (${stObj.jours}j)` : '';
  if (st === 'EXPIRÉ') return `<span class="bdg bdg-err" title="${dateVal}">EXPIRÉ${j}</span>`;
  if (st === 'BIENTÔT') return `<span class="bdg bdg-warn" title="${dateVal}">${dateVal}${j}</span>`;
  if (st === 'VALIDE') return `<span class="bdg bdg-ok" title="${dateVal}">${dateVal}</span>`;
  return `<span class="bdg bdg-warn">${st}</span>`;
}

// Override viewFlotte with full Compliance (Assurance / CT / CAB-EX / Non Soumis) + Smart Filters + Photo/PDF Manager
viewFlotte = async function() {
  _flList = await api('/api/flotte');
  CACHE.flotte = _flList;
  const nbExp = _flList.filter(x => x.alerte_globale === 'EXPIRÉ').length;
  const nbBien = _flList.filter(x => x.alerte_globale === 'BIENTÔT').length;
  const nbConf = _flList.filter(x => x.alerte_globale === 'CONFORME').length;
  const nbPropre = _flList.filter(x => x.propriete === 'PROPRE À LA SOCIÉTÉ' || x.propriete === 'PROPRE — VÉHICULE').length;
  const nbST = _flList.filter(x => x.propriete === 'SOUS-TRAITANT').length;

  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>Flotte Matériel &amp; Conformité Documents (${_flList.length})</h1>
      <div class="sub">Assurance • Contrôle Technique (avec option Non Soumis) • CAB-EX • Photos &amp; Scans des documents</div></div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Propre / Sous-Traitants</div><div class="k-val">${nbPropre} / ${nbST}</div><div class="k-sub">29 Engins + 9 Véhicules / 34 S-T</div></div>
      <div class="kpi red"><div class="k-lbl">Documents Expirés</div><div class="k-val">${nbExp}</div><div class="k-sub">À renouveler en urgence</div></div>
      <div class="kpi gold"><div class="k-lbl">Échéance ≤ 30 Jours</div><div class="k-val">${nbBien}</div><div class="k-sub">Renouvellement proche</div></div>
      <div class="kpi green"><div class="k-lbl">Engins Conformes</div><div class="k-val">${nbConf}</div><div class="k-sub">Tous documents valides</div></div>
    </div>
    <div class="card">
      <h3>Ajouter / Modifier / Transférer un Engin &amp; ses Documents <button class="btn btn-ghost btn-sm" onclick="clearFlForm()">+ Nouveau</button></h3>
      <input type="hidden" id="flId">
      <div class="form-grid">
        <div><label>CATÉGORIE PROPRIÉTÉ</label><select id="flProp"><option>PROPRE À LA SOCIÉTÉ</option><option>PROPRE — VÉHICULE</option><option>SOUS-TRAITANT</option><option>INFRASTRUCTURE / BASE</option></select></div>
        <div><label>NOM PROPRIÉTAIRE (Société / Sous-Traitant)</label><input type="text" id="flPropNom" list="dlSousTraitants" value="EL HOUDA TRANS"></div>
        <div><label>IMMATRICULATION *</label><input type="text" id="flImm"></div>
        <div><label>MARQUE / MODÈLE</label><input type="text" id="flMarq"></div>
        <div><label>CAPACITÉ</label><input type="text" id="flCap"></div>
        <div><label>SITE ACTUEL</label><input type="text" id="flSite" list="dlSites" value="BASE HMD"></div>
        <div><label>STATUT</label><select id="flStat"><option>ACTIF</option><option>EN MAINTENANCE</option><option>EN PANNE</option><option>ARRÊT</option></select></div>
        <div><label>SOUMIS AU CONTRÔLE TECH. ?</label><select id="flCtReq" onchange="toggleCTInputs()"><option value="1">OUI (SOUMIS AU CT)</option><option value="0">NON SOUMIS AU CT</option></select></div>
        <div><label>COMPAGNIE ASSURANCE</label><input type="text" id="flCompAss" placeholder="SAA, CAAR, ALLIANCE..."></div>
        <div><label>N° POLICE ASSURANCE</label><input type="text" id="flNumAss"></div>
        <div><label>FIN ASSURANCE (JJ/MM/AAAA)</label><input type="text" id="flAss" placeholder="JJ/MM/AAAA"></div>
        <div><label>N° CONTRÔLE TECHNIQUE</label><input type="text" id="flNumCT"></div>
        <div><label>FIN CT (JJ/MM/AAAA)</label><input type="text" id="flCT" placeholder="JJ/MM/AAAA"></div>
        <div><label>N° CERTIFICAT CAB-EX</label><input type="text" id="flNumCab"></div>
        <div><label>FIN CAB-EX (JJ/MM/AAAA)</label><input type="text" id="flCab" placeholder="JJ/MM/AAAA"></div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" onclick="saveFl()">💾 Enregistrer Engin &amp; Documents</button>
        <button class="btn btn-gold" onclick="document.getElementById('flSite').value='ATELIER DE MAINTENANCE';document.getElementById('flStat').value='EN MAINTENANCE';saveFl()">🔧 Envoyer à l'Atelier</button>
        <button class="btn btn-ghost" onclick="clearFlForm()">✕ Annuler / Réinitialiser</button>
      </div>
    </div>
    <div id="flDocsPanel"></div>
    <div id="flConsoPanel"></div>
    <div class="card">
      <div class="search-bar">
        <input type="text" id="flQ" placeholder="Recherche intelligente (code, propriétaire, immat, marque, site)..." oninput="renderFlTable()">
        <select id="flPropF" style="width:185px" onchange="renderFlTable()">
          <option value="">Toutes propriétés</option>
          <option value="PROPRE À LA SOCIÉTÉ">Propre (Engins)</option>
          <option value="PROPRE — VÉHICULE">Propre (Véhicules)</option>
          <option value="SOUS-TRAITANT">Sous-Traitants</option>
          <option value="INFRASTRUCTURE / BASE">Infrastructure</option>
        </select>
        <select id="flCompF" style="width:170px" onchange="renderFlTable()">
          <option value="">Toute conformité</option>
          <option value="EXPIRÉ">🔴 Expirés</option>
          <option value="BIENTÔT">🟠 Bientôt (≤ 30j)</option>
          <option value="INCOMPLET">⚪ Incomplets</option>
          <option value="CONFORME">🟢 Conformes</option>
        </select>
        <select id="flStatF" style="width:170px" onchange="renderFlTable()">
          <option value="">Tous statuts</option>
          <option value="ACTIF">🟢 ACTIF (En marche)</option>
          <option value="ARRÊT">🔴 ARRÊT (À l'arrêt)</option>
          <option value="EN MAINTENANCE">🟠 EN MAINTENANCE</option>
          <option value="EN PANNE">🔴 EN PANNE</option>
          <option value="INTERNE">⚪ INTERNE</option>
        </select>
      </div>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Code</th><th>État</th><th>Propriétaire</th><th>Immatriculation</th><th>Nom / Marque</th><th>Site Actuel</th><th class="num">Conso. (DA)</th><th>Assurance</th><th>Contrôle Tech.</th><th>CAB-EX</th><th>Docs</th><th>Action</th>
      </tr></thead><tbody id="flBody"></tbody></table></div>
    </div>`;
  renderFlTable();
};

function toggleCTInputs() {
  const req = document.getElementById('flCtReq').value === '1';
  document.getElementById('flCT').disabled = !req;
  document.getElementById('flNumCT').disabled = !req;
}

renderFlTable = function() {
  const q = document.getElementById('flQ')?.value || '';
  const pf = document.getElementById('flPropF')?.value || '';
  const cf = document.getElementById('flCompF')?.value || '';
  const sf = document.getElementById('flStatF')?.value || '';
  const rows = _flList.filter(x =>
    (!pf || x.propriete === pf) &&
    (!cf || x.alerte_globale === cf) &&
    (!sf || x.statut === sf) &&
    smartMatch(`${x.code} ${x.proprietaire_nom} ${x.propriete} ${x.immatriculation} ${x.marque} ${x.site_actuel} ${x.statut}`, q)
  );
  document.getElementById('flBody').innerHTML = rows.map(x => `<tr>
    <td><b>${x.code}</b></td>
    <td>${renderFlotteStatutBadge(x.statut)}</td>
    <td><span class="bdg ${x.propriete==='SOUS-TRAITANT'?'bdg-warn':(x.propriete.includes('INFRA')?'bdg-muted':'bdg-info')}">${x.proprietaire_nom||x.propriete}</span></td>
    <td><b>${x.immatriculation}</b></td>
    <td><b>${x.nom_complet || x.marque}</b></td>
    <td><b>${x.site_actuel}</b></td>
    <td class="num"><b style="color:${Number(x.conso_total_da||0)>0?'var(--burgundy)':'var(--muted)'}">${fmt(x.conso_total_da||0)}</b></td>
    <td>${renderDocBadge(x.assur_status, x.date_assur)}</td>
    <td>${renderDocBadge(x.ct_status, x.date_ct)}</td>
    <td>${renderDocBadge(x.cabex_status, x.date_cabex)}</td>
    <td class="ctr"><button class="btn btn-primary btn-sm" onclick="openFlotteDocs(${x.id})">📎 ${x.nb_docs||0}</button></td>
    <td style="white-space:nowrap"><button class="btn btn-gold btn-sm" onclick="openFlotteConso(${x.id})">📊 Conso</button> <button class="btn btn-ghost btn-sm" onclick="editFl(${x.id})">Éditer</button> <button class="btn btn-danger btn-sm" title="Supprimer cet engin" onclick="deleteFlotte(${x.id})">🗑️</button></td>
  </tr>`).join('');
};

editFl = function(id) {
  const x = _flList.find(i => i.id === id); if (!x) return;
  document.getElementById('flId').value = x.id;
  document.getElementById('flProp').value = x.propriete;
  document.getElementById('flPropNom').value = x.proprietaire_nom || '';
  document.getElementById('flImm').value = x.immatriculation;
  document.getElementById('flMarq').value = x.marque;
  document.getElementById('flCap').value = x.capacite;
  document.getElementById('flSite').value = x.site_actuel;
  document.getElementById('flStat').value = x.statut;
  document.getElementById('flCtReq').value = String(x.ct_requis ?? 1);
  document.getElementById('flCompAss').value = x.compagnie_assur || '';
  document.getElementById('flNumAss').value = x.num_assurance || '';
  document.getElementById('flAss').value = x.date_assur || '';
  document.getElementById('flNumCT').value = x.num_ct || '';
  document.getElementById('flCT').value = x.date_ct || '';
  document.getElementById('flNumCab').value = x.num_cabex || '';
  document.getElementById('flCab').value = x.date_cabex || '';
  toggleCTInputs();
  document.getElementById('mainView').scrollTop = 0;
};

clearFlForm = function() {
  ['flId','flImm','flMarq','flCap','flCompAss','flNumAss','flAss','flNumCT','flCT','flNumCab','flCab'].forEach(i => { const el=document.getElementById(i); if(el) el.value=''; });
  document.getElementById('flPropNom').value = 'EL HOUDA TRANS';
  document.getElementById('flCtReq').value = '1';
  toggleCTInputs();
  markTabDirty(false);
};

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
    await viewFlotte();
  } catch (e) { toast(e.message, true); }
};

async function openFlotteDocs(flotteId) {
  const eng = _flList.find(x => x.id === flotteId);
  if (!eng) return;
  const docs = await api(`/api/flotte/${flotteId}/docs`);
  const panel = document.getElementById('flDocsPanel');
  panel.innerHTML = `
    <div class="card" style="border-left:4px solid var(--navy)">
      <h3>📎 Documents &amp; Photos — ${eng.code} (${eng.immatriculation} • ${eng.marque})
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('flDocsPanel').innerHTML=''">✕ Fermer</button>
      </h3>
      <div class="form-grid" style="background:#F9FAFB;padding:10px;border-radius:8px;border:1px solid var(--border)">
        <div><label>TYPE DE DOCUMENT</label><select id="docType"><option>CARTE GRISE</option><option>ASSURANCE</option><option>CONTRÔLE TECHNIQUE</option><option>CERTIFICAT CAB-EX</option><option>PHOTO ENGIN</option><option>AUTRE DOCUMENT</option></select></div>
        <div><label>TITRE / RÉFÉRENCE</label><input type="text" id="docTitre" placeholder="Ex: Assurance 2026-2027"></div>
        <div><label>DATE EXPIRATION</label><input type="text" id="docExp" placeholder="JJ/MM/AAAA"></div>
        <div><label>FICHIER (IMAGE / PDF) *</label><input type="file" id="docFile" accept="image/*,.pdf"></div>
        <div style="display:flex;align-items:end"><button class="btn btn-success" onclick="uploadFlotteDoc(${flotteId})">⬆️ Téléverser Document</button></div>
      </div>
      <div class="doc-grid">
        ${docs.length ? docs.map(d => {
          const isPdf = d.nom_fichier.toLowerCase().endsWith('.pdf');
          return `<div class="doc-card">
            <div class="doc-thumb" onclick="window.open('${d.nom_fichier}','_blank')">
              ${isPdf ? '<div style="font-size:36px">📄 PDF</div>' : `<img src="${d.nom_fichier}" alt="${d.titre}">`}
            </div>
            <div class="doc-meta">
              <b>${d.type_doc}</b>
              <div>${d.titre}</div>
              <div style="color:var(--muted);font-size:10.5px">Ajouté le ${d.date_upload} (${d.taille_ko} Ko)</div>
            </div>
            <div class="doc-act">
              <a class="btn btn-primary btn-sm" href="${d.nom_fichier}" target="_blank" style="text-decoration:none">👁️ Ouvrir</a>
              <button class="btn btn-danger btn-sm" onclick="deleteFlotteDoc(${flotteId},${d.id})">🗑️</button>
            </div>
          </div>`;
        }).join('') : '<div style="color:var(--muted);font-size:12.5px">Aucun document joint pour cet engin. Utilisez le formulaire ci-dessus pour ajouter des photos ou PDF.</div>'}
      </div>
    </div>`;
  panel.scrollIntoView({ behavior: 'smooth' });
}

function uploadFlotteDoc(flotteId) {
  const fInput = document.getElementById('docFile');
  if (!fInput || !fInput.files || !fInput.files[0]) return toast('Choisissez une image ou un fichier PDF', true);
  const file = fInput.files[0];
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api(`/api/flotte/${flotteId}/docs`, 'POST', {
        type_doc: document.getElementById('docType').value,
        titre: document.getElementById('docTitre').value,
        date_expiration: document.getElementById('docExp').value,
        filename: file.name,
        file_base64: reader.result
      });
      toast('Document ajouté avec succès !');
      _flList = await api('/api/flotte');
      renderFlTable();
      await openFlotteDocs(flotteId);
    } catch (e) { toast('Erreur enregistrement facture : ' + (e && e.message ? e.message : 'Vérifiez que le serveur est lancé'), true); }
  };
  reader.readAsDataURL(file);
}

async function deleteFlotteDoc(flotteId, docId) {
  const ok = await confirmAction('Supprimer ce document ?', 'Voulez-vous vraiment supprimer cette photo/document de la fiche engin ?', '🗑️ Supprimer', 'danger');
  if (!ok) return;
  await api(`/api/flotte/docs/${docId}/delete`, 'POST', {});
  toast('Document supprimé');
  _flList = await api('/api/flotte');
  renderFlTable();
  await openFlotteDocs(flotteId);
}



// === V5 ENGINE: CENTRE D'IMPRESSIONS PÉRIODIQUES (17 MODÈLES OFFICIELS A4) ===
async function viewImpressions() {
  const canFin = SESSION.modules.includes('clients') || SESSION.modules.includes('etat_fournisseur');
  const canRH = SESSION.modules.includes('rh') || SESSION.modules.includes('paie');
  const canFl = SESSION.modules.includes('flotte');
  const stList = canFin ? await api('/api/sous_traitants') : [];

  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>🖨️ Centre d'Impressions Périodiques — SARL EL HOUDA TRANS</h1>
      <div class="sub">Tous les états officiels A4 avec Logo, En-tête légal (RC / NIF / AI / CB) et zones de visas — Prêts pour impression ou PDF</div></div>
    </div>
    <div class="kpi-grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">
      ${canFin ? `
      <div class="card">
        <h3>🏢 États Clients, Contrats &amp; Pointage</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-primary" onclick="printDoc('RECAP_CLI','2026')">🖨️ État Récapitulatif Clients (Débit / Crédit / Solde)</button>
          <div style="display:flex;gap:6px">
            <input type="text" id="impCliNom" list="dlClients" placeholder="Choisir un client...">
            <button class="btn btn-gold" onclick="const v=document.getElementById('impCliNom').value; if(v) printDoc('ETAT_CLI',v); else toast('Choisissez un client',true)">🖨️ Fiche Client</button>
          </div>
          <button class="btn btn-primary" onclick="printDoc('ETAT_CONTRATS','2026')">🖨️ Registre des Contrats &amp; Alertes Échéances</button>
          <button class="btn btn-primary" onclick="printDoc('ETAT_POINTAGE','TOUS')">🖨️ État de Pointage / Mise à Disposition ENTP</button>
        </div>
      </div>
      <div class="card">
        <h3>🏪 États Fournisseurs &amp; Sous-Traitants</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-burg" onclick="printDoc('RECAP_FRN','2026')">🖨️ État Récapitulatif Fournisseurs 2026</button>
          <div style="display:flex;gap:6px">
            <input type="text" id="impFrnNom" list="dlFournisseurs" placeholder="Choisir un fournisseur...">
            <button class="btn btn-gold" onclick="const v=document.getElementById('impFrnNom').value; if(v) printDoc('ETAT_FRN',v); else toast('Choisissez un fournisseur',true)">🖨️ Fiche Fourn.</button>
          </div>
          <button class="btn btn-burg" onclick="printDoc('RECAP_ST','2026')">🖨️ État Récapitulatif Sous-Traitants 2026</button>
          <div style="display:flex;gap:6px">
            <select id="impStNom"><option value="">Choisir un sous-traitant...</option>${stList.map(s=>`<option value="${s.nom}">${s.nom}</option>`).join('')}</select>
            <button class="btn btn-gold" onclick="const v=document.getElementById('impStNom').value; if(v) printDoc('ETAT_ST',v); else toast('Choisissez un sous-traitant',true)">🖨️ Fiche S-T</button>
          </div>
        </div>
      </div>` : ''}
      ${canRH ? `
      <div class="card">
        <h3>👥 Paie Mensuelle, Virements CCP &amp; CNAS</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-success" onclick="printDoc('RECAP_PAIE','2026')">🖨️ État Récapitulatif des Salaires Mensuels</button>
          <div style="display:flex;gap:6px">
            <select id="impCcpCat"><option value="TOUS">TOUT LE PERSONNEL</option><option value="GRUTIERS">GRUTIERS / CHANTIER</option><option value="BASE">PERSONNEL BASE</option></select>
            <button class="btn btn-gold" onclick="printDoc('PAIE_CCP',document.getElementById('impCcpCat').value)">🖨️ Bordereau CCP</button>
          </div>
          <div style="display:flex;gap:6px">
            <select id="impCnasAcc"><option value="TOUS">TOUS COMPTES CNAS</option><option value="CNAS 44">COMPTE CNAS 44</option><option value="CNAS 45">COMPTE CNAS 45</option><option value="CNAS 67">COMPTE CNAS 67</option></select>
            <button class="btn btn-primary" onclick="printDoc('LISTE_CNAS',document.getElementById('impCnasAcc').value)">🖨️ Liste CNAS</button>
          </div>
        </div>
      </div>` : ''}
      ${canFl ? `
      <div class="card">
        <h3>🏗️ Flotte Matériel &amp; Conformité Documents</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-primary" onclick="printDoc('LISTE_FLOTTE','TOUS')">🖨️ Liste Complète de la Flotte &amp; Validité Docs</button>
          <button class="btn btn-success" onclick="printDoc('LISTE_FLOTTE','PROPRE')">🖨️ Liste Matériel Propre (EL HOUDA TRANS)</button>
          <button class="btn btn-gold" onclick="printDoc('LISTE_FLOTTE','SOUS-TRAITANT')">🖨️ Liste Matériel Sous-Traitants</button>
        </div>
      </div>` : ''}
    </div>`;
}


async function previewNextBC(fourn) {
  const b = document.getElementById('bcNextBadge');
  if (!b) return;
  if (_bcCur || !String(fourn || '').trim()) { b.style.display = 'none'; return; }
  try {
    const res = await api(`/api/bc/next?fournisseur=${encodeURIComponent(fourn)}`);
    if (res.next_bc) { b.textContent = `N° Auto : ${res.next_bc}`; b.style.display = 'inline-block'; }
    else b.style.display = 'none';
  } catch (e) { b.style.display = 'none'; }
}



// === V6.1 ENGINE: UNIVERSAL SMART DROPDOWN FOR ALL LIST INPUTS ===
(function() {
  let activeInput = null;
  let hlIdx = -1;
  let currentItems = [];

  function getMenu() { return document.getElementById('smartDropMenu'); }

  function getListOptions(dlId) {
    const dl = document.getElementById(dlId);
    if (!dl) return [];
    return Array.from(dl.querySelectorAll('option')).map(o => o.value).filter(Boolean);
  }

  function positionMenu(inp) {
    const menu = getMenu();
    if (!menu || !inp) return;
    const rect = inp.getBoundingClientRect();
    menu.style.left = rect.left + 'px';
    menu.style.width = Math.max(rect.width, 220) + 'px';
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    if (spaceBelow < 180 && rect.top > 220) {
      menu.style.top = 'auto';
      menu.style.bottom = (window.innerHeight - rect.top + 3) + 'px';
      menu.style.maxHeight = Math.min(270, rect.top - 16) + 'px';
    } else {
      menu.style.bottom = 'auto';
      menu.style.top = (rect.bottom + 3) + 'px';
      menu.style.maxHeight = Math.min(270, Math.max(140, spaceBelow)) + 'px';
    }
  }

  function renderMenu(inp, filterQuery) {
    const menu = getMenu();
    if (!menu || !inp) return;
    const dlId = inp.dataset.smartList;
    const allOpts = getListOptions(dlId);
    const curVal = String(inp.value || '').trim().toUpperCase();
    const filtered = filterQuery
      ? allOpts.filter(v => smartMatch(v, filterQuery))
      : allOpts;
    currentItems = filtered.slice(0, 180);
    hlIdx = -1;

    if (!currentItems.length) {
      menu.innerHTML = '<div class="sdd-empty">Aucun résultat trouvé</div>';
    } else {
      menu.innerHTML = currentItems.map((val, idx) => {
        const isCur = val.toUpperCase() === curVal;
        const safe = val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `<div class="sdd-item ${isCur ? 'cur' : ''}" data-idx="${idx}">${safe}${isCur ? ' <span>✓</span>' : ''}</div>`;
      }).join('');
      menu.querySelectorAll('.sdd-item').forEach(el => {
        el.addEventListener('mousedown', e => {
          e.preventDefault();
          selectItem(Number(el.dataset.idx));
        });
      });
    }
    positionMenu(inp);
    menu.style.display = 'block';
  }

  function closeMenu() {
    const menu = getMenu();
    if (menu) menu.style.display = 'none';
    activeInput = null;
    hlIdx = -1;
  }

  function selectItem(idx) {
    if (!activeInput || idx < 0 || idx >= currentItems.length) return;
    const val = currentItems[idx];
    const inp = activeInput;
    inp.value = val;
    closeMenu();
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function upgradeInput(inp) {
    if (!inp || inp.dataset.smartList) return;
    const listId = inp.getAttribute('list');
    if (!listId) return;
    inp.dataset.smartList = listId;
    inp.removeAttribute('list');
    inp.setAttribute('autocomplete', 'off');
    inp.classList.add('sdd-input');

    // Always show FULL list on click/focus even if a value is already selected!
    inp.addEventListener('focus', () => {
      activeInput = inp;
      renderMenu(inp, '');
    });
    inp.addEventListener('click', () => {
      activeInput = inp;
      renderMenu(inp, '');
    });
    // Filter dynamically only when the user actually types
    inp.addEventListener('input', e => {
      if (e.isTrusted) {
        activeInput = inp;
        renderMenu(inp, inp.value);
      }
    });
    inp.addEventListener('keydown', e => {
      const menu = getMenu();
      if (!menu || menu.style.display !== 'block') {
        if (e.key === 'ArrowDown') { activeInput = inp; renderMenu(inp, ''); e.preventDefault(); }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        hlIdx = Math.min(currentItems.length - 1, hlIdx + 1);
        updateHL();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        hlIdx = Math.max(0, hlIdx - 1);
        updateHL();
      } else if (e.key === 'Enter' && hlIdx >= 0) {
        e.preventDefault();
        selectItem(hlIdx);
      } else if (e.key === 'Escape') {
        closeMenu();
      }
    });
    inp.addEventListener('blur', () => {
      setTimeout(() => { if (activeInput === inp) closeMenu(); }, 160);
    });
  }

  function updateHL() {
    const menu = getMenu();
    if (!menu) return;
    menu.querySelectorAll('.sdd-item').forEach((el, i) => {
      el.classList.toggle('hl', i === hlIdx);
      if (i === hlIdx) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function scanAll() {
    document.querySelectorAll('input[list]').forEach(upgradeInput);
  }

  const obs = new MutationObserver(scanAll);
  obs.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('DOMContentLoaded', scanAll);
  window.addEventListener('resize', () => { if (activeInput) positionMenu(activeInput); });
  document.addEventListener('scroll', () => { if (activeInput) positionMenu(activeInput); }, true);
})();



// === V7.1 ENGINE: SMART FORMULA CALCULATOR FOR FORFAITS & SIMPLE EQUATIONS ===
let _calcLastInput = null;
let _calcLastVal = 0;
let _calcHistory = [];

document.addEventListener('focusin', e => {
  const el = e.target;
  if (el && el.tagName === 'INPUT' && el.id !== 'calcExpr' && !el.readOnly && (el.type === 'number' || el.type === 'text') && el.closest('#mainView')) {
    _calcLastInput = el;
    const lbl = el.closest('div')?.querySelector('label')?.innerText || el.id || 'Champ actif';
    const info = document.getElementById('calcTargetInfo');
    if (info) info.textContent = `Cible : ${lbl.slice(0, 32)}`;
  }
});

function toggleCalc() {
  const w = document.getElementById('calcWidget');
  if (!w) return;
  const open = w.style.display === 'flex';
  w.style.display = open ? 'none' : 'flex';
  if (!open) {
    setTimeout(() => document.getElementById('calcExpr')?.focus(), 50);
  }
}

function calcIns(tok) {
  const inp = document.getElementById('calcExpr');
  if (!inp) return;
  const s = inp.selectionStart ?? inp.value.length;
  const e = inp.selectionEnd ?? inp.value.length;
  inp.value = inp.value.slice(0, s) + tok + inp.value.slice(e);
  inp.focus();
  inp.setSelectionRange(s + tok.length, s + tok.length);
}

function calcClear() {
  const inp = document.getElementById('calcExpr');
  if (inp) inp.value = '';
  _calcLastVal = 0;
  document.getElementById('calcOut').textContent = '0,00 DA';
  inp?.focus();
}

function calcBack() {
  const inp = document.getElementById('calcExpr');
  if (!inp) return;
  inp.value = inp.value.slice(0, -1);
  inp.focus();
}

function calcPreset(suffix) {
  const inp = document.getElementById('calcExpr');
  if (!inp) return;
  const cur = inp.value.trim();
  if (!cur && _calcLastVal) inp.value = `(${_calcLastVal}) ${suffix}`;
  else if (cur) inp.value = `(${cur}) ${suffix}`;
  if (!suffix.endsWith(' ')) evalCalc();
  else inp.focus();
}

function safeEvalFormula(raw) {
  let expr = String(raw || '').trim()
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');
  if (!expr) return 0;
  // Convert trailing "+ X%" or "- X%" to "* (1 + X/100)" or "* (1 - X/100)"
  expr = expr.replace(/([+-])\s*(\d+(?:\.\d+)?)%/g, (_, sign, num) => {
    const f = sign === '+' ? (1 + Number(num) / 100) : (1 - Number(num) / 100);
    return ` * (${f})`;
  });
  // Convert standalone "X%" to "(X/100)"
  expr = expr.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) {
    throw new Error('Caractères non autorisés dans la formule');
  }
  const val = Function('"use strict"; return (' + expr + ');')();
  if (typeof val !== 'number' || !isFinite(val)) throw new Error('Calcul invalide');
  return Math.round(val * 100) / 100;
}

function evalCalc() {
  const inp = document.getElementById('calcExpr');
  if (!inp) return;
  try {
    const raw = inp.value.trim();
    if (!raw) return;
    const val = safeEvalFormula(raw);
    _calcLastVal = val;
    document.getElementById('calcOut').textContent = `${fmt(val)} DA`;
    _calcHistory.unshift({ expr: raw, val });
    if (_calcHistory.length > 6) _calcHistory.pop();
    renderCalcHist();
  } catch (e) {
    toast(e.message || 'Erreur dans la formule', true);
  }
}

function renderCalcHist() {
  const box = document.getElementById('calcHist');
  if (!box) return;
  box.innerHTML = _calcHistory.map((h, i) => `
    <div class="calc-hist-item" onclick="document.getElementById('calcExpr').value='${h.val}';_calcLastVal=${h.val};document.getElementById('calcOut').textContent='${fmt(h.val)} DA'">
      <span>${h.expr}</span><b>${fmt(h.val)}</b>
    </div>`).join('');
}

function calcInject() {
  if (document.getElementById('calcExpr')?.value.trim()) evalCalc();
  if (!_calcLastInput || !document.body.contains(_calcLastInput)) {
    return toast('Cliquez d\'abord dans un champ numérique (ex: Montant HT, Forfait...)', true);
  }
  _calcLastInput.value = _calcLastVal;
  _calcLastInput.dispatchEvent(new Event('input', { bubbles: true }));
  _calcLastInput.dispatchEvent(new Event('change', { bubbles: true }));
  toast(`Montant ${fmt(_calcLastVal)} DA appliqué !`);
}

function calcCopy() {
  if (document.getElementById('calcExpr')?.value.trim()) evalCalc();
  navigator.clipboard?.writeText(String(_calcLastVal));
  toast(`Copié : ${_calcLastVal}`);
}

// Make calculator draggable by its header
(function() {
  let dragging = false, ox = 0, oy = 0;
  document.addEventListener('mousedown', e => {
    const hdr = e.target.closest('#calcDragHdr');
    if (!hdr || e.target.tagName === 'BUTTON') return;
    const w = document.getElementById('calcWidget');
    const r = w.getBoundingClientRect();
    dragging = true; ox = e.clientX - r.left; oy = e.clientY - r.top;
    w.style.right = 'auto';
  });
  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const w = document.getElementById('calcWidget');
    w.style.left = Math.max(0, Math.min(window.innerWidth - 120, e.clientX - ox)) + 'px';
    w.style.top = Math.max(0, Math.min(window.innerHeight - 60, e.clientY - oy)) + 'px';
  });
  document.addEventListener('mouseup', () => { dragging = false; });
})();



// === V22 ENGINE: AUTHENTIFICATION SÉCURISÉE PAR TOKEN + MULTI-APPAREILS (PC / TABLETTE / MOBILE) ===
api = async function(url, method = 'GET', body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (SESSION.token) headers['Authorization'] = 'Bearer ' + SESSION.token;
  const opts = { method, headers, credentials: 'same-origin' };
  if (body !== null) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const data = await res.json();
  if (res.status === 401 && url !== '/api/login') {
    SESSION = { user: '', role: '', modules: [], token: '' };
    sessionStorage.removeItem('eht_session_v22');
    document.getElementById('loginOverlay').style.display = 'flex';
    throw new Error(data.error || 'Session expirée — reconnectez-vous');
  }
  if (!res.ok) throw new Error(data.error || 'Erreur serveur');
  return data;
};

doLogin = async function() {
  const u = document.getElementById('logUser').value;
  const p = document.getElementById('logPass').value;
  try {
    const res = await api('/api/login', 'POST', { utilisateur: u, mot_de_passe: p });
    SESSION = { user: res.utilisateur, role: res.role, modules: res.modules, token: res.token };
    sessionStorage.setItem('eht_session_v22', JSON.stringify(SESSION));
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('tbUserPill').textContent = `${SESSION.user} (${SESSION.role})`;
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.add('collapsed');
    await refreshBootstrap();
    renderSidebar();
    navTo('dashboard');
    toast(`Bienvenue ${SESSION.user}`);
  } catch (e) {
    document.getElementById('logErr').textContent = e.message;
  }
};

// Auto-collapse sidebar on mobile after clicking a menu item
const _origNavTo_v22 = navTo;
navTo = async function(viewId, extra = null) {
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar')?.classList.add('collapsed');
  }
  return await _origNavTo_v22(viewId, extra);
};

// Restore session on F5 refresh or popout window
window.addEventListener('DOMContentLoaded', async () => {
  try {
    const saved = sessionStorage.getItem('eht_session_v22');
    if (saved) {
      const s = JSON.parse(saved);
      if (s && s.token) {
        SESSION = s;
        document.getElementById('loginOverlay').style.display = 'none';
        document.getElementById('tbUserPill').textContent = `${SESSION.user} (${SESSION.role})`;
        if (window.innerWidth <= 768) document.getElementById('sidebar').classList.add('collapsed');
        await refreshBootstrap();
        renderSidebar();
        const sp = new URLSearchParams(window.location.search);
        await navTo(sp.get('view') || 'dashboard');
      }
    }
  } catch (e) {
    sessionStorage.removeItem('eht_session_v22');
    document.getElementById('loginOverlay').style.display = 'flex';
  }
});

async function showNetworkModal() {
  try {
    const info = await api('/api/server_info');
    const choice = await showModal({
      title: '🌐 Accès Multi-Appareils (PC, Tablettes & Téléphones)',
      message: `Partagez ce lien avec tous les employés connectés au même réseau Wi-Fi / LAN :\n\n🔗 Lien Réseau : ${info.url}\n💻 Lien Local (ce PC) : ${info.local_url}\n\nTous les appareils travaillent en temps réel sur la même base de données centrale (el_houda_trans.db).`,
      type: 'info',
      buttons: [
        { label: '📋 Copier le Lien Réseau', value: 'copy', cls: 'btn-success' },
        { label: 'Fermer', value: 'close', cls: 'btn-ghost' }
      ]
    });
    if (choice === 'copy') {
      navigator.clipboard?.writeText(info.url);
      toast(`Lien copié : ${info.url}`);
    }
  } catch (e) { toast(e.message, true); }
}



// === V27 ENGINE: STATUT FLOTTE (🟢 ACTIF / 🔴 ARRÊT) + STUDIO DE TABLEAUX & FILTRES MULTI-CRITÈRES ===
function renderFlotteStatutBadge(st) {
  const s = String(st || '').trim().toUpperCase();
  if (s === 'ACTIF') return '<span class="st-dot st-dot-ok">🟢 ACTIF</span>';
  if (s === 'ARRÊT' || s === 'ARRET') return '<span class="st-dot st-dot-err">🔴 ARRÊT</span>';
  if (s === 'EN PANNE') return '<span class="st-dot st-dot-err">🔴 EN PANNE</span>';
  if (s === 'EN MAINTENANCE') return '<span class="st-dot st-dot-warn">🟠 MAINTENANCE</span>';
  return `<span class="st-dot st-dot-muted">⚪ ${s || '-'}</span>`;
}

// Enhance Flotte KPI card to show 🟢 ACTIF vs 🔴 ARRÊT count
const _origViewFlotte_v27 = viewFlotte;
viewFlotte = async function() {
  await _origViewFlotte_v27();
  const nbAct = (_flList || []).filter(x => String(x.statut||'').toUpperCase() === 'ACTIF').length;
  const nbArr = (_flList || []).filter(x => String(x.statut||'').toUpperCase().startsWith('ARR')).length;
  const kpiGrid = document.querySelector('#mainView .kpi-grid');
  if (kpiGrid) {
    const kEl = document.createElement('div');
    kEl.className = 'kpi green';
    kEl.innerHTML = `<div class="k-lbl">État Flotte (Actif / Arrêt)</div><div class="k-val" style="font-size:18px">🟢 ${nbAct} &nbsp;/&nbsp; 🔴 ${nbArr}</div><div class="k-sub">En service vs À l'arrêt</div>`;
    kpiGrid.insertBefore(kEl, kpiGrid.firstChild);
  }
};

// === STUDIO DE TABLEAUX, FILTRES MULTI-CRITÈRES & IMPRESSIONS PERSONNALISÉES ===
const STUDIO_TABLES = {
  flotte: {
    label: '🏗️ Flotte Matériel', url: '/api/flotte', title: 'ÉTAT PERSONNALISÉ DE LA FLOTTE MATÉRIEL',
    cols: [
      { key: 'code', label: 'Code' },
      { key: 'statut', label: 'État (Actif/Arrêt)' },
      { key: 'propriete', label: 'Catégorie Propriété' },
      { key: 'proprietaire_nom', label: 'Propriétaire' },
      { key: 'immatriculation', label: 'Immatriculation' },
      { key: 'nom_complet', label: 'Nom / Marque' },
      { key: 'site_actuel', label: 'Site Actuel' },
      { key: 'date_assur', label: 'Fin Assurance' },
      { key: 'date_ct', label: 'Fin Contrôle Tech.' },
      { key: 'date_cabex', label: 'Fin CAB-EX' },
      { key: 'alerte_globale', label: 'Conformité' },
      { key: 'conso_total_da', label: 'Conso. (DA)', num: true }
    ]
  },
  stock: {
    label: '📦 Stock & Pièces (Nouveau)', url: '/api/stock', title: 'ÉTAT PERSONNALISÉ DU STOCK & PIÈCES',
    cols: [
      { key: 'code', label: 'Code' },
      { key: 'designation', label: 'Désignation' },
      { key: 'categorie', label: 'Catégorie' },
      { key: 'engin', label: 'Engin' },
      { key: 'zone', label: 'Zone' },
      { key: 'stock_initial', label: 'Stock Init.', num: true },
      { key: 'entrees', label: 'Entrées', num: true },
      { key: 'sorties', label: 'Sorties', num: true },
      { key: 'stock_final', label: 'Stock Final', num: true },
      { key: 'pu_da', label: 'P.U CUMP (DA)', num: true },
      { key: 'valeur_totale', label: 'Valeur (DA)', num: true },
      { key: 'alerte', label: 'Statut Stock' }
    ]
  },
  clients: {
    label: '🏢 Clients & Créances', url: '/api/clients', title: 'ÉTAT PERSONNALISÉ DES CLIENTS & CRÉANCES',
    cols: [
      { key: 'code', label: 'Code' },
      { key: 'nom', label: 'Client' },
      { key: 'total_debit', label: 'Total Débit (DA)', num: true },
      { key: 'total_credit', label: 'Encaissé (DA)', num: true },
      { key: 'solde', label: 'Solde Restant (DA)', num: true },
      { key: 'taux', label: 'Recouv. %', num: true },
      { key: 'statut', label: 'Statut' },
      { key: 'observation', label: 'Observation' }
    ]
  },
  fournisseurs: {
    label: '🏪 Fournisseurs', url: '/api/fournisseurs', title: 'ÉTAT PERSONNALISÉ DES FOURNISSEURS',
    cols: [
      { key: 'code_prefixe', label: 'Code' },
      { key: 'nom', label: 'Fournisseur' },
      { key: 'total_achats', label: 'Total Achats (DA)', num: true },
      { key: 'total_paye', label: 'Total Payé (DA)', num: true },
      { key: 'reste_a_payer', label: 'Reste à Payer (DA)', num: true },
      { key: 'avoir', label: 'Avoir (DA)', num: true },
      { key: 'br_non_payes', label: 'BR Non Payés', num: true }
    ]
  },
  sous_traitants: {
    label: '🤝 Sous-Traitants', url: '/api/sous_traitants', title: 'ÉTAT PERSONNALISÉ DES SOUS-TRAITANTS',
    cols: [
      { key: 'code', label: 'Code' },
      { key: 'nom', label: 'Sous-Traitant' },
      { key: 'total_prestations', label: 'Prestations (DA)', num: true },
      { key: 'total_reglements', label: 'Règlements (DA)', num: true },
      { key: 'reste_a_payer', label: 'Reste à Payer (DA)', num: true },
      { key: 'avoir', label: 'Avance (DA)', num: true },
      { key: 'statut', label: 'Statut' },
      { key: 'observation', label: 'Observation' }
    ]
  },
  rh: {
    label: '👥 Personnel RH', url: '/api/rh', title: 'LISTE PERSONNALISÉE DU PERSONNEL RH',
    cols: [
      { key: 'matricule', label: 'Matricule' },
      { key: 'nom', label: 'Nom' },
      { key: 'prenom', label: 'Prénom' },
      { key: 'poste', label: 'Poste / Métier' },
      { key: 'site_actuel', label: 'Site Actuel' },
      { key: 'engin_affecte', label: 'Engin Affecté' },
      { key: 'compte_cnas', label: 'Compte CNAS' },
      { key: 'num_cnas', label: 'N° CNAS' },
      { key: 'telephone', label: 'Téléphone' },
      { key: 'statut', label: 'Statut' }
    ]
  },
  paie: {
    label: '💰 Paie Mensuelle', url: '/api/paie', title: 'ÉTAT PERSONNALISÉ DE LA PAIE MENSUELLE',
    cols: [
      { key: 'mois', label: 'Mois' },
      { key: 'categorie', label: 'Catégorie' },
      { key: 'nom', label: 'Nom' },
      { key: 'prenom', label: 'Prénom' },
      { key: 'fonction', label: 'Fonction' },
      { key: 'sal_mensuel', label: 'Sal. Mensuel', num: true },
      { key: 'jours_p', label: 'Jours P', num: true },
      { key: 'net_a_payer', label: 'Net à Payer (DA)', num: true },
      { key: 'rib_ccp', label: 'RIB / CCP' },
      { key: 'compte_cnas', label: 'CNAS' }
    ]
  },
  contrats: {
    label: '📑 Contrats Clients', url: '/api/contrats', title: 'REGISTRE PERSONNALISÉ DES CONTRATS CLIENTS',
    cols: [
      { key: 'code', label: 'Code' },
      { key: 'client', label: 'Client' },
      { key: 'materiel', label: 'Matériel' },
      { key: 'num_contrat', label: 'N° Contrat / BC' },
      { key: 'date_debut', label: 'Début' },
      { key: 'date_fin', label: 'Fin' },
      { key: 'jours_restants', label: 'Jours Rest.', num: true },
      { key: 'statut', label: 'Statut' },
      { key: 'site', label: 'Site' },
      { key: 'sous_traitant', label: 'Propre / S-T' }
    ]
  },
  factures: {
    label: '🧾 Factures Clients', url: '/api/factures', title: 'ÉTAT PERSONNALISÉ DES FACTURES CLIENTS',
    cols: [
      { key: 'num_facture', label: 'N° Facture' },
      { key: 'date_facture', label: 'Date' },
      { key: 'client', label: 'Client' },
      { key: 'lieu_site', label: 'Site / Projet' },
      { key: 'montant_ht', label: 'Montant HT (DA)', num: true },
      { key: 'montant_tva', label: 'TVA (DA)', num: true },
      { key: 'retenue_garantie', label: 'Ret. Gar. (DA)', num: true },
      { key: 'net_a_payer', label: 'Net à Payer (DA)', num: true },
      { key: 'statut', label: 'Statut' }
    ]
  },
  om: {
    label: '🚗 Ordres de Mission (OM)', url: '/api/om', title: 'REGISTRE PERSONNALISÉ DES ORDRES DE MISSION',
    cols: [
      { key: 'num_om', label: 'N° OM' },
      { key: 'date_le', label: 'Date' },
      { key: 'nom_prenom', label: 'Nom & Prénom' },
      { key: 'profession', label: 'Profession' },
      { key: 'destination', label: 'Destination' },
      { key: 'accompagne', label: 'Accompagné de' },
      { key: 'moyen_transport', label: 'Véhicule' },
      { key: 'matricule', label: 'Matricule' },
      { key: 'num_bs_lie', label: 'N° BS Lié' }
    ]
  }
};

let _stCurKey = 'flotte';
let _stData = [];
let _stCols = [];   // [{key, label, num, on}]
let _stRules = [];  // [{id, colKey, mode:'multi'|'contains'|'not_contains'|'gte'|'lte', values:[], text:''}]

const _origViewImpressions_v27 = viewImpressions;
viewImpressions = async function() {
  await _origViewImpressions_v27();
  const main = document.getElementById('mainView');
  const hdr = main.querySelector('.view-header');
  const studioWrap = document.createElement('div');
  studioWrap.id = 'tableStudioContainer';
  studioWrap.className = 'studio-box';

  const allowedKeys = Object.keys(STUDIO_TABLES).filter(k => SESSION.modules.includes(k));
  if (!allowedKeys.length) return;
  if (!allowedKeys.includes(_stCurKey)) _stCurKey = allowedKeys[0];

  studioWrap.innerHTML = `
    <h3 style="margin:0 0 10px;font-size:16px;color:var(--navy);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <span>🎛️ Studio de Tableaux, Filtres Multi-Critères &amp; Impressions Personnalisées</span>
      <div class="actions">
        <button class="btn btn-gold btn-sm" onclick="studioPrintA4()">🖨️ Imprimer / PDF A4</button>
        <button class="btn btn-success btn-sm" onclick="studioExportCSV()">⬇️ Exporter Excel (CSV)</button>
      </div>
    </h3>
    <div class="form-grid" style="background:#F9FAFB;padding:10px;border-radius:8px;border:1px solid var(--border)">
      <div><label>1. CHOISIR LE TABLEAU *</label>
        <select id="stTableSel" onchange="studioLoadTable(this.value)">
          ${allowedKeys.map(k => `<option value="${k}" ${k===_stCurKey?'selected':''}>${STUDIO_TABLES[k].label}</option>`).join('')}
        </select>
      </div>
      <div style="grid-column:span 2"><label>TITRE DU DOCUMENT À IMPRIMER</label><input type="text" id="stDocTitle"></div>
      <div><label>ORIENTATION A4</label>
        <select id="stOrient"><option value="landscape">Paysage (Recommandé)</option><option value="portrait">Portrait</option></select>
      </div>
      <div><label>TAILLE POLICE</label>
        <select id="stFontSize"><option value="9.5px">Compact (9.5px)</option><option value="11px" selected>Normal (11px)</option><option value="12.5px">Grand (12.5px)</option></select>
      </div>
      <div style="display:flex;align-items:end">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;font-size:12px"><input type="checkbox" id="stShowTotals" checked style="width:auto"> Afficher ligne Totaux</label>
      </div>
    </div>

    <div style="margin-bottom:12px">
      <div style="font-size:11.5px;font-weight:800;color:var(--navy);display:flex;align-items:center;justify-content:space-between">
        <span>2. COLONNES À AFFICHER &amp; ORDRE (Cochez / Déplacez ◀ ▶) :</span>
        <span>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_stCols.forEach(c=>c.on=true);studioRenderCols();studioRenderPreview()">Tout cocher</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_stCols.forEach((c,i)=>c.on=(i<4));studioRenderCols();studioRenderPreview()">Essentiel</button>
        </span>
      </div>
      <div id="stColsBox" class="studio-cols"></div>
    </div>

    <div style="margin-bottom:12px">
      <div style="font-size:11.5px;font-weight:800;color:var(--navy);display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span>3. FILTRES MULTI-COLONNES &amp; MULTI-CHOIX (Ajoutez autant de filtres et de choix par colonne que vous voulez) :</span>
        <div class="actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="studioAddFilter()">➕ Ajouter un Filtre</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="_stRules=[];studioRenderRules();studioRenderPreview()">🗑️ Effacer Filtres</button>
        </div>
      </div>
      <div id="stRulesBox"></div>
    </div>

    <div style="font-size:12px;font-weight:700;color:var(--navy);margin-bottom:6px" id="stPreviewInfo"></div>
    <div class="tbl-wrap" style="max-height:360px"><table class="dt" id="stPreviewTbl"><thead></thead><tbody></tbody></table></div>
  `;

  hdr.insertAdjacentElement('afterend', studioWrap);
  await studioLoadTable(_stCurKey);
};

async function studioLoadTable(key) {
  _stCurKey = key;
  const spec = STUDIO_TABLES[key];
  if (!spec) return;
  document.getElementById('stDocTitle').value = spec.title;
  _stCols = spec.cols.map(c => ({ ...c, on: true }));
  _stRules = [];
  _stData = await api(spec.url);
  studioRenderCols();
  studioRenderRules();
  studioRenderPreview();
}

function studioRenderCols() {
  const box = document.getElementById('stColsBox');
  if (!box) return;
  box.innerHTML = _stCols.map((c, i) => `
    <div class="studio-col-chip ${c.on?'on':''}">
      <input type="checkbox" ${c.on?'checked':''} style="width:auto;margin:0" onchange="_stCols[${i}].on=this.checked;studioRenderCols();studioRenderPreview()">
      <span>${c.label}</span>
      ${i > 0 ? `<button type="button" title="Déplacer à gauche" onclick="studioMoveCol(${i},-1)">◀</button>` : ''}
      ${i < _stCols.length - 1 ? `<button type="button" title="Déplacer à droite" onclick="studioMoveCol(${i},1)">▶</button>` : ''}
    </div>`).join('');
}

function studioMoveCol(idx, dir) {
  const ni = idx + dir;
  if (ni < 0 || ni >= _stCols.length) return;
  const tmp = _stCols[idx];
  _stCols[idx] = _stCols[ni];
  _stCols[ni] = tmp;
  studioRenderCols();
  studioRenderPreview();
}

function studioAddFilter() {
  const defaultCol = _stCols[0]?.key || '';
  _stRules.push({ id: Date.now() + Math.random(), colKey: defaultCol, mode: 'multi', values: [], text: '' });
  studioRenderRules();
}

function studioRenderRules() {
  const box = document.getElementById('stRulesBox');
  if (!box) return;
  if (!_stRules.length) {
    box.innerHTML = '<div style="font-size:11.5px;color:var(--muted);padding:4px 0">Aucun filtre actif — toutes les lignes sont affichées. Cliquez sur <b>➕ Ajouter un Filtre</b> pour filtrer par plusieurs colonnes ou plusieurs choix.</div>';
    return;
  }
  box.innerHTML = _stRules.map((r, ri) => {
    const colOpts = _stCols.map(c => `<option value="${c.key}" ${c.key===r.colKey?'selected':''}>${c.label}</option>`).join('');
    let valCtrl = '';
    if (r.mode === 'multi') {
      const uniq = [...new Set(_stData.map(row => String(row[r.colKey] ?? '').trim() || '(Vide)'))].sort((a,b) => a.localeCompare(b, 'fr', { numeric: true }));
      valCtrl = `<div class="flt-vals">${uniq.slice(0, 120).map(v => {
        const chk = r.values.includes(v) ? 'checked' : '';
        const safeV = v.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `<label class="flt-val-lbl"><input type="checkbox" ${chk} onchange="studioToggleRuleVal(${ri}, '${safeV}', this.checked)"> ${v}</label>`;
      }).join('')}</div>`;
    } else {
      valCtrl = `<input type="text" style="margin-top:6px" value="${String(r.text||'').replace(/"/g,'&quot;')}" placeholder="Saisir la valeur..." oninput="_stRules[${ri}].text=this.value;studioRenderPreview()">`;
    }
    return `<div class="flt-rule">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select style="width:200px" onchange="_stRules[${ri}].colKey=this.value;_stRules[${ri}].values=[];studioRenderRules();studioRenderPreview()">${colOpts}</select>
        <select style="width:210px" onchange="_stRules[${ri}].mode=this.value;_stRules[${ri}].values=[];studioRenderRules();studioRenderPreview()">
          <option value="multi" ${r.mode==='multi'?'selected':''}>Choix Multiples (Cases à cocher)</option>
          <option value="contains" ${r.mode==='contains'?'selected':''}>Contient (Texte)</option>
          <option value="not_contains" ${r.mode==='not_contains'?'selected':''}>Ne contient pas</option>
          <option value="gte" ${r.mode==='gte'?'selected':''}>Supérieur ou égal (&gt;=)</option>
          <option value="lte" ${r.mode==='lte'?'selected':''}>Inférieur ou égal (&lt;=)</option>
        </select>
        ${r.mode==='multi' ? `<span style="font-size:11px;color:var(--navy);font-weight:700">${r.values.length} choix sélectionné(s)</span>` : ''}
        <button type="button" class="btn btn-danger btn-sm" style="margin-left:auto" onclick="_stRules.splice(${ri},1);studioRenderRules();studioRenderPreview()">✕ Supprimer</button>
      </div>
      ${valCtrl}
    </div>`;
  }).join('');
}

function studioToggleRuleVal(ri, val, checked) {
  const r = _stRules[ri];
  if (!r) return;
  if (checked && !r.values.includes(val)) r.values.push(val);
  if (!checked) r.values = r.values.filter(x => x !== val);
  studioRenderRules();
  studioRenderPreview();
}

function studioGetFilteredRows() {
  return _stData.filter(row => {
    for (const r of _stRules) {
      const raw = row[r.colKey];
      const strVal = String(raw ?? '').trim() || '(Vide)';
      if (r.mode === 'multi') {
        if (r.values.length > 0 && !r.values.includes(strVal)) return false;
      } else if (r.mode === 'contains') {
        if (r.text && !smartMatch(strVal, r.text)) return false;
      } else if (r.mode === 'not_contains') {
        if (r.text && smartMatch(strVal, r.text)) return false;
      } else if (r.mode === 'gte') {
        if (r.text !== '' && Number(raw || 0) < Number(r.text)) return false;
      } else if (r.mode === 'lte') {
        if (r.text !== '' && Number(raw || 0) > Number(r.text)) return false;
      }
    }
    return true;
  });
}

function studioFormatCell(col, val) {
  if (col.key === 'statut' && _stCurKey === 'flotte') return renderFlotteStatutBadge(val);
  if (col.num) return fmt(val);
  return String(val ?? '');
}

function studioRenderPreview() {
  const cols = _stCols.filter(c => c.on);
  const rows = studioGetFilteredRows();
  const info = document.getElementById('stPreviewInfo');
  if (info) info.textContent = `Aperçu en direct : ${rows.length} / ${_stData.length} lignes | ${cols.length} colonne(s) sélectionnée(s)`;
  const tbl = document.getElementById('stPreviewTbl');
  if (!tbl) return;
  tbl.dataset.sortInit = '';
  tbl.querySelector('thead').innerHTML = `<tr>${cols.map(c => `<th class="${c.num?'num':''}">${c.label}</th>`).join('')}</tr>`;
  tbl.querySelector('tbody').innerHTML = rows.map(r =>
    `<tr>${cols.map(c => `<td class="${c.num?'num':''}">${studioFormatCell(c, r[c.key])}</td>`).join('')}</tr>`
  ).join('') || `<tr><td colspan="${cols.length||1}" class="ctr">Aucune ligne ne correspond aux filtres choisis.</td></tr>`;
}

function studioPrintA4() {
  const cols = _stCols.filter(c => c.on);
  if (!cols.length) return toast('Sélectionnez au moins une colonne', true);
  const rows = studioGetFilteredRows();
  const title = document.getElementById('stDocTitle')?.value || 'ÉTAT PERSONNALISÉ';
  const orient = document.getElementById('stOrient')?.value || 'landscape';
  const fsize = document.getElementById('stFontSize')?.value || '11px';
  const showTot = !!document.getElementById('stShowTotals')?.checked;

  const fltSummary = _stRules.map(r => {
    const cl = _stCols.find(c => c.key === r.colKey)?.label || r.colKey;
    if (r.mode === 'multi' && r.values.length) return `${cl} ∈ [${r.values.join(', ')}]`;
    if (r.text) return `${cl} (${r.mode}) ${r.text}`;
    return '';
  }).filter(Boolean).join(' &nbsp;|&nbsp; ');

  let totRowHtml = '';
  if (showTot && cols.some(c => c.num)) {
    totRowHtml = '<tr style="background:#EEF2FF;font-weight:800">' + cols.map((c, idx) => {
      if (idx === 0) return `<td>TOTAL (${rows.length})</td>`;
      if (c.num) {
        const s = rows.reduce((acc, r) => acc + Number(r[c.key] || 0), 0);
        return `<td class="num">${fmt(s)}</td>`;
      }
      return '<td></td>';
    }).join('') + '</tr>';
  }

  const bodyHtml = rows.map(r => `<tr>${cols.map(c => {
    let v = c.num ? fmt(r[c.key]) : String(r[c.key] ?? '');
    if (c.key === 'statut' && _stCurKey === 'flotte') {
      const s = String(r[c.key]||'').toUpperCase();
      v = s === 'ACTIF' ? '🟢 ACTIF' : (s.startsWith('ARR') ? '🔴 ARRÊT' : s);
    }
    return `<td class="${c.num?'num':''}">${v}</td>`;
  }).join('')}</tr>`).join('');

  const w = window.open('', '_blank', 'width=1050,height=780');
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${title}</title>
<style>
  @page { size: A4 ${orient}; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 14px; background: #f3f4f6; }
  .sheet { background: #fff; margin: 0 auto; padding: 10mm; box-shadow: 0 2px 14px rgba(0,0,0,0.12); }
  .no-print { text-align: center; margin-bottom: 12px; }
  .no-print button { background: #1B263B; color: #fff; border: none; padding: 9px 22px; border-radius: 6px; font-size: 13.5px; font-weight: 700; cursor: pointer; margin: 0 5px; }
  .lh { display: flex; align-items: center; border-bottom: 2.5px solid #1B263B; padding-bottom: 8px; margin-bottom: 10px; }
  .lh img { width: 74px; height: 74px; object-fit: contain; margin-right: 12px; }
  .lh-t { flex: 1; text-align: center; }
  .lh-t h1 { margin: 0; font-size: 18px; color: #1B263B; }
  .lh-t .sub { color: #5C2434; font-weight: 700; font-size: 10px; }
  .doc-title { background: #1B263B; color: #fff; text-align: center; padding: 7px; font-size: 13px; font-weight: 700; margin-bottom: 8px; }
  .meta { font-size: 10.5px; margin-bottom: 8px; color: #374151; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: ${fsize}; }
  th { background: #1B263B; color: #fff; padding: 6px 5px; border: 1px solid #1B263B; text-align: left; }
  td { border: 1px solid #d1d5db; padding: 5px; }
  tr:nth-child(even) td { background: #f9fafb; }
  .num { text-align: right; white-space: nowrap; }
  .sigs { display: flex; justify-content: space-between; gap: 12px; margin-top: 22px; }
  .sig { flex: 1; border: 1px solid #9ca3af; min-height: 62px; text-align: center; font-size: 10.5px; font-weight: 700; }
  .sig div { background: #f4f5f7; padding: 4px; border-bottom: 1px solid #d1d5db; color: #1B263B; }
  @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">🖨️ IMPRIMER / PDF A4</button><button style="background:#6b7280" onclick="window.close()">FERMER</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>SARL EL HOUDA TRANS</h1><div class="sub">LOCATION MATÉRIEL — GÉNIE CIVIL ET MANUTENTION — TERRASSEMENT &amp; MAINTENANCE INDUSTRIELLE</div></div></div>
    <div class="doc-title">${title}</div>
    <div class="meta">Date d'édition : ${new Date().toLocaleDateString('fr-FR')} &nbsp;|&nbsp; Lignes : ${rows.length} ${fltSummary ? ' &nbsp;|&nbsp; Filtres : ' + fltSummary : ''}</div>
    <table><thead><tr>${cols.map(c => `<th class="${c.num?'num':''}">${c.label}</th>`).join('')}</tr></thead><tbody>${bodyHtml}${totRowHtml}</tbody></table>
    <div class="sigs"><div class="sig"><div>ÉTABLI PAR</div></div><div class="sig"><div>VISA SERVICE</div></div><div class="sig"><div>LA DIRECTION</div></div></div>
  </div>
</body></html>`);
  w.document.close();
}

function studioExportCSV() {
  const cols = _stCols.filter(c => c.on);
  if (!cols.length) return toast('Sélectionnez au moins une colonne', true);
  const rows = studioGetFilteredRows();
  const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    cols.map(c => escCsv(c.label)).join(';'),
    ...rows.map(r => cols.map(c => escCsv(r[c.key])).join(';'))
  ];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Export_${_stCurKey}_EL_HOUDA.csv`;
  a.click();
  toast(`Export CSV téléchargé (${rows.length} lignes)`);
}



// === V35 ENGINE: UNIVERSAL ACTIVE ROW HIGHLIGHTING ACROSS ALL TABLES ===
(function() {
  document.addEventListener('click', function(e) {
    const tr = e.target.closest('table.dt tbody tr');
    if (!tr) return;
    const tbody = tr.parentElement;
    if (!tbody) return;
    // Ignore empty placeholder rows (single cell with colspan)
    if (tr.children.length === 1 && tr.children[0].hasAttribute('colspan')) return;
    tbody.querySelectorAll('tr.row-active').forEach(r => r.classList.remove('row-active'));
    tr.classList.add('row-active');
  }, true);
})();



// === V42 ENGINE: SORTIES CUMULÉES (DEPUIS 28/11/2026) + FILTRE PÉRIODE + GRAPHIQUES BARRES & DONUT ===
(function() {
  const st = document.createElement('style');
  st.textContent = `
    .v42-card { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px; margin:14px 0; box-shadow:0 1px 3px rgba(15,23,42,.05); }
    .v42-hdr { display:flex; flex-wrap:wrap; gap:8px; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:10px; margin-bottom:12px; }
    .v42-hdr h3 { margin:0; font-size:15px; color:#0f172a; display:flex; align-items:center; gap:6px; }
    .v42-ctrl { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-size:12px; }
    .v42-ctrl input[type="date"] { padding:4px 7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; }
    .v42-btn { padding:5px 9px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; border-radius:6px; cursor:pointer; font-size:11.5px; font-weight:600; }
    .v42-btn.active { background:#1d4ed8; color:#fff; border-color:#1d4ed8; }
    .v42-btn:hover:not(.active) { background:#e2e8f0; }
    .v42-charts { display:grid; grid-template-columns:1.4fr 1fr; gap:14px; align-items:stretch; }
    @media (max-width: 980px) { .v42-charts { grid-template-columns:1fr; } }
    .v42-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; }
    .v42-box h4 { margin:0 0 10px 0; font-size:13px; color:#1e3a5f; display:flex; justify-content:space-between; align-items:center; }
    .v42-bars { display:flex; align-items:flex-end; gap:8px; height:210px; padding:20px 6px 4px 6px; overflow-x:auto; border-bottom:2px solid #cbd5e1; }
    .v42-bar-col { flex:1; min-width:48px; max-width:90px; display:flex; flex-direction:column; align-items:center; height:100%; justify-content:flex-end; }
    .v42-bar-val { font-size:10px; font-weight:700; color:#0f172a; margin-bottom:4px; text-align:center; white-space:nowrap; }
    .v42-bar-fill { width:72%; background:linear-gradient(180deg, #f59e0b 0%, #d97706 100%); border-radius:6px 6px 0 0; min-height:6px; transition:height .35s ease; }
    .v42-bar-lbl { font-size:10.5px; font-weight:600; color:#475569; margin-top:6px; text-align:center; white-space:nowrap; }
    .v42-donut-wrap { display:flex; flex-wrap:wrap; gap:14px; align-items:center; justify-content:center; }
    .v42-legend { flex:1; min-width:170px; display:flex; flex-direction:column; gap:5px; font-size:11.5px; }
    .v42-leg-row { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:3px 6px; background:#fff; border-radius:5px; border:1px solid #e2e8f0; }
    .v42-dot { width:10px; height:10px; border-radius:3px; flex-shrink:0; }
  `;
  document.head.appendChild(st);

  const _PALETTE = ['#2563eb','#f59e0b','#10b981','#ef4444','#8b5cf6','#06b6d4','#ec4899','#64748b'];
  let _v42State = { date_from: '2026-11-28', date_to: '', group: 'month', pieMode: 'site', lastData: null };

  const _origViewDash_v42 = viewDashboard;
  viewDashboard = async function() {
    await _origViewDash_v42();
    const grid = document.querySelector('#mainView .kpi-grid');
    if (grid && !document.getElementById('v42SortiesCard')) {
      const panel = document.createElement('div');
      panel.id = 'v42SortiesCard';
      panel.className = 'v42-card';
      panel.innerHTML = `
        <div class="v42-hdr">
          <h3>📊 Suivi Cumulé &amp; Graphiques des Sorties Stock (BS)</h3>
          <div class="v42-ctrl">
            <button type="button" class="v42-btn active" id="v42PreNew" onclick="setV42Preset('new')">🆕 Depuis 28/11/2026</button>
            <button type="button" class="v42-btn" id="v42PreMonth" onclick="setV42Preset('month')">📅 Ce Mois</button>
            <button type="button" class="v42-btn" id="v42PreYear" onclick="setV42Preset('year')">📆 Année 2026</button>
            <button type="button" class="v42-btn" id="v42PreAll" onclick="setV42Preset('all')">♾️ Tout</button>
            <span style="color:#64748b;margin-left:4px">Du:</span>
            <input type="date" id="v42Du" value="${_v42State.date_from}" onchange="loadV42Sorties()">
            <span style="color:#64748b">Au:</span>
            <input type="date" id="v42Au" value="${_v42State.date_to}" onchange="loadV42Sorties()">
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px">
          <div id="v42Summary" style="font-size:13px;font-weight:700;color:#92400e;background:#fffbeb;border:1px solid #fde68a;padding:6px 12px;border-radius:8px">
            Chargement...
          </div>
          <div class="v42-ctrl">
            <span style="color:#475569;font-weight:600">Regrouper par :</span>
            <button type="button" class="v42-btn ${_v42State.group==='week'?'active':''}" id="v42GrpWeek" onclick="setV42Group('week')">Semaines</button>
            <button type="button" class="v42-btn ${_v42State.group==='month'?'active':''}" id="v42GrpMonth" onclick="setV42Group('month')">Mois</button>
            <button type="button" class="v42-btn ${_v42State.group==='year'?'active':''}" id="v42GrpYear" onclick="setV42Group('year')">Années</button>
          </div>
        </div>
        <div class="v42-charts">
          <div class="v42-box">
            <h4><span>📈 Évolution de la Valeur des Sorties (DA)</span><span id="v42BarSub" style="font-size:11px;color:#64748b;font-weight:500"></span></h4>
            <div id="v42BarChart"></div>
          </div>
          <div class="v42-box">
            <h4>
              <span>🍩 Répartition des Sorties</span>
              <span>
                <button type="button" class="v42-btn active" id="v42PieSite" style="padding:2px 7px;font-size:10.5px" onclick="setV42PieMode('site')">Par Site</button>
                <button type="button" class="v42-btn" id="v42PieEngin" style="padding:2px 7px;font-size:10.5px" onclick="setV42PieMode('engin')">Par Engin</button>
              </span>
            </h4>
            <div id="v42DonutChart"></div>
          </div>
        </div>
      `;
      grid.insertAdjacentElement('afterend', panel);
      await loadV42Sorties();
    }
  };

  window.setV42Preset = function(mode) {
    ['v42PreNew','v42PreMonth','v42PreYear','v42PreAll'].forEach(id => document.getElementById(id)?.classList.remove('active'));
    const du = document.getElementById('v42Du');
    const au = document.getElementById('v42Au');
    if (mode === 'new') {
      document.getElementById('v42PreNew')?.classList.add('active');
      if (du) du.value = '2026-11-28'; if (au) au.value = '';
    } else if (mode === 'month') {
      document.getElementById('v42PreMonth')?.classList.add('active');
      const now = new Date();
      const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0');
      if (du) du.value = `${y}-${m}-01`; if (au) au.value = '';
    } else if (mode === 'year') {
      document.getElementById('v42PreYear')?.classList.add('active');
      if (du) du.value = '2026-01-01'; if (au) au.value = '2026-12-31';
    } else {
      document.getElementById('v42PreAll')?.classList.add('active');
      if (du) du.value = ''; if (au) au.value = '';
    }
    loadV42Sorties();
  };

  window.setV42Group = function(grp) {
    _v42State.group = grp;
    ['Week','Month','Year'].forEach(k => {
      document.getElementById('v42Grp' + k)?.classList.toggle('active', k.toLowerCase() === grp);
    });
    loadV42Sorties();
  };

  window.setV42PieMode = function(mode) {
    _v42State.pieMode = mode;
    document.getElementById('v42PieSite')?.classList.toggle('active', mode === 'site');
    document.getElementById('v42PieEngin')?.classList.toggle('active', mode === 'engin');
    if (_v42State.lastData) renderV42Donut(_v42State.lastData);
  };

  window.loadV42Sorties = async function() {
    const dFrom = document.getElementById('v42Du')?.value || '';
    const dTo = document.getElementById('v42Au')?.value || '';
    _v42State.date_from = dFrom;
    _v42State.date_to = dTo;
    try {
      const data = await api(`/api/analytics/sorties?date_from=${encodeURIComponent(dFrom)}&date_to=${encodeURIComponent(dTo)}&group=${encodeURIComponent(_v42State.group)}`);
      _v42State.lastData = data;

      // Sync the top KPI card live with the selected period
      const kpiCard = document.getElementById('v40KpiSorties');
      if (kpiCard) {
        const lblPeriod = dFrom ? `Depuis ${dFrom.split('-').reverse().join('/')}${dTo ? ' au ' + dTo.split('-').reverse().join('/') : ''}` : 'Toutes périodes';
        kpiCard.innerHTML = `
          <div class="k-lbl" style="color:#92400e">Sorties Cumulées (${lblPeriod})</div>
          <div class="k-val" style="color:#b45309">${fmt(data.total_val || 0)} DA</div>
          <div class="k-sub">${data.nb_bs || 0} BS • ${data.nb_lignes || 0} sorties comptabilisées</div>
        `;
      }

      const sumEl = document.getElementById('v42Summary');
      if (sumEl) {
        const pTxt = dFrom ? `Du ${dFrom.split('-').reverse().join('/')} ${dTo ? 'au ' + dTo.split('-').reverse().join('/') : 'à ce jour'}` : 'Historique complet';
        sumEl.innerHTML = `💰 Valeur Cumulée (${pTxt}) : <span style="font-size:15px;color:#b45309">${fmt(data.total_val)} DA</span> &nbsp;|&nbsp; 📦 ${data.nb_bs} BS (${data.nb_lignes} lignes)`;
      }
      renderV42Bars(data);
      renderV42Donut(data);
    } catch (e) {
      const sumEl = document.getElementById('v42Summary');
      if (sumEl) sumEl.textContent = 'Erreur chargement analytique: ' + e.message;
    }
  };

  function renderV42Bars(data) {
    const el = document.getElementById('v42BarChart');
    const sub = document.getElementById('v42BarSub');
    if (!el) return;
    const series = data.series || [];
    if (sub) sub.textContent = `${series.length} période(s)`;
    if (!series.length) {
      el.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:40px 10px;font-size:12.5px">Aucune sortie enregistrée sur cette période</div>';
      return;
    }
    const maxV = Math.max(...series.map(s => Number(s.val || 0)), 1);
    el.innerHTML = `<div class="v42-bars">${series.map(s => {
      const pct = Math.max(4, Math.round((Number(s.val || 0) / maxV) * 100));
      const shortVal = s.val >= 1000000 ? (s.val/1000000).toFixed(2) + 'M' : (s.val >= 1000 ? Math.round(s.val/1000) + 'k' : fmt(s.val));
      return `
        <div class="v42-bar-col" title="${s.label} : ${fmt(s.val)} DA (${s.nb_bs} BS, ${s.nb_lignes} lignes)">
          <div class="v42-bar-val">${shortVal}</div>
          <div class="v42-bar-fill" style="height:${pct}%"></div>
          <div class="v42-bar-lbl">${s.label}</div>
        </div>`;
    }).join('')}</div>`;
  }

  function renderV42Donut(data) {
    const el = document.getElementById('v42DonutChart');
    if (!el) return;
    const items = (_v42State.pieMode === 'engin' ? data.by_engin : data.by_site) || [];
    if (!items.length || !data.total_val) {
      el.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:40px 10px;font-size:12.5px">Aucune donnée valorisée sur cette période</div>';
      return;
    }
    const r = 64, cx = 80, cy = 80, circ = 2 * Math.PI * r;
    let offset = 0;
    const circles = items.map((it, idx) => {
      const dash = (it.pct / 100) * circ;
      const c = `<circle r="${r}" cx="${cx}" cy="${cy}" fill="transparent" stroke="${_PALETTE[idx % _PALETTE.length]}" stroke-width="24" stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${it.label}: ${fmt(it.val)} DA (${it.pct}%)</title></circle>`;
      offset += dash;
      return c;
    }).join('');

    const legend = items.map((it, idx) => `
      <div class="v42-leg-row">
        <div style="display:flex;align-items:center;gap:6px;overflow:hidden">
          <span class="v42-dot" style="background:${_PALETTE[idx % _PALETTE.length]}"></span>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px" title="${it.label}">${it.label}</span>
        </div>
        <div style="white-space:nowrap;font-weight:700;color:#0f172a">${it.pct}% <span style="font-weight:500;color:#64748b">(${fmt(it.val)})</span></div>
      </div>`).join('');

    el.innerHTML = `
      <div class="v42-donut-wrap">
        <svg width="160" height="160" viewBox="0 0 160 160">
          <circle r="${r}" cx="${cx}" cy="${cy}" fill="transparent" stroke="#e2e8f0" stroke-width="24"/>
          ${circles}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">TOTAL</text>
          <text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">${data.total_val >= 1000000 ? (data.total_val/1000000).toFixed(2)+'M' : fmt(data.total_val)}</text>
        </svg>
        <div class="v42-legend">${legend}</div>
      </div>`;
  }
})();



// === V48 ENGINE: SUPPRESSION SÉCURISÉE DES BONS (BR, BS, BC, OM, FACTURES) RÉSERVÉE AU DIRECTEUR ===
(function() {
  function _isDirectorV48() {
    try {
      return typeof SESSION !== 'undefined' && SESSION && (SESSION.role === 'DIRECTEUR' || SESSION.role === 'DIRECTION_GENERALE');
    } catch (e) { return false; }
  }

  window.openDeleteDocModal_v48 = function(docType, ref, label, onSuccess) {
    if (!_isDirectorV48()) return toast('Accès refusé : réservé au DIRECTEUR uniquement', true);
    if (!ref) return toast(`Sélectionnez d'abord un document (${docType}) dans la liste à gauche`, true);

    const impactMap = {
      BR: '• Les entrées de ce BR seront retirées du stock et le CUMP sera recalculé automatiquement.<br>• Le statut du BC lié sera mis à jour automatiquement (EN ATTENTE / REÇU PARTIEL).<br>• Tout paiement espèces auto-généré pour ce BR sera supprimé.',
      BS: '• Toutes les quantités sorties dans ce BS seront restituées automatiquement au stock.<br>• La valeur des sorties cumulées du Tableau de Bord sera recalculée.',
      BC: '• Le Bon de Commande sera supprimé définitivement (sans affecter le stock physique).',
      OM: '• L\'Ordre de Mission sera supprimé définitivement de l\'historique.',
      FACTURE: '• La facture sera supprimée et déliée du Pointage Clients (qui repassera EN ATTENTE).<br>• Les documents joints manuellement à cette facture seront supprimés.'
    };

    document.getElementById('v48DelModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v48DelModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.65);z-index:10100;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:18px;width:480px;max-width:96vw;box-shadow:0 24px 55px rgba(0,0,0,.35);border-top:4px solid #dc2626">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h3 style="margin:0;font-size:15px;color:#991b1b">🗑️ Supprimer ${docType} : ${label || ref}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v48DelModal').remove()">✕</button>
        </div>
        <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px;font-size:12px;color:#7f1d1d;line-height:1.5;margin-bottom:12px">
          <b>🛡️ Contrôle Intégrité Stock &amp; Comptabilité (Directeur) :</b><br>
          ${impactMap[docType] || 'Ce document sera supprimé définitivement.'}
        </div>
        <div style="font-size:12px;margin-bottom:12px">
          <label style="font-weight:700;color:#334155">Motif de suppression (enregistré dans le Journal d'Audit) :</label>
          <input type="text" id="v48DelMotif" value="ERREUR DE SAISIE" placeholder="Ex: Doublon, erreur quantité, annulé..." style="width:100%;padding:7px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v48DelModal').remove()">Annuler</button>
          <button type="button" class="btn btn-danger btn-sm" id="v48ConfirmDelBtn">🗑️ Confirmer la Suppression Définitive</button>
        </div>
      </div>`;
    document.body.appendChild(m);

    document.getElementById('v48ConfirmDelBtn').onclick = async () => {
      const motif = (document.getElementById('v48DelMotif')?.value || 'ERREUR DE SAISIE').trim();
      try {
        const res = await api('/api/doc/delete', 'POST', { doc_type: docType, ref: String(ref), motif });
        document.getElementById('v48DelModal')?.remove();
        toast(`✅ ${res.message || 'Document supprimé avec succès'}`);
        if (typeof onSuccess === 'function') await onSuccess();
      } catch (e) {
        toast(e.message, true);
      }
    };
  };

  function _injectDirectorDeleteButtons_v48() {
    if (!_isDirectorV48()) return;
    const targets = [
      {
        titleId: 'brTitle', btnId: 'v48DelBtnBR',
        onClick: () => openDeleteDocModal_v48('BR', typeof _brCur !== 'undefined' ? _brCur : '', typeof _brCur !== 'undefined' ? _brCur : '', async () => { _brCur = ''; await viewBR(); })
      },
      {
        titleId: 'bsTitle', btnId: 'v48DelBtnBS',
        onClick: () => openDeleteDocModal_v48('BS', typeof _bsCur !== 'undefined' ? _bsCur : '', typeof _bsCur !== 'undefined' ? _bsCur : '', async () => { _bsCur = ''; await viewBS(); })
      },
      {
        titleId: 'bcTitle', btnId: 'v48DelBtnBC',
        onClick: () => openDeleteDocModal_v48('BC', typeof _bcCur !== 'undefined' ? _bcCur : '', typeof _bcCur !== 'undefined' ? _bcCur : '', async () => { _bcCur = ''; await viewBC(); })
      },
      {
        titleId: 'omTitle', btnId: 'v48DelBtnOM',
        onClick: () => openDeleteDocModal_v48('OM', typeof _omCur !== 'undefined' ? _omCur : '', typeof _omCur !== 'undefined' ? _omCur : '', async () => { _omCur = ''; await viewOM(); })
      },
      {
        titleId: 'facTitle', btnId: 'v48DelBtnFAC',
        onClick: () => {
          const id = (typeof _facCur !== 'undefined' && _facCur) ? _facCur.id : '';
          const nf = (typeof _facCur !== 'undefined' && _facCur) ? _facCur.num_facture : '';
          openDeleteDocModal_v48('FACTURE', id, nf, async () => { _facCur = null; await viewFactures(); });
        }
      }
    ];

    targets.forEach(t => {
      const h = document.getElementById(t.titleId);
      if (!h || document.getElementById(t.btnId)) return;
      const acts = h.querySelector('.actions');
      if (!acts) return;
      const btn = document.createElement('button');
      btn.id = t.btnId;
      btn.type = 'button';
      btn.className = 'btn btn-danger btn-sm';
      btn.innerHTML = '🗑️ Supprimer';
      btn.title = 'Supprimer ce bon définitivement (Réservé au Directeur — Stock recalculé automatiquement)';
      btn.onclick = t.onClick;
      acts.appendChild(btn);
    });
  }

  let _v48Timer = null;
  const obs48 = new MutationObserver(() => {
    clearTimeout(_v48Timer);
    _v48Timer = setTimeout(_injectDirectorDeleteButtons_v48, 200);
  });
  const mv48 = document.getElementById('mainView');
  if (mv48) obs48.observe(mv48, { childList: true, subtree: true });
})();



// === V58 ENGINE: FLOTTE AUTO-CODE (MAX+1), DYNAMIC SITES ADD/SAVE, CONTRACT LINKAGE & NEW CONTRACT FORM ===
(function() {
  let _v58Contrats = [];
  window._v58ReturnToFlotte = false;
  window._v58DraftFlotte = null;

  function _v58CalcNextNum() {
    let mx = 0;
    (_flList || []).forEach(x => {
      const m1 = String(x.code || '').match(/(\d+)/);
      if (m1) { const n = parseInt(m1[1], 10); if (n > mx) mx = n; }
      const m2 = String(x.marque || '').trim().match(/^(\d{1,4})\s*[-–/\s]/);
      if (m2) { const n = parseInt(m2[1], 10); if (n > mx) mx = n; }
    });
    return mx + 1;
  }

  function _v58Pad(n) { return n < 10 ? ('0' + n) : String(n); }
  function _v58CodeStr(n) { return 'EHT-' + String(n).padStart(3, '0'); }

  async function _v58LoadContrats() {
    try {
      const list = await api('/api/contrats');
      _v58Contrats = Array.isArray(list) ? list : [];
    } catch (e) { _v58Contrats = []; }
    return _v58Contrats;
  }

  function _v58FillCtrSelect(selectedVal) {
    const sel = document.getElementById('flNumCtr');
    if (!sel) return;
    const cur = selectedVal !== undefined ? String(selectedVal || '') : (sel.value || '');
    sel.innerHTML = `<option value="">-- Sélectionner un contrat --</option>` +
      _v58Contrats.map(c => {
        const val = String(c.num_contrat || '').trim();
        const lbl = `${val} — ${c.client || ''}${c.site ? ' (' + c.site + ')' : ''}`;
        return `<option value="${val.replace(/"/g, '&quot;')}" ${val.toUpperCase() === cur.toUpperCase() ? 'selected' : ''}>${lbl}</option>`;
      }).join('') +
      `<option value="__NEW__">➕ Nouveau contrat...</option>`;
    if (cur && !_v58Contrats.some(c => String(c.num_contrat || '').trim().toUpperCase() === cur.toUpperCase()) && cur !== '__NEW__') {
      const opt = document.createElement('option');
      opt.value = cur; opt.textContent = cur; opt.selected = true;
      sel.insertBefore(opt, sel.children[1] || null);
    }
  }

  function _v58ApplyAutoNumIfNew() {
    const idEl = document.getElementById('flId');
    const marqEl = document.getElementById('flMarq');
    const badgeEl = document.getElementById('v58AutoCodeBadge');
    const nextN = _v58CalcNextNum();
    if (!idEl || !idEl.value) {
      if (badgeEl) {
        badgeEl.style.display = 'inline-block';
        badgeEl.textContent = `🔢 Code auto : ${_v58CodeStr(nextN)} (N° suivant : ${_v58Pad(nextN)})`;
      }
      if (marqEl && !marqEl.value.trim()) {
        marqEl.value = `${_v58Pad(nextN)} - `;
      }
    } else if (badgeEl) {
      const eng = (_flList || []).find(x => String(x.id) === String(idEl.value));
      badgeEl.style.display = 'inline-block';
      badgeEl.textContent = eng ? `✏ Édition : ${eng.code}` : '';
    }
  }

  window.v58ToggleCtr = function() {
    const v = document.getElementById('flLieCtr')?.value || '0';
    const w = document.getElementById('flCtrWrap');
    if (w) w.style.display = (v === '1' ? 'block' : 'none');
  };

  window.v58OnCtrChange = function(val) {
    if (val === '__NEW__') {
      v58GoNewContrat();
    }
  };

  window.v58GoNewContrat = function() {
    // Save current Flotte form draft so nothing is lost
    window._v58DraftFlotte = {
      id: document.getElementById('flId')?.value || '',
      propriete: document.getElementById('flProp')?.value || 'PROPRE À LA SOCIÉTÉ',
      proprietaire_nom: document.getElementById('flPropNom')?.value || 'EL HOUDA TRANS',
      immatriculation: document.getElementById('flImm')?.value || '',
      marque: document.getElementById('flMarq')?.value || '',
      capacite: document.getElementById('flCap')?.value || '',
      site_actuel: document.getElementById('flSite')?.value || 'BASE HMD',
      statut: document.getElementById('flStat')?.value || 'ACTIF',
      ct_requis: document.getElementById('flCtReq')?.value || '1',
      compagnie_assur: document.getElementById('flCompAss')?.value || '',
      num_assurance: document.getElementById('flNumAss')?.value || '',
      date_assur: document.getElementById('flAss')?.value || '',
      num_ct: document.getElementById('flNumCT')?.value || '',
      date_ct: document.getElementById('flCT')?.value || '',
      num_cabex: document.getElementById('flNumCab')?.value || '',
      date_cabex: document.getElementById('flCab')?.value || ''
    };
    window._v58ReturnToFlotte = true;
    navTo('contrats');
  };

  window.v58AddSitePrompt = async function() {
    const siteEl = document.getElementById('flSite');
    const typed = (siteEl?.value || '').trim();
    const existing = (BOOT.params.SITE || []).map(x => String(x).toUpperCase());
    const suggest = (typed && !existing.includes(typed.toUpperCase())) ? typed : '';
    const nm = prompt('📍 أدخل اسم الموقع الNouveau (Site) ليُحفظ تلقائياً في القائمة الDuسدلة:', suggest);
    if (!nm || !nm.trim()) return;
    try {
      const res = await api('/api/sites/add', 'POST', { site: nm.trim() });
      if (res.sites) {
        BOOT.params.SITE = res.sites;
        if (typeof fillDL === 'function') fillDL('dlSites', BOOT.params.SITE);
      }
      if (siteEl) siteEl.value = res.site || nm.trim().toUpperCase();
      toast(`✅ Site « ${res.site || nm.trim().toUpperCase()} » ajouté à la liste !`);
    } catch (e) { toast(e.message, true); }
  };

  // Enhance viewFlotte
  const _origViewFlotte_v58 = viewFlotte;
  viewFlotte = async function() {
    await _v58LoadContrats();
    await _origViewFlotte_v58();

    const flGrid = document.querySelector('#mainView .card .form-grid');
    const flHdr = flGrid?.closest('.card')?.querySelector('h3');
    if (flHdr && !document.getElementById('v58AutoCodeBadge')) {
      const sp = document.createElement('span');
      sp.id = 'v58AutoCodeBadge';
      sp.style.cssText = 'margin-left:10px;background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:800';
      flHdr.insertBefore(sp, flHdr.querySelector('button') || null);
    }

    // Add "+ Site Nouveau" button next to flSite
    const flSite = document.getElementById('flSite');
    if (flSite && !document.getElementById('v58AddSiteBtn')) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;gap:4px;align-items:center';
      flSite.parentNode.insertBefore(wrap, flSite);
      wrap.appendChild(flSite);
      flSite.style.flex = '1';
      const btn = document.createElement('button');
      btn.id = 'v58AddSiteBtn';
      btn.type = 'button';
      btn.className = 'btn btn-gold btn-sm';
      btn.style.cssText = 'padding:6px 8px;white-space:nowrap;font-size:11px';
      btn.title = 'Ajouter un site وحفظه في القائمة الDuسدلة';
      btn.textContent = '+ Site';
      btn.onclick = () => v58AddSitePrompt();
      wrap.appendChild(btn);
    }

    // Add "LIÉ À UN CONTRAT ?" + Contract Picker in form-grid
    if (flGrid && !document.getElementById('flLieCtr')) {
      const d1 = document.createElement('div');
      d1.innerHTML = `<label>LIÉ À UN CONTRAT ?</label>
        <select id="flLieCtr" onchange="v58ToggleCtr()">
          <option value="0">NON (Sans contrat)</option>
          <option value="1">OUI (Lié à un contrat)</option>
        </select>`;
      const d2 = document.createElement('div');
      d2.id = 'flCtrWrap';
      d2.style.cssText = 'display:none;grid-column:span 2';
      d2.innerHTML = `<label>N° CONTRAT *</label>
        <div style="display:flex;gap:6px;align-items:center">
          <select id="flNumCtr" onchange="v58OnCtrChange(this.value)" style="flex:1"></select>
          <button type="button" class="btn btn-primary btn-sm" style="white-space:nowrap" onclick="v58GoNewContrat()">➕ كونترا Nouveauة</button>
        </div>`;
      flGrid.appendChild(d1);
      flGrid.appendChild(d2);
      _v58FillCtrSelect('');
    }

    // Restore draft if returning from creating a new contract
    if (window._v58DraftFlotte) {
      const d = window._v58DraftFlotte;
      const setV = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };
      setV('flId', d.id); setV('flProp', d.propriete); setV('flPropNom', d.proprietaire_nom);
      setV('flImm', d.immatriculation); setV('flMarq', d.marque); setV('flCap', d.capacite);
      setV('flSite', d.site_actuel); setV('flStat', d.statut); setV('flCtReq', d.ct_requis);
      setV('flCompAss', d.compagnie_assur); setV('flNumAss', d.num_assurance); setV('flAss', d.date_assur);
      setV('flNumCT', d.num_ct); setV('flCT', d.date_ct); setV('flNumCab', d.num_cabex); setV('flCab', d.date_cabex);
      setV('flLieCtr', '1');
      v58ToggleCtr();
      if (d._new_contrat) _v58FillCtrSelect(d._new_contrat);
      window._v58DraftFlotte = null;
    }

    _v58ApplyAutoNumIfNew();
  };

  // Override clearFlForm to re-apply auto number & reset contract fields
  const _origClearFl_v58 = clearFlForm;
  clearFlForm = function() {
    _origClearFl_v58();
    const lc = document.getElementById('flLieCtr'); if (lc) lc.value = '0';
    const nc = document.getElementById('flNumCtr'); if (nc) nc.value = '';
    v58ToggleCtr();
    _v58ApplyAutoNumIfNew();
  };

  // Override editFl to populate contract fields
  const _origEditFl_v58 = editFl;
  editFl = function(id) {
    _origEditFl_v58(id);
    const x = (_flList || []).find(i => i.id === id);
    if (x) {
      const lc = document.getElementById('flLieCtr');
      if (lc) lc.value = String(x.lie_contrat ? 1 : (x.num_contrat ? 1 : 0));
      v58ToggleCtr();
      _v58FillCtrSelect(x.num_contrat || '');
    }
    _v58ApplyAutoNumIfNew();
  };

  // Override saveFl to include lie_contrat, num_contrat & auto-refresh dlSites
  saveFl = async function() {
    const lieCtr = document.getElementById('flLieCtr')?.value || '0';
    const numCtr = (document.getElementById('flNumCtr')?.value || '').trim();
    if (lieCtr === '1' && (!numCtr || numCtr === '__NEW__')) {
      toast('⚠️ Veuillez sélectionner un contrat ou en créer un nouveau !', true);
      document.getElementById('flNumCtr')?.focus();
      return;
    }
    const siteVal = (document.getElementById('flSite')?.value || 'BASE HMD').trim();
    try {
      await api('/api/flotte', 'POST', {
        id: document.getElementById('flId').value || null,
        propriete: document.getElementById('flProp').value,
        proprietaire_nom: document.getElementById('flPropNom').value,
        immatriculation: document.getElementById('flImm').value,
        marque: document.getElementById('flMarq').value,
        capacite: document.getElementById('flCap').value,
        site_actuel: siteVal,
        statut: document.getElementById('flStat').value,
        ct_requis: document.getElementById('flCtReq').value,
        compagnie_assur: document.getElementById('flCompAss').value,
        num_assurance: document.getElementById('flNumAss').value,
        date_assur: document.getElementById('flAss').value,
        num_ct: document.getElementById('flNumCT').value,
        date_ct: document.getElementById('flCT').value,
        num_cabex: document.getElementById('flNumCab').value,
        date_cabex: document.getElementById('flCab').value,
        lie_contrat: lieCtr,
        num_contrat: lieCtr === '1' ? numCtr : ''
      });
      // Immediately add new site to BOOT.params.SITE & dlSites in browser
      if (siteVal) {
        const upS = siteVal.toUpperCase();
        BOOT.params.SITE = BOOT.params.SITE || [];
        if (!BOOT.params.SITE.map(s => String(s).toUpperCase()).includes(upS)) {
          BOOT.params.SITE.push(upS);
          BOOT.params.SITE.sort();
          if (typeof fillDL === 'function') fillDL('dlSites', BOOT.params.SITE);
        }
      }
      toast('✅ Engin enregistré et listes mises à jour !');
      if (typeof markTabDirty === 'function') markTabDirty(false);
      await viewFlotte();
    } catch (e) { toast(e.message, true); }
  };

  // Upgrade viewContrats to include "Nouveau Contrat" form directly on the Contrats page
  const _origViewContrats_v58 = viewContrats;
  viewContrats = async function() {
    await _origViewContrats_v58();
    const main = document.getElementById('mainView');
    const hdr = main?.querySelector('.view-header');
    if (hdr && !document.getElementById('v58NewCtrCard')) {
      const card = document.createElement('div');
      card.id = 'v58NewCtrCard';
      card.className = 'card';
      card.style.cssText = 'border-top:4px solid #1d4ed8;margin-bottom:12px';
      const preMat = window._v58DraftFlotte ? `${window._v58DraftFlotte.marque} ${window._v58DraftFlotte.capacite}`.trim() : '';
      const preSite = window._v58DraftFlotte ? (window._v58DraftFlotte.site_actuel || '') : '';
      const todayD = (() => { const d = new Date(); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); })();
      card.innerHTML = `
        <h3 style="margin-top:0">➕ Nouveau Contrat Client
          ${window._v58ReturnToFlotte ? `<span style="font-size:11.5px;background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:6px;margin-left:8px">↩️ سيتم العودة تلقائياً لصفحة Engin بعد الحفظ</span>` : ''}
        </h3>
        <div class="form-grid">
          <div><label>CLIENT (الزبون) *</label><input type="text" id="v58cCli" list="dlClients" placeholder="ENTP, GCB, SONATRACH..."></div>
          <div><label>N° CONTRAT / BC (رقم العقد) *</label><input type="text" id="v58cNum" placeholder="CONTRAT N° ..."></div>
          <div><label>MATÉRIEL (Engin)</label><input type="text" id="v58cMat" value="${preMat.replace(/"/g,'&quot;')}" placeholder="GRUE 50T / 100T..."></div>
          <div><label>DATE DÉBUT (JJ/MM/AAAA)</label><input type="text" id="v58cDeb" value="${todayD}"></div>
          <div><label>DURÉE (JOURS)</label><input type="number" id="v58cDur" value="365"></div>
          <div><label>SITE / LIEU (الموقع)</label><input type="text" id="v58cSite" list="dlSites" value="${preSite.replace(/"/g,'&quot;')}"></div>
          <div><label>SOUS-TRAITANT</label><input type="text" id="v58cST" value="EL HOUDA"></div>
          <div><label>OBSERVATION</label><input type="text" id="v58cObs"></div>
        </div>
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn btn-primary" onclick="v58SaveNewContrat()">💾 Enregistrer Contrat الNouveauة (Enregistrer Contrat)</button>
          ${window._v58ReturnToFlotte ? `<button type="button" class="btn btn-ghost" onclick="window._v58ReturnToFlotte=false;navTo('flotte')">↩️ العودة Au Engin</button>` : ''}
        </div>`;
      hdr.insertAdjacentElement('afterend', card);
      if (window._v58ReturnToFlotte) {
        setTimeout(() => document.getElementById('v58cCli')?.focus(), 100);
      }
    }
  };

  window.v58SaveNewContrat = async function() {
    const cli = (document.getElementById('v58cCli')?.value || '').trim();
    const num = (document.getElementById('v58cNum')?.value || '').trim();
    if (!cli || !num) { toast('⚠️ أدخل اسم الزبون ورقم العقد', true); return; }
    try {
      await api('/api/contrats', 'POST', {
        client: cli,
        num_contrat: num,
        materiel: document.getElementById('v58cMat')?.value || '',
        date_debut: document.getElementById('v58cDeb')?.value || '',
        duree_jours: document.getElementById('v58cDur')?.value || 365,
        site: document.getElementById('v58cSite')?.value || '',
        sous_traitant: document.getElementById('v58cST')?.value || 'EL HOUDA',
        observation: document.getElementById('v58cObs')?.value || ''
      });
      toast('✅ Nouveau contrat enregistré !');
      if (window._v58ReturnToFlotte) {
        window._v58ReturnToFlotte = false;
        if (window._v58DraftFlotte) window._v58DraftFlotte._new_contrat = num.toUpperCase();
        await navTo('flotte');
      } else {
        await viewContrats();
      }
    } catch (e) { toast(e.message, true); }
  };
})();



// === V61 ENGINE: CENTRE D'IMPRESSIONS COMPLET (6 ÉTATS A4 + 7 TABLES STUDIO) & CRUD COMPLET SUR TOUTES LES PAGES ===
(function() {
  // 1. Enrich STUDIO_TABLES with num_contrat on flotte + 7 new tables
  if (typeof STUDIO_TABLES !== 'undefined') {
    if (STUDIO_TABLES.flotte && !STUDIO_TABLES.flotte.cols.some(c => c.key === 'num_contrat')) {
      STUDIO_TABLES.flotte.cols.push({ key: 'num_contrat', label: 'N° Contrat Lié' });
    }
    STUDIO_TABLES.contrats = {
      label: '📑 Contrats Clients & Échéances', url: '/api/contrats', title: 'REGISTRE PERSONNALISÉ DES CONTRATS CLIENTS',
      cols: [
        { key: 'code', label: 'Code' },
        { key: 'client', label: 'Client' },
        { key: 'materiel', label: 'Matériel(s)' },
        { key: 'num_contrat', label: 'N° Contrat / BC' },
        { key: 'date_debut', label: 'Début' },
        { key: 'date_fin', label: 'Fin' },
        { key: 'jours_restants', label: 'Jours Rest.', num: true },
        { key: 'statut', label: 'Statut' },
        { key: 'site', label: 'Site' },
        { key: 'sous_traitant', label: 'Sous-Traitant' }
      ]
    };
    STUDIO_TABLES.factures = {
      label: '🧾 Factures Clients 2026', url: '/api/factures', title: 'ÉTAT PERSONNALISÉ DES FACTURES CLIENTS 2026',
      cols: [
        { key: 'num_facture', label: 'N° Facture' },
        { key: 'date_facture', label: 'Date' },
        { key: 'client', label: 'Client' },
        { key: 'num_contrat', label: 'N° Contrat' },
        { key: 'lieu_site', label: 'Site' },
        { key: 'designation', label: 'Désignation' },
        { key: 'montant_ht', label: 'Montant HT', num: true },
        { key: 'montant_tva', label: 'TVA', num: true },
        { key: 'retenue_garantie', label: 'Ret. Gar.', num: true },
        { key: 'net_a_payer', label: 'Net à Payer', num: true },
        { key: 'statut', label: 'Statut' }
      ]
    };
    STUDIO_TABLES.tenues_v61 = {
      label: '🦺 Tenues de Sécurité (EPI 2026)', url: '/api/rh/tenues', title: 'ÉTAT DES TENUES DE SÉCURITÉ & EPI 2026',
      cols: [
        { key: 'mois', label: 'Mois' },
        { key: 'nom_prenom', label: 'Nom & Prénom' },
        { key: 'fonction', label: 'Fonction' },
        { key: 'affectation', label: 'Affectation' },
        { key: 'date_enlevement', label: 'Date Enlèvement' },
        { key: 'type_tenue', label: 'Type Tenue' },
        { key: 'montant', label: 'Montant (DA)', num: true }
      ]
    };
    STUDIO_TABLES.caisse_v61 = {
      label: '💰 Caisse Administration 2026', url: '/api/admin/caisse', title: 'ÉTAT DE CAISSE ADMINISTRATION 2026',
      cols: [
        { key: 'date_op', label: 'Date' },
        { key: 'designation', label: 'Désignation' },
        { key: 'depense', label: 'Dépense (DA)', num: true },
        { key: 'recette', label: 'Recette (DA)', num: true },
        { key: 'observation', label: 'Observation' }
      ]
    };
    STUDIO_TABLES.releves_v61 = {
      label: '🔄 Équipes & Relèves Grutiers', url: '/api/studio/releves-equipes', title: 'PLANNING DES ÉQUIPES & RELÈVES GRUTIERS',
      cols: [
        { key: 'site_tp', label: 'Site TP' },
        { key: 'client_nom', label: 'Client' },
        { key: 'actif1', label: 'En Service 1' },
        { key: 'actif2', label: 'En Service 2' },
        { key: 'conge1', label: 'En Congé 1' },
        { key: 'conge2', label: 'En Congé 2' },
        { key: 'last_releve_date', label: 'Dernière Relève' },
        { key: 'next_releve_date', label: 'Prochaine Relève' }
      ]
    };
    STUDIO_TABLES.badges_v61 = {
      label: '🪪 Badges Employés & Impressions', url: '/api/studio/badges', title: 'REGISTRE DES BADGES EMPLOYÉS & PERTES',
      cols: [
        { key: 'num', label: 'N° Badge' },
        { key: 'name', label: 'Nom & Prénom' },
        { key: 'job', label: 'Fonction' },
        { key: 'blood', label: 'G.S' },
        { key: 'expiry', label: 'Expiration' },
        { key: 'print_count', label: 'Nb Impressions', num: true },
        { key: 'last_printed_at', label: 'Dernière Impr.' }
      ]
    };
    STUDIO_TABLES.tp_zones_v61 = {
      label: '📍 Zones Mobiles TP (ENTP Art.19)', url: '/api/rh/tp-zones', title: 'ÉTAT DES ZONES MOBILES TP — ENTP ARTICLE 19',
      cols: [
        { key: 'site_tp', label: 'Site / Appareil TP' },
        { key: 'zone', label: 'Zone', num: true },
        { key: 'delai_jours', label: 'Délai Grâce (j)', num: true },
        { key: 'region_label', label: 'Région / Champ Actuel' },
        { key: 'updated_at', label: 'Dernière MAJ' }
      ]
    };
  }

  // 2. Enhance viewImpressions to show all 6 new official A4 buttons + all new Studio tables
  const _origViewImpressions_v61 = viewImpressions;
  viewImpressions = async function() {
    await _origViewImpressions_v61();
    const grid = document.querySelector('#mainView .kpi-grid');
    if (grid && !document.getElementById('v61ImpNewCard')) {
      const canRH = SESSION.modules.includes('rh') || SESSION.modules.includes('paie');
      const canFin = SESSION.modules.includes('clients') || SESSION.modules.includes('factures') || SESSION.modules.includes('contrats');
      const card = document.createElement('div');
      card.id = 'v61ImpNewCard';
      card.className = 'card';
      card.style.borderTop = '4px solid #1d4ed8';
      card.innerHTML = `
        <h3>🆕 États Officiels RH, Relèves, Caisse &amp; ENTP (A4)</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${canRH ? `
            <button class="btn btn-primary" onclick="printDoc('ETAT_RELEVES','2026')">🖨️ Planning Équipes &amp; Relèves Grutiers (2×2)</button>
            <button class="btn btn-ghost" onclick="printDoc('ETAT_RELEVES_HIST','2026')">🖨️ Historique Mouvements Relèves (Entrant / Sortant)</button>
            <button class="btn btn-primary" onclick="printDoc('ETAT_BADGES','2026')">🖨️ Registre des Badges &amp; Alertes Pertes (≥3)</button>
            <button class="btn btn-gold" onclick="printDoc('ETAT_TENUES','2026')">🖨️ État des Tenues de Sécurité &amp; EPI 2026</button>
          ` : ''}
          ${canFin ? `
            <button class="btn btn-burg" onclick="printDoc('ETAT_CAISSE','2026')">🖨️ État de Caisse Administration 2026</button>
            <button class="btn btn-primary" onclick="printDoc('ETAT_TP_ZONES','2026')">🖨️ Zones Mobiles des Appareils TP (ENTP Art. 19)</button>
          ` : ''}
        </div>`;
      grid.appendChild(card);
    }

    // Populate new Studio tables into #stTableSel dropdown
    const sel = document.getElementById('stTableSel');
    if (sel && typeof STUDIO_TABLES !== 'undefined') {
      const extraKeys = [
        { k: 'contrats', perm: 'contrats' },
        { k: 'factures', perm: 'factures' },
        { k: 'tenues_v61', perm: 'rh' },
        { k: 'caisse_v61', perm: 'clients' },
        { k: 'releves_v61', perm: 'rh' },
        { k: 'badges_v61', perm: 'rh' },
        { k: 'tp_zones_v61', perm: 'contrats' }
      ];
      extraKeys.forEach(item => {
        if (STUDIO_TABLES[item.k] && SESSION.modules.includes(item.perm) && !sel.querySelector(`option[value="${item.k}"]`)) {
          const opt = document.createElement('option');
          opt.value = item.k;
          opt.textContent = STUDIO_TABLES[item.k].label;
          sel.appendChild(opt);
        }
      });
    }
  };

  // 3. Upgrade Tenues de Sécurité (EPI) -> Full Add/Edit/Delete + Search + Print A4
  let _v61Tenues = [], _v61TenueEditId = null, _v61TenueQ = '';
  window.viewTenuesRH_v49 = async function() {
    _v61Tenues = await api('/api/rh/tenues');
    _v61RenderTenues();
  };
  function _v61RenderTenues() {
    const q = _v61TenueQ.trim().toUpperCase();
    const list = _v61Tenues.filter(t => !q || [t.mois, t.nom_prenom, t.fonction, t.affectation, t.type_tenue].some(x => String(x || '').toUpperCase().includes(q)));
    const tot = list.reduce((s, x) => s + Number(x.montant || 0), 0);
    const todayD = (() => { const d = new Date(); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); })();
    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div><h1>🦺 Tenues de Sécurité &amp; EPI 2026 (${list.length} remises)</h1><div class="sub">Total engagé : <b>${fmt(tot)} DA</b> • Ajout, modification, suppression et impression A4</div></div>
        <div class="actions"><button class="btn btn-gold btn-sm" onclick="printDoc('ETAT_TENUES','2026')">🖨️ Imprimer État EPI A4</button></div>
      </div>
      <div class="card" style="border-top:4px solid #1d4ed8;margin-bottom:12px">
        <h3 id="v61TenueTitle" style="margin-top:0">➕ Nouvelle Remise Tenue / EPI</h3>
        <div class="form-grid">
          <div><label>NOM &amp; PRÉNOM *</label><input type="text" id="v61tNom" list="dlEmployes" placeholder="Nom de l'employé"></div>
          <div><label>FONCTION</label><input type="text" id="v61tFonc" list="dlPostes" value="GRUTIER"></div>
          <div><label>AFFECTATION / SITE</label><input type="text" id="v61tAff" list="dlSites" value="BASE HMD"></div>
          <div><label>MOIS</label><input type="text" id="v61tMois" value="NOVEMBRE 2026"></div>
          <div><label>DATE ENLÈVEMENT</label><input type="text" id="v61tDt" value="${todayD}"></div>
          <div><label>TYPE TENUE</label><select id="v61tType"><option>COMPLET</option><option>COMBINAISON</option><option>CHAUSSURES DE SÉCURITÉ</option><option>CASQUE + GANTS</option><option>GILET HAUTE VISIBILITÉ</option></select></div>
          <div><label>MONTANT (DA)</label><input type="number" step="any" id="v61tMnt" value="5000"></div>
        </div>
        <div class="actions" style="margin-top:8px">
          <button class="btn btn-primary btn-sm" onclick="v61SaveTenue()">💾 Enregistrer</button>
          <button class="btn btn-ghost btn-sm" onclick="v61ResetTenue()">✕ Nouveau / Annuler</button>
        </div>
      </div>
      <div class="card">
        <input type="text" value="${_v61TenueQ}" placeholder="🔍 Rechercher par nom, site, mois, type..." oninput="v61FilterTenues(this.value)" style="margin-bottom:8px;width:100%;max-width:420px;padding:7px">
        <div class="tbl-wrap" style="max-height:58vh"><table class="dt">
          <thead><tr><th>Mois</th><th>Nom &amp; Prénom</th><th>Fonction</th><th>Affectation</th><th>Date</th><th>Type Tenue</th><th class="num">Montant (DA)</th><th>Actions</th></tr></thead>
          <tbody>${list.map(t => `<tr style="${_v61TenueEditId===t.id?'background:#fef9c3':''}">
            <td>${t.mois}</td><td><b>${t.nom_prenom}</b></td><td>${t.fonction}</td><td>${t.affectation}</td><td>${t.date_enlevement}</td>
            <td><span class="v38-badge chq">${t.type_tenue}</span></td><td class="num">${fmt(t.montant)}</td>
            <td style="white-space:nowrap">
              <button class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="v61EditTenue(${t.id})">✏</button>
              <button class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v61DelTenue(${t.id})">🗑</button>
            </td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
  }
  window.v61FilterTenues = function(v) { _v61TenueQ = v; _v61RenderTenues(); };
  window.v61ResetTenue = function() { _v61TenueEditId = null; _v61RenderTenues(); };
  window.v61EditTenue = function(id) {
    const t = _v61Tenues.find(x => x.id === id); if (!t) return;
    _v61TenueEditId = id;
    _v61RenderTenues();
    const s = (k, v) => { const el = document.getElementById(k); if (el) el.value = v ?? ''; };
    s('v61tNom', t.nom_prenom); s('v61tFonc', t.fonction); s('v61tAff', t.affectation);
    s('v61tMois', t.mois); s('v61tDt', t.date_enlevement); s('v61tType', t.type_tenue); s('v61tMnt', t.montant);
    const tl = document.getElementById('v61TenueTitle'); if (tl) tl.textContent = '✏ Modifier Remise : ' + t.nom_prenom;
    document.getElementById('mainView')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  window.v61SaveTenue = async function() {
    const nom = (document.getElementById('v61tNom')?.value || '').trim();
    if (!nom) { toast('Entrez le nom de l\'employé', true); return; }
    await api('/api/rh/tenues', 'POST', {
      id: _v61TenueEditId,
      nom_prenom: nom,
      fonction: document.getElementById('v61tFonc')?.value || 'GRUTIER',
      affectation: document.getElementById('v61tAff')?.value || '',
      mois: document.getElementById('v61tMois')?.value || 'NOVEMBRE 2026',
      date_enlevement: document.getElementById('v61tDt')?.value || '',
      type_tenue: document.getElementById('v61tType')?.value || 'COMPLET',
      montant: Number(document.getElementById('v61tMnt')?.value || 0)
    });
    _v61TenueEditId = null;
    toast('✅ Remise tenue enregistrée !');
    await viewTenuesRH_v49();
  };
  window.v61DelTenue = async function(id) {
    if (!confirm('Supprimer cette remise de tenue définitivement ?')) return;
    await api('/api/rh/tenues/delete', 'POST', { id });
    if (_v61TenueEditId === id) _v61TenueEditId = null;
    toast('🗑 Remise supprimée');
    await viewTenuesRH_v49();
  };

  // 4. Upgrade Caisse Admin 2026 -> Full Add/Edit/Delete + Search + Print A4
  let _v61Caisse = [], _v61CaisseEditId = null, _v61CaisseQ = '';
  window.viewCaisseAdmin_v49 = async function() {
    _v61Caisse = await api('/api/admin/caisse');
    _v61RenderCaisse();
  };
  function _v61RenderCaisse() {
    const q = _v61CaisseQ.trim().toUpperCase();
    const list = _v61Caisse.filter(c => !q || [c.date_op, c.designation, c.observation].some(x => String(x || '').toUpperCase().includes(q)));
    const totRec = list.reduce((s, x) => s + Number(x.recette || 0), 0);
    const totDep = list.reduce((s, x) => s + Number(x.depense || 0), 0);
    const solde = totRec - totDep;
    const todayD = (() => { const d = new Date(); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); })();
    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>💰 État de Caisse Administration 2026 (${list.length} opérations)</h1>
          <div class="sub">Recettes : <b>${fmt(totRec)} DA</b> • Dépenses : <b>${fmt(totDep)} DA</b> • Solde : <b style="color:#1d4ed8">${fmt(solde)} DA</b></div>
        </div>
        <div class="actions"><button class="btn btn-gold btn-sm" onclick="printDoc('ETAT_CAISSE','2026')">🖨️ Imprimer État Caisse A4</button></div>
      </div>
      <div class="card" style="border-top:4px solid #16a34a;margin-bottom:12px">
        <h3 id="v61CaisseTitle" style="margin-top:0">➕ Nouvelle Opération de Caisse</h3>
        <div class="form-grid">
          <div><label>DATE (JJ/MM/AAAA)</label><input type="text" id="v61csDt" value="${todayD}"></div>
          <div style="grid-column:span 2"><label>DÉSIGNATION *</label><input type="text" id="v61csDes" placeholder="Ex: AVANCE, ACHAT, ALIMENTATION CAISSE..."></div>
          <div><label>DÉPENSE (DA)</label><input type="number" step="any" id="v61csDep" value="0"></div>
          <div><label>RECETTE (DA)</label><input type="number" step="any" id="v61csRec" value="0"></div>
          <div><label>OBSERVATION</label><input type="text" id="v61csObs"></div>
        </div>
        <div class="actions" style="margin-top:8px">
          <button class="btn btn-primary btn-sm" onclick="v61SaveCaisse()">💾 Enregistrer Opération</button>
          <button class="btn btn-ghost btn-sm" onclick="v61ResetCaisse()">✕ Nouveau / Annuler</button>
        </div>
      </div>
      <div class="card">
        <input type="text" value="${_v61CaisseQ}" placeholder="🔍 Rechercher une opération (date, désignation, observation)..." oninput="v61FilterCaisse(this.value)" style="margin-bottom:8px;width:100%;max-width:440px;padding:7px">
        <div class="tbl-wrap" style="max-height:58vh"><table class="dt">
          <thead><tr><th>Date</th><th>Désignation</th><th class="num">Dépense (DA)</th><th class="num">Recette (DA)</th><th>Observation</th><th>Actions</th></tr></thead>
          <tbody>${list.slice(0, 400).map(c => `<tr style="${_v61CaisseEditId===c.id?'background:#fef9c3':''}">
            <td>${c.date_op}</td><td><b>${c.designation}</b></td>
            <td class="num" style="color:#b91c1c">${c.depense ? fmt(c.depense) : '-'}</td>
            <td class="num" style="color:#15803d">${c.recette ? fmt(c.recette) : '-'}</td>
            <td>${c.observation || ''}</td>
            <td style="white-space:nowrap">
              <button class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11px" onclick="v61EditCaisse(${c.id})">✏</button>
              <button class="btn btn-sm" style="padding:2px 6px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v61DelCaisse(${c.id})">🗑</button>
            </td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
  }
  window.v61FilterCaisse = function(v) { _v61CaisseQ = v; _v61RenderCaisse(); };
  window.v61ResetCaisse = function() { _v61CaisseEditId = null; _v61RenderCaisse(); };
  window.v61EditCaisse = function(id) {
    const c = _v61Caisse.find(x => x.id === id); if (!c) return;
    _v61CaisseEditId = id;
    _v61RenderCaisse();
    const s = (k, v) => { const el = document.getElementById(k); if (el) el.value = v ?? ''; };
    s('v61csDt', c.date_op); s('v61csDes', c.designation); s('v61csDep', c.depense || 0);
    s('v61csRec', c.recette || 0); s('v61csObs', c.observation || '');
    const tl = document.getElementById('v61CaisseTitle'); if (tl) tl.textContent = '✏ Modifier Opération : ' + c.designation;
    document.getElementById('mainView')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  window.v61SaveCaisse = async function() {
    const des = (document.getElementById('v61csDes')?.value || '').trim();
    if (!des) { toast('Entrez la désignation', true); return; }
    await api('/api/admin/caisse', 'POST', {
      id: _v61CaisseEditId,
      date_op: document.getElementById('v61csDt')?.value || '',
      designation: des,
      depense: Number(document.getElementById('v61csDep')?.value || 0),
      recette: Number(document.getElementById('v61csRec')?.value || 0),
      observation: document.getElementById('v61csObs')?.value || ''
    });
    _v61CaisseEditId = null;
    toast('✅ Opération de caisse enregistrée !');
    await viewCaisseAdmin_v49();
  };
  window.v61DelCaisse = async function(id) {
    if (!confirm('Supprimer cette opération de caisse définitivement ?')) return;
    await api('/api/admin/caisse/delete', 'POST', { id });
    if (_v61CaisseEditId === id) _v61CaisseEditId = null;
    toast('🗑 Opération supprimée');
    await viewCaisseAdmin_v49();
  };

  // 5. Enhance Relèves Grutiers with Print A4 buttons + Delete Site/Equipe + Delete History Row
  const _origViewReleves_v61 = window.viewRelevesRH_v49;
  window.viewRelevesRH_v49 = async function() {
    await _origViewReleves_v61();
    const acts = document.querySelector('#mainView .view-header .actions');
    if (acts && !document.getElementById('v61RelPrintBtn')) {
      const b1 = document.createElement('button');
      b1.id = 'v61RelPrintBtn'; b1.className = 'btn btn-gold btn-sm';
      b1.textContent = '🖨️ Planning A4';
      b1.onclick = () => printDoc('ETAT_RELEVES', '2026');
      const b2 = document.createElement('button');
      b2.className = 'btn btn-ghost btn-sm';
      b2.textContent = '🖨️ Historique A4';
      b2.onclick = () => printDoc('ETAT_RELEVES_HIST', '2026');
      acts.appendChild(b1); acts.appendChild(b2);
    }
    // Inject delete button next to ⚙️ in every site card
    document.querySelectorAll('#mainView .card button[onclick^="v51EditEquipeModal("]').forEach(btn => {
      if (btn.parentElement.querySelector('.v61-del-eq')) return;
      const m = btn.getAttribute('onclick').match(/v51EditEquipeModal\((\d+)\)/);
      if (!m) return;
      const dBtn = document.createElement('button');
      dBtn.type = 'button'; dBtn.className = 'btn btn-sm v61-del-eq';
      dBtn.style.cssText = 'background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5';
      dBtn.title = 'حذف هذا الموقع / الفرقة';
      dBtn.textContent = '🗑';
      dBtn.onclick = async () => {
        if (!confirm('Supprimer cette équipe / site du planning ?')) return;
        await api('/api/rh/releves/equipes/delete', 'POST', { id: Number(m[1]) });
        toast('🗑 Site supprimé');
        await window.viewRelevesRH_v49();
      };
      btn.insertAdjacentElement('afterend', dBtn);
    });
  };

  // Enhance v55OpenRelocModal with Delete TP Zone & Print A4
  const _origReloc_v61 = window.v55OpenRelocModal;
  window.v55OpenRelocModal = function(site, fromReleves = false) {
    _origReloc_v61(site, fromReleves);
    const modal = document.getElementById('v55RelocModal');
    const foot = modal?.querySelector('div[style*="justify-content:flex-end"]');
    if (foot && site && site !== 'CUSTOM' && !document.getElementById('v61DelTPBtn')) {
      const db = document.createElement('button');
      db.id = 'v61DelTPBtn'; db.type = 'button'; db.className = 'btn btn-sm';
      db.style.cssText = 'background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;margin-right:auto';
      db.textContent = '🗑 Supprimer TP';
      db.onclick = async () => {
        if (!confirm(`Supprimer la zone TP ${site} de la liste des zones TP ?`)) return;
        await api('/api/rh/tp-zones/delete', 'POST', { site_tp: site });
        modal.remove();
        toast('🗑 Zone TP supprimée');
        if (fromReleves) await window.viewRelevesRH_v49();
      };
      foot.insertBefore(db, foot.firstChild);
    }
  };

  // 6. Inject Safe Delete buttons into Core Modules: Stock, RH, Clients, Fournisseurs, Sous-Traitants
  function _makeDelBtn(title, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm v61-del-btn';
    b.style.cssText = 'padding:3px 7px;font-size:11px;margin-left:4px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5';
    b.title = title;
    b.textContent = '🗑';
    b.onclick = onClick;
    return b;
  }

  // Stock
  if (typeof renderStkTable === 'function') {
    const _origRenderStk_v61 = renderStkTable;
    renderStkTable = function() {
      _origRenderStk_v61();
      document.querySelectorAll('#stkBody tr').forEach(tr => {
        if (tr.querySelector('.v61-del-btn')) return;
        const code = tr.querySelector('td b')?.textContent?.trim();
        const item = (_stockList || []).find(x => String(x.code || '').trim() === code);
        const lastTd = tr.querySelector('td:last-child');
        if (item && lastTd) {
          lastTd.appendChild(_makeDelBtn('Supprimer cet article du stock', async () => {
            if (!confirm(`⚠️ Supprimer l'article « ${item.code} — ${item.designation} » du stock ?`)) return;
            await api('/api/stock/delete', 'POST', { id: item.id });
            toast('🗑 Article supprimé');
            await viewStock();
          }));
        }
      });
    };
  }

  // Personnel RH
  if (typeof renderRHTable === 'function') {
    const _origRenderRH_v61 = renderRHTable;
    renderRHTable = function() {
      _origRenderRH_v61();
      document.querySelectorAll('#rhBody tr').forEach(tr => {
        if (tr.querySelector('.v61-del-btn')) return;
        const ed = tr.querySelector('button[onclick^="editRH("]');
        if (!ed) return;
        const m = ed.getAttribute('onclick').match(/editRH\((\d+)\)/);
        if (!m) return;
        const emp = (_rhList || []).find(x => x.id === Number(m[1]));
        ed.parentNode.appendChild(_makeDelBtn('Supprimer cet employé', async () => {
          if (!confirm(`⚠️ Supprimer l'employé « ${emp ? emp.nom + ' ' + emp.prenom : m[1]} » ?`)) return;
          await api('/api/rh/delete', 'POST', { id: Number(m[1]) });
          toast('🗑 Employé supprimé');
          await viewRH();
        }));
      });
    };
  }

  // Clients
  if (typeof viewClients === 'function') {
    const _origViewCli_v61 = viewClients;
    viewClients = async function() {
      await _origViewCli_v61();
      const list = (typeof _cliList_v25 !== 'undefined' ? _cliList_v25 : CACHE.clients) || [];
      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v61-del-btn')) return;
        const txt = tr.textContent.toUpperCase();
        const c = list.find(x => x.nom && txt.includes(String(x.nom).toUpperCase()));
        const lastTd = tr.querySelector('td:last-child');
        if (c && lastTd && lastTd.querySelector('button')) {
          lastTd.appendChild(_makeDelBtn('Supprimer ce client', async () => {
            if (!confirm(`⚠️ Supprimer le client « ${c.nom} » ?`)) return;
            await api('/api/clients/delete', 'POST', { id: c.id });
            toast('🗑 Client supprimé');
            await viewClients();
          }));
        }
      });
    };
  }

  // Fournisseurs
  if (typeof viewFournisseurs === 'function') {
    const _origViewFrn_v61 = viewFournisseurs;
    viewFournisseurs = async function() {
      await _origViewFrn_v61();
      const list = await api('/api/fournisseurs').catch(() => []);
      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v61-del-btn')) return;
        const code = tr.querySelector('td b')?.textContent?.trim();
        const f = list.find(x => String(x.code || '').trim() === code);
        const lastTd = tr.querySelector('td:last-child');
        if (f && lastTd) {
          lastTd.appendChild(_makeDelBtn('Supprimer ce fournisseur', async () => {
            if (!confirm(`⚠️ Supprimer le fournisseur « ${f.nom} » ?`)) return;
            await api('/api/fournisseurs/delete', 'POST', { id: f.id });
            toast('🗑 Fournisseur supprimé');
            await viewFournisseurs();
          }));
        }
      });
    };
  }

  // Sous-Traitants
  if (typeof viewSousTraitants === 'function') {
    const _origViewST_v61 = viewSousTraitants;
    viewSousTraitants = async function() {
      await _origViewST_v61();
      document.querySelectorAll('#mainView table.dt tbody tr').forEach(tr => {
        if (tr.querySelector('.v61-del-btn')) return;
        const btn = tr.querySelector('button[onclick^="regST("]');
        if (!btn) return;
        const m = btn.getAttribute('onclick').match(/regST\((\d+),'([^']*)'/);
        if (!m) return;
        btn.parentNode.appendChild(_makeDelBtn('Supprimer ce sous-traitant', async () => {
          if (!confirm(`⚠️ Supprimer le sous-traitant « ${m[2]} » ?`)) return;
          await api('/api/sous-traitants/delete', 'POST', { id: Number(m[1]) });
          toast('🗑 Sous-traitant supprimé');
          await viewSousTraitants();
        }));
      });
    };
  }
})();



// === V66 ENGINE: SMART CONDITIONAL FIELDS & HIDE/LOCK UNUSED INPUTS ACROSS FORMS ===
(function() {
  function _setWrapVisible(el, show) {
    if (!el) return;
    const wrap = el.closest('div[style*="grid-column"], div') || el;
    // If el itself is wrapped in a flex/div container inside form-grid, hide its outer grid cell
    let target = el.parentElement;
    if (target && target.parentElement && target.parentElement.classList.contains('form-grid')) {
      target.style.display = show ? '' : 'none';
    } else if (target && target.style && (target.style.display === 'flex' || target.style.gap)) {
      const gridCell = target.parentElement;
      if (gridCell && gridCell.parentElement && gridCell.parentElement.classList.contains('form-grid')) {
        gridCell.style.display = show ? '' : 'none';
      } else {
        target.style.display = show ? '' : 'none';
      }
    } else {
      el.style.display = show ? '' : 'none';
    }
  }

  // A. V65 Payment Modal: Hide & lock TVA rate to 0 when "بدون TVA" is selected; show & default to 19 when "باحتساب TVA"
  window.v66SyncV65Tva = function() {
    const sel = document.getElementById('v65TvaOn');
    const wrap = document.getElementById('v65TvaRateWrap');
    const inp = document.getElementById('v65TvaRate');
    if (!sel || !wrap || !inp) return;
    const isOn = sel.value === '1';
    wrap.style.display = isOn ? 'block' : 'none';
    if (!isOn) {
      inp.value = '0';
      inp.disabled = true;
    } else {
      inp.disabled = false;
      if (!Number(inp.value || 0)) inp.value = '19';
    }
    if (typeof v65RecalcPay === 'function') v65RecalcPay();
  };

  // B. Flotte Form: Hide CT fields when NON SOUMIS AU CT, hide Contract selector when NON, hide CAB-EX for VÉHICULE
  window.v66SyncFlotteFields = function() {
    const ctReq = document.getElementById('flCtReq')?.value;
    const fNumCT = document.getElementById('flNumCT');
    const fCT = document.getElementById('flCT');
    if (ctReq !== undefined) {
      const needCT = ctReq === '1';
      _setWrapVisible(fNumCT, needCT);
      _setWrapVisible(fCT, needCT);
      if (!needCT) {
        if (fNumCT) fNumCT.value = '';
        if (fCT) fCT.value = 'NON SOUMIS';
      } else if (fCT && fCT.value === 'NON SOUMIS') {
        fCT.value = '';
      }
    }
    const lieCtr = document.getElementById('flLieCtr')?.value;
    const ctrWrap = document.getElementById('flCtrWrap');
    if (ctrWrap) {
      const showCtr = lieCtr === '1';
      ctrWrap.style.display = showCtr ? 'block' : 'none';
      if (!showCtr) {
        const sel = document.getElementById('flNumCtr');
        if (sel) sel.value = '';
      }
    }
  };

  // C. Contrats Form: Hide H.S rate when AUCUN, hide Penalty value when AUCUN
  window.v66SyncContratRulesFields = function() {
    const hsM = document.getElementById('v65rHsMode')?.value;
    const hsR = document.getElementById('v65rHsRate');
    if (hsM !== undefined && hsR) {
      const on = hsM !== 'AUCUN';
      if (hsR.parentElement) hsR.parentElement.style.display = on ? '' : 'none';
      if (!on) hsR.value = '0';
    }
    const penM = document.getElementById('v65rPenMode')?.value;
    const penV = document.getElementById('v65rPenVal');
    if (penM !== undefined && penV) {
      const on = penM !== 'AUCUN';
      if (penV.parentElement) penV.parentElement.style.display = on ? '' : 'none';
      if (!on) penV.value = '0';
    }
  };

  // D. V54 Formula Modal: Hide 10% cap extra inputs unless CapCtr has value, hide custom params when not in custom tab
  window.v66SyncV54Fields = function() {
    const capCtr = document.getElementById('v54CapCtr');
    const capPrev = document.getElementById('v54CapPrev');
    if (capCtr && capPrev && capPrev.parentElement) {
      const hasCap = Number(capCtr.value || 0) > 0;
      capPrev.parentElement.style.display = hasCap ? '' : 'none';
      if (!hasCap) capPrev.value = '0';
    }
  };

  // Global delegated change/input listeners for smart conditional fields
  document.addEventListener('change', function(ev) {
    const id = ev.target?.id || '';
    if (id === 'v65TvaOn') {
      v66SyncV65Tva();
    } else if (id === 'flCtReq' || id === 'flLieCtr') {
      v66SyncFlotteFields();
    } else if (id === 'v65rHsMode' || id === 'v65rPenMode') {
      v66SyncContratRulesFields();
    } else if (id === 'v54SiteSel') {
      v66SyncV54Fields();
    }
  });

  document.addEventListener('input', function(ev) {
    const id = ev.target?.id || '';
    if (id === 'v54CapCtr') v66SyncV54Fields();
  });

  // Also sync whenever modals/views open
  const _origOpenPay65 = window.openV65PaymentModal;
  if (_origOpenPay65) {
    window.openV65PaymentModal = function(a, b, c) {
      _origOpenPay65(a, b, c);
      setTimeout(v66SyncV65Tva, 20);
    };
  }

  const _origViewFl66 = typeof viewFlotte === 'function' ? viewFlotte : null;
  if (_origViewFl66) {
    viewFlotte = async function() {
      await _origViewFl66();
      setTimeout(v66SyncFlotteFields, 40);
    };
  }

  const _origViewCtr66 = typeof viewContrats === 'function' ? viewContrats : null;
  if (_origViewCtr66) {
    viewContrats = async function() {
      await _origViewCtr66();
      setTimeout(v66SyncContratRulesFields, 40);
    };
  }
})();



// === V69 ENGINE: LOGIN & DIAGNOSTIC GUARD ===
(function() {
  const _origDoLogin_v69 = window.doLogin;
  window.doLogin = async function() {
    const u = document.getElementById('logUser')?.value || 'DIRECTEUR';
    const p = document.getElementById('logPass')?.value || '';
    const errEl = document.getElementById('logErr');
    if (errEl) errEl.textContent = '';
    try {
      if (typeof _origDoLogin_v69 === 'function') {
        await _origDoLogin_v69();
        return;
      }
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ utilisateur: u, mot_de_passe: p })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Identifiants invalides');
      window.SESSION = { user: data.utilisateur, role: data.role, modules: data.modules || [], token: data.token };
      try { sessionStorage.setItem('eht_session_v22', JSON.stringify(window.SESSION)); } catch (e) {}
      const ov = document.getElementById('loginOverlay');
      if (ov) ov.style.display = 'none';
      const pill = document.getElementById('tbUserPill');
      if (pill) pill.textContent = `${window.SESSION.user} (${window.SESSION.role})`;
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof renderSidebar === 'function') renderSidebar();
      if (typeof navTo === 'function') await navTo('dashboard');
    } catch (e) {
      console.error('Login error:', e);
      if (errEl) errEl.textContent = e.message || 'Erreur de connexion au serveur';
    }
  };
})();



// === V71 ENGINE: UNIVERSAL DROPDOWN / FREE-INPUT NORMALIZATION & MANDATORY LIST (*) MARKER ===
(function() {
  const _MANDATORY_LIST_SELECT_IDS = new Set([
    'flProp', 'flStat', 'flCtReq', 'flLieCtr', 'flNumCtr',
    'v60cCli', 'v60cSite', 'v60cST', 'v60cSuivi', 'v60MatSel',
    'v63EngSel', 'v63ModeTarif', 'v63HsActif', 'v63HsMode',
    'v63MaintCharge', 'v63TransCharge', 'v63ChMode', 'v63ChCalcMode',
    'v63StSel', 'v63StMode',
    'v65PayType', 'v65TvaOn', 'v65rTvaMode', 'v65rRg', 'v65rHsMode', 'v65rPenMode', 'v65rModeP',
    'facTVA', 'facRG', 'facStat', 'facHsMode', 'facPenMode',
    'bcStat', 'brModeP', 'bsType', 'rhStat', 'rhCnas'
  ]);

  function _v71EnsureStarOnLabel(el) {
    if (!el || !el.parentElement) return;
    let lbl = el.parentElement.querySelector('label');
    if (!lbl && el.parentElement.parentElement) {
      lbl = el.parentElement.parentElement.querySelector('label');
    }
    if (!lbl) return;
    const txt = (lbl.textContent || '').trim();
    if (!txt || txt.includes('*')) return;
    const star = document.createElement('span');
    star.className = 'v71-list-star';
    star.title = 'Sélection obligatoire depuis la liste';
    star.style.cssText = 'color:#dc2626;font-weight:900;margin-left:3px';
    star.textContent = '*';
    lbl.appendChild(star);
  }

  function _v71MakeFreeIfCustom(el) {
    if (!el || el.tagName !== 'SELECT') return;
    const id = el.id || '';
    if (_MANDATORY_LIST_SELECT_IDS.has(id)) return;
    if (el.dataset.v71FreeBound === '1') return;
    el.dataset.v71FreeBound = '1';

    el.addEventListener('change', function() {
      if (el.value === '__CUSTOM__' || el.value === '__ADD_NEW__' || el.value === '__MANUAL__') {
        const freeInp = document.createElement('input');
        freeInp.type = 'text';
        freeInp.id = id + '_v71Free';
        freeInp.placeholder = 'Saisie libre...';
        freeInp.style.cssText = el.style.cssText || 'flex:1;padding:6px';
        freeInp.className = el.className || '';
        el.parentNode.insertBefore(freeInp, el.nextSibling);
        freeInp.focus();
      }
    });
  }

  function _v71NormalizeControls() {
    // 1. Mark mandatory list-restricted selects with *
    _MANDATORY_LIST_SELECT_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) _v71EnsureStarOnLabel(el);
    });
    document.querySelectorAll('select').forEach(sel => {
      if (sel.id && _MANDATORY_LIST_SELECT_IDS.has(sel.id)) {
        _v71EnsureStarOnLabel(sel);
      } else {
        _v71MakeFreeIfCustom(sel);
      }
    });

    // 2. Ensure inputs with datalist remain free-text (never readonly/locked to list only)
    document.querySelectorAll('input[list]').forEach(inp => {
      if (inp.readOnly && !inp.classList.contains('ro')) {
        inp.readOnly = false;
      }
    });
  }

  // Run periodically and on DOM changes / view renders
  setTimeout(_v71NormalizeControls, 300);
  setTimeout(_v71NormalizeControls, 1200);
  const _v71Obs = new MutationObserver(() => {
    clearTimeout(window._v71Timer);
    window._v71Timer = setTimeout(_v71NormalizeControls, 60);
  });
  if (document.body) {
    _v71Obs.observe(document.body, { childList: true, subtree: true });
  }
})();



// === V99 ENGINE: SINGLE ACTIVE HIGHLIGHT ON MASTER ROW SWITCH + STICKY SUMMARY/REF ROW ===
(function() {
  const _v99Style = document.createElement('style');
  _v99Style.id = 'v99-sticky-single-css';
  _v99Style.textContent = `
    table.dt tbody tr.v99-active-row {
      position: sticky;
      top: 34px;
      z-index: 6;
      background: #fef08a !important;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
    }
    table.dt tbody tr.v99-active-row td {
      position: sticky;
      top: 34px;
      z-index: 6;
      background: #fef08a !important;
      font-weight: 700;
      border-top: 1.5px solid #eab308;
      border-bottom: 1.5px solid #eab308;
    }
  `;
  document.head.appendChild(_v99Style);

  let _v99SelectedRowByTable = new WeakMap();

  function _v99ClearRowHighlight(tr) {
    if (!tr) return;
    tr.classList.remove('v98-ref-active', 'v99-active-row', 'selected', 'active', 'highlight');
    tr.style.position = '';
    tr.style.top = '';
    tr.style.zIndex = '';
    tr.style.background = '';
    tr.style.backgroundColor = '';
    tr.querySelectorAll('td').forEach(td => {
      td.style.position = '';
      td.style.top = '';
      td.style.zIndex = '';
      td.style.background = '';
      td.style.backgroundColor = '';
    });
  }

  function _v99ApplySingleHighlight(tr) {
    if (!tr || !tr.parentElement || tr.parentElement.tagName !== 'TBODY') return;
    const tbody = tr.parentElement;
    const tbl = tbody.closest('table');
    Array.from(tbody.querySelectorAll('tr')).forEach(other => {
      if (other !== tr) {
        _v99ClearRowHighlight(other);
      }
    });
    tr.classList.add('v99-active-row');
    tr.style.position = 'sticky';
    tr.style.top = '34px';
    tr.style.zIndex = '6';
    tr.style.backgroundColor = '#fef08a';
    tr.querySelectorAll('td').forEach(td => {
      td.style.position = 'sticky';
      td.style.top = '34px';
      td.style.zIndex = '6';
      td.style.backgroundColor = '#fef08a';
    });
    if (tbl) {
      _v99SelectedRowByTable.set(tbl, tr);
    }
  }

  function _v99SyncTables() {
    const tables = document.querySelectorAll('#mainView table.dt, #opsDetailPanel table.dt, .tbl-wrap table.dt');
    tables.forEach(tbl => {
      const tbody = tbl.querySelector('tbody');
      if (!tbody) return;
      const rows = Array.from(tbody.querySelectorAll('tr'));
      if (!rows.length) return;

      // In bottom detail/summary tables (#opsDetailPanel or totals rows), keep summary/total row sticky if present
      if (tbl.closest('#opsDetailPanel')) {
        const sumRow = rows.find(r => /TOTAL|SOLDE|CUMUL/i.test(r.textContent || ''));
        if (sumRow) {
          _v99ApplySingleHighlight(sumRow);
          return;
        }
      }

      // In upper/main directory tables, ensure only ONE row stays highlighted when navigating between suppliers/clients
      let chosen = _v99SelectedRowByTable.get(tbl);
      if (!chosen || !tbody.contains(chosen)) {
        const highlightedList = rows.filter(r => {
          const st = (r.getAttribute('style') || '').toLowerCase();
          return r.classList.contains('v99-active-row') || r.classList.contains('selected') || st.includes('fef08a') || st.includes('fef9c3') || st.includes('fde') || st.includes('yellow');
        });
        // Keep ONLY the last clicked/highlighted row and clear any stale ones
        chosen = highlightedList.length ? highlightedList[highlightedList.length - 1] : null;
      }

      rows.forEach(r => {
        if (r !== chosen) {
          _v99ClearRowHighlight(r);
        }
      });

      if (chosen) {
        _v99ApplySingleHighlight(chosen);
      }
    });
  }

  document.addEventListener('click', function(ev) {
    const tr = ev.target && ev.target.closest ? ev.target.closest('table.dt tbody tr') : null;
    if (tr && tr.closest('#mainView, #opsDetailPanel')) {
      const tbl = tr.closest('table');
      if (tbl) {
        _v99SelectedRowByTable.set(tbl, tr);
      }
      _v99ApplySingleHighlight(tr);
      setTimeout(_v99SyncTables, 30);
    }
  }, true);

  let _t99 = null, _busy99 = false;
  const _obs99 = new MutationObserver(() => {
    if (_busy99) return;
    clearTimeout(_t99);
    _t99 = setTimeout(() => {
      _busy99 = true;
      try { _v99SyncTables(); } finally { _busy99 = false; }
    }, 180);
  });
  

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _v99SyncTables);
  } else {
    _v99SyncTables();
  }
})();



// === V111 ENGINE: MENU-CONTROLLED SHOW/HIDE FOR STUDIO SETTINGS PANEL (KEEP LOWER PRINT MENUS AS-IS) ===
(function() {
  window.v111ApplyStudioMenuMode = function(mode) {
    const sel = document.getElementById('v111StudioMenuSel');
    const chosen = mode || (sel ? sel.value : 'menu_hidden');
    const mainV = document.getElementById('mainView');
    if (!mainV) return;

    const studioHdr = Array.from(mainV.querySelectorAll('h3, div')).find(el =>
      (el.textContent || '').includes('Studio de Tableaux')
    );
    const studioCard = studioHdr ? studioHdr.closest('.card') : null;
    if (!studioCard) return;

    // Studio control sections: table/title/orientation box, columns box, multi-filters box
    const boxes = Array.from(studioCard.children).filter(ch => {
      const t = (ch.textContent || '');
      return t.includes('CHOISIR LE TABLEAU') || t.includes('COLONNES À AFFICHER') || t.includes('FILTRES MULTI-COLONNES');
    });

    const showAll = (chosen === 'show_all');
    const showColsOnly = (chosen === 'show_cols');
    const showFiltersOnly = (chosen === 'show_filters');
    const showTablePickOnly = (chosen === 'show_table');

    boxes.forEach(b => {
      const txt = b.textContent || '';
      const isTableBox = txt.includes('CHOISIR LE TABLEAU');
      const isColsBox = txt.includes('COLONNES À AFFICHER');
      const isFiltersBox = txt.includes('FILTRES MULTI-COLONNES');

      let visible = false;
      if (showAll) visible = true;
      else if (showTablePickOnly && isTableBox) visible = true;
      else if (showColsOnly && isColsBox) visible = true;
      else if (showFiltersOnly && isFiltersBox) visible = true;

      b.style.display = visible ? '' : 'none';
    });
  };

  function _v111InjectStudioMenu() {
    const mainV = document.getElementById('mainView');
    if (!mainV || !(mainV.innerHTML || '').includes("Centre d'Impressions")) return;
    const studioHdr = Array.from(mainV.querySelectorAll('h3, div')).find(el =>
      (el.textContent || '').includes('Studio de Tableaux')
    );
    if (!studioHdr || document.getElementById('v111StudioMenuSel')) return;

    const actionsBox = studioHdr.querySelector('.actions') || studioHdr.parentElement;
    if (!actionsBox) return;

    const wrap = document.createElement('span');
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-right:6px';
    wrap.innerHTML = `
      <select id="v111StudioMenuSel" onchange="v111ApplyStudioMenuMode(this.value)" style="padding:4px 8px;border-radius:6px;border:1px solid #cbd5e1;font-size:12px;background:#fff">
        <option value="menu_hidden">Menu Studio : Masqué (Aperçu propre)</option>
        <option value="show_table">Menu Studio : Choix Tableau &amp; Mise en page</option>
        <option value="show_cols">Menu Studio : Colonnes &amp; Ordre</option>
        <option value="show_filters">Menu Studio : Filtres Multi-Critères</option>
        <option value="show_all">Menu Studio : Tout Afficher</option>
      </select>
    `;
    actionsBox.insertBefore(wrap, actionsBox.firstChild);
    window.v111ApplyStudioMenuMode('menu_hidden');
  }

  const _obs111 = new MutationObserver(() => {
    _v111InjectStudioMenu();
  });
  
})();



// === V112 ENGINE: HYBRID LAN + REMOTE INTERNET ACCESS HELPER ===
(function() {
  window.v112ShowHybridAccessInfo = async function() {
    let info = { lan_ip: '192.168.100.254', port: 8090, url: window.location.origin };
    try {
      const r = await api('/api/server_info');
      if (r && r.lan_ip) info = r;
    } catch (e) {}

    document.getElementById('v112NetModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v112NetModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.66);z-index:10950;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:640px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15.5px;color:#0f172a">Accès Réseau Local (LAN) &amp; Utilisateurs Distants (Internet)</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v112NetModal').remove()">✕</button>
        </div>
        <div style="font-size:12.5px;line-height:1.65;color:#1e293b">
          <div><b>1. Réseau Local (Bureau / LAN) :</b> <code>http://${info.lan_ip}:${info.port}</code></div>
          <div><b>2. Accès Distant (Utilisateurs via Internet) :</b> Utiliser un réseau privé virtuel (VPN d'entreprise) ou une redirection de port sécurisée (Port Forwarding vers le port <code>${info.port}</code> du serveur local) avec authentification par utilisateur et mot de passe.</div>
          <div><b>3. Sécurité :</b> Ne pas exposer le port sans pare-feu ni mot de passe fort ; maintenir les sauvegardes automatiques actives.</div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:14px">
          <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('v112NetModal').remove()">Fermer</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };
})();



// === V119 ENGINE: SINGLE UNIFIED PAGE OBSERVER (ESSENTIAL TASKS ONLY, ZERO BLOAT) ===
(function() {
  const st119 = document.createElement('style');
  st119.id = 'v119-clean-style';
  st119.textContent = `
    .main { padding: 12px 18px !important; background: #F1F5F9 !important; }
    .view-header { margin-bottom: 10px !important; padding-bottom: 6px; border-bottom: 1px solid #E2E8F0; }
    .card { padding: 13px 15px !important; margin-bottom: 12px !important; border-color: #CBD5E1 !important; }
    .tbl-wrap { max-height: 68vh; overflow: auto; border-radius: 8px; border: 1px solid #CBD5E1; }
    table.dt th { position: sticky; top: 0; z-index: 4; font-size: 11.5px !important; padding: 8px 9px !important; }
    table.dt td { font-size: 12.2px !important; padding: 7px 9px !important; line-height: 1.38; }
    #mainView.v119-focus-data .card.v119-has-form { display: none !important; }
    .v119-drag-handle { cursor: move !important; user-select: none; }
    .v119-backdrop-clear { background: rgba(15, 23, 42, 0.14) !important; backdrop-filter: none !important; }
    #v119MenuPageWrap {
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-left: 4px solid #1B263B;
      border-radius: 10px;
      padding: 8px 12px;
      margin-bottom: 10px;
      font-size: 12px;
    }
    #v119MenuPageHeader { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    #v119MenuPageBody { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; padding-top: 8px; border-top: 1px dashed #E2E8F0; }
    #v119MenuPageWrap.v119-collapsed #v119MenuPageBody { display: none !important; }
    #v119MenuPageWrap select, #v119MenuPageWrap input { padding: 5px 8px; border: 1px solid #CBD5E1; border-radius: 6px; font-size: 12px; background: #F8FAFC; color: #0F172A; max-width: 250px; }
    .v119-spec-badge { display: inline-flex; align-items: center; gap: 6px; background: #EFF6FF; color: #1E3A8A; border: 1px solid #BFDBFE; border-radius: 999px; padding: 2px 10px; font-weight: 700; font-size: 11.5px; }
    .v119-dock-bar { display: none; align-items: center; justify-content: space-between; gap: 8px; background: #FEF08A; border: 1.5px solid #EAB308; color: #0F172A; padding: 6px 10px; border-radius: 7px; font-size: 11.8px; font-weight: 700; margin-top: 6px; margin-bottom: 6px; overflow-x: auto; }
    .v119-dock-bar.active { display: flex; }
  `;
  document.head.appendChild(st119);

  const _specialtyMap = {
    dashboard: 'Pilotage & Direction — Vue globale KPI, stock et activité',
    impressions: 'Centre d\'Impressions A4 — États officiels et personnalisation',
    stock: 'Magasin & Inventaire — Stock, pièces, zones et valorisation CUMP',
    archive_stock: 'Magasin & Inventaire — Archive stock 2026 (Contrôle)',
    inventaire: 'Magasin & Inventaire — Inventaire physique et écarts',
    br: 'Magasin & Inventaire — Bons de réception (BR — TVA au Feu Vert Finance)',
    feu_vert: 'Magasin & Finance — Validation & TVA 19% pour Comptabilité & Finance',
    bs: 'Magasin & Inventaire — Bons de sortie (BS) & recherche intelligente pièces',
    bc: 'Achats & Atelier — Bons de commande (BC)',
    flotte: 'Achats & Atelier — Flotte matériels, conformité et conducteurs',
    om: 'Achats & Atelier — Ordres de mission (OM)',
    fournisseurs: 'Commercial & Finance — Répertoire fournisseurs',
    etat_fournisseur: 'Commercial & Finance — États, factures cumulées et règlements',
    sous_traitants: 'Commercial & Finance — Sous-traitants',
    clients: 'Commercial & Finance — Suivi clients & créances',
    factures: 'Commercial & Finance — Facturation clients',
    contrats: 'Commercial & Finance — Contrats & alertes',
    pointage: 'Commercial & Finance — Pointage clients (ENTP)',
    penalites_entp: 'Commercial & Finance — Pénalités ENTP & formules',
    caisse_admin: 'Commercial & Finance — Caisse administration',
    rh: 'Ressources Humaines — Personnel RH (PCPAIE)',
    transfert_rh: 'Ressources Humaines — Transfert employé',
    paie: 'Ressources Humaines — Paie mensuelle & CCP',
    badges_rh: 'Ressources Humaines — Badges employés',
    tenues_rh: 'Ressources Humaines — Tenues sécurité (EPI)',
    releves_rh: 'Ressources Humaines — Relèves grutiers & zones TP',
    audit: 'Direction & Sécurité — Monitoring & journal d\'audit',
    sauvegardes: 'Direction & Sécurité — Sauvegardes automatiques BDD',
    utilisateurs: 'Direction & Sécurité — Utilisateurs & rôles'
  };

  let _collapsed = false;
  let _secEls = [];
  let _cmdEls = [];
  let _lastView = '';
  let _lastLen = -1;

  function _resetPointerState() {
    document.body.style.cursor = 'auto';
    document.documentElement.style.cursor = 'auto';
    document.body.style.pointerEvents = 'auto';
    const mv = document.getElementById('mainView');
    if (mv) { mv.style.pointerEvents = 'auto'; mv.style.cursor = 'auto'; }
  }

  window.v119ToggleMenu = function() {
    _collapsed = !_collapsed;
    const w = document.getElementById('v119MenuPageWrap');
    const b = document.getElementById('v119ToggleBtn');
    if (w) w.classList.toggle('v119-collapsed', _collapsed);
    if (b) b.textContent = _collapsed ? '☰ Afficher Menu Page' : '▾ Masquer Menu Page';
  };

  window.v119JumpSec = function(v) {
    if (v === '') return;
    const el = _secEls[Number(v)];
    const sel = document.getElementById('v119SecSel');
    if (sel) sel.value = '';
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  window.v119RunCmd = function(v) {
    if (v === '') return;
    const btn = _cmdEls[Number(v)];
    const sel = document.getElementById('v119CmdSel');
    if (sel) sel.value = '';
    if (btn && typeof btn.click === 'function') btn.click();
  };

  window.v119SetMode = function(mode) {
    const mv = document.getElementById('mainView');
    if (!mv) return;
    mv.classList.toggle('v119-focus-data', mode === 'focus_data');
  };

  window.v119Filter = function(q) {
    const mv = document.getElementById('mainView');
    if (!mv) return;
    const n = String(q || '').trim().toLowerCase();
    mv.querySelectorAll('table tbody tr').forEach(tr => {
      if (tr.parentElement && tr.parentElement.tagName === 'THEAD') return;
      tr.style.display = (!n || (tr.textContent || '').toLowerCase().includes(n)) ? '' : 'none';
    });
  };

  function _makeDraggable(box, ov) {
    if (!box || box.dataset.v119Drag === '1') return;
    box.dataset.v119Drag = '1';
    const handle = box.querySelector('#modalHdr, h3, h2') || box.firstElementChild;
    if (!handle) return;
    handle.classList.add('v119-drag-handle');
    if (ov && !handle.querySelector('.v119-peek')) {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = 'btn btn-ghost btn-sm v119-peek';
      p.style.cssText = 'padding:2px 7px;font-size:11px;margin-left:8px';
      p.textContent = '👁️ Arrière-plan';
      p.onclick = e => { e.stopPropagation(); ov.classList.toggle('v119-backdrop-clear'); };
      const cb = handle.querySelector('button');
      if (cb) handle.insertBefore(p, cb); else handle.appendChild(p);
    }
    let down = false, sx = 0, sy = 0, ol = 0, ot = 0;
    handle.addEventListener('mousedown', e => {
      if (e.target && e.target.closest('button, input, select, a')) return;
      down = true;
      const r = box.getBoundingClientRect();
      box.style.position = 'fixed'; box.style.margin = '0';
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px';
      sx = e.clientX; sy = e.clientY; ol = r.left; ot = r.top;
      if (ov) ov.classList.add('v119-backdrop-clear');
      e.preventDefault();
    });
    document.addEventListener('mousemove', e => {
      if (!down) return;
      box.style.left = Math.min(window.innerWidth - 120, Math.max(-box.offsetWidth + 120, ol + (e.clientX - sx))) + 'px';
      box.style.top = Math.min(window.innerHeight - 60, Math.max(6, ot + (e.clientY - sy))) + 'px';
    });
    document.addEventListener('mouseup', () => { down = false; });
  }

  function _syncSelectedDock() {
    document.querySelectorAll('#mainView table.dt').forEach(tbl => {
      const wrap = tbl.closest('.tbl-wrap');
      if (!wrap) return;
      let dock = wrap.nextElementSibling;
      if (!dock || !dock.classList || !dock.classList.contains('v119-dock-bar')) {
        dock = document.createElement('div');
        dock.className = 'v119-dock-bar';
        wrap.insertAdjacentElement('afterend', dock);
      }
      const sel = tbl.querySelector('tbody tr.selected, tbody tr.row-active');
      if (!sel || sel.style.display === 'none') {
        dock.classList.remove('active');
        return;
      }
      const wr = wrap.getBoundingClientRect();
      const sr = sel.getBoundingClientRect();
      if (sr.bottom >= wr.top + 34 && sr.top <= wr.bottom - 8) {
        dock.classList.remove('active');
        return;
      }
      const txt = Array.from(sel.children).slice(0, 6).map(td => (td.innerText || '').trim()).filter(Boolean).join('  |  ');
      dock.innerHTML = `<span>📌 Ligne sélectionnée : <b>${txt}</b></span><button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:11px" onclick="this.parentElement.previousElementSibling?.querySelector('tbody tr.selected, tbody tr.row-active')?.scrollIntoView({block:'center',behavior:'smooth'})">🎯 Centrer</button>`;
      dock.classList.add('active');
    });
  }

  function _enforceBRNoTVA() {
    const tva = document.getElementById('brTVA');
    if (!tva) return;
    const curDoc = (typeof _brDocs !== 'undefined' && typeof _brCur !== 'undefined' && _brCur)
      ? (_brDocs || []).find(d => d.num_br === _brCur) : null;
    const okFin = curDoc && String(curDoc.statut_validation || '').toUpperCase() === 'FEU VERT FINANCE';
    const wrap = tva.closest('div');
    if (okFin) {
      if (wrap) wrap.style.display = '';
      tva.disabled = false;
    } else {
      tva.value = 'NON';
      tva.disabled = true;
      if (wrap) wrap.style.display = 'none';
    }
  }

  function _buildMenuPageOnce() {
    const mv = document.getElementById('mainView');
    if (!mv || !mv.children.length) return;
    const view = (typeof CURRENT_VIEW !== 'undefined' && CURRENT_VIEW) ? CURRENT_VIEW : 'page';
    const len = mv.children.length;
    const ex = document.getElementById('v119MenuPageWrap');
    if (ex && _lastView === view && _lastLen === len) return;
    _lastView = view;
    _lastLen = len;

    const cards = Array.from(mv.querySelectorAll('.card'));
    cards.forEach(c => {
      if (c.querySelector('.form-grid') && !c.querySelector('table')) c.classList.add('v119-has-form');
      else c.classList.remove('v119-has-form');
    });
    _secEls = cards;
    const secOpts = cards.map((c, i) => {
      const h = c.querySelector('h3, h2');
      const t = h ? (h.textContent || '').replace(/\s+/g, ' ').trim() : `Section ${i + 1}`;
      return `<option value="${i}">${i + 1}. ${t.slice(0, 44)}</option>`;
    }).join('');

    _cmdEls = Array.from(mv.querySelectorAll('.view-header button, .card h3 button')).filter(b => {
      if (b.closest('#v119MenuPageWrap')) return false;
      const lbl = (b.textContent || '').trim();
      return lbl.length >= 2 && lbl.length <= 44;
    });
    const cmdOpts = _cmdEls.map((b, i) => `<option value="${i}">${(b.textContent || '').replace(/\s+/g, ' ').trim()}</option>`).join('');

    ex && ex.remove();
    const wrap = document.createElement('div');
    wrap.id = 'v119MenuPageWrap';
    if (_collapsed) wrap.classList.add('v119-collapsed');
    wrap.innerHTML = `
      <div id="v119MenuPageHeader">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
          <button type="button" id="v119ToggleBtn" class="btn btn-ghost btn-sm" style="padding:3px 9px;font-size:11.5px" onclick="v119ToggleMenu()">${_collapsed ? '☰ Afficher Menu Page' : '▾ Masquer Menu Page'}</button>
          <span class="v119-spec-badge">ℹ️ ${_specialtyMap[view] || view.toUpperCase()}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <input type="text" id="v119FilterInp" oninput="v119Filter(this.value)" placeholder="Filtrer la page..." style="width:170px">
          <button type="button" class="btn btn-ghost btn-sm" style="padding:3px 7px" onclick="const i=document.getElementById('v119FilterInp');if(i){i.value='';v119Filter('');}">✕</button>
        </div>
      </div>
      <div id="v119MenuPageBody">
        <select id="v119SecSel" onchange="v119JumpSec(this.value)"><option value="">Aller à une section (${cards.length})...</option>${secOpts}</select>
        <select id="v119CmdSel" onchange="v119RunCmd(this.value)"><option value="">Commandes de la page (${_cmdEls.length})...</option>${cmdOpts}</select>
        <select id="v119DispSel" onchange="v119SetMode(this.value)">
          <option value="full">Affichage : Complet</option>
          <option value="focus_data">Affichage : Tableaux uniquement</option>
        </select>
      </div>`;
    const vh = mv.querySelector('.view-header');
    if (vh && vh.nextSibling) mv.insertBefore(wrap, vh.nextSibling);
    else mv.insertBefore(wrap, mv.firstChild);
  }

  function _runEssentialViewSync() {
    _resetPointerState();
    _buildMenuPageOnce();
    _enforceBRNoTVA();
    _syncSelectedDock();
    const stdBox = document.querySelector('#modalOverlay .modal-box');
    const stdOv = document.getElementById('modalOverlay');
    if (stdBox && stdOv && stdOv.style.display !== 'none') _makeDraggable(stdBox, stdOv);
  }

  // Single lightweight observer on #mainView childList only (zero attribute/subtree thrashing)
  let _syncTimer = null, _inSync = false;
  const _v119Observer = new MutationObserver(() => {
    if (_inSync) return;
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(() => {
      _inSync = true;
      try { _runEssentialViewSync(); } finally { _inSync = false; }
    }, 120);
  });

  const targetRoot = document.getElementById('mainView') || document.body;
  if (targetRoot) _v119Observer.observe(targetRoot, { childList: true });
  document.addEventListener('scroll', _syncSelectedDock, true);
  document.addEventListener('click', e => {
    _resetPointerState();
    if (e.target && e.target.closest('table.dt tbody tr')) setTimeout(_syncSelectedDock, 40);
  }, true);
})();



// === V138 ENGINE: STICKY KEY COLUMNS ON HORIZONTAL SCROLL + CUSTOM COLUMN VISIBILITY TOGGLES ===
(function() {
  const st126 = document.createElement('style');
  st126.id = 'v126-clean-stock-css';
  st126.textContent = `
    .v126-iso-bar {
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-left: 4px solid #1E5631;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
    }
    .v126-iso-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px;
      margin-top: 8px;
    }
    .v126-iso-kpi {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 7px;
      padding: 6px 10px;
    }
    .v126-iso-kpi .lbl { font-size: 10.5px; color: #64748B; font-weight: 700; }
    .v126-iso-kpi .val { font-size: 15px; color: #0F172A; font-weight: 800; margin-top: 2px; }

    .v137-smart-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .v137-smart-bar input[type="text"] {
      flex: 1;
      min-width: 240px;
      padding: 6px 10px;
      border: 1px solid #94A3B8;
      border-radius: 6px;
      font-size: 12px;
      background: #FFFFFF;
    }
    .v137-mode-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.8px;
      font-weight: 700;
      color: #1E293B;
      cursor: pointer;
      user-select: none;
    }
    .v137-mode-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }

    .v138-col-picker-panel {
      display: none;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .v138-col-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    .v138-col-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid #CBD5E1;
      background: #FFFFFF;
      font-size: 11.5px;
      font-weight: 700;
      color: #1E293B;
      cursor: pointer;
      user-select: none;
    }
    .v138-col-chip.on {
      background: #EFF6FF;
      border-color: #2563EB;
      color: #1E3A8A;
    }
    .v138-col-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    /* Sticky key columns (Col 0 = Code, Col 1 = Désignation) during horizontal scroll */
    #v137TblWrap th.v138-sticky-1,
    #v137TblWrap td.v138-sticky-1 {
      position: sticky;
      left: 0;
      z-index: 4;
      min-width: 92px;
      max-width: 110px;
      background: #FFFFFF;
    }
    #v137TblWrap th.v138-sticky-2,
    #v137TblWrap td.v138-sticky-2 {
      position: sticky;
      left: 92px;
      z-index: 4;
      min-width: 210px;
      max-width: 260px;
      background: #FFFFFF;
      box-shadow: 3px 0 6px -2px rgba(15, 23, 42, 0.14);
    }
    #v137TblWrap thead th.v138-sticky-1,
    #v137TblWrap thead th.v138-sticky-2 {
      z-index: 8;
      background: #1B263B;
      color: #FFFFFF;
    }
    #v137TblWrap tbody tr.v137-row-match > td {
      background: #EFF6FF !important;
    }
    #v137TblWrap tbody tr.v137-row-selected > td,
    #v137TblWrap tbody tr.v137-row-selected > td.v138-sticky-1,
    #v137TblWrap tbody tr.v137-row-selected > td.v138-sticky-2 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }

    .v137-tbl-shell { position: relative; }
    .v137-sticky-pin {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 12px;
      background: #FEF3C7;
      border: 1.5px solid #D97706;
      border-radius: 7px;
      font-size: 11.8px;
      font-weight: 700;
      color: #78350F;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
      z-index: 25;
    }
    .v137-sticky-pin.top-pin { margin-bottom: 6px; }
    .v137-sticky-pin.bottom-pin { margin-top: 6px; }

    .v126-th-wrap {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .v126-sort-lbl { cursor: pointer; }
    .v126-flt-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 1px 5px;
      border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.4);
      background: rgba(255,255,255,0.16);
      color: #FFFFFF;
      font-size: 10.5px;
      cursor: pointer;
      line-height: 1.2;
    }
    .v126-flt-btn:hover, .v126-flt-btn.active {
      background: #F59E0B;
      color: #0F172A;
      border-color: #F59E0B;
      font-weight: 800;
    }

    #v126ColFilterMenu {
      position: fixed;
      z-index: 12000;
      background: #FFFFFF;
      border: 1.5px solid #1B263B;
      border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 295px;
      max-width: 92vw;
      padding: 10px;
      display: none;
      color: #0F172A;
      font-size: 12px;
    }
    .v126-dd-list {
      max-height: 220px;
      overflow-y: auto;
      border: 1px solid #E2E8F0;
      border-radius: 7px;
      padding: 5px;
      margin: 8px 0;
      background: #F8FAFC;
    }
    .v126-dd-item {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 4px 6px;
      border-radius: 5px;
      cursor: pointer;
      font-size: 11.8px;
    }
    .v126-dd-item:hover { background: #EFF6FF; }
    .v126-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st126);

  let _deletedZones = new Set();
  let _colFilters = {}; // colKey -> Set of selected strings (1, 2, or more)
  let _isoQuickFilter = 'ALL'; // ALL | CONFORME | QUARANTAINE | NO_EMP | RUPTURE
  let _sortKey = 'code';
  let _sortDir = 1;
  let _openColKey = null;
  let _smartQuery = '';
  let _smartFilterMode = true;
  let _selectedStkId = null;

  const STK_COLS = [
    { key: 'code', label: 'Code', type: 'ref', sticky: 1, visible: true },
    { key: 'designation', label: 'Désignation', type: 'text', sticky: 2, visible: true },
    { key: 'categorie', label: 'Catégorie', type: 'cat', visible: true },
    { key: 'engin', label: 'Engin', type: 'cat', visible: true },
    { key: 'zone', label: 'Zone / Magasin', type: 'cat', visible: true },
    { key: 'stock_initial', label: 'Init', type: 'num', visible: true },
    { key: 'entrees', label: 'Entr.', type: 'num', visible: true },
    { key: 'sorties', label: 'Sort.', type: 'num', visible: true },
    { key: 'derniere_entree_date', label: 'Dern. Entrée', type: 'date', visible: true },
    { key: 'derniere_sortie_date', label: 'Dern. Sortie', type: 'date', visible: true },
    { key: 'stock_final', label: 'Stock Final', type: 'num', visible: true },
    { key: 'pu_da', label: 'P.U CUMP (DA)', type: 'num', visible: true },
    { key: 'valeur_totale', label: 'Valeur (DA)', type: 'num', visible: true },
    { key: 'alerte', label: 'État Stock', type: 'status', visible: true },
    { key: 'statut_conformite', label: 'Statut ISO', type: 'status', visible: true },
    { key: 'remarque', label: 'Remarque', type: 'text', visible: true }
  ];

  function _getVisibleCols() {
    return STK_COLS.filter(c => c.visible !== false);
  }

  window.v146PrintStockA4 = function() {
    let cfg = {
      enabled: true,
      authorizedRoles: ['DIRECTEUR'],
      label: 'SARL EL HOUDA TRANS — DIRECTION / VISA',
      position: 'bottom-right',
      scale: 100,
      companyName: 'SARL EL HOUDA TRANS',
      companySub: 'Location Engins & Transport • Hassi Messaoud • RC / NIF / AI / RIB'
    };
    try {
      const raw = localStorage.getItem('el_houda_stamp_config_v141');
      if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
    } catch (e) {}

    const curRole = (typeof SESSION !== 'undefined' && SESSION.role) ? String(SESSION.role).toUpperCase() : 'UTILISATEUR';
    const roles = cfg.authorizedRoles || ['DIRECTEUR'];
    const canStamp = cfg.enabled && (roles.includes('TOUS') || roles.includes(curRole));

    const visCols = _getVisibleCols();
    const rows = _getFilteredAndSortedStock();
    const calcRows = (_smartQuery && !_smartFilterMode) ? rows.filter(x => _matchesSmartQuery(x, _smartQuery)) : rows;
    const totQty = calcRows.reduce((s, x) => s + Number(x.stock_final || 0), 0);
    const totVal = calcRows.reduce((s, x) => s + Number(x.valeur_totale || 0), 0);

    const posStyle = cfg.position === 'bottom-left' ? 'left:20px;bottom:16px;' : (cfg.position === 'top-right' ? 'right:20px;top:95px;' : 'right:20px;bottom:16px;');
    const sc = Math.max(0.6, Math.min(1.6, Number(cfg.scale || 100) / 100));

    const w = window.open('', '_blank', 'width=1060,height=780');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Stock & Pièces A4</title>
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
  .ctr { text-align: center; }
  .stamp-box { position: absolute; ${posStyle} transform: scale(${sc}) rotate(-6deg); border: 2.5px solid #1E3A8A; color: #1E3A8A; padding: 8px 14px; border-radius: 8px; font-weight: 800; font-size: 11px; text-align: center; background: rgba(255,255,255,0.88); pointer-events: none; }
  @media print { body { background: #fff; padding: 0; } .sheet { padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">Imprimer / PDF A4</button><button onclick="window.close()">Fermer</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>${cfg.companyName || 'SARL EL HOUDA TRANS'}</h1><div style="font-size:11px;color:#475569">${cfg.companySub || ''}</div></div></div>
    <div class="doc-title">ÉTAT DU STOCK &amp; PIÈCES (${calcRows.length} ARTICLES)</div>
    <table><thead><tr>${visCols.map(c => `<th class="${c.type==='num'?'num':''}">${c.label}</th>`).join('')}</tr></thead><tbody>
      ${calcRows.map(x => `<tr>${visCols.map(c => `<td class="${c.type==='num'?'num':(c.type==='date'?'ctr':'')}">${c.type==='num'?fmt(Number(x[c.key]||0)):(x[c.key]??'-')}</td>`).join('')}</tr>`).join('')}
      <tr style="background:#EEF2FF;font-weight:800"><td colspan="${visCols.length}">QUANTITÉ TOTALE : ${fmt(totQty)} u.  |  VALEUR TOTALE (CUMP) : ${fmt(totVal)} DA</td></tr>
    </tbody></table>
    ${canStamp ? `<div class="stamp-box">${cfg.label}<br><span style="font-size:9.5px;font-weight:600">${new Date().toLocaleDateString('fr-FR')}</span></div>` : ''}
  </div>
</body></html>`);
    w.document.close();
  };

  window.v138ToggleColPicker = function() {
    const p = document.getElementById('v138ColPickerPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderColVisibilityChips();
  };

  window.v138ToggleColumnVis = function(idx, checked) {
    if (STK_COLS[idx]) STK_COLS[idx].visible = !!checked;
    _renderColVisibilityChips();
    renderStkTable();
  };

  window.v138SetAllColsVisible = function(vis) {
    STK_COLS.forEach(c => { c.visible = !!vis; });
    _renderColVisibilityChips();
    renderStkTable();
  };

  function _renderColVisibilityChips() {
    const box = document.getElementById('v138ColChips');
    if (!box) return;
    box.innerHTML = STK_COLS.map((c, idx) => {
      const on = c.visible !== false;
      return `<label class="v138-col-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v138ToggleColumnVis(${idx}, this.checked)">
        <span>${c.label}${c.sticky ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  function _normSearch(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _matchesSmartQuery(item, qRaw) {
    const q = _normSearch(qRaw);
    if (!q) return true;
    const tokens = q.split(' ').filter(Boolean);
    const hay = _normSearch([
      item.code, item.designation, item.categorie, item.engin,
      item.zone, item.emplacement_iso, item.alerte, item.statut_conformite, item.remarque
    ].join(' '));
    return tokens.every(t => hay.includes(t));
  }

  function _syncDeletedZones() {
    if (typeof BOOT !== 'undefined' && BOOT.params && Array.isArray(BOOT.params.ZONE_DELETED)) {
      BOOT.params.ZONE_DELETED.forEach(z => {
        const v = String(z || '').trim().toUpperCase();
        if (v) _deletedZones.add(v);
      });
    }
  }

  function _getZones() {
    _syncDeletedZones();
    const s = new Set();
    if (typeof BOOT !== 'undefined' && BOOT.params && Array.isArray(BOOT.params.ZONE)) {
      BOOT.params.ZONE.forEach(z => {
        const v = String(z || '').trim().toUpperCase();
        if (v && !_deletedZones.has(v)) s.add(v);
      });
    }
    (_stockList || []).forEach(x => {
      const z1 = String(x.zone || '').trim().toUpperCase();
      const z2 = String(x.emplacement_iso || '').trim().toUpperCase();
      if (z1 && !_deletedZones.has(z1)) s.add(z1);
      if (z2 && !_deletedZones.has(z2)) s.add(z2);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'fr'));
  }

  function _syncFormZoneDropdown() {
    const zSel = document.getElementById('stkZone');
    if (!zSel) return;
    const cur = zSel.value;
    const zones = _getZones();
    zSel.innerHTML = zones.map(z => `<option value="${z}">${z}</option>`).join('');
    if (cur && zones.includes(cur)) zSel.value = cur;
  }

  function _valStr(item, key, type) {
    if (key === 'statut_conformite') {
      const s = String(item.statut_conformite || 'CONFORME').trim().toUpperCase();
      return s || 'CONFORME';
    }
    if (type === 'num') return fmt(Number(item[key] || 0));
    const v = item[key];
    if (v === null || v === undefined || String(v).trim() === '') return '-';
    return String(v).trim();
  }

  function _parseDateNum(s) {
    const m = String(s || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? Number(m[3] + m[2] + m[1]) : 0;
  }

  function _getFilteredAndSortedStock() {
    let rows = (_stockList || []).filter(item => {
      const stIso = String(item.statut_conformite || 'CONFORME').toUpperCase();
      if (_isoQuickFilter === 'CONFORME' && stIso !== 'CONFORME') return false;
      if (_isoQuickFilter === 'QUARANTAINE' && !stIso.includes('QUARANTAINE') && !stIso.includes('NON-CONFORME')) return false;
      if (_isoQuickFilter === 'NO_EMP' && String(item.emplacement_iso || '').trim() !== '') return false;
      if (_isoQuickFilter === 'RUPTURE' && String(item.alerte || '').toUpperCase() !== 'RUPTURE') return false;

      for (const col of STK_COLS) {
        const set = _colFilters[col.key];
        if (set && set.size > 0) {
          if (!set.has(_valStr(item, col.key, col.type))) return false;
        }
      }

      if (_smartQuery && _smartFilterMode) {
        if (!_matchesSmartQuery(item, _smartQuery)) return false;
      }
      return true;
    });

    const sortSpec = STK_COLS.find(c => c.key === _sortKey);
    rows.sort((a, b) => {
      if (sortSpec && sortSpec.type === 'num') {
        return (Number(a[_sortKey] || 0) - Number(b[_sortKey] || 0)) * _sortDir;
      }
      if (sortSpec && sortSpec.type === 'date') {
        return (_parseDateNum(a[_sortKey]) - _parseDateNum(b[_sortKey])) * _sortDir;
      }
      return String(a[_sortKey] ?? '').localeCompare(String(b[_sortKey] ?? ''), 'fr', { numeric: true }) * _sortDir;
    });
    return rows;
  }

  window.v137OnSmartSearch = function(val) {
    _smartQuery = val || '';
    renderStkTable();
  };

  window.v137ToggleSmartMode = function(checked) {
    _smartFilterMode = !!checked;
    renderStkTable();
  };

  window.v137ClearSmartSearch = function() {
    _smartQuery = '';
    const inp = document.getElementById('v137SmartInput');
    if (inp) inp.value = '';
    renderStkTable();
  };

  window.v126SortStock = function(key) {
    if (_sortKey === key) _sortDir *= -1;
    else { _sortKey = key; _sortDir = 1; }
    renderStkTable();
  };

  window.v126SetIsoFilter = function(mode) {
    _isoQuickFilter = mode || 'ALL';
    if (_isoQuickFilter === 'ALL') {
      _colFilters = {};
      _smartQuery = '';
      const inp = document.getElementById('v137SmartInput');
      if (inp) inp.value = '';
    }
    renderStkTable();
  };

  function _updateBidirectionalStickyPins() {
    const topPin = document.getElementById('v137StickyTop');
    const botPin = document.getElementById('v137StickyBottom');
    const wrap = document.getElementById('v137TblWrap');
    if (!topPin || !botPin || !wrap) return;

    if (!_selectedStkId) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const it = (_stockList || []).find(x => Number(x.id) === Number(_selectedStkId));
    const tr = document.querySelector(`#stkBody tr[data-stk-id="${_selectedStkId}"]`);
    if (!it || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }

    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const desc = `${it.code || ''} — ${it.designation || ''} | Zone: ${it.zone || '-'} | Stock: ${it.stock_final ?? 0} | P.U: ${fmt(it.pu_da)} DA`;

    if (rRect.bottom < wRect.top + 28) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `
        <span>Article sélectionné (au-dessus) : <b>${desc}</b></span>
        <span style="display:flex;gap:6px">
          <button type="button" class="btn btn-primary btn-sm" onclick="v137ScrollToSelected()">Revenir à la ligne</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="editStk(${it.id})">Éditer</button>
        </span>`;
    } else {
      topPin.style.display = 'none';
    }

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `
        <span>Article sélectionné (en dessous) : <b>${desc}</b></span>
        <span style="display:flex;gap:6px">
          <button type="button" class="btn btn-primary btn-sm" onclick="v137ScrollToSelected()">Revenir à la ligne</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="editStk(${it.id})">Éditer</button>
        </span>`;
    } else {
      botPin.style.display = 'none';
    }
  }

  window.v137ScrollToSelected = function() {
    if (!_selectedStkId) return;
    const tr = document.querySelector(`#stkBody tr[data-stk-id="${_selectedStkId}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateBidirectionalStickyPins, 120);
    }
  };

  window.v137SelectAndFill = function(id, scrollTopForm = false) {
    const x = (_stockList || []).find(i => Number(i.id) === Number(id));
    if (!x) return;
    _selectedStkId = Number(x.id);
    document.querySelectorAll('#stkBody tr.v137-row-selected').forEach(r => r.classList.remove('v137-row-selected'));
    const curTr = document.querySelector(`#stkBody tr[data-stk-id="${x.id}"]`);
    if (curTr) curTr.classList.add('v137-row-selected');

    document.getElementById('stkId').value = x.id;
    document.getElementById('stkDes').value = x.designation || '';
    document.getElementById('stkCat').value = x.categorie || '';
    document.getElementById('stkEng').value = x.engin || '';
    const zSel = document.getElementById('stkZone');
    if (zSel) {
      const zv = String(x.zone || '').trim().toUpperCase();
      if (zv && !Array.from(zSel.options).some(o => o.value === zv)) {
        const opt = document.createElement('option');
        opt.value = zv; opt.textContent = zv;
        zSel.appendChild(opt);
      }
      zSel.value = zv;
    }
    document.getElementById('stkInit').value = x.stock_initial ?? 0;
    document.getElementById('stkMin').value = x.stock_min ?? 1;
    document.getElementById('stkPU').value = x.pu_da ?? 0;
    document.getElementById('stkRem').value = x.remarque || '';

    if (scrollTopForm) {
      const mv = document.getElementById('mainView');
      if (mv) mv.scrollTop = 0;
    }
    _updateBidirectionalStickyPins();
  };

  window.v126OpenColMenu = function(colKey, btnEl) {
    let menu = document.getElementById('v126ColFilterMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v126ColFilterMenu';
      document.body.appendChild(menu);
    }
    if (_openColKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _openColKey = null;
      return;
    }
    _openColKey = colKey;

    const colSpec = STK_COLS.find(c => c.key === colKey) || { label: colKey, type: 'text' };
    const distinct = Array.from(new Set((_stockList || []).map(x => _valStr(x, colKey, colSpec.type)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = _colFilters[colKey] || new Set();

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${colSpec.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v126ColFilterMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v126MenuSearch" placeholder="Rechercher dans la liste..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v126-dd-list" id="v126MenuItems">
        ${distinct.map((val, i) => {
          const chk = curSet.has(val) ? 'checked' : '';
          const safe = val.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v126-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v126ClearOneCol('${colKey}')">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v126ApplyOneCol('${colKey}')">Appliquer</button>
      </div>
    `;
    menu._vals = distinct;

    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 310, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 300, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v126MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v126-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v126ApplyOneCol = function(colKey) {
    const menu = document.getElementById('v126ColFilterMenu');
    if (!menu) return;
    const vals = menu._vals || [];
    const chosen = new Set();
    menu.querySelectorAll('#v126MenuItems input[type="checkbox"]:checked').forEach(chk => {
      const v = vals[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (chosen.size > 0) _colFilters[colKey] = chosen;
    else delete _colFilters[colKey];
    menu.style.display = 'none';
    _openColKey = null;
    renderStkTable();
  };

  window.v126ClearOneCol = function(colKey) {
    delete _colFilters[colKey];
    const menu = document.getElementById('v126ColFilterMenu');
    if (menu) menu.style.display = 'none';
    _openColKey = null;
    renderStkTable();
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v126ColFilterMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v126ColFilterMenu') || e.target.closest('.v126-flt-btn')) return;
    menu.style.display = 'none';
    _openColKey = null;
  }, true);

  window.viewStock = async function() {
    _colFilters = {};
    _isoQuickFilter = 'ALL';
    _smartQuery = '';
    _selectedStkId = null;
    _stockList = await api('/api/stock');
    if (typeof CACHE !== 'undefined') CACHE.stock = _stockList;

    const isDir = (typeof SESSION !== 'undefined' && SESSION.role === 'DIRECTEUR');
    const zones = _getZones();
    if (typeof fillDL === 'function') fillDL('dlZones', zones);

    const total = _stockList.length;
    const nbConf = _stockList.filter(x => String(x.statut_conformite || 'CONFORME').toUpperCase() === 'CONFORME').length;
    const nbQuar = _stockList.filter(x => String(x.statut_conformite || '').toUpperCase().includes('QUARANTAINE') || String(x.statut_conformite || '').toUpperCase().includes('NON-CONFORME')).length;
    const nbNoEmp = _stockList.filter(x => !String(x.emplacement_iso || '').trim()).length;
    const nbRupt = _stockList.filter(x => String(x.alerte || '').toUpperCase() === 'RUPTURE').length;
    const nbBas = _stockList.filter(x => String(x.alerte || '').toUpperCase() === 'BAS').length;

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Stock &amp; Pièces de Rechange (${total} articles)</h1>
          <div class="sub">Valorisation CUMP en temps réel : Stock Initial + Entrées (BR) - Sorties (BS) + Retours</div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-gold" onclick="navTo('inventaire')">Inventaire Nouvel An</button>
          <a class="btn btn-success" href="/api/export/stock" download style="text-decoration:none">Exporter CSV</a>
        </div>
      </div>

      <div class="card">
        <h3>Ajouter / Modifier un Article <button type="button" class="btn btn-ghost btn-sm" onclick="clearStkForm()">Nouveau</button></h3>
        <input type="hidden" id="stkId">
        <div class="form-grid">
          <div><label>DÉSIGNATION *</label><input type="text" id="stkDes" placeholder="Nom de la pièce..."></div>
          <div><label>CATÉGORIE</label><input type="text" id="stkCat" list="dlCategories" placeholder="PNEUX, FILTRE, HUILE..."></div>
          <div><label>ENGIN</label><input type="text" id="stkEng" placeholder="XCMG, SANY, HOWO..."></div>
          <div>
            <label>ZONE / MAGASIN</label>
            <select id="stkZone">
              ${zones.map(z => `<option value="${z}">${z}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>${isDir ? 'STOCK INITIAL' : 'STOCK INITIAL (DIRECTEUR)'}</label>
            <input type="number" step="any" id="stkInit" value="0" ${isDir ? '' : 'readonly class="ro"'}>
          </div>
          <div><label>STOCK MIN</label><input type="number" step="any" id="stkMin" value="1"></div>
          <div><label>P.U (DA)</label><input type="number" step="any" id="stkPU" value="0"></div>
          <div><label>REMARQUE</label><input type="text" id="stkRem" placeholder="Observation / ملاحظة..."></div>
        </div>
        <button type="button" class="btn btn-primary" onclick="saveStk()">Enregistrer Article</button>
      </div>

      <div class="v126-iso-bar" id="v121IsoPanel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <b style="color:#1B263B;font-size:13.5px">Pilotage Qualité &amp; Traçabilité ISO 9001 — Magasin</b>
            <div style="font-size:11px;color:#64748B">Code &amp; Désignation fixés au défilement horizontal • Cliquez sur <b>▾</b> pour filtrer 1 ou plusieurs éléments</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px">
            <button type="button" class="btn btn-primary btn-sm" onclick="v122OpenWarehousesManager()">Gérer les Magasins</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v126SetIsoFilter('ALL')">Tous (${total})</button>
            <button type="button" class="btn btn-success btn-sm" onclick="v126SetIsoFilter('CONFORME')">Conformes (${nbConf})</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="v126SetIsoFilter('QUARANTAINE')">Quarantaine (${nbQuar})</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v126SetIsoFilter('NO_EMP')">Sans Emplacement (${nbNoEmp})</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="v126SetIsoFilter('RUPTURE')">Ruptures (${nbRupt})</button>
          </div>
        </div>
        <div class="v126-iso-kpis">
          <div class="v126-iso-kpi"><div class="lbl">Articles Référencés</div><div class="val">${total}</div></div>
          <div class="v126-iso-kpi"><div class="lbl">Conformes ISO</div><div class="val" style="color:#15803D">${nbConf}</div></div>
          <div class="v126-iso-kpi"><div class="lbl">Quarantaine / Non-Conf.</div><div class="val" style="color:#B91C1C">${nbQuar}</div></div>
          <div class="v126-iso-kpi"><div class="lbl">Sans Emplacement ISO</div><div class="val" style="color:#B45309">${nbNoEmp}</div></div>
          <div class="v126-iso-kpi"><div class="lbl">Rupture / Stock Bas</div><div class="val">${nbRupt} / ${nbBas}</div></div>
        </div>
      </div>

      <div class="card">
        <div class="v137-smart-bar">
          <input type="text" id="v137SmartInput" placeholder="Recherche intelligente dans les articles (code, désignation, catégorie, engin, magasin, remarque)..." oninput="v137OnSmartSearch(this.value)">
          <label class="v137-mode-toggle">
            <input type="checkbox" id="v137SmartFilterChk" ${_smartFilterMode ? 'checked' : ''} onchange="v137ToggleSmartMode(this.checked)">
            <span>Filtrer (sinon surligner)</span>
          </label>
          <button type="button" class="btn btn-ghost btn-sm" onclick="v137ClearSmartSearch()">Effacer recherche</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v138ToggleColPicker()">Colonnes</button>
          <button type="button" class="btn btn-gold btn-sm" onclick="v146PrintStockA4()">Impression &amp; Cachet A4</button>
        </div>

        <div id="v138ColPickerPanel" class="v138-col-picker-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
            <b style="font-size:12px;color:#1B263B">Afficher / Masquer les colonnes du tableau :</b>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-ghost btn-sm" onclick="v138SetAllColsVisible(true)">Tout afficher</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="v138ToggleColPicker()">Fermer</button>
            </div>
          </div>
          <div id="v138ColChips" class="v138-col-chips"></div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;font-size:12px">
          <b id="v126CountLabel">Affichage : ${total} / ${total} articles</b>
          <div id="v126TotalsLabel" style="font-weight:700;color:#1E293B"></div>
          <button type="button" class="btn btn-ghost btn-sm" onclick="v126SetIsoFilter('ALL')">Réinitialiser tous les filtres</button>
        </div>

        <div class="v137-tbl-shell">
          <div id="v137StickyTop" class="v137-sticky-pin top-pin"></div>
          <div class="tbl-wrap" id="v137TblWrap" onscroll="void(0)">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead id="v126StkHead"></thead>
              <tbody id="stkBody"></tbody>
            </table>
          </div>
          <div id="v137StickyBottom" class="v137-sticky-pin bottom-pin"></div>
        </div>
      </div>
    `;

    const tblWrap = document.getElementById('v137TblWrap');
    if (tblWrap) {
      tblWrap.addEventListener('scroll', _updateBidirectionalStickyPins, { passive: true });
    }
    window.addEventListener('scroll', _updateBidirectionalStickyPins, { passive: true });

    renderStkTable();
  };

  function _renderCellByKey(x, c) {
    const stickyCls = c.sticky ? `v138-sticky-${c.sticky}` : '';
    if (c.key === 'code') return `<td class="${stickyCls}"><b>${x.code || ''}</b></td>`;
    if (c.key === 'designation') return `<td class="${stickyCls}">${x.designation || ''}</td>`;
    if (c.key === 'categorie') return `<td><span class="bdg bdg-info">${x.categorie || '-'}</span></td>`;
    if (c.key === 'engin') return `<td>${x.engin || '-'}</td>`;
    if (c.key === 'zone') return `<td>${x.zone || '-'}</td>`;
    if (c.key === 'stock_initial') return `<td class="num">${x.stock_initial ?? 0}</td>`;
    if (c.key === 'entrees') return `<td class="num">${x.entrees ?? 0}</td>`;
    if (c.key === 'sorties') return `<td class="num">${x.sorties ?? 0}</td>`;
    if (c.key === 'derniere_entree_date') return `<td class="ctr">${x.derniere_entree_date || '-'}</td>`;
    if (c.key === 'derniere_sortie_date') return `<td class="ctr">${x.derniere_sortie_date || '-'}</td>`;
    if (c.key === 'stock_final') return `<td class="num"><b>${x.stock_final ?? 0}</b></td>`;
    if (c.key === 'pu_da') return `<td class="num">${fmt(x.pu_da)}</td>`;
    if (c.key === 'valeur_totale') return `<td class="num">${fmt(x.valeur_totale)}</td>`;
    if (c.key === 'alerte') {
      const cls = x.alerte === 'OK' ? 'bdg-ok' : (x.alerte === 'BAS' ? 'bdg-warn' : 'bdg-err');
      return `<td><span class="bdg ${cls}">${x.alerte || 'OK'}</span></td>`;
    }
    if (c.key === 'statut_conformite') {
      const isoSt = String(x.statut_conformite || 'CONFORME').toUpperCase();
      const isoCls = isoSt === 'CONFORME' ? 'bdg-ok' : (isoSt.includes('QUARANTAINE') || isoSt.includes('NON-CONFORME') ? 'bdg-err' : 'bdg-warn');
      return `<td><span class="bdg ${isoCls}">${isoSt}</span></td>`;
    }
    if (c.key === 'remarque') return `<td>${x.remarque || ''}</td>`;
    return `<td>${x[c.key] ?? ''}</td>`;
  }

  window.renderStkTable = function() {
    const thead = document.getElementById('v126StkHead');
    const tbody = document.getElementById('stkBody');
    if (!thead || !tbody) return;

    const visCols = _getVisibleCols();

    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const fSet = _colFilters[c.key];
        const fCnt = fSet ? fSet.size : 0;
        const sortArrow = _sortKey === c.key ? (_sortDir === 1 ? '▲' : '▼') : '⇅';
        const stickyCls = c.sticky ? `v138-sticky-${c.sticky}` : '';
        return `<th class="${c.type === 'num' ? 'num' : ''} ${stickyCls}">
          <span class="v126-th-wrap">
            <span class="v126-sort-lbl" onclick="v126SortStock('${c.key}')">${c.label} ${sortArrow}</span>
            <button type="button" class="v126-flt-btn ${fCnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v126OpenColMenu('${c.key}', this)">${fCnt > 0 ? `▾(${fCnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    const rows = _getFilteredAndSortedStock();
    const visibleForTotals = (_smartQuery && !_smartFilterMode)
      ? rows.filter(x => _matchesSmartQuery(x, _smartQuery))
      : rows;

    const totQty = visibleForTotals.reduce((s, x) => s + Number(x.stock_final || 0), 0);
    const totVal = visibleForTotals.reduce((s, x) => s + Number(x.valeur_totale || 0), 0);

    const lbl = document.getElementById('v126CountLabel');
    if (lbl) lbl.textContent = `Affichage : ${visibleForTotals.length} / ${(_stockList || []).length} articles`;
    const totLbl = document.getElementById('v126TotalsLabel');
    if (totLbl) totLbl.innerHTML = `Quantité Filtrée : <span style="color:#15803D">${fmt(totQty)} u.</span> &nbsp;|&nbsp; Valeur Filtrée (CUMP) : <span style="color:#1B263B">${fmt(totVal)} DA</span>`;

    const isDir = (typeof SESSION !== 'undefined' && SESSION.role === 'DIRECTEUR');
    const htmlRows = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const x = rows[i];
      const isSel = _selectedStkId && Number(x.id) === Number(_selectedStkId);
      const isMatch = (_smartQuery && !_smartFilterMode) && _matchesSmartQuery(x, _smartQuery);
      const trClasses = [isSel ? 'v137-row-selected' : '', isMatch ? 'v137-row-match' : ''].filter(Boolean).join(' ');

      htmlRows[i] = `<tr data-stk-id="${x.id}" class="${trClasses}" style="cursor:pointer" onclick="v137SelectAndFill(${x.id}, false)">
        ${visCols.map(c => _renderCellByKey(x, c)).join('')}
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-ghost btn-sm" onclick="editStk(${x.id})">Éditer</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="v121OpenIsoModal(${x.id})">ISO</button>
          ${isDir ? `<button type="button" class="btn btn-danger btn-sm" onclick="v126DeleteStk(${x.id})">🗑</button>` : ''}
        </td>
      </tr>`;
    }
    tbody.innerHTML = htmlRows.join('');
    _updateBidirectionalStickyPins();
  };

  window.editStk = function(id) {
    v137SelectAndFill(id, true);
  };

  window.clearStkForm = function() {
    _selectedStkId = null;
    document.querySelectorAll('#stkBody tr.v137-row-selected').forEach(r => r.classList.remove('v137-row-selected'));
    ['stkId', 'stkDes', 'stkCat', 'stkEng', 'stkRem'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    document.getElementById('stkInit').value = 0;
    document.getElementById('stkMin').value = 1;
    document.getElementById('stkPU').value = 0;
    _updateBidirectionalStickyPins();
  };

  window.saveStk = async function() {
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
      if (typeof markTabDirty === 'function') markTabDirty(false);
      await viewStock();
    } catch (e) {
      if (String(e.message || '').includes('DOUBLON') && typeof showModal === 'function') {
        await showModal({ title: 'Doublon détecté dans le Stock', message: e.message, type: 'warn', buttons: [{ label: 'Compris', value: true, cls: 'btn-primary' }] });
      } else {
        toast(e.message, true);
      }
    }
  };

  window.v126DeleteStk = async function(id) {
    const x = (_stockList || []).find(i => Number(i.id) === Number(id));
    if (!x) return;
    if (!confirm(`Supprimer l'article « ${x.designation} » (${x.code}) du stock ?`)) return;
    try {
      await api('/api/stock/delete', 'POST', { id: x.id });
      toast('Article supprimé');
      await viewStock();
    } catch (e) { toast(e.message, true); }
  };

  window.v121OpenIsoModal = function(pieceId) {
    const it = (_stockList || []).find(x => Number(x.id) === Number(pieceId));
    if (!it) return;
    const zones = _getZones();
    const curEmp = String(it.emplacement_iso || it.zone || '').trim().toUpperCase();

    document.getElementById('v121IsoEditModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v121IsoEditModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:10980;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:16px;width:510px;max-width:96vw;box-shadow:0 20px 45px rgba(0,0,0,.28)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:8px;margin-bottom:10px">
          <h3 style="margin:0;font-size:14.5px;color:#0F172A">Contrôle Qualité &amp; Traçabilité ISO — ${it.code || ''}</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v121IsoEditModal').remove()">✕</button>
        </div>
        <div style="font-size:12px;color:#334155;margin-bottom:10px"><b>Article :</b> ${it.designation || ''} &nbsp;|&nbsp; <b>Zone actuelle :</b> ${it.zone || '-'} &nbsp;|&nbsp; <b>Stock :</b> ${it.stock_final ?? 0}</div>
        <div style="display:grid;gap:9px;font-size:12px">
          <div>
            <label>STATUT CONFORMITÉ ISO (ISO 9001 §8.6 / §8.7)</label>
            <select id="v121IsoStat" style="width:100%;padding:6px">
              <option value="CONFORME" ${(it.statut_conformite||'CONFORME')==='CONFORME'?'selected':''}>CONFORME</option>
              <option value="QUARANTAINE / NON-CONFORME" ${String(it.statut_conformite||'').includes('QUARANTAINE')||String(it.statut_conformite||'').includes('NON-CONFORME')?'selected':''}>QUARANTAINE / NON-CONFORME</option>
              <option value="À CONTRÔLER" ${(it.statut_conformite||'')==='À CONTRÔLER'?'selected':''}>À CONTRÔLER</option>
            </select>
          </div>
          <div>
            <label>EMPLACEMENT / MAGASIN (LISTE DES MAGASINS) *</label>
            <div style="display:flex;gap:6px">
              <select id="v121IsoEmpSel" style="flex:1;padding:6px">
                <option value="">-- Choisir un magasin / emplacement --</option>
                ${zones.map(z => `<option value="${z.replace(/"/g,'&quot;')}" ${z === curEmp ? 'selected' : ''}>${z}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-primary btn-sm" onclick="v122AddNewWarehouseInline()">+ Magasin</button>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:11.5px;color:#1E3A8A;margin:0">
            <input type="checkbox" id="v122SyncZoneChk" checked style="width:auto"> Mettre aussi à jour la colonne <b>Zone</b> principale de l'article
          </label>
          <div>
            <label>N° LOT / RÉFÉRENCE FABRICANT</label>
            <input type="text" id="v121IsoLot" value="${String(it.lot_ref||'').replace(/"/g,'&quot;')}" placeholder="Ex: LOT-2026-08" style="width:100%;padding:6px">
          </div>
          <div>
            <label>REMARQUE / OBSERVATION</label>
            <input type="text" id="v121IsoRem" value="${String(it.remarque||'').replace(/"/g,'&quot;')}" placeholder="Observation / ملاحظة..." style="width:100%;padding:6px">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v121IsoEditModal').remove()">Annuler</button>
          <button type="button" class="btn btn-success btn-sm" onclick="v121SaveIso(${Number(it.id)})">Enregistrer Contrôle ISO</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v122AddNewWarehouseInline = async function() {
    const nm = prompt('Nom du nouveau magasin / emplacement :');
    if (!nm || !nm.trim()) return;
    try {
      const res = await api('/api/stock/zones', 'POST', { action: 'ADD', zone: nm.trim() });
      const upNm = nm.trim().toUpperCase();
      _deletedZones.delete(upNm);
      if (res && res.zones && typeof BOOT !== 'undefined' && BOOT.params) BOOT.params.ZONE = res.zones;
      const sel = document.getElementById('v121IsoEmpSel');
      const list = (res && res.zones) ? res.zones : _getZones();
      if (sel) {
        sel.innerHTML = '<option value="">-- Choisir un magasin / emplacement --</option>' +
          list.map(z => `<option value="${z}" ${z === upNm ? 'selected' : ''}>${z}</option>`).join('');
      }
      _syncFormZoneDropdown();
      toast(`Magasin ajouté : ${upNm}`);
    } catch (e) { toast(e.message, true); }
  };

  window.v121SaveIso = async function(pieceId) {
    try {
      const chosenEmp = document.getElementById('v121IsoEmpSel')?.value || '';
      await api('/api/stock/iso-update', 'POST', {
        id: pieceId,
        statut_conformite: document.getElementById('v121IsoStat')?.value || 'CONFORME',
        emplacement_iso: chosenEmp,
        sync_zone: document.getElementById('v122SyncZoneChk')?.checked ? '1' : '0',
        lot_ref: document.getElementById('v121IsoLot')?.value || '',
        remarque: document.getElementById('v121IsoRem')?.value || ''
      });
      document.getElementById('v121IsoEditModal')?.remove();
      toast('Emplacement et contrôle ISO enregistrés');
      if (CURRENT_VIEW === 'stock') await viewStock();
    } catch (e) { toast(e.message || 'Erreur mise à jour ISO', true); }
  };

  function _refreshZonesTable() {
    const body = document.getElementById('v122ZonesTbody');
    if (!body) return;
    const zones = _getZones();
    const counts = {};
    (_stockList || []).forEach(x => {
      const z = String(x.zone || '').trim().toUpperCase();
      if (z) counts[z] = (counts[z] || 0) + 1;
    });
    body.innerHTML = zones.length ? zones.map(z => {
      const nb = counts[z] || 0;
      const others = zones.filter(o => o !== z);
      const sid = 'v122Tgt_' + z.replace(/[^A-Z0-9]/g, '_');
      const safeZ = z.replace(/'/g, "\\'");
      return `<tr>
        <td><b>${z}</b></td>
        <td class="ctr"><span class="bdg bdg-info">${nb}</span></td>
        <td>
          <div style="display:flex;gap:5px;align-items:center">
            ${nb > 0 ? `
              <select id="${sid}" style="padding:4px 6px;font-size:11.5px">
                ${others.map(o => `<option value="${o}">${o}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-gold btn-sm" onclick="v122MigrateAndDelete('${safeZ}', document.getElementById('${sid}').value)">Transférer &amp; Supprimer</button>
            ` : `
              <button type="button" class="btn btn-danger btn-sm" onclick="v122DeleteEmptyZone('${safeZ}')">Supprimer (Vide)</button>
            `}
          </div>
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="3" class="ctr" style="color:#64748B">Aucun magasin enregistré.</td></tr>';
  }

  window.v122OpenWarehousesManager = function() {
    document.getElementById('v122ZonesModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v122ZonesModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:10985;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:12px;padding:16px;width:650px;max-width:96vw;max-height:88vh;overflow:auto;box-shadow:0 20px 45px rgba(0,0,0,.3)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:8px;margin-bottom:10px">
          <h3 style="margin:0;font-size:15px;color:#0F172A">Gestion des Magasins &amp; Transfert / Consolidation</h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v122ZonesModal').remove()">✕</button>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <input type="text" id="v122NewZoneInp" placeholder="Nom du nouveau magasin..." style="flex:1;padding:6px 9px">
          <button type="button" class="btn btn-success btn-sm" onclick="v122CreateZone()">+ Ajouter Magasin</button>
        </div>
        <div class="tbl-wrap" style="max-height:340px">
          <table class="dt">
            <thead><tr><th>Magasin / Emplacement</th><th class="ctr">Articles</th><th>Transférer vers &amp; Supprimer</th></tr></thead>
            <tbody id="v122ZonesTbody"></tbody>
          </table>
        </div>
      </div>`;
    document.body.appendChild(m);
    _refreshZonesTable();
  };

  window.v122CreateZone = async function() {
    const inp = document.getElementById('v122NewZoneInp');
    const val = (inp?.value || '').trim();
    if (!val) return toast('Saisissez le nom du magasin', true);
    try {
      const res = await api('/api/stock/zones', 'POST', { action: 'ADD', zone: val });
      _deletedZones.delete(val.toUpperCase());
      if (res && res.zones && typeof BOOT !== 'undefined' && BOOT.params) BOOT.params.ZONE = res.zones;
      if (inp) inp.value = '';
      toast(`Magasin créé : ${val.toUpperCase()}`);
      _refreshZonesTable();
      _syncFormZoneDropdown();
    } catch (e) { toast(e.message, true); }
  };

  window.v122MigrateAndDelete = async function(srcZone, tgtZone) {
    if (!srcZone || !tgtZone) return;
    try {
      const res = await api('/api/stock/zones', 'POST', { action: 'MIGRATE_DELETE', zone: srcZone, target_zone: tgtZone });
      _deletedZones.add(srcZone.toUpperCase());
      _deletedZones.delete(tgtZone.toUpperCase());
      if (res && res.zones && typeof BOOT !== 'undefined' && BOOT.params) BOOT.params.ZONE = res.zones;
      (_stockList || []).forEach(x => {
        if (String(x.zone || '').trim().toUpperCase() === srcZone.toUpperCase()) x.zone = tgtZone.toUpperCase();
        if (String(x.emplacement_iso || '').trim().toUpperCase() === srcZone.toUpperCase()) x.emplacement_iso = tgtZone.toUpperCase();
      });
      toast(`Articles transférés vers ${tgtZone} et magasin ${srcZone} supprimé`);
      renderStkTable();
      _refreshZonesTable();
      _syncFormZoneDropdown();
    } catch (e) { toast(e.message, true); }
  };

  window.v122DeleteEmptyZone = async function(srcZone) {
    try {
      const res = await api('/api/stock/zones', 'POST', { action: 'DELETE', zone: srcZone });
      _deletedZones.add(srcZone.toUpperCase());
      if (res && res.zones && typeof BOOT !== 'undefined' && BOOT.params) BOOT.params.ZONE = res.zones;
      toast(`Magasin supprimé définitivement : ${srcZone}`);
      _refreshZonesTable();
      _syncFormZoneDropdown();
    } catch (e) { toast(e.message, true); }
  };
})();



// === V135 ENGINE: CLEAN, FAST CENTRE D'IMPRESSIONS A4 & CUSTOM TABLE BUILDER ===
(function() {
  const st135 = document.createElement('style');
  st135.id = 'v135-imp-css';
  st135.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v135-grid-cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }
    .v135-cols-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 0 12px;
    }
    .v135-col-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 8px;
      border-radius: 7px;
      border: 1px solid #CBD5E1;
      background: #F8FAFC;
      font-size: 11.5px;
      font-weight: 700;
      color: #1E293B;
    }
    .v135-col-chip.on {
      background: #EFF6FF;
      border-color: #2563EB;
      color: #1E3A8A;
    }
    .v135-col-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v135-th-wrap { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .v135-th-sort { cursor: pointer; }
    .v135-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 5px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42);
      background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10.5px; cursor: pointer; line-height: 1.2;
    }
    .v135-th-flt:hover, .v135-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v135ColMenu {
      position: fixed; z-index: 12400; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v135-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v135-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v135-dd-item:hover { background: #EFF6FF; }
    .v135-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
  `;
  document.head.appendChild(st135);

  const IMP_SOURCES = {
    stock: {
      label: 'Stock & Pièces',
      url: '/api/stock',
      title: 'ÉTAT DU STOCK & PIÈCES DE RECHANGE',
      cols: [
        { key: 'code', label: 'Code', type: 'ref' },
        { key: 'designation', label: 'Désignation', type: 'text' },
        { key: 'categorie', label: 'Catégorie', type: 'cat' },
        { key: 'engin', label: 'Engin', type: 'text' },
        { key: 'zone', label: 'Zone / Magasin', type: 'cat' },
        { key: 'stock_initial', label: 'Init', type: 'num' },
        { key: 'entrees', label: 'Entrées', type: 'num' },
        { key: 'sorties', label: 'Sorties', type: 'num' },
        { key: 'stock_final', label: 'Stock Final', type: 'num' },
        { key: 'pu_da', label: 'P.U CUMP (DA)', type: 'num' },
        { key: 'valeur_totale', label: 'Valeur (DA)', type: 'num' },
        { key: 'alerte', label: 'État', type: 'status' },
        { key: 'remarque', label: 'Remarque', type: 'text' }
      ]
    },
    flotte: {
      label: 'Flotte Matériel',
      url: '/api/flotte',
      title: 'ÉTAT DE LA FLOTTE MATÉRIEL & CONFORMITÉ',
      cols: [
        { key: 'code', label: 'Code', type: 'ref' },
        { key: 'statut', label: 'État', type: 'status' },
        { key: 'proprietaire_nom', label: 'Propriétaire', type: 'cat' },
        { key: 'immatriculation', label: 'Immatriculation', type: 'ref' },
        { key: 'nom_complet', label: 'Désignation / Marque', type: 'text' },
        { key: 'site_actuel', label: 'Site Actuel', type: 'cat' },
        { key: 'date_assur', label: 'Fin Assurance', type: 'date' },
        { key: 'date_ct', label: 'Fin CT', type: 'date' },
        { key: 'date_cabex', label: 'Fin CAB-EX', type: 'date' },
        { key: 'alerte_globale', label: 'Conformité', type: 'status' }
      ]
    },
    clients: {
      label: 'Clients & Créances',
      url: '/api/clients',
      title: 'ÉTAT RÉCAPITULATIF CLIENTS & CRÉANCES',
      cols: [
        { key: 'code', label: 'Code', type: 'ref' },
        { key: 'nom', label: 'Client', type: 'cat' },
        { key: 'total_debit', label: 'Total Débit (DA)', type: 'num' },
        { key: 'total_credit', label: 'Encaissé (DA)', type: 'num' },
        { key: 'solde', label: 'Solde Restant (DA)', type: 'num' },
        { key: 'statut', label: 'Statut', type: 'status' },
        { key: 'observation', label: 'Observation', type: 'text' }
      ]
    },
    fournisseurs: {
      label: 'Fournisseurs',
      url: '/api/fournisseurs',
      title: 'ÉTAT RÉCAPITULATIF FOURNISSEURS',
      cols: [
        { key: 'code_prefixe', label: 'Code', type: 'ref' },
        { key: 'nom', label: 'Fournisseur', type: 'cat' },
        { key: 'total_achats', label: 'Total Achats (DA)', type: 'num' },
        { key: 'total_paye', label: 'Total Payé (DA)', type: 'num' },
        { key: 'reste_a_payer', label: 'Reste à Payer (DA)', type: 'num' },
        { key: 'avoir', label: 'Avoir (DA)', type: 'num' }
      ]
    },
    sous_traitants: {
      label: 'Sous-Traitants',
      url: '/api/sous_traitants',
      title: 'ÉTAT RÉCAPITULATIF SOUS-TRAITANTS',
      cols: [
        { key: 'code', label: 'Code', type: 'ref' },
        { key: 'nom', label: 'Sous-Traitant', type: 'cat' },
        { key: 'total_prestations', label: 'Prestations (DA)', type: 'num' },
        { key: 'total_reglements', label: 'Règlements (DA)', type: 'num' },
        { key: 'reste_a_payer', label: 'Reste à Payer (DA)', type: 'num' },
        { key: 'statut', label: 'Statut', type: 'status' },
        { key: 'observation', label: 'Observation', type: 'text' }
      ]
    },
    rh: {
      label: 'Personnel RH',
      url: '/api/rh',
      title: 'LISTE DU PERSONNEL RH',
      cols: [
        { key: 'matricule', label: 'Matricule', type: 'ref' },
        { key: 'nom', label: 'Nom', type: 'text' },
        { key: 'prenom', label: 'Prénom', type: 'text' },
        { key: 'poste', label: 'Poste', type: 'cat' },
        { key: 'site_actuel', label: 'Site', type: 'cat' },
        { key: 'compte_cnas', label: 'CNAS', type: 'cat' },
        { key: 'statut', label: 'Statut', type: 'status' }
      ]
    },
    paie: {
      label: 'Paie Mensuelle',
      url: '/api/paie',
      title: 'ÉTAT DE LA PAIE MENSUELLE',
      cols: [
        { key: 'mois', label: 'Mois', type: 'cat' },
        { key: 'categorie', label: 'Catégorie', type: 'cat' },
        { key: 'nom', label: 'Nom', type: 'text' },
        { key: 'prenom', label: 'Prénom', type: 'text' },
        { key: 'fonction', label: 'Fonction', type: 'cat' },
        { key: 'net_a_payer', label: 'Net à Payer (DA)', type: 'num' },
        { key: 'rib_ccp', label: 'CCP / RIB', type: 'ref' }
      ]
    }
  };

  let _impKey = 'stock';
  let _impRows = [];
  let _impCols = [];
  let _impColFilters = {}; // colKey -> Set
  let _impSort = { key: '', dir: 1 };
  let _impMenuCtx = null;

  function _impCellStr(row, col) {
    if (col.type === 'num') return fmt(Number(row[col.key] || 0));
    const s = String(row[col.key] ?? '').trim();
    return s || '-';
  }

  function _impGetFilteredRows() {
    let rows = (_impRows || []).filter(r => {
      for (const c of _impCols) {
        const set = _impColFilters[c.key];
        if (set && set.size > 0 && !set.has(_impCellStr(r, c))) return false;
      }
      return true;
    });
    if (_impSort.key) {
      const spec = _impCols.find(c => c.key === _impSort.key);
      rows = rows.slice().sort((a, b) => {
        if (spec && spec.type === 'num') return (Number(a[_impSort.key] || 0) - Number(b[_impSort.key] || 0)) * _impSort.dir;
        return String(a[_impSort.key] ?? '').localeCompare(String(b[_impSort.key] ?? ''), 'fr', { numeric: true }) * _impSort.dir;
      });
    }
    return rows;
  }

  window.v135SortImp = function(colKey) {
    if (_impSort.key === colKey) _impSort.dir *= -1;
    else { _impSort.key = colKey; _impSort.dir = 1; }
    _v135RenderBuilderTable();
  };

  window.v135ResetImpFilters = function() {
    _impColFilters = {};
    _v135RenderBuilderTable();
  };

  window.v135OpenColMenu = function(colKey, btnEl) {
    let menu = document.getElementById('v135ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v135ColMenu';
      document.body.appendChild(menu);
    }
    if (_impMenuCtx && _impMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _impMenuCtx = null;
      return;
    }
    const col = _impCols.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set((_impRows || []).map(r => _impCellStr(r, col)))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = _impColFilters[colKey] || new Set();
    _impMenuCtx = { colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v135ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v135MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v135-dd-list" id="v135MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v135-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v135ClearImpCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v135ApplyImpCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 305, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v135MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v135-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v135ApplyImpCol = function() {
    const menu = document.getElementById('v135ColMenu');
    if (!menu || !_impMenuCtx) return;
    const { colKey, values } = _impMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v135MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (chosen.size > 0) _impColFilters[colKey] = chosen;
    else delete _impColFilters[colKey];
    menu.style.display = 'none';
    _impMenuCtx = null;
    _v135RenderBuilderTable();
  };

  window.v135ClearImpCol = function() {
    const menu = document.getElementById('v135ColMenu');
    if (_impMenuCtx) delete _impColFilters[_impMenuCtx.colKey];
    if (menu) menu.style.display = 'none';
    _impMenuCtx = null;
    _v135RenderBuilderTable();
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v135ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v135ColMenu') || e.target.closest('.v135-th-flt')) return;
    menu.style.display = 'none';
    _impMenuCtx = null;
  }, true);

  function _v135RenderColsChips() {
    const box = document.getElementById('v135ColsChips');
    if (!box) return;
    box.innerHTML = _impCols.map((c, idx) => `
      <label class="v135-col-chip ${c.on ? 'on' : ''}">
        <input type="checkbox" ${c.on ? 'checked' : ''} onchange="_impCols[${idx}].on=this.checked;_v135RenderColsChips();_v135RenderBuilderTable()">
        <span>${c.label}</span>
      </label>
    `).join('');
  }

  function _v135RenderBuilderTable() {
    const activeCols = _impCols.filter(c => c.on);
    const rows = _impGetFilteredRows();
    const info = document.getElementById('v135RowsCount');
    if (info) info.textContent = `${rows.length} / ${(_impRows || []).length} lignes • ${activeCols.length} colonne(s)`;

    const thead = document.getElementById('v135ImpHead');
    const tbody = document.getElementById('v135ImpBody');
    if (!thead || !tbody) return;

    thead.innerHTML = `<tr>${activeCols.map(c => {
      const cnt = (_impColFilters[c.key] && _impColFilters[c.key].size) ? _impColFilters[c.key].size : 0;
      const arr = _impSort.key === c.key ? (_impSort.dir === 1 ? '▲' : '▼') : '⇅';
      return `<th class="${c.type === 'num' ? 'num' : ''}">
        <span class="v135-th-wrap">
          <span class="v135-th-sort" onclick="v135SortImp('${c.key}')">${c.label} ${arr}</span>
          <button type="button" class="v135-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v135OpenColMenu('${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
        </span>
      </th>`;
    }).join('')}</tr>`;

    tbody.innerHTML = rows.map(r =>
      `<tr>${activeCols.map(c => `<td class="${c.type === 'num' ? 'num' : ''}">${c.type === 'num' ? fmt(Number(r[c.key] || 0)) : (r[c.key] ?? '')}</td>`).join('')}</tr>`
    ).join('') || `<tr><td colspan="${activeCols.length || 1}" class="ctr">Aucune ligne</td></tr>`;
  }

  window.v135LoadSource = async function(key) {
    const allowed = Object.keys(IMP_SOURCES).filter(k => (typeof SESSION === 'undefined' || !SESSION.modules || SESSION.modules.includes(k) || k === 'stock'));
    _impKey = allowed.includes(key) ? key : (allowed[0] || 'stock');
    const spec = IMP_SOURCES[_impKey];
    _impCols = spec.cols.map(c => ({ ...c, on: true }));
    _impColFilters = {};
    _impSort = { key: '', dir: 1 };
    const tInp = document.getElementById('v135DocTitle');
    if (tInp) tInp.value = spec.title;
    _impRows = await api(spec.url);
    _v135RenderColsChips();
    _v135RenderBuilderTable();
  };

  window.v135PrintCustomA4 = function() {
    const activeCols = _impCols.filter(c => c.on);
    if (!activeCols.length) return toast('Sélectionnez au moins une colonne', true);
    const rows = _impGetFilteredRows();
    const title = document.getElementById('v135DocTitle')?.value || 'ÉTAT A4';
    const orient = document.getElementById('v135Orient')?.value || 'landscape';
    const showTot = !!document.getElementById('v135ShowTot')?.checked;

    let totRow = '';
    if (showTot && activeCols.some(c => c.type === 'num')) {
      totRow = '<tr style="background:#EEF2FF;font-weight:800">' + activeCols.map((c, idx) => {
        if (idx === 0) return `<td>TOTAL (${rows.length})</td>`;
        if (c.type === 'num') {
          const sum = rows.reduce((acc, r) => acc + Number(r[c.key] || 0), 0);
          return `<td class="num">${fmt(sum)}</td>`;
        }
        return '<td></td>';
      }).join('') + '</tr>';
    }

    const bodyHtml = rows.map(r =>
      `<tr>${activeCols.map(c => `<td class="${c.type === 'num' ? 'num' : ''}">${c.type === 'num' ? fmt(Number(r[c.key] || 0)) : (r[c.key] ?? '')}</td>`).join('')}</tr>`
    ).join('');

    const w = window.open('', '_blank', 'width=1050,height=780');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${title}</title>
<style>
  @page { size: A4 ${orient}; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; margin: 0; padding: 14px; background: #f3f4f6; }
  .sheet { background: #fff; margin: 0 auto; padding: 10mm; }
  .no-print { text-align: center; margin-bottom: 12px; }
  .no-print button { background: #1B263B; color: #fff; border: none; padding: 8px 18px; border-radius: 6px; font-weight: 700; cursor: pointer; margin: 0 4px; }
  .lh { display: flex; align-items: center; border-bottom: 2px solid #1B263B; padding-bottom: 8px; margin-bottom: 10px; }
  .lh img { width: 68px; height: 68px; object-fit: contain; margin-right: 12px; }
  .lh-t { flex: 1; text-align: center; }
  .lh-t h1 { margin: 0; font-size: 17px; color: #1B263B; }
  .doc-title { background: #1B263B; color: #fff; text-align: center; padding: 6px; font-size: 13px; font-weight: 700; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th { background: #1B263B; color: #fff; padding: 5px; border: 1px solid #1B263B; text-align: left; }
  td { border: 1px solid #d1d5db; padding: 4px 5px; }
  .num { text-align: right; white-space: nowrap; }
  @media print { body { background: #fff; padding: 0; } .sheet { padding: 0; } .no-print { display: none; } }
</style></head><body>
  <div class="no-print"><button onclick="window.print()">Imprimer / PDF A4</button><button onclick="window.close()">Fermer</button></div>
  <div class="sheet">
    <div class="lh"><img src="/static/logo.png"><div class="lh-t"><h1>SARL EL HOUDA TRANS</h1></div></div>
    <div class="doc-title">${title}</div>
    <table><thead><tr>${activeCols.map(c => `<th class="${c.type === 'num' ? 'num' : ''}">${c.label}</th>`).join('')}</tr></thead><tbody>${bodyHtml}${totRow}</tbody></table>
  </div>
</body></html>`);
    w.document.close();
  };

  window.v135ExportCSV = function() {
    const activeCols = _impCols.filter(c => c.on);
    if (!activeCols.length) return toast('Sélectionnez au moins une colonne', true);
    const rows = _impGetFilteredRows();
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [activeCols.map(c => esc(c.label)).join(';'), ...rows.map(r => activeCols.map(c => esc(r[c.key])).join(';'))];
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Impression_${_impKey}_EL_HOUDA.csv`;
    a.click();
  };

  window.viewImpressions = async function() {
    const mods = (typeof SESSION !== 'undefined' && Array.isArray(SESSION.modules)) ? SESSION.modules : [];
    const canFin = mods.includes('clients') || mods.includes('etat_fournisseur');
    const canRH = mods.includes('rh') || mods.includes('paie');
    const canFl = mods.includes('flotte');
    const stList = canFin ? await api('/api/sous_traitants') : [];

    const availSources = Object.keys(IMP_SOURCES).filter(k => k === 'stock' || mods.includes(k));
    if (!availSources.includes(_impKey)) _impKey = availSources[0] || 'stock';

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>Centre d'Impressions A4 — SARL EL HOUDA TRANS</h1>
          <div class="sub">États officiels prêts à imprimer et générateur de tableaux filtrables sur mesure</div>
        </div>
      </div>

      <div class="v135-grid-cards">
        ${canFin ? `
        <div class="card">
          <h3>États Clients, Contrats &amp; Pointage</h3>
          <div style="display:flex;flex-direction:column;gap:7px">
            <button type="button" class="btn btn-primary" onclick="printDoc('RECAP_CLI','2026')">Récapitulatif Clients (A4)</button>
            <div style="display:flex;gap:6px">
              <input type="text" id="impCliNom" list="dlClients" placeholder="Nom client...">
              <button type="button" class="btn btn-gold" onclick="const v=document.getElementById('impCliNom').value; if(v) printDoc('ETAT_CLI',v); else toast('Choisissez un client',true)">Fiche Client</button>
            </div>
            <button type="button" class="btn btn-primary" onclick="printDoc('ETAT_CONTRATS','2026')">Registre Contrats (A4)</button>
            <button type="button" class="btn btn-primary" onclick="printDoc('ETAT_POINTAGE','TOUS')">État Pointage ENTP (A4)</button>
          </div>
        </div>
        <div class="card">
          <h3>États Fournisseurs &amp; Sous-Traitants</h3>
          <div style="display:flex;flex-direction:column;gap:7px">
            <button type="button" class="btn btn-burg" onclick="printDoc('RECAP_FRN','2026')">Récapitulatif Fournisseurs (A4)</button>
            <div style="display:flex;gap:6px">
              <input type="text" id="impFrnNom" list="dlFournisseurs" placeholder="Nom fournisseur...">
              <button type="button" class="btn btn-gold" onclick="const v=document.getElementById('impFrnNom').value; if(v) printDoc('ETAT_FRN',v); else toast('Choisissez un fournisseur',true)">Fiche Fourn.</button>
            </div>
            <button type="button" class="btn btn-burg" onclick="printDoc('RECAP_ST','2026')">Récapitulatif Sous-Traitants (A4)</button>
            <div style="display:flex;gap:6px">
              <select id="impStNom"><option value="">Sous-traitant...</option>${stList.map(s=>`<option value="${s.nom}">${s.nom}</option>`).join('')}</select>
              <button type="button" class="btn btn-gold" onclick="const v=document.getElementById('impStNom').value; if(v) printDoc('ETAT_ST',v); else toast('Choisissez un sous-traitant',true)">Fiche S-T</button>
            </div>
          </div>
        </div>` : ''}
        ${canRH ? `
        <div class="card">
          <h3>Paie, Virements CCP &amp; CNAS</h3>
          <div style="display:flex;flex-direction:column;gap:7px">
            <button type="button" class="btn btn-success" onclick="printDoc('RECAP_PAIE','2026')">Récapitulatif Salaires (A4)</button>
            <div style="display:flex;gap:6px">
              <select id="impCcpCat"><option value="TOUS">TOUT LE PERSONNEL</option><option value="GRUTIERS">GRUTIERS / CHANTIER</option><option value="BASE">PERSONNEL BASE</option></select>
              <button type="button" class="btn btn-gold" onclick="printDoc('PAIE_CCP',document.getElementById('impCcpCat').value)">Bordereau CCP</button>
            </div>
            <div style="display:flex;gap:6px">
              <select id="impCnasAcc"><option value="TOUS">TOUS COMPTES CNAS</option><option value="CNAS 44">CNAS 44</option><option value="CNAS 45">CNAS 45</option><option value="CNAS 67">CNAS 67</option></select>
              <button type="button" class="btn btn-primary" onclick="printDoc('LISTE_CNAS',document.getElementById('impCnasAcc').value)">Liste CNAS</button>
            </div>
          </div>
        </div>` : ''}
        ${canFl ? `
        <div class="card">
          <h3>Flotte Matériel &amp; Conformité</h3>
          <div style="display:flex;flex-direction:column;gap:7px">
            <button type="button" class="btn btn-primary" onclick="printDoc('LISTE_FLOTTE','TOUS')">Liste Flotte Complète (A4)</button>
            <button type="button" class="btn btn-success" onclick="printDoc('LISTE_FLOTTE','PROPRE')">Matériel Propre (A4)</button>
            <button type="button" class="btn btn-gold" onclick="printDoc('LISTE_FLOTTE','SOUS-TRAITANT')">Matériel Sous-Traitants (A4)</button>
          </div>
        </div>` : ''}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <div>
            <h3 style="margin:0">Tableau Personnalisé, Filtres Multi-Choix (▾) &amp; Impression A4</h3>
            <div style="font-size:11.5px;color:#64748B" id="v135RowsCount"></div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" onclick="v135ResetImpFilters()">Reset filtres</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="v135PrintCustomA4()">Imprimer / PDF A4</button>
            <button type="button" class="btn btn-success btn-sm" onclick="v135ExportCSV()">Exporter CSV</button>
          </div>
        </div>

        <div class="form-grid" style="background:#F8FAFC;padding:10px;border-radius:8px;border:1px solid #E2E8F0">
          <div>
            <label>DONNÉES / TABLEAU</label>
            <select id="v135SourceSel" onchange="v135LoadSource(this.value)">
              ${availSources.map(k => `<option value="${k}" ${k===_impKey?'selected':''}>${IMP_SOURCES[k].label}</option>`).join('')}
            </select>
          </div>
          <div style="grid-column:span 2"><label>TITRE DU DOCUMENT A4</label><input type="text" id="v135DocTitle"></div>
          <div>
            <label>ORIENTATION</label>
            <select id="v135Orient"><option value="landscape">Paysage</option><option value="portrait">Portrait</option></select>
          </div>
          <div style="display:flex;align-items:end">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;font-size:12px">
              <input type="checkbox" id="v135ShowTot" checked style="width:auto"> Ligne Totaux
            </label>
          </div>
        </div>

        <div id="v135ColsChips" class="v135-cols-bar"></div>

        <div class="tbl-wrap" style="max-height:420px">
          <table class="dt" data-v38-custom="1" data-sort-init="1">
            <thead id="v135ImpHead"></thead>
            <tbody id="v135ImpBody"></tbody>
          </table>
        </div>
      </div>
    `;

    await window.v135LoadSource(_impKey);
  };
})();




// === V142 ENGINE: CLEAR SAVE & UNDO VISIBILITY ACROSS VIEWS ===
(function() {
  const st142 = document.createElement('style');
  st142.id = 'v142-save-undo-css';
  st142.textContent = `
    .v142-save-undo-hint {
      font-size: 11.5px;
      color: #334155;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 7px;
      padding: 6px 10px;
      margin-bottom: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
  `;
  document.head.appendChild(st142);

  function _v142EnsureSaveUndoBar() {
    const mv = document.getElementById('mainView');
    if (!mv || document.getElementById('v142SaveUndoBar')) return;
    const hdr = mv.querySelector('.view-header');
    if (!hdr) return;
    const bar = document.createElement('div');
    bar.id = 'v142SaveUndoBar';
    bar.className = 'v142-save-undo-hint';
    bar.innerHTML = `
      <span><b>Sauvegarde &amp; Annulation :</b> Chaque enregistrement met à jour SQLite immédiatement • Le bouton <b>Annuler</b> en haut annule la dernière opération enregistrée (avec confirmation).</span>
      <span style="color:#64748B;font-size:11px">Mode : Enregistrement direct &amp; traçable</span>
    `;
    hdr.insertAdjacentElement('afterend', bar);
  }

  _v142EnsureSaveUndoBar();
  setInterval(_v142EnsureSaveUndoBar, 500);
})();




// === V147 ENGINE: OFFICE-STYLE SEQUENTIAL UNDO LIST (HOVER RANGE HIGHLIGHT + WARNING CONFIRMATION) ===
(function() {
  const st147 = document.createElement('style');
  st147.id = 'v147-office-undo-css';
  st147.textContent = `
    .v147-undo-group {
      display: inline-flex;
      align-items: stretch;
      position: relative;
      margin-right: 4px;
    }
    .v147-undo-drop-btn {
      background: #9A6B05;
      color: #FFFFFF;
      border: none;
      border-left: 1px solid rgba(255,255,255,0.28);
      padding: 6px 8px;
      border-radius: 0 7px 7px 0;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    .v147-undo-drop-btn:hover { background: #7C5503; }
    #v147UndoMenu {
      position: fixed;
      z-index: 13000;
      width: 340px;
      max-width: 94vw;
      background: #FFFFFF;
      border: 1.5px solid #1B263B;
      border-radius: 10px;
      box-shadow: 0 18px 42px rgba(15,23,42,0.32);
      padding: 8px;
      display: none;
      color: #0F172A;
      font-size: 12px;
    }
    .v147-undo-list {
      max-height: 250px;
      overflow-y: auto;
      border: 1px solid #E2E8F0;
      border-radius: 7px;
      background: #F8FAFC;
      margin: 6px 0;
    }
    .v147-undo-item {
      padding: 6px 9px;
      border-bottom: 1px solid #E2E8F0;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .v147-undo-item:last-child { border-bottom: none; }
    .v147-undo-item.hi {
      background: #FEF3C7;
      color: #78350F;
      font-weight: 700;
    }
    .v147-undo-meta { font-size: 10.5px; color: #64748B; }
    .v147-undo-foot {
      padding-top: 6px;
      border-top: 1px solid #E2E8F0;
      font-weight: 800;
      color: #1B263B;
      font-size: 12px;
      text-align: center;
    }
  `;
  document.head.appendChild(st147);

  let _undoItems = [];
  let _undoHoverIdx = 0;

  function _ensureUndoSplitBtn() {
    const mainBtn = document.getElementById('btnUndoTop');
    if (!mainBtn || document.getElementById('v147UndoGroup')) return;

    const grp = document.createElement('span');
    grp.id = 'v147UndoGroup';
    grp.className = 'v147-undo-group';

    mainBtn.style.borderRadius = '7px 0 0 7px';
    mainBtn.style.marginRight = '0';

    const drop = document.createElement('button');
    drop.type = 'button';
    drop.id = 'v147UndoDrop';
    drop.className = 'v147-undo-drop-btn';
    drop.title = 'Liste des dernières actions (style Office)';
    drop.textContent = '▾';
    drop.style.display = mainBtn.style.display || 'none';
    drop.onclick = (e) => {
      e.stopPropagation();
      v147ToggleUndoMenu(drop);
    };

    mainBtn.parentNode.insertBefore(grp, mainBtn);
    grp.appendChild(mainBtn);
    grp.appendChild(drop);

    const origRefresh = window.refreshUndoBtn;
    if (typeof origRefresh === 'function') {
      window.refreshUndoBtn = async function() {
        await origRefresh();
        const d = document.getElementById('v147UndoDrop');
        const m = document.getElementById('btnUndoTop');
        if (d && m) d.style.display = m.style.display;
      };
      window.refreshUndoBtn();
    }
  }

  function _paintUndoHover(hoverIdx) {
    _undoHoverIdx = hoverIdx;
    const listEl = document.getElementById('v147UndoList');
    const footEl = document.getElementById('v147UndoFoot');
    if (!listEl || !footEl) return;
    listEl.querySelectorAll('.v147-undo-item').forEach((el, i) => {
      el.classList.toggle('hi', i <= hoverIdx);
    });
    const count = hoverIdx + 1;
    footEl.textContent = count === 1
      ? 'Annuler 1 action (la plus récente)'
      : `Annuler ${count} actions (jusqu'à ce point)`;
  }

  window.v147ToggleUndoMenu = async function(anchorEl) {
    let menu = document.getElementById('v147UndoMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v147UndoMenu';
      document.body.appendChild(menu);
    }
    if (menu.style.display === 'block') {
      menu.style.display = 'none';
      return;
    }
    const res = await api('/api/undo/history');
    _undoItems = (res && Array.isArray(res.items)) ? res.items : [];
    if (!_undoItems.length) {
      toast('Aucune action récente à annuler', true);
      return;
    }

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:4px">
        <b>Historique d'annulation (style Office)</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v147UndoMenu').style.display='none'">✕</button>
      </div>
      <div class="v147-undo-list" id="v147UndoList">
        ${_undoItems.map((it, idx) => `
          <div class="v147-undo-item ${idx === 0 ? 'hi' : ''}"
               onmouseenter="_paintUndoHover(${idx})"
               onclick="v147ConfirmAndUndoUpTo(${idx})">
            <div>${idx + 1}. ${it.action_label || ''}</div>
            <div class="v147-undo-meta">${it.table_name || ''} • ${it.date_heure || ''} • ${it.utilisateur || ''}</div>
          </div>
        `).join('')}
      </div>
      <div class="v147-undo-foot" id="v147UndoFoot">Annuler 1 action</div>
    `;

    const r = (anchorEl || document.getElementById('btnUndoTop')).getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 355, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 330, r.bottom + 4) + 'px';
    menu.style.display = 'block';
    _paintUndoHover(0);
  };

  window.v147ConfirmAndUndoUpTo = async function(idx) {
    const menu = document.getElementById('v147UndoMenu');
    if (menu) menu.style.display = 'none';
    const slice = _undoItems.slice(0, idx + 1);
    if (!slice.length) return;

    const summaryList = slice.map((it, i) => `• ${i + 1}. ${it.action_label} (${it.date_heure})`).join('\n');
    const warnMsg = `⚠️ Attention : Cette opération annulera ${slice.length} action(s) enregistrée(s) dans l'ordre :\n\n${summaryList}\n\nVoulez-vous confirmer l'annulation ou l'abandonner ?`;
    const ok = typeof confirmAction === 'function'
      ? await confirmAction('Confirmation d\'annulation (Undo)', warnMsg, 'warn')
      : confirm(warnMsg);
    if (!ok) return;

    try {
      const ids = slice.map(x => x.id);
      const res = await api('/api/undo/batch', 'POST', { ids });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Échec de l\'annulation');
      toast(`Annulation effectuée (${res.reverted_count || slice.length} action(s))`);
      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      if (typeof CURRENT_VIEW !== 'undefined' && typeof navTo === 'function') {
        await navTo(CURRENT_VIEW);
      }
    } catch (e) {
      toast(e.message || 'Erreur lors de l\'annulation', true);
    }
  };

  window.doUndo = async function() {
    const res = await api('/api/undo/history');
    _undoItems = (res && Array.isArray(res.items)) ? res.items : [];
    if (!_undoItems.length) {
      return toast('Aucune action récente à annuler', true);
    }
    await window.v147ConfirmAndUndoUpTo(0);
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v147UndoMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v147UndoMenu') || e.target.closest('#v147UndoDrop')) return;
    menu.style.display = 'none';
  }, true);

  _ensureUndoSplitBtn();
  setInterval(_ensureUndoSplitBtn, 600);
})();




// === V158 ENGINE: ÉTAPES 5 & 6 — CLIENTS / CONTRATS / FACTURATION / CAISSE & RH / SÉCURITÉ / AUDIT ===
(function() {
  const st158 = document.createElement('style');
  st158.id = 'v158-steps56-css';
  st158.textContent = `
    .v158-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 7px 9px; margin-bottom: 8px;
    }
    .v158-bar input[type="text"] {
      flex: 1; min-width: 180px; padding: 5px 9px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 11.8px; background: #FFFFFF;
    }
    .v158-toggle {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.3px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v158-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v158-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 7px 9px; margin-bottom: 8px;
    }
    .v158-col-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .v158-chip {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v158-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v158-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v158-pin {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 5px 10px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.3px; font-weight: 700; color: #78350F;
    }
    .v158-pin.top { margin-bottom: 5px; }
    .v158-pin.bot { margin-top: 5px; }
    .v158-th-wrap { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .v158-th-sort { cursor: pointer; }
    .v158-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 4px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10px; cursor: pointer; line-height: 1.2;
    }
    .v158-th-flt:hover, .v158-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v158ColMenu {
      position: fixed; z-index: 12900; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 285px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v158-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v158-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v158-dd-item:hover { background: #EFF6FF; }
    .v158-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v158-sel > td { background: #FEF3C7 !important; border-top: 1.5px solid #D97706 !important; border-bottom: 1.5px solid #D97706 !important; }
    .v158-match > td { background: #EFF6FF !important; }
  `;
  document.head.appendChild(st158);

  function _norm158(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  window._enhanceTable158 = function _enhanceTable158(tbl) {
    if (!tbl || tbl.dataset.v158Init === '1' || tbl.dataset.v155Init === '1') return;
    const tbody = tbl.querySelector('tbody');
    const thead = tbl.querySelector('thead');
    if (!tbody || !thead) return;
    const rawRows = Array.from(tbody.querySelectorAll('tr')).filter(tr => !(tr.children.length === 1 && tr.children[0].hasAttribute('colspan')));
    if (rawRows.length < 2) return;

    tbl.dataset.v158Init = '1';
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
      return { rIdx, cells, texts, numVal };
    });

    const wrap = tbl.parentElement;
    const uid = 'v158_' + Math.random().toString(36).slice(2, 8);
    if (wrap) wrap.id = uid + '_wrap';

    const topPin = document.createElement('div');
    topPin.className = 'v158-pin top';
    const botPin = document.createElement('div');
    botPin.className = 'v158-pin bot';

    const sBar = document.createElement('div');
    sBar.className = 'v158-bar';
    sBar.innerHTML = `
      <input type="text" placeholder="Recherche intelligente..." class="${uid}_q">
      <label class="v158-toggle"><input type="checkbox" checked class="${uid}_flt"><span>Filtrer (sinon surligner)</span></label>
      <button type="button" class="btn btn-primary btn-sm ${uid}_colbtn">Colonnes</button>
      <button type="button" class="btn btn-ghost btn-sm ${uid}_rst">Reset</button>
    `;

    const cPanel = document.createElement('div');
    cPanel.className = 'v158-col-panel';
    cPanel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:11.5px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm ${uid}_allcols">Tout afficher</button></div><div class="v158-col-chips ${uid}_chips"></div>`;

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
      const curTr = tbody.querySelector(`tr[data-v158-r="${state.selIdx}"]`);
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
        const b = topPin.querySelector('button');
        if (b) b.onclick = () => { curTr.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(updatePins, 120); };
      } else topPin.style.display = 'none';

      if (rRect.top > wRect.bottom - 10) {
        botPin.style.display = 'flex';
        botPin.innerHTML = `<span>Ligne sélectionnée (en dessous) : <b>${lbl}</b></span><button type="button" class="btn btn-primary btn-sm">Revenir</button>`;
        const b = botPin.querySelector('button');
        if (b) b.onclick = () => { curTr.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(updatePins, 120); };
      } else botPin.style.display = 'none';
    }

    function renderChips() {
      const box = cPanel.querySelector(`.${uid}_chips`);
      if (!box) return;
      box.innerHTML = cols.map((c, i) => `<label class="v158-chip ${c.visible ? 'on' : ''}">
        <input type="checkbox" ${c.visible ? 'checked' : ''}><span>${c.label}${c.sticky ? ' (Fixe)' : ''}</span>
      </label>`).join('');
      box.querySelectorAll('input[type="checkbox"]').forEach((chk, i) => {
        chk.onchange = () => { cols[i].visible = chk.checked; renderChips(); redraw(); };
      });
    }

    function openMenu(colIdx, btn) {
      let menu = document.getElementById('v158ColMenu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'v158ColMenu';
        document.body.appendChild(menu);
      }
      const distinct = Array.from(new Set(rowData.map(r => r.texts[colIdx] || '-'))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
      const curSet = state.filters[colIdx] || new Set();
      menu.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
          <b>Filtre : ${cols[colIdx].label}</b>
          <button type="button" class="v38-rst" onclick="document.getElementById('v158ColMenu').style.display='none'">✕</button>
        </div>
        <input type="text" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
        <div class="v158-dd-list">
          ${distinct.map((v, i) => `<label class="v158-dd-item"><input type="checkbox" value="${i}" ${curSet.has(v) ? 'checked' : ''}><span>${v.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span></label>`).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;gap:6px">
          <button type="button" class="btn btn-ghost btn-sm v158_clr">Effacer</button>
          <button type="button" class="btn btn-primary btn-sm v158_app">Appliquer</button>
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
          menu.querySelectorAll('.v158-dd-item').forEach(lbl => {
            lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
          });
        };
      }
      const appBtn = menu.querySelector('.v158_app');
      if (appBtn) appBtn.onclick = () => {
        const chosen = new Set();
        menu.querySelectorAll('.v158-dd-list input[type="checkbox"]:checked').forEach(chk => {
          const v = distinct[Number(chk.value)];
          if (v !== undefined) chosen.add(v);
        });
        if (chosen.size > 0) state.filters[colIdx] = chosen;
        else delete state.filters[colIdx];
        menu.style.display = 'none';
        redraw();
      };
      const clrBtn = menu.querySelector('.v158_clr');
      if (clrBtn) clrBtn.onclick = () => {
        delete state.filters[colIdx];
        menu.style.display = 'none';
        redraw();
      };
    }

    function matchesQ(r) {
      const q = _norm158(state.q);
      if (!q) return true;
      const toks = q.split(' ').filter(Boolean);
      const hay = _norm158(r.texts.join(' '));
      return toks.every(t => hay.includes(t));
    }

    function redraw() {
      const visCols = cols.filter(c => c.visible);
      thead.innerHTML = `<tr>${visCols.map(c => {
        const cnt = (state.filters[c.idx] && state.filters[c.idx].size) ? state.filters[c.idx].size : 0;
        const arr = state.sort.key === c.idx ? (state.sort.dir === 1 ? '▲' : '▼') : '⇅';
        const stStyle = c.sticky ? 'position:sticky;left:0;z-index:8;background:#1B263B;color:#FFF' : '';
        return `<th class="${c.isNum ? 'num' : ''}" style="${stStyle}">
          <span class="v158-th-wrap">
            <span class="v158-th-sort">${c.label} ${arr}</span>
            <button type="button" class="v158-th-flt ${cnt > 0 ? 'active' : ''}">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}</tr>`;

      thead.querySelectorAll('.v158-th-sort').forEach((el, i) => {
        const cIdx = visCols[i].idx;
        el.onclick = () => {
          if (state.sort.key === cIdx) state.sort.dir *= -1;
          else { state.sort.key = cIdx; state.sort.dir = 1; }
          redraw();
        };
      });
      thead.querySelectorAll('.v158-th-flt').forEach((btn, i) => {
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
      sumBar.innerHTML = `Lignes affichées : <b>${calcRows.length} / ${rowData.length}</b> &nbsp;|&nbsp; Total Montants / Valeurs : <b>${fmt(totNum)} DA</b>`;

      tbody.innerHTML = filtered.map(r => {
        const isSel = state.selIdx === r.rIdx;
        const isMatch = (state.q && !state.doFilter) && matchesQ(r);
        const cls = [isSel ? 'v158-sel' : '', isMatch ? 'v158-match' : ''].filter(Boolean).join(' ');
        const tds = visCols.map(c => {
          const stTd = c.sticky ? 'position:sticky;left:0;z-index:4;background:#FFF;box-shadow:2px 0 5px -2px rgba(15,23,42,0.14)' : '';
          return `<td class="${c.isNum ? 'num' : ''}" style="${stTd}">${r.cells[c.idx] || ''}</td>`;
        }).join('');
        return `<tr data-v158-r="${r.rIdx}" class="${cls}" style="cursor:pointer">${tds}</tr>`;
      }).join('');

      tbody.querySelectorAll('tr[data-v158-r]').forEach(tr => {
        tr.onclick = () => {
          state.selIdx = Number(tr.getAttribute('data-v158-r'));
          redraw();
          updatePins();
        };
      });
      updatePins();
    }

    const qEl = sBar.querySelector(`.${uid}_q`);
    const fltEl = sBar.querySelector(`.${uid}_flt`);
    const colBtn = sBar.querySelector(`.${uid}_colbtn`);
    const allBtn = cPanel.querySelector(`.${uid}_allcols`);
    const rstBtn = sBar.querySelector(`.${uid}_rst`);

    if (qEl) qEl.oninput = (e) => { state.q = e.target.value; redraw(); };
    if (fltEl) fltEl.onchange = (e) => { state.doFilter = e.target.checked; redraw(); };
    if (colBtn) colBtn.onclick = () => {
      cPanel.style.display = cPanel.style.display === 'block' ? 'none' : 'block';
      if (cPanel.style.display === 'block') renderChips();
    };
    if (allBtn) allBtn.onclick = () => { cols.forEach(c => c.visible = true); renderChips(); redraw(); };
    if (rstBtn) rstBtn.onclick = () => {
      state.filters = {}; state.q = '';
      if (qEl) qEl.value = '';
      redraw();
    };
    if (wrap) wrap.addEventListener('scroll', updatePins, { passive: true });
    window.addEventListener('scroll', updatePins, { passive: true });
    redraw();
  }

  const targetViews56 = [
    'viewClients', 'viewFacturation', 'viewPenalites', 'viewContrats', 'viewPointage',
    'viewRH', 'viewPaie', 'viewTenues', 'viewUsers', 'viewAudit', 'viewSauvegardes'
  ];
  targetViews56.forEach(fnName => {
    const origFn = window[fnName];
    if (typeof origFn === 'function') {
      window[fnName] = async function(...args) {
        const res = await origFn.apply(this, args);
        setTimeout(() => {
          document.querySelectorAll('#mainView table.dt').forEach(_enhanceTable158);
        }, 30);
        return res;
      };
    }
  });

  document.addEventListener('click', e => {
    const menu = document.getElementById('v158ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v158ColMenu') || e.target.closest('.v158-th-flt')) return;
    menu.style.display = 'none';
  }, true);
})();


// === V160 ENGINE: RÉPARATION SYNTAXE SCRIPT + CONNEXION ("SE CONNECTER") FIABLE ===
(function() {
  window.doLogin = async function() {
    const uEl = document.getElementById('logUser');
    const pEl = document.getElementById('logPass');
    const errEl = document.getElementById('logErr');
    const u = (uEl && uEl.value ? uEl.value : 'DIRECTEUR').trim();
    const p = pEl ? String(pEl.value || '').trim() : '';
    if (errEl) errEl.textContent = '';

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ utilisateur: u, mot_de_passe: p })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Identifiants incorrects ou serveur indisponible');
      }
      window.SESSION = {
        user: data.utilisateur || u,
        role: data.role || 'DIRECTEUR',
        modules: Array.isArray(data.modules) ? data.modules : [],
        token: data.token || ''
      };
      if (typeof SESSION !== 'undefined') {
        SESSION = window.SESSION;
      }
      try {
        sessionStorage.setItem('eht_session_v22', JSON.stringify(window.SESSION));
      } catch (e) {}

      const ov = document.getElementById('loginOverlay');
      if (ov) ov.style.display = 'none';

      const pill = document.getElementById('tbUserPill');
      if (pill) pill.textContent = `${window.SESSION.user} (${window.SESSION.role})`;

      if (window.innerWidth <= 768) {
        document.getElementById('sidebar')?.classList.add('collapsed');
      }

      if (typeof refreshBootstrap === 'function') await refreshBootstrap();
      if (typeof renderSidebar === 'function') renderSidebar();
      if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
      if (typeof navTo === 'function') await navTo('dashboard');
      if (typeof toast === 'function') toast(`Bienvenue ${window.SESSION.user}`);
    } catch (e) {
      if (errEl) errEl.textContent = e.message || 'Erreur de connexion';
    }
  };
})();




// === V168 ENGINE: GARANTIE ABSOLUE DU BOUTON "SE CONNECTER" (LOGIN) À CHAQUE ÉTAPE ===
(function() {
  async function _ehtPerformLogin() {
    const uEl = document.getElementById('logUser');
    const pEl = document.getElementById('logPass');
    const errEl = document.getElementById('logErr');
    const u = (uEl && uEl.value ? String(uEl.value) : 'DIRECTEUR').trim();
    const p = pEl ? String(pEl.value || '') : '';
    if (errEl) errEl.textContent = '';

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ utilisateur: u, mot_de_passe: p })
      });
      const txt = await res.text();
      let data = {};
      try { data = JSON.parse(txt); } catch (_) { data = {}; }

      if (!res.ok || data.ok === false) {
        const msg = data.error || `Échec de connexion (${res.status})`;
        if (errEl) errEl.textContent = msg;
        return;
      }

      const sess = {
        user: data.utilisateur || u,
        role: data.role || 'DIRECTEUR',
        modules: Array.isArray(data.modules) && data.modules.length ? data.modules : [
          'dashboard','impressions','parametres','stock','archive_stock','inventaire','flotte',
          'bc','br','feu_vert','bs','om','fournisseurs','etat_fournisseur','sous_traitants',
          'clients','factures','penalites','contrats','pointage','rh','transfert_rh','paie',
          'badges_rh','tenues_rh','releves_rh','caisse_admin','audit','sauvegardes','utilisateurs'
        ],
        token: data.token || ''
      };
      window.SESSION = sess;
      try { SESSION = sess; } catch (_) {}
      try { sessionStorage.setItem('eht_session_v22', JSON.stringify(sess)); } catch (_) {}

      const ov = document.getElementById('loginOverlay');
      if (ov) {
        ov.style.setProperty('display', 'none', 'important');
        ov.classList.add('hidden');
      }

      const pill = document.getElementById('tbUserPill');
      if (pill) pill.textContent = `${sess.user} (${sess.role})`;

      if (window.innerWidth <= 768) {
        document.getElementById('sidebar')?.classList.add('collapsed');
      }

      try { if (typeof window.refreshBootstrap === 'function') await window.refreshBootstrap(); } catch (_) {}
      try { if (typeof window.renderSidebar === 'function') window.renderSidebar(); } catch (_) {}
      try { if (typeof window.refreshUndoBtn === 'function') await window.refreshUndoBtn(); } catch (_) {}
      try { if (typeof window.navTo === 'function') await window.navTo('dashboard'); } catch (_) {}
      try { if (typeof window.toast === 'function') window.toast(`Bienvenue ${sess.user}`); } catch (_) {}
    } catch (e) {
      if (errEl) errEl.textContent = (e && e.message) ? e.message : 'Erreur réseau lors de la connexion';
    }
  }

  window.doLogin = _ehtPerformLogin;
  try { doLogin = _ehtPerformLogin; } catch (_) {}

  function _ehtBindLoginControls() {
    const ov = document.getElementById('loginOverlay');
    if (!ov) return;
    const btn = ov.querySelector('button');
    if (btn && !btn.dataset.v168Bound) {
      btn.dataset.v168Bound = '1';
      btn.type = 'button';
      btn.onclick = function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        _ehtPerformLogin();
      };
    }
    const passInp = document.getElementById('logPass');
    if (passInp && !passInp.dataset.v168KeyBound) {
      passInp.dataset.v168KeyBound = '1';
      passInp.addEventListener('keydown', function(ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          _ehtPerformLogin();
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _ehtBindLoginControls);
  } else {
    _ehtBindLoginControls();
  }
  setTimeout(_ehtBindLoginControls, 50);
})();




// === V186 ENGINE: ENCAPSULATION CENTRALISÉE DES MODULES V175 À V185 (SOUS window.ElHoudaERP + ALIASES COMPATIBLES) ===
(function() {
  function _ensureLoginReady() {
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

  // Étape 2 — Stock & Retours
  function v175CheckStockDispo(qteDemandee, qteDispo, qtePrecedenteBon = 0) {
    const dem = Number(qteDemandee || 0);
    const disp = Number(qteDispo || 0);
    const prev = Number(qtePrecedenteBon || 0);
    const maxAutorise = Math.max(0, Math.round((disp + prev) * 1000) / 1000);
    if (!Number.isFinite(dem) || dem <= 0) {
      return { ok: false, maxAutorise, message: 'Quantité invalide (doit être > 0)' };
    }
    if (dem > maxAutorise) {
      return {
        ok: false,
        maxAutorise,
        message: `Quantité demandée (${dem}) supérieure au stock disponible (${maxAutorise})`
      };
    }
    return { ok: true, maxAutorise, message: '' };
  }

  function v175CalcRetour(typeRetour, qte, prixUnitaire, fraisAnnexes = 0) {
    const q = Math.max(0, Number(qte || 0));
    const pu = Math.max(0, Number(prixUnitaire || 0));
    const frais = Math.max(0, Number(fraisAnnexes || 0));

    if (typeRetour === 'NEUF_NON_MONTE') {
      return {
        qteEntreeStock: q,
        valeurUnitaireStock: pu,
        valeurTotaleStock: Math.round(q * pu * 100) / 100,
        impactCoutEngin: -Math.round(q * pu * 100) / 100,
        fraisServiceCharge: 0
      };
    }
    if (typeRetour === 'DEPOSE_RECONDITIONNE') {
      return {
        qteEntreeStock: q,
        valeurUnitaireStock: 0,
        valeurTotaleStock: 0,
        impactCoutEngin: 0,
        fraisServiceCharge: Math.round(frais * 100) / 100
      };
    }
    return {
      qteEntreeStock: q,
      valeurUnitaireStock: pu,
      valeurTotaleStock: Math.round(q * pu * 100) / 100,
      impactCoutEngin: -Math.round(q * pu * 100) / 100,
      fraisServiceCharge: 0
    };
  }

  // Étape 3 — Achats & Atelier (BC, BR, BS & OM)
  function v176NormalizeDest(destType, destRef) {
    const t = String(destType || 'ENGIN').trim().toUpperCase();
    const ref = String(destRef || '').trim();
    if (t === 'BASE_DE_VIE' || t === 'BASE') {
      return { type: 'BASE_DE_VIE', label: ref ? `Base de Vie — ${ref}` : 'Base de Vie' };
    }
    if (t === 'ATELIER') {
      return { type: 'ATELIER', label: ref ? `Atelier — ${ref}` : 'Atelier' };
    }
    if (t === 'AUTRE') {
      return { type: 'AUTRE', label: ref ? `Autre — ${ref}` : 'Autre Destination' };
    }
    return { type: 'ENGIN', label: ref ? `Engin — ${ref}` : 'Engin / Flotte' };
  }

  function v176ValidateBSItem(qteSortie, qteDispo, qteInitialeLigne = 0) {
    const q = Number(qteSortie || 0);
    const d = Number(qteDispo || 0);
    const prev = Number(qteInitialeLigne || 0);
    const maxAllowed = Math.max(0, Math.round((d + prev) * 1000) / 1000);
    if (!Number.isFinite(q) || q <= 0) {
      return { valid: false, maxAllowed, error: 'La quantité de sortie doit être supérieure à 0' };
    }
    if (q > maxAllowed) {
      return {
        valid: false,
        maxAllowed,
        error: `Stock insuffisant : demandé ${q}, disponible ${maxAllowed}`
      };
    }
    return { valid: true, maxAllowed, error: '' };
  }

  // Étape 4 — Finance, Facturation, Coût Engin & Caisse Admin
  function v177CalcCoutEnginGlobal(opts = {}) {
    const gasoil = Number(opts.gasoil || 0);
    const pieces = Number(opts.pieces || 0);
    const maintenance = Number(opts.maintenance || 0);
    const chauffeur = Number(opts.chauffeur || 0);
    const extraJustifie = Number(opts.extraJustifie || 0);
    const retoursNeufsNonMontes = Number(opts.retoursNeufsNonMontes || 0);
    const brut = Math.round((gasoil + pieces + maintenance + chauffeur + extraJustifie) * 100) / 100;
    const netImputable = Math.max(0, Math.round((brut - retoursNeufsNonMontes) * 100) / 100);
    return { brut, retoursNeufsNonMontes, netImputable };
  }

  function v177CalcReliquatMagasinier(fondsRemis, justificatifsSansFacture, especesRendues) {
    const remis = Number(fondsRemis || 0);
    const just = Number(justificatifsSansFacture || 0);
    const rendu = Number(especesRendues || 0);
    const reliquat = Math.round((remis - just - rendu) * 100) / 100;
    return { remis, just, rendu, reliquat };
  }

  function v177CalcResteAvance(accorde, deduitPaie) {
    const acc = Number(accorde || 0);
    const ded = Number(deduitPaie || 0);
    const reste = Math.max(0, Math.round((acc - ded) * 100) / 100);
    const statut = reste <= 0.009 ? 'SOLDÉE' : 'EN COURS';
    return { accorde: acc, deduit: ded, reste, statut };
  }

  // Étape 5 — Ressources Humaines & Paie PCPAIE
  function v178ComputePaieBulletin(opts = {}) {
    const sb = Math.max(0, Number(opts.salaireBase || 0));
    const iep = Math.max(0, Number(opts.iep || 0));
    const nuis = Math.max(0, Number(opts.nuisance || 0));
    const r685 = Math.max(0, Number(opts.r685 || 0));
    const hs = Math.max(0, Number(opts.hs || 0));
    const rest = Math.max(0, Number(opts.restauration || 0));
    const voy = Math.max(0, Number(opts.voyage || 0));
    const joursAbs = Math.max(0, Number(opts.joursAbs || 0));
    const retAbs = joursAbs > 0 && sb > 0 ? Math.round((sb / 30) * joursAbs * 100) / 100 : 0;
    const avance = Math.max(0, Number(opts.avance || 0));
    const autreRet = Math.max(0, Number(opts.autreRetenue || 0));
    const ss9 = Math.max(0, Number(opts.ss9 || 0));
    const irg = Math.max(0, Number(opts.irg || 0));

    const totalGains = Math.round((sb + iep + nuis + r685 + hs + rest + voy) * 100) / 100;
    const totalRetenues = Math.round((retAbs + avance + autreRet + ss9 + irg) * 100) / 100;
    const netAPayer = Math.max(0, Math.round((totalGains - totalRetenues) * 100) / 100);
    return { totalGains, totalRetenues, retAbs, netAPayer };
  }

  // Garde Numérique, Sécurité XSS, Formatage & Notifications d'Erreur
  function v180SafeNum(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function v180SafeJson(payload) {
    return JSON.stringify(payload, function(_k, v) {
      if (typeof v === 'number' && !Number.isFinite(v)) return 0;
      return v;
    });
  }

  function v181EscapeHtml(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function v181FormatNum(val, decimals = 2) {
    const n = Number(val);
    const safe = Number.isFinite(n) ? n : 0;
    return safe.toLocaleString('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function v181NotifyError(msg, errObj = null) {
    const detail = (errObj && errObj.message) ? ` (${errObj.message})` : '';
    const fullMsg = `${msg || 'Erreur lors du traitement'}${detail}`;
    if (typeof window.toast === 'function') {
      try { window.toast(fullMsg, true); } catch (_) {}
    }
    try { console.error('[ERP-V186]', fullMsg, errObj || ''); } catch (_) {}
  }

  // Saisie Libre sur Listes Déroulantes & Bons de Réception (BR)
  const TARGET_PATTERNS = ['fourn', 'four', 'benef', 'dest', 'tiers', 'client', 'demand', 'emp', 'chant', 'br'];

  function _isTargetSelect(sel) {
    if (!sel || sel.tagName !== 'SELECT') return false;
    const id = (sel.id || '').toLowerCase();
    const name = (sel.name || '').toLowerCase();
    const cls = (sel.className || '').toLowerCase();
    return TARGET_PATTERNS.some(p => id.includes(p) || name.includes(p) || cls.includes(p));
  }

  function _enhanceSelectWithFreeText(sel) {
    if (!_isTargetSelect(sel) || sel.dataset.v182Enhanced === '1') return;
    sel.dataset.v182Enhanced = '1';

    const hasCustomOpt = Array.from(sel.options).some(o => o.value === '__V182_CUSTOM__');
    if (!hasCustomOpt) {
      const opt = document.createElement('option');
      opt.value = '__V182_CUSTOM__';
      opt.textContent = '+ Autre nom (Saisie libre)...';
      sel.appendChild(opt);
    }

    const wrap = document.createElement('div');
    wrap.className = 'v182-free-wrap';
    wrap.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap;';

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Saisir un nom non présent dans la liste...';
    inp.style.cssText = 'flex:1;min-width:170px;padding:5px 8px;border:1px solid #94A3B8;border-radius:6px;font-size:12px;display:none;';

    const origValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    let customActive = false;

    Object.defineProperty(sel, 'value', {
      configurable: true,
      get: function() {
        if (customActive || origValueDesc.get.call(this) === '__V182_CUSTOM__') {
          return inp.value.trim();
        }
        return origValueDesc.get.call(this);
      },
      set: function(v) {
        const strV = v == null ? '' : String(v);
        const exists = Array.from(this.options).some(o => o.value === strV && o.value !== '__V182_CUSTOM__');
        if (exists || strV === '' || strV === '__V182_CUSTOM__') {
          customActive = (strV === '__V182_CUSTOM__');
          origValueDesc.set.call(this, strV);
          inp.style.display = customActive ? 'inline-block' : 'none';
        } else {
          customActive = true;
          origValueDesc.set.call(this, '__V182_CUSTOM__');
          inp.value = strV;
          inp.style.display = 'inline-block';
        }
      }
    });

    sel.addEventListener('change', function() {
      const rawSel = origValueDesc.get.call(sel);
      if (rawSel === '__V182_CUSTOM__') {
        customActive = true;
        inp.style.display = 'inline-block';
        inp.focus();
      } else {
        customActive = false;
        inp.style.display = 'none';
      }
    }, true);

    inp.addEventListener('input', function() {
      customActive = true;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const quickBtn = document.createElement('button');
    quickBtn.type = 'button';
    quickBtn.className = 'btn btn-ghost btn-sm';
    quickBtn.textContent = 'Saisie libre';
    quickBtn.style.cssText = 'padding:3px 8px;font-size:11px;';
    quickBtn.onclick = function(e) {
      e.preventDefault();
      e.stopPropagation();
      customActive = true;
      origValueDesc.set.call(sel, '__V182_CUSTOM__');
      inp.style.display = 'inline-block';
      inp.focus();
    };

    wrap.appendChild(quickBtn);
    wrap.appendChild(inp);
    sel.insertAdjacentElement('afterend', wrap);
  }

  function _enhanceBrInput(inp) {
    if (!inp || inp.tagName !== 'INPUT' || inp.dataset.v185BrInputEnhanced === '1') return;
    const id = (inp.id || '').toLowerCase();
    if (!id.startsWith('br') || inp.type === 'number' || inp.type === 'date') return;
    inp.dataset.v185BrInputEnhanced = '1';
    if (!inp.placeholder) {
      inp.placeholder = 'Saisie libre ou sélection...';
    }
  }

  function v182EnhanceAllSelects(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('select').forEach(_enhanceSelectWithFreeText);
  }

  function v185EnhanceBrControls(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('select').forEach(sel => {
      if (_isTargetSelect(sel)) _enhanceSelectWithFreeText(sel);
    });
    root.querySelectorAll('input').forEach(_enhanceBrInput);
  }

  function v179AuditAllStages() {
    const loginBtnReady = !!document.querySelector('#loginOverlay button');
    const loginPassReady = !!document.getElementById('logPass');
    const etape1Ok = typeof window.doLogin === 'function' && loginBtnReady && loginPassReady;
    const etape2Ok = typeof v175CheckStockDispo === 'function' && typeof v175CalcRetour === 'function';
    const etape3Ok = typeof v176NormalizeDest === 'function' && typeof v176ValidateBSItem === 'function';
    const etape4Ok = typeof v177CalcCoutEnginGlobal === 'function'
      && typeof v177CalcReliquatMagasinier === 'function'
      && typeof v177CalcResteAvance === 'function';
    const etape5Ok = typeof v178ComputePaieBulletin === 'function'
      && typeof window.openPPModal_v39 === 'function'
      && typeof window.recalcPPModal_v39 === 'function';
    return {
      etape1Ok,
      etape2Ok,
      etape3Ok,
      etape4Ok,
      etape5Ok,
      allPassed: etape1Ok && etape2Ok && etape3Ok && etape4Ok && etape5Ok
    };
  }

  function v183SystemHealth() {
    const loginOk = !!document.querySelector('#loginOverlay button') && !!document.getElementById('logPass') && typeof window.doLogin === 'function';
    const freeSelectsOk = typeof v182EnhanceAllSelects === 'function' && typeof v185EnhanceBrControls === 'function';
    const stockRetoursOk = typeof v175CheckStockDispo === 'function' && typeof v175CalcRetour === 'function';
    const achatsAtelierOk = typeof v176NormalizeDest === 'function' && typeof v176ValidateBSItem === 'function';
    const financeCaisseOk = typeof v177CalcCoutEnginGlobal === 'function'
      && typeof v177CalcReliquatMagasinier === 'function'
      && typeof v177CalcResteAvance === 'function';
    const rhPaieOk = typeof v178ComputePaieBulletin === 'function' && typeof window.openPPModal_v39 === 'function';
    const qualityGuardsOk = typeof v180SafeNum === 'function'
      && typeof v180SafeJson === 'function'
      && typeof v181EscapeHtml === 'function'
      && typeof v181FormatNum === 'function'
      && typeof v181NotifyError === 'function';

    return {
      loginOk,
      freeSelectsOk,
      stockRetoursOk,
      achatsAtelierOk,
      financeCaisseOk,
      rhPaieOk,
      qualityGuardsOk,
      allHealthy: loginOk && freeSelectsOk && stockRetoursOk && achatsAtelierOk && financeCaisseOk && rhPaieOk && qualityGuardsOk
    };
  }

  window.ElHoudaERP = {
    version: 'v186',
    v175CheckStockDispo,
    v175CalcRetour,
    v176NormalizeDest,
    v176ValidateBSItem,
    v177CalcCoutEnginGlobal,
    v177CalcReliquatMagasinier,
    v177CalcResteAvance,
    v178ComputePaieBulletin,
    v179AuditAllStages,
    v180SafeNum,
    v180SafeJson,
    v181EscapeHtml,
    v181FormatNum,
    v181NotifyError,
    v182EnhanceAllSelects,
    v183SystemHealth,
    v185EnhanceBrControls
  };

  Object.assign(window, window.ElHoudaERP);

  function _initAll() {
    _ensureLoginReady();
    v182EnhanceAllSelects(document);
    v185EnhanceBrControls(document);
    if (typeof MutationObserver !== 'undefined' && document.body) {
      const obs = new MutationObserver(mutations => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node && node.nodeType === 1) {
              if (node.tagName === 'SELECT') _enhanceSelectWithFreeText(node);
              else if (node.tagName === 'INPUT') _enhanceBrInput(node);
              else if (node.querySelectorAll) {
                node.querySelectorAll('select').forEach(_enhanceSelectWithFreeText);
                node.querySelectorAll('input').forEach(_enhanceBrInput);
              }
            }
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _initAll);
  } else {
    _initAll();
  }
})();


// === CENTRALIZED NAMESPACE REGISTRY (window.ElHoudaERP) ===
(function() {
  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.core = {
    getSession: () => SESSION,
    getBoot: () => BOOT,
    getCache: () => CACHE,
    api,
    fmt,
    toast,
    smartMatch,
    normTxt,
    printDoc,
    navTo,
    openLogin,
    doLogin,
    doUndo,
    refreshBootstrap,
    refreshUndoBtn,
    renderSidebar,
    renderTabBar,
    switchTab,
    closeTab,
    showModal,
    confirmAction
  };
})();

