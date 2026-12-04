/* ============================================================================
   SARL EL HOUDA TRANS — ERP
   Module: static/js/direction.js (Direction & Sécurité : Monitoring & Audit, Sauvegardes Auto BDD, Utilisateurs & Rôles RBAC, Gouvernance)
   ============================================================================ */


// ============================================================================
// 19. AUDIT & 20. UTILISATEURS
// ============================================================================
async function viewAudit() {
  const rows = await api('/api/audit');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Monitoring &amp; Journal d'Audit Réseau</h1><div class="sub">Suivi en temps réel des actions effectuées sur tous les postes (LAN &amp; Distant)</div></div>
      <button class="btn btn-primary" onclick="viewAudit()">🔄 Actualiser</button></div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>Date &amp; Heure</th><th>Utilisateur</th><th>Rôle</th><th>Action</th><th>Module</th><th>Réf.</th><th>Détails</th><th>IP / Poste</th>
    </tr></thead><tbody>
      ${rows.map(a=>`<tr><td>${a.date_heure}</td><td><b>${a.utilisateur}</b></td><td>${a.role}</td><td><span class="bdg bdg-info">${a.action}</span></td><td>${a.module}</td><td>${a.reference}</td><td>${a.details}</td><td>${a.poste_ip}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

async function viewUtilisateurs() {
  const rows = await api('/api/utilisateurs');
  document.getElementById('mainView').innerHTML = `
    <div class="view-header"><div><h1>Gestion des Utilisateurs &amp; Permissions (RBAC)</h1></div></div>
    <div class="card">
      <h3>Ajouter / Modifier un Utilisateur</h3>
      <div class="form-grid">
        <div><label>UTILISATEUR *</label><input type="text" id="uNom"></div>
        <div><label>MOT DE PASSE *</label><input type="text" id="uPass"></div>
        <div><label>RÔLE *</label><select id="uRole"><option>DIRECTEUR</option><option>DIRECTION_GENERALE</option><option>MAGASIN_ACHATS</option><option>FINANCE_COMMERCIAL</option><option>RESSOURCES_HUMAINES</option></select></div>
        <div><label>PÉRIMÈTRE</label><input type="text" id="uPer"></div>
      </div>
      <button class="btn btn-primary" onclick="saveUsr()">💾 Enregistrer Utilisateur</button>
    </div>
    <div class="card"><div class="tbl-wrap"><table class="dt"><thead><tr>
      <th>Utilisateur</th><th>Rôle</th><th>Statut</th><th>Périmètre</th>
    </tr></thead><tbody>
      ${rows.map(u=>`<tr><td><b>${u.utilisateur}</b></td><td><span class="bdg bdg-info">${u.role}</span></td><td><span class="bdg bdg-ok">${u.statut}</span></td><td>${u.perimetre}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}
async function saveUsr() {
  try {
    await api('/api/utilisateurs', 'POST', { utilisateur: document.getElementById('uNom').value, mot_de_passe: document.getElementById('uPass').value, role: document.getElementById('uRole').value, perimetre: document.getElementById('uPer').value });
    toast('Utilisateur enregistré'); await viewUtilisateurs();
  } catch (e) { toast(e.message, true); }
}

// === V18 ENGINE: SAUVEGARDES AUTOMATIQUES QUOTIDIENNES & RESTAURATION BDD ===
async function viewSauvegardes() {
  const res = await api('/api/backups');
  const list = res.backups || [];
  const nbAuto = list.filter(b => b.type === 'AUTO QUOTIDIEN').length;
  const lastBkp = list[0] || null;
  document.getElementById('mainView').innerHTML = `
    <div class="view-header">
      <div><h1>💾 Sauvegardes Automatiques &amp; Sécurité Base de Données</h1>
      <div class="sub">Toutes vos opérations sont enregistrées en temps réel dans SQLite (WAL) + copie de sécurité automatique chaque jour</div></div>
      <div class="actions">
        <button class="btn btn-success" onclick="createManualBackup()">💾 Créer une Sauvegarde Maintenant</button>
        <button class="btn btn-primary" onclick="viewSauvegardes()">🔄 Actualiser</button>
      </div>
    </div>
    <div style="background:#DCFCE7;border:1.5px solid #166534;border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:12.5px;font-weight:700;color:#166534">
      ✅ SAUVEGARDE QUOTIDIENNE ACTIVE : Une copie complète de la base de données est créée automatiquement chaque jour dans le dossier <code>backups/</code> (conservation des 60 derniers jours). Vous pouvez aussi télécharger une copie sur clé USB ou disque externe à tout moment.
    </div>
    <div class="kpi-grid">
      <div class="kpi green"><div class="k-lbl">Total Sauvegardes</div><div class="k-val">${list.length}</div><div class="k-sub">${nbAuto} sauvegardes automatiques quotidiennes</div></div>
      <div class="kpi"><div class="k-lbl">Dernière Sauvegarde</div><div class="k-val" style="font-size:15px">${lastBkp ? lastBkp.date : '-'}</div><div class="k-sub">${lastBkp ? lastBkp.taille_ko + ' Ko' : ''}</div></div>
      <div class="kpi gold"><div class="k-lbl">Dossier de Stockage</div><div class="k-val" style="font-size:13px">backups/</div><div class="k-sub">Dans le dossier du serveur ERP</div></div>
    </div>
    <div class="card">
      <h3>Historique des Sauvegardes Disponibles (${list.length})</h3>
      <div class="tbl-wrap"><table class="dt"><thead><tr>
        <th>Fichier de Sauvegarde</th><th>Type</th><th>Date &amp; Heure</th><th class="num">Taille (Ko)</th><th>Actions</th>
      </tr></thead><tbody>
        ${list.length ? list.map(b => `<tr>
          <td><b>${b.filename}</b></td>
          <td><span class="bdg ${b.type==='AUTO QUOTIDIEN'?'bdg-ok':(b.type==='MANUEL'?'bdg-info':'bdg-warn')}">${b.type}</span></td>
          <td>${b.date}</td>
          <td class="num">${b.taille_ko} Ko</td>
          <td style="white-space:nowrap">
            <a class="btn btn-primary btn-sm" href="/api/backups/download/${encodeURIComponent(b.filename)}" download style="text-decoration:none">⬇️ Télécharger (.db)</a>
            <button class="btn btn-danger btn-sm" onclick="restoreBackup('${b.filename.replace(/'/g,"\\'")}')">↩️ Restaurer</button>
          </td>
        </tr>`).join('') : '<tr><td colspan="5" class="ctr">Aucune sauvegarde trouvée.</td></tr>'}
      </tbody></table></div>
    </div>`;
}

async function createManualBackup() {
  try {
    const res = await api('/api/backups/create', 'POST', {});
    toast(`Sauvegarde créée : ${res.filename} (${res.taille_ko} Ko)`);
    await viewSauvegardes();
  } catch (e) { toast(e.message, true); }
}

async function restoreBackup(filename) {
  const ok = await confirmAction(
    '⚠️ Confirmer la Restauration de la Base de Données',
    `Voulez-vous restaurer la base de données à partir de :\n\n• Fichier : ${filename}\n\nUne sauvegarde de sécurité de l'état actuel sera automatiquement créée avant la restauration.`,
    '↩️ Oui, Restaurer cette version',
    'danger'
  );
  if (!ok) return;
  try {
    const res = await api('/api/backups/restore', 'POST', { filename });
    toast(`Base restaurée depuis ${res.restored} !`);
    await refreshBootstrap();
    await viewSauvegardes();
  } catch (e) { toast(e.message, true); }
}



// === V72 ENGINE: DYNAMIC USER & PAGE-LEVEL PERMISSION MANAGER + SELF/DIRECTOR PASSWORD CHANGE ===
(function() {
  const MODULE_GROUPS_V72 = [
    {
      group: 'Pilotage & Impressions',
      items: [
        { id: 'dashboard', label: 'Tableau de Bord' },
        { id: 'impressions', label: "Centre d'Impressions A4" }
      ]
    },
    {
      group: 'Magasin & Inventaire',
      items: [
        { id: 'stock', label: 'Stock & Pièces (Nouveau)' },
        { id: 'archive_stock', label: 'Archive Stock 2026 (Contrôle)' },
        { id: 'inventaire', label: 'Inventaire Annuel' },
        { id: 'flotte', label: 'Flotte Matériel' }
      ]
    },
    {
      group: 'Achats & Atelier',
      items: [
        { id: 'bc', label: 'Bons de Commande (BC)' },
        { id: 'br', label: 'Bons de Réception (BR)' },
        { id: 'feu_vert', label: 'Feu Vert Magasin → Fin.' },
        { id: 'bs', label: 'Bons de Sortie (BS)' },
        { id: 'om', label: 'Ordres de Mission (OM)' }
      ]
    },
    {
      group: 'Commercial & Finance',
      items: [
        { id: 'fournisseurs', label: 'Fournisseurs' },
        { id: 'etat_fournisseur', label: 'État & Paiements Fourn.' },
        { id: 'sous_traitants', label: 'Sous-Traitants' },
        { id: 'clients', label: 'Suivi Clients & Créances' },
        { id: 'factures', label: 'Facturation Clients' },
        { id: 'penalites_entp', label: 'Pénalités ENTP & Formules' },
        { id: 'contrats', label: 'Contrats & Alertes' },
        { id: 'pointage', label: 'Pointage Clients (ENTP)' }
      ]
    },
    {
      group: 'Ressources Humaines & Caisse',
      items: [
        { id: 'rh', label: 'Personnel RH (PCPAIE)' },
        { id: 'transfert_rh', label: 'Transfert Employé' },
        { id: 'paie', label: 'Paie Mensuelle & CCP' },
        { id: 'badges_rh', label: 'Badges Employés' },
        { id: 'tenues_rh', label: 'Tenues Sécurité (EPI)' },
        { id: 'releves_rh', label: 'Relèves Grutiers' },
        { id: 'caisse_admin', label: 'Caisse Admin 2026' }
      ]
    },
    {
      group: 'Direction & Sécurité',
      items: [
        { id: 'audit', label: 'Monitoring & Audit' },
        { id: 'sauvegardes', label: 'Sauvegardes Auto (BDD)' },
        { id: 'utilisateurs', label: 'Gestion Utilisateurs' }
      ]
    }
  ];

  const METIER_PRESETS_V72 = {
    'DIRECTEUR GÉNÉRAL': MODULE_GROUPS_V72.flatMap(g => g.items.map(i => i.id)),
    'MAGASINIER': ['dashboard', 'stock', 'archive_stock', 'inventaire', 'flotte', 'bc', 'br', 'feu_vert', 'bs', 'om'],
    'ACHATS & ATELIER': ['dashboard', 'bc', 'br', 'feu_vert', 'bs', 'om', 'flotte', 'fournisseurs'],
    'COMPTABLE / FINANCE': ['dashboard', 'impressions', 'fournisseurs', 'etat_fournisseur', 'sous_traitants', 'clients', 'factures', 'penalites_entp', 'contrats', 'pointage', 'caisse_admin'],
    'RESSOURCES HUMAINES': ['dashboard', 'impressions', 'rh', 'transfert_rh', 'paie', 'badges_rh', 'tenues_rh', 'releves_rh', 'om'],
    'LOGISTIQUE & EXPLOITATION': ['dashboard', 'impressions', 'flotte', 'bs', 'om', 'contrats', 'pointage', 'releves_rh']
  };

  let _v72Users = [], _v72Emps = [], _v72EditId = null;

  function _v72Esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // A. Dynamically populate login dropdown from active accounts in DB
  window.v72RefreshLoginUsers = async function() {
    try {
      const res = await fetch('/api/login-users');
      if (!res.ok) return;
      const list = await res.json();
      const sel = document.getElementById('logUser');
      if (!sel || !Array.isArray(list) || !list.length) return;
      const cur = sel.value;
      sel.innerHTML = list.map(u => {
        const lbl = u.metier ? `${u.utilisateur} — ${u.metier}` : u.utilisateur;
        return `<option value="${_v72Esc(u.utilisateur)}" ${u.utilisateur === cur ? 'selected' : ''}>${_v72Esc(lbl)}</option>`;
      }).join('');
    } catch (e) {}
  };
  setTimeout(window.v72RefreshLoginUsers, 120);

  // B. Inject "🔑 Mot de passe" button in topbar next to user pill so ANY logged-in user can change their own password
  function _v72InjectPwdBtn() {
    if (document.getElementById('v72PwdTopBtn')) return;
    const pill = document.getElementById('tbUserPill');
    if (!pill || !pill.parentElement) return;
    const btn = document.createElement('button');
    btn.id = 'v72PwdTopBtn';
    btn.type = 'button';
    btn.className = 'btn btn-ghost btn-sm';
    btn.style.cssText = 'background:#334155;color:#f8fafc;border:1px solid #475569;padding:4px 9px;font-size:11.5px;margin-left:6px';
    btn.title = 'Modifier mon mot de passe';
    btn.textContent = '🔑 Mot de passe';
    btn.onclick = () => openV72ChangePasswordModal(null);
    pill.insertAdjacentElement('afterend', btn);
  }
  setTimeout(_v72InjectPwdBtn, 500);
  setInterval(_v72InjectPwdBtn, 2500);

  // C. Modal to change password (self-service for any user, or director reset for any account)
  window.openV72ChangePasswordModal = function(targetUser) {
    const isDir = String(window.SESSION?.role || '').toUpperCase() === 'DIRECTEUR';
    const target = targetUser || (window.SESSION?.user || '');
    const isSelf = String(target).toUpperCase() === String(window.SESSION?.user || '').toUpperCase();

    document.getElementById('v72PwdModal')?.remove();
    const m = document.createElement('div');
    m.id = 'v72PwdModal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.68);z-index:10600;display:flex;align-items:center;justify-content:center;padding:12px;';
    m.innerHTML = `
      <div style="background:#fff;border-radius:14px;padding:18px;width:430px;max-width:96vw;box-shadow:0 24px 60px rgba(0,0,0,.38)">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:12px">
          <h3 style="margin:0;font-size:15px;color:#0f172a">🔑 Changer le mot de passe — <span style="color:#1d4ed8">${_v72Esc(target)}</span></h3>
          <button type="button" class="v38-rst" onclick="document.getElementById('v72PwdModal').remove()">✕</button>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px">
          ${(!isDir || isSelf) ? `
          <div>
            <label>Ancien mot de passe *</label>
            <input type="password" id="v72OldPwd" placeholder="Mot de passe actuel" style="width:100%;padding:7px">
          </div>` : `
          <div style="background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:7px 10px;border-radius:7px;font-size:11.5px">
            👑 Mode Directeur : réinitialisation directe du mot de passe de <b>${_v72Esc(target)}</b>.
          </div>`}
          <div>
            <label>Nouveau mot de passe * (min. 4 caractères)</label>
            <input type="password" id="v72NewPwd" placeholder="Nouveau mot de passe" style="width:100%;padding:7px">
          </div>
          <div>
            <label>Confirmer le nouveau mot de passe *</label>
            <input type="password" id="v72ConfPwd" placeholder="Confirmer le mot de passe" style="width:100%;padding:7px">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('v72PwdModal').remove()">Annuler</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v72SubmitPasswordChange('${_v72Esc(target)}')">💾 Enregistrer</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  };

  window.v72SubmitPasswordChange = async function(target) {
    const oldP = document.getElementById('v72OldPwd')?.value || '';
    const newP = (document.getElementById('v72NewPwd')?.value || '').trim();
    const cnfP = (document.getElementById('v72ConfPwd')?.value || '').trim();
    if (newP.length < 4) { toast('Le mot de passe doit contenir au moins 4 caractères', true); return; }
    if (newP !== cnfP) { toast('La confirmation du mot de passe ne correspond pas', true); return; }
    try {
      await api('/api/utilisateurs/change-password', 'POST', {
        target_utilisateur: target,
        ancien_mdp: oldP,
        nouveau_mdp: newP
      });
      document.getElementById('v72PwdModal')?.remove();
      toast(`✅ Mot de passe mis à jour pour ${target} !`);
    } catch (e) { toast(e.message, true); }
  };

  // D. Full Director User & Page-Permission Management View
  viewUtilisateurs = async function() {
    const [usrs, emps] = await Promise.all([
      api('/api/utilisateurs'),
      api('/api/rh').catch(() => [])
    ]);
    _v72Users = Array.isArray(usrs) ? usrs : [];
    _v72Emps = Array.isArray(emps) ? emps : [];
    _v72EditId = null;

    document.getElementById('mainView').innerHTML = `
      <div class="view-header">
        <div>
          <h1>🛡️ Gestion des Utilisateurs, Métiers &amp; Permissions par Page (${_v72Users.length})</h1>
          <div class="sub">Créez un compte pour chaque employé, définissez son métier et cochez exactement les pages visibles et actives pour lui</div>
        </div>
      </div>

      <div class="card" style="border-top:4px solid #1d4ed8;margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <h3 id="v72FormTitle" style="margin:0">➕ Ajouter un Employé / Utilisateur</h3>
          <button type="button" class="btn btn-ghost btn-sm" onclick="v72ResetUserForm()">🆕 Nouveau compte</button>
        </div>

        <input type="hidden" id="v72uId" value="">
        <div class="form-grid">
          <div>
            <label>IMPORTER DEPUIS PERSONNEL RH (Optionnel)</label>
            <select id="v72uEmpSel" onchange="v72OnPickEmp(this.value)">
              <option value="">-- Sélectionner un employé RH --</option>
              ${_v72Emps.map(e => `<option value="${e.id}">${_v72Esc(((e.nom||'')+' '+(e.prenom||'')).trim())}${e.poste ? ' — ' + _v72Esc(e.poste) : ''}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>NOM D'UTILISATEUR (Identifiant de connexion) *</label>
            <input type="text" id="v72uNom" placeholder="Ex: KARIM MAGASIN">
          </div>
          <div>
            <label>MÉTIER / FONCTION *</label>
            <div style="display:flex;gap:4px">
              <input type="text" id="v72uMetier" list="v72MetierDL" placeholder="Ex: MAGASINIER, COMPTABLE..." style="flex:1">
              <datalist id="v72MetierDL">
                ${Object.keys(METIER_PRESETS_V72).map(k => `<option value="${k}">`).join('')}
              </datalist>
            </div>
          </div>
          <div>
            <label>MOT DE PASSE * <span id="v72PwdHint" style="font-weight:400;color:#64748b"></span></label>
            <input type="text" id="v72uPass" placeholder="Mot de passe initial">
          </div>
          <div>
            <label>STATUT DU COMPTE *</label>
            <select id="v72uStatut">
              <option value="ACTIF">ACTIF (Autorisé)</option>
              <option value="INACTIF">INACTIF (Bloqué)</option>
            </select>
          </div>
          <div>
            <label>PÉRIMÈTRE / SITE</label>
            <input type="text" id="v72uPerim" list="dlSites" value="BASE HMD">
          </div>
        </div>

        <!-- PERMISSIONS CHECKBOX MATRIX -->
        <div style="margin-top:12px;padding:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <div style="font-weight:800;font-size:13px;color:#0f172a">🔐 Pages autorisées (Visibles &amp; Actives dans le menu de cet utilisateur) :</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <span style="font-size:11.5px;color:#475569;font-weight:700">Profil rapide :</span>
              ${Object.keys(METIER_PRESETS_V72).filter(k => k !== 'DIRECTEUR GÉNÉRAL').map(k =>
                `<button type="button" class="btn btn-ghost btn-sm" style="padding:3px 8px;font-size:11px" onclick="v72ApplyMetierPreset('${k}')">${k}</button>`
              ).join('')}
              <button type="button" class="btn btn-ghost btn-sm" style="padding:3px 8px;font-size:11px" onclick="v72CheckAll(true)">Tout cocher</button>
              <button type="button" class="btn btn-ghost btn-sm" style="padding:3px 8px;font-size:11px" onclick="v72CheckAll(false)">Tout décocher</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">
            ${MODULE_GROUPS_V72.map((g, gi) => `
              <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:9px">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #f1f5f9;padding-bottom:5px;margin-bottom:6px">
                  <b style="font-size:12px;color:#1e3a8a">${g.group}</b>
                  <label style="font-size:11px;cursor:pointer;color:#2563eb;font-weight:700;margin:0">
                    <input type="checkbox" class="v72-grp-chk" data-grp="${gi}" onchange="v72ToggleGroup(${gi}, this.checked)" style="width:auto;margin-right:3px">Tout
                  </label>
                </div>
                <div style="display:grid;gap:4px">
                  ${g.items.map(it => `
                    <label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;margin:0;color:#1f2937">
                      <input type="checkbox" class="v72-mod-chk" data-grp="${gi}" value="${it.id}" ${it.id === 'dashboard' ? 'checked' : ''} style="width:auto">
                      <span>${it.label}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="actions" style="margin-top:12px;display:flex;gap:8px">
          <button type="button" class="btn btn-primary" onclick="v72SaveUser()">💾 Enregistrer Utilisateur &amp; Permissions</button>
          <button type="button" class="btn btn-ghost" onclick="v72ResetUserForm()">✕ Annuler / Nouveau</button>
        </div>
      </div>

      <div class="card">
        <div class="tbl-wrap"><table class="dt"><thead><tr>
          <th>Utilisateur</th><th>Métier / Fonction</th><th>Statut</th><th>Périmètre</th><th>Pages Autorisées</th><th>Actions</th>
        </tr></thead><tbody>
          ${_v72Users.map(u => {
            const isDir = String(u.utilisateur || '').toUpperCase() === 'DIRECTEUR';
            const mods = Array.isArray(u.modules) ? u.modules : [];
            return `<tr style="${_v72EditId === u.id ? 'background:#fef9c3' : ''}">
              <td><b>${_v72Esc(u.utilisateur)}</b></td>
              <td><span class="bdg bdg-info">${_v72Esc(u.metier || u.role)}</span></td>
              <td><span class="bdg ${u.statut === 'ACTIF' ? 'bdg-ok' : 'bdg-err'}">${_v72Esc(u.statut)}</span></td>
              <td>${_v72Esc(u.perimetre || '-')}</td>
              <td style="max-width:340px;white-space:normal;font-size:11.5px;color:#334155">
                ${isDir ? '<b>Accès Total (Toutes les pages)</b>' : `<b>${mods.length} page(s) :</b> ${_v72Esc(mods.join(', '))}`}
              </td>
              <td style="white-space:nowrap">
                <button type="button" class="btn btn-ghost btn-sm" style="padding:3px 7px;font-size:11px" onclick="v72EditUser(${u.id})">✏ Modifier</button>
                <button type="button" class="btn btn-gold btn-sm" style="padding:3px 7px;font-size:11px" onclick="openV72ChangePasswordModal('${_v72Esc(u.utilisateur)}')">🔑 Mot de passe</button>
                ${!isDir ? `<button type="button" class="btn btn-sm" style="padding:3px 7px;font-size:11px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" onclick="v72DeleteUser(${u.id})">🗑 Supprimer</button>` : ''}
              </td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>`;
  };

  window.v72OnPickEmp = function(empId) {
    const e = _v72Emps.find(x => String(x.id) === String(empId));
    if (!e) return;
    const full = `${e.nom || ''} ${e.prenom || ''}`.trim().toUpperCase();
    const uInp = document.getElementById('v72uNom');
    const mInp = document.getElementById('v72uMetier');
    const pInp = document.getElementById('v72uPerim');
    if (uInp && !uInp.readOnly) uInp.value = full;
    if (mInp && e.poste) {
      mInp.value = String(e.poste).toUpperCase();
      if (/MAGASIN/i.test(e.poste)) v72ApplyMetierPreset('MAGASINIER');
      else if (/COMPT|FINAN/i.test(e.poste)) v72ApplyMetierPreset('COMPTABLE / FINANCE');
      else if (/RH|PAIE/i.test(e.poste)) v72ApplyMetierPreset('RESSOURCES HUMAINES');
    }
    if (pInp && e.site_actuel) pInp.value = e.site_actuel;
  };

  window.v72ToggleGroup = function(gi, checked) {
    document.querySelectorAll(`.v72-mod-chk[data-grp="${gi}"]`).forEach(cb => { cb.checked = checked; });
  };

  window.v72CheckAll = function(checked) {
    document.querySelectorAll('.v72-mod-chk, .v72-grp-chk').forEach(cb => { cb.checked = checked; });
  };

  window.v72ApplyMetierPreset = function(presetKey) {
    const allowed = new Set(METIER_PRESETS_V72[presetKey] || ['dashboard']);
    const mInp = document.getElementById('v72uMetier');
    if (mInp && !mInp.value.trim()) mInp.value = presetKey;
    document.querySelectorAll('.v72-mod-chk').forEach(cb => {
      cb.checked = allowed.has(cb.value);
    });
  };

  window.v72ResetUserForm = function() {
    _v72EditId = null;
    const uInp = document.getElementById('v72uNom');
    if (uInp) { uInp.value = ''; uInp.readOnly = false; }
    document.getElementById('v72uId').value = '';
    document.getElementById('v72uEmpSel').value = '';
    document.getElementById('v72uMetier').value = '';
    document.getElementById('v72uPass').value = '';
    document.getElementById('v72uStatut').value = 'ACTIF';
    document.getElementById('v72uPerim').value = 'BASE HMD';
    document.getElementById('v72PwdHint').textContent = '';
    document.getElementById('v72FormTitle').textContent = '➕ Ajouter un Employé / Utilisateur';
    v72CheckAll(false);
    const dashCb = document.querySelector('.v72-mod-chk[value="dashboard"]');
    if (dashCb) dashCb.checked = true;
  };

  window.v72EditUser = function(id) {
    const u = _v72Users.find(x => x.id === id);
    if (!u) return;
    _v72EditId = u.id;
    const isDir = String(u.utilisateur || '').toUpperCase() === 'DIRECTEUR';
    const uInp = document.getElementById('v72uNom');
    uInp.value = u.utilisateur || '';
    uInp.readOnly = isDir;
    document.getElementById('v72uId').value = u.id;
    document.getElementById('v72uMetier').value = u.metier || u.role || '';
    document.getElementById('v72uPass').value = '';
    document.getElementById('v72PwdHint').textContent = '(laisser vide pour conserver l\'actuel)';
    document.getElementById('v72uStatut').value = u.statut || 'ACTIF';
    document.getElementById('v72uPerim').value = u.perimetre || '';
    document.getElementById('v72FormTitle').textContent = `✏ Modifier Utilisateur : ${u.utilisateur}`;

    const allowed = new Set(Array.isArray(u.modules) ? u.modules : []);
    document.querySelectorAll('.v72-mod-chk').forEach(cb => {
      cb.checked = isDir ? true : allowed.has(cb.value);
    });
    document.getElementById('mainView')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.v72SaveUser = async function() {
    const uNom = (document.getElementById('v72uNom')?.value || '').trim();
    const metier = (document.getElementById('v72uMetier')?.value || '').trim();
    const pass = (document.getElementById('v72uPass')?.value || '').trim();
    const statut = document.getElementById('v72uStatut')?.value || 'ACTIF';
    const perim = (document.getElementById('v72uPerim')?.value || '').trim();
    const empId = Number(document.getElementById('v72uEmpSel')?.value || 0);
    const mods = Array.from(document.querySelectorAll('.v72-mod-chk:checked')).map(cb => cb.value);

    if (!uNom) { toast('Veuillez saisir le nom d\'utilisateur', true); return; }
    if (!metier) { toast('Veuillez saisir ou choisir le métier de l\'employé', true); return; }
    if (!_v72EditId && !pass) { toast('Veuillez définir un mot de passe initial', true); return; }
    if (!mods.length) { toast('Cochez au moins une page autorisée', true); return; }

    try {
      await api('/api/utilisateurs', 'POST', {
        id: _v72EditId,
        utilisateur: uNom,
        metier: metier,
        role: uNom.toUpperCase() === 'DIRECTEUR' ? 'DIRECTEUR' : 'PERSONNALISE',
        mot_de_passe: pass,
        statut: statut,
        perimetre: perim,
        employe_id: empId,
        modules: mods
      });
      toast(`✅ Utilisateur ${uNom.toUpperCase()} enregistré (${mods.length} page(s) autorisée(s)) !`);
      await window.v72RefreshLoginUsers();
      await viewUtilisateurs();
    } catch (e) { toast(e.message, true); }
  };

  window.v72DeleteUser = async function(id) {
    const u = _v72Users.find(x => x.id === id);
    if (!u) return;
    if (!confirm(`⚠️ Supprimer définitivement le compte « ${u.utilisateur} » ?`)) return;
    try {
      await api('/api/utilisateurs/delete', 'POST', { id });
      toast(`🗑 Compte ${u.utilisateur} supprimé`);
      await window.v72RefreshLoginUsers();
      await viewUtilisateurs();
    } catch (e) { toast(e.message, true); }
  };
})();



// === V151 ENGINE: PAGE PARAMÈTRES & GOUVERNANCE DOCUMENTAIRE (SOCIÉTÉ, LOGO, DESIGN DOCUMENTS A4 & MATRICE LÉGALE VISAS/CACHETS) ===
(function() {
  const st151 = document.createElement('style');
  st151.id = 'v151-param-css';
  st151.textContent = `
    #v114MenuPageWrap, #v119MenuPageWrap, [id*="MenuPageWrap"] { display: none !important; }
    .v151-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .v151-tab {
      padding: 7px 14px; border-radius: 8px; border: 1px solid #CBD5E1;
      background: #FFFFFF; color: #1E293B; font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .v151-tab.active { background: #1B263B; color: #FFFFFF; border-color: #1B263B; }
    .v151-smart-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px;
      padding: 8px 10px; margin-bottom: 10px;
    }
    .v151-smart-bar input[type="text"] {
      flex: 1; min-width: 220px; padding: 6px 10px;
      border: 1px solid #94A3B8; border-radius: 6px; font-size: 12px; background: #FFFFFF;
    }
    .v151-toggle {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 11.8px; font-weight: 700; color: #1E293B; cursor: pointer; user-select: none;
    }
    .v151-toggle input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v151-col-panel {
      display: none; background: #F8FAFC; border: 1px solid #CBD5E1;
      border-radius: 8px; padding: 8px 10px; margin-bottom: 10px;
    }
    .v151-col-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .v151-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px;
      border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;
      font-size: 11.5px; font-weight: 700; color: #1E293B; cursor: pointer;
    }
    .v151-chip.on { background: #EFF6FF; border-color: #2563EB; color: #1E3A8A; }
    .v151-chip input { width: auto !important; margin: 0 !important; cursor: pointer; }

    #v151TblWrap th.v151-st1, #v151TblWrap td.v151-st1 {
      position: sticky; left: 0; z-index: 4; min-width: 90px; background: #FFFFFF;
    }
    #v151TblWrap th.v151-st2, #v151TblWrap td.v151-st2 {
      position: sticky; left: 90px; z-index: 4; min-width: 210px; background: #FFFFFF;
      box-shadow: 3px 0 6px -2px rgba(15,23,42,0.14);
    }
    #v151TblWrap thead th.v151-st1, #v151TblWrap thead th.v151-st2 {
      z-index: 8; background: #1B263B; color: #FFFFFF;
    }
    #v151TblWrap tbody tr.v151-match > td { background: #EFF6FF !important; }
    #v151TblWrap tbody tr.v151-sel > td,
    #v151TblWrap tbody tr.v151-sel > td.v151-st1,
    #v151TblWrap tbody tr.v151-sel > td.v151-st2 {
      background: #FEF3C7 !important;
      border-top: 1.5px solid #D97706 !important;
      border-bottom: 1.5px solid #D97706 !important;
    }
    .v151-pin {
      display: none; align-items: center; justify-content: space-between; gap: 10px;
      padding: 6px 12px; background: #FEF3C7; border: 1.5px solid #D97706;
      border-radius: 7px; font-size: 11.8px; font-weight: 700; color: #78350F;
    }
    .v151-pin.top { margin-bottom: 6px; }
    .v151-pin.bot { margin-top: 6px; }
    .v151-th-wrap { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .v151-th-sort { cursor: pointer; }
    .v151-th-flt {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 1px 5px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.42); background: rgba(255,255,255,0.16);
      color: #FFFFFF; font-size: 10.5px; cursor: pointer; line-height: 1.2;
    }
    .v151-th-flt:hover, .v151-th-flt.active {
      background: #F59E0B; color: #0F172A; border-color: #F59E0B; font-weight: 800;
    }
    #v151ColMenu {
      position: fixed; z-index: 12650; background: #FFFFFF;
      border: 1.5px solid #1B263B; border-radius: 10px;
      box-shadow: 0 16px 38px rgba(15,23,42,0.28);
      width: 290px; max-width: 92vw; padding: 10px; display: none;
      color: #0F172A; font-size: 12px;
    }
    .v151-dd-list {
      max-height: 210px; overflow-y: auto; border: 1px solid #E2E8F0;
      border-radius: 7px; padding: 5px; margin: 8px 0; background: #F8FAFC;
    }
    .v151-dd-item {
      display: flex; align-items: center; gap: 7px; padding: 4px 6px;
      border-radius: 5px; cursor: pointer; font-size: 11.8px;
    }
    .v151-dd-item:hover { background: #EFF6FF; }
    .v151-dd-item input { width: auto !important; margin: 0 !important; cursor: pointer; }
    .v151-legal-note {
      background: #EFF6FF; border: 1px solid #BFDBFE; border-left: 4px solid #1D4ED8;
      border-radius: 8px; padding: 9px 12px; font-size: 11.8px; color: #1E3A8A; margin-bottom: 10px;
    }
  `;
  document.head.appendChild(st151);

  if (typeof NAV_GROUPS !== 'undefined' && Array.isArray(NAV_GROUPS) && NAV_GROUPS[0]) {
    if (!NAV_GROUPS[0].items.some(it => it.id === 'parametres')) {
      NAV_GROUPS[0].items.push({ id: 'parametres', icon: '⚙️', name: 'Paramètres & Documents' });
    }
  }

  function _ensureParamModuleAllowed() {
    if (typeof SESSION !== 'undefined' && Array.isArray(SESSION.modules)) {
      if (!SESSION.modules.includes('parametres')) {
        SESSION.modules.push('parametres');
      }
    }
  }
  _ensureParamModuleAllowed();
  const _origRenderSb151 = window.renderSidebar;
  if (typeof _origRenderSb151 === 'function') {
    window.renderSidebar = function() {
      _ensureParamModuleAllowed();
      _origRenderSb151();
    };
  }

  let _govState = null;
  let _govBackupSnapshot = null;
  let _govActiveTab = 'societe';
  let _docFilters = {};
  let _docSort = { key: 'code', dir: 1 };
  let _docSmartQ = '';
  let _docSmartFilter = true;
  let _docSelectedCode = '';
  let _docMenuCtx = null;

  const DOC_COLS = [
    { key: 'code', label: 'Code Doc', type: 'ref', st: 1, visible: true },
    { key: 'title', label: 'Titre Officiel A4', type: 'text', st: 2, visible: true },
    { key: 'orientation', label: 'Orientation', type: 'cat', visible: true },
    { key: 'visa_roles_str', label: 'Autorité Visa Légal', type: 'cat', visible: true },
    { key: 'stamp_statuses_str', label: 'États Autorisés au Cachet', type: 'status', visible: true },
    { key: 'sigs_str', label: 'Blocs Signatures', type: 'text', visible: true }
  ];

  function _docRowsArray() {
    if (!_govState || !_govState.docs) return [];
    return Object.entries(_govState.docs).map(([code, d]) => ({
      code,
      title: d.title || code,
      orientation: d.orientation || 'portrait',
      show_prices: d.show_prices !== false,
      show_obs: d.show_obs !== false,
      sig1: d.sig1 || '',
      sig2: d.sig2 || '',
      sig3: d.sig3 || '',
      visa_roles: Array.isArray(d.visa_roles) ? d.visa_roles : ['DIRECTEUR'],
      stamp_statuses: Array.isArray(d.stamp_statuses) ? d.stamp_statuses : ['VALIDÉ'],
      visa_roles_str: (Array.isArray(d.visa_roles) ? d.visa_roles : ['DIRECTEUR']).join(', '),
      stamp_statuses_str: (Array.isArray(d.stamp_statuses) ? d.stamp_statuses : ['VALIDÉ']).join(', '),
      sigs_str: [d.sig1, d.sig2, d.sig3].filter(Boolean).join(' | ')
    }));
  }

  function _normDoc(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  function _matchesDocSmart(r, qRaw) {
    const q = _normDoc(qRaw);
    if (!q) return true;
    const toks = q.split(' ').filter(Boolean);
    const hay = _normDoc([r.code, r.title, r.orientation, r.visa_roles_str, r.stamp_statuses_str, r.sigs_str].join(' '));
    return toks.every(t => hay.includes(t));
  }

  window.v151SwitchTab = function(tab) {
    _govActiveTab = tab;
    _renderParamView();
  };

  window.v151SortDocs = function(key) {
    if (_docSort.key === key) _docSort.dir *= -1;
    else { _docSort.key = key; _docSort.dir = 1; }
    _renderDocsTable();
  };

  window.v151ToggleColPanel = function() {
    const p = document.getElementById('v151ColPanel');
    if (!p) return;
    p.style.display = (p.style.display === 'block') ? 'none' : 'block';
    if (p.style.display === 'block') _renderDocColChips();
  };

  window.v151ToggleColVis = function(idx, checked) {
    if (DOC_COLS[idx]) DOC_COLS[idx].visible = !!checked;
    _renderDocColChips();
    _renderDocsTable();
  };

  window.v151ShowAllCols = function() {
    DOC_COLS.forEach(c => { c.visible = true; });
    _renderDocColChips();
    _renderDocsTable();
  };

  function _renderDocColChips() {
    const box = document.getElementById('v151ColChips');
    if (!box) return;
    box.innerHTML = DOC_COLS.map((c, i) => {
      const on = c.visible !== false;
      return `<label class="v151-chip ${on ? 'on' : ''}">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="v151ToggleColVis(${i}, this.checked)">
        <span>${c.label}${c.st ? ' (Fixe)' : ''}</span>
      </label>`;
    }).join('');
  }

  window.v151OpenColMenu = function(colKey, btnEl) {
    let menu = document.getElementById('v151ColMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'v151ColMenu';
      document.body.appendChild(menu);
    }
    if (_docMenuCtx && _docMenuCtx.colKey === colKey && menu.style.display === 'block') {
      menu.style.display = 'none';
      _docMenuCtx = null;
      return;
    }
    const col = DOC_COLS.find(c => c.key === colKey);
    if (!col) return;
    const distinct = Array.from(new Set(_docRowsArray().map(r => String(r[colKey] || '-')))).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const curSet = _docFilters[colKey] || new Set();
    _docMenuCtx = { colKey, values: distinct };

    menu.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:6px">
        <b>Filtre : ${col.label}</b>
        <button type="button" class="v38-rst" onclick="document.getElementById('v151ColMenu').style.display='none'">✕</button>
      </div>
      <input type="text" id="v151MenuSearch" placeholder="Rechercher..." style="width:100%;padding:5px 7px;margin-top:7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px">
      <div class="v151-dd-list" id="v151MenuOpts">
        ${distinct.map((v, i) => {
          const chk = curSet.has(v) ? 'checked' : '';
          const safe = v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
          return `<label class="v151-dd-item"><input type="checkbox" value="${i}" ${chk}><span>${safe}</span></label>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;gap:6px">
        <button type="button" class="btn btn-ghost btn-sm" onclick="v151ClearCol()">Effacer</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="v151ApplyCol()">Appliquer</button>
      </div>
    `;
    const r = btnEl.getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 305, Math.max(10, r.left)) + 'px';
    menu.style.top = Math.min(window.innerHeight - 295, r.bottom + 4) + 'px';
    menu.style.display = 'block';

    const sInp = document.getElementById('v151MenuSearch');
    if (sInp) {
      sInp.focus();
      sInp.oninput = () => {
        const q = sInp.value.trim().toLowerCase();
        menu.querySelectorAll('.v151-dd-item').forEach(lbl => {
          lbl.style.display = (!q || (lbl.textContent || '').toLowerCase().includes(q)) ? 'flex' : 'none';
        });
      };
    }
  };

  window.v151ApplyCol = function() {
    const menu = document.getElementById('v151ColMenu');
    if (!menu || !_docMenuCtx) return;
    const { colKey, values } = _docMenuCtx;
    const chosen = new Set();
    menu.querySelectorAll('#v151MenuOpts input[type="checkbox"]:checked').forEach(chk => {
      const v = values[Number(chk.value)];
      if (v !== undefined) chosen.add(v);
    });
    if (chosen.size > 0) _docFilters[colKey] = chosen;
    else delete _docFilters[colKey];
    menu.style.display = 'none';
    _docMenuCtx = null;
    _renderDocsTable();
  };

  window.v151ClearCol = function() {
    const menu = document.getElementById('v151ColMenu');
    if (_docMenuCtx) {
      delete _docFilters[_docMenuCtx.colKey];
      _renderDocsTable();
    }
    if (menu) menu.style.display = 'none';
    _docMenuCtx = null;
  };

  document.addEventListener('click', e => {
    const menu = document.getElementById('v151ColMenu');
    if (!menu || menu.style.display === 'none') return;
    if (e.target.closest('#v151ColMenu') || e.target.closest('.v151-th-flt')) return;
    menu.style.display = 'none';
    _docMenuCtx = null;
  }, true);

  function _updateDocPins() {
    const topPin = document.getElementById('v151PinTop');
    const botPin = document.getElementById('v151PinBot');
    const wrap = document.getElementById('v151TblWrap');
    if (!topPin || !botPin || !wrap) return;
    if (!_docSelectedCode) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const row = _docRowsArray().find(r => r.code === _docSelectedCode);
    const tr = document.querySelector(`#v151DocsBody tr[data-doc-code="${_docSelectedCode}"]`);
    if (!row || !tr) {
      topPin.style.display = 'none';
      botPin.style.display = 'none';
      return;
    }
    const wRect = wrap.getBoundingClientRect();
    const rRect = tr.getBoundingClientRect();
    const txt = `${row.code} — ${row.title} | Visa: ${row.visa_roles_str}`;
    if (rRect.bottom < wRect.top + 28) {
      topPin.style.display = 'flex';
      topPin.innerHTML = `<span>Modèle sélectionné (au-dessus) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v151ScrollToDoc()">Revenir</button>`;
    } else topPin.style.display = 'none';

    if (rRect.top > wRect.bottom - 10) {
      botPin.style.display = 'flex';
      botPin.innerHTML = `<span>Modèle sélectionné (en dessous) : <b>${txt}</b></span><button type="button" class="btn btn-primary btn-sm" onclick="v151ScrollToDoc()">Revenir</button>`;
    } else botPin.style.display = 'none';
  }

  window.v151ScrollToDoc = function() {
    if (!_docSelectedCode) return;
    const tr = document.querySelector(`#v151DocsBody tr[data-doc-code="${_docSelectedCode}"]`);
    if (tr) {
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(_updateDocPins, 120);
    }
  };

  window.v151SelectDocModel = function(code) {
    const row = _docRowsArray().find(r => r.code === code);
    if (!row) return;
    _docSelectedCode = row.code;
    document.querySelectorAll('#v151DocsBody tr.v151-sel').forEach(r => r.classList.remove('v151-sel'));
    const cur = document.querySelector(`#v151DocsBody tr[data-doc-code="${row.code}"]`);
    if (cur) cur.classList.add('v151-sel');

    if (document.getElementById('v151DocCode')) document.getElementById('v151DocCode').value = row.code;
    if (document.getElementById('v151DocTitle')) document.getElementById('v151DocTitle').value = row.title;
    if (document.getElementById('v151DocOrient')) document.getElementById('v151DocOrient').value = row.orientation;
    if (document.getElementById('v151DocVisaRoles')) document.getElementById('v151DocVisaRoles').value = row.visa_roles_str;
    if (document.getElementById('v151DocStampStatuses')) document.getElementById('v151DocStampStatuses').value = row.stamp_statuses_str;
    if (document.getElementById('v151DocSig1')) document.getElementById('v151DocSig1').value = row.sig1;
    if (document.getElementById('v151DocSig2')) document.getElementById('v151DocSig2').value = row.sig2;
    if (document.getElementById('v151DocSig3')) document.getElementById('v151DocSig3').value = row.sig3;
    _updateDocPins();
  };

  window.v151ApplyDocFormToState = function() {
    const code = (document.getElementById('v151DocCode')?.value || '').trim();
    if (!code || !_govState?.docs?.[code]) return toast('Sélectionnez un modèle de document dans le tableau', true);
    const d = _govState.docs[code];
    d.title = (document.getElementById('v151DocTitle')?.value || d.title).trim();
    d.orientation = document.getElementById('v151DocOrient')?.value || 'portrait';
    d.visa_roles = (document.getElementById('v151DocVisaRoles')?.value || 'DIRECTEUR').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    d.stamp_statuses = (document.getElementById('v151DocStampStatuses')?.value || 'VALIDÉ').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    d.sig1 = (document.getElementById('v151DocSig1')?.value || '').trim();
    d.sig2 = (document.getElementById('v151DocSig2')?.value || '').trim();
    d.sig3 = (document.getElementById('v151DocSig3')?.value || '').trim();
    _renderDocsTable();
    toast(`Modèle ${code} mis à jour en mémoire — cliquez sur Enregistrer tout`);
  };

  window.v151CopyStampToAllDocs = function() {
    if (!_govState || !_govState.docs) return;
    const rolesStr = (document.getElementById('v151DocVisaRoles')?.value || 'DIRECTEUR').trim();
    const roles = rolesStr.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    Object.keys(_govState.docs).forEach(k => {
      _govState.docs[k].visa_roles = [...roles];
    });
    _renderDocsTable();
    toast('Règles de visa transférées sur tous les types de documents');
  };

  function _renderDocsTable() {
    const thead = document.getElementById('v151DocsHead');
    const tbody = document.getElementById('v151DocsBody');
    if (!thead || !tbody) return;

    const visCols = DOC_COLS.filter(c => c.visible !== false);
    thead.innerHTML = `<tr>
      ${visCols.map(c => {
        const cnt = (_docFilters[c.key] && _docFilters[c.key].size) ? _docFilters[c.key].size : 0;
        const arr = _docSort.key === c.key ? (_docSort.dir === 1 ? '▲' : '▼') : '⇅';
        const stCls = c.st ? `v151-st${c.st}` : '';
        return `<th class="${stCls}">
          <span class="v151-th-wrap">
            <span class="v151-th-sort" onclick="v151SortDocs('${c.key}')">${c.label} ${arr}</span>
            <button type="button" class="v151-th-flt ${cnt > 0 ? 'active' : ''}" onclick="event.stopPropagation();v151OpenColMenu('${c.key}',this)">${cnt > 0 ? `▾(${cnt})` : '▾'}</button>
          </span>
        </th>`;
      }).join('')}
      <th>Action</th>
    </tr>`;

    let rows = _docRowsArray().filter(r => {
      for (const c of DOC_COLS) {
        const set = _docFilters[c.key];
        if (set && set.size > 0 && !set.has(String(r[c.key] || '-'))) return false;
      }
      if (_docSmartQ && _docSmartFilter && !_matchesDocSmart(r, _docSmartQ)) return false;
      return true;
    });

    rows.sort((a, b) => String(a[_docSort.key] ?? '').localeCompare(String(b[_docSort.key] ?? ''), 'fr', { numeric: true }) * _docSort.dir);

    tbody.innerHTML = rows.map(r => {
      const isSel = _docSelectedCode && r.code === _docSelectedCode;
      const isMatch = (_docSmartQ && !_docSmartFilter) && _matchesDocSmart(r, _docSmartQ);
      const trCls = [isSel ? 'v151-sel' : '', isMatch ? 'v151-match' : ''].filter(Boolean).join(' ');
      const cells = visCols.map(c => {
        const stColCls = c.st ? `v151-st${c.st}` : '';
        if (c.key === 'code') return `<td class="${stColCls}"><b>${r.code}</b></td>`;
        if (c.key === 'title') return `<td class="${stColCls}">${r.title}</td>`;
        return `<td>${r[c.key] || '-'}</td>`;
      }).join('');
      return `<tr data-doc-code="${r.code}" class="${trCls}" style="cursor:pointer" onclick="v151SelectDocModel('${r.code}')">
        ${cells}
        <td onclick="event.stopPropagation()"><button type="button" class="btn btn-ghost btn-sm" onclick="v151SelectDocModel('${r.code}')">Éditer</button></td>
      </tr>`;
    }).join('');
    _updateDocPins();
  }

  window.v151UploadLogo = function(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const res = await api('/api/governance/logo', 'POST', { data_url: ev.target.result });
        if (res && res.ok && _govState) {
          _govState.logo.url = res.url;
          const img = document.getElementById('v151LogoPreview');
          if (img) img.src = res.url;
          toast('Logo officiel mis à jour sur toutes les impressions A4');
        }
      } catch (e) {
        toast(e.message || 'Erreur lors du téléversement du logo', true);
      }
    };
    reader.readAsDataURL(file);
  };

  window.v151CancelUnsaved = function() {
    if (_govBackupSnapshot) {
      _govState = JSON.parse(JSON.stringify(_govBackupSnapshot));
      _renderParamView();
      toast('Modifications non enregistrées annulées');
    }
  };

  window.v151SaveAllGovernance = async function() {
    if (!_govState) return;
    if (document.getElementById('v151CoNom')) {
      _govState.company.nom = document.getElementById('v151CoNom').value.trim();
      _govState.company.activite = document.getElementById('v151CoAct').value.trim();
      _govState.company.siege_1 = document.getElementById('v151CoS1').value.trim();
      _govState.company.siege_2 = document.getElementById('v151CoS2').value.trim();
      _govState.company.rc = document.getElementById('v151CoRC').value.trim();
      _govState.company.nif = document.getElementById('v151CoNIF').value.trim();
      _govState.company.ai = document.getElementById('v151CoAI').value.trim();
      _govState.company.nis = document.getElementById('v151CoNIS').value.trim();
      _govState.company.rib = document.getElementById('v151CoRIB').value.trim();
    }
    if (document.getElementById('v151LogoPos')) {
      _govState.logo.position = document.getElementById('v151LogoPos').value;
      _govState.logo.width_px = Number(document.getElementById('v151LogoSize').value || 68);
    }
    if (document.getElementById('v151StampEnabled')) {
      _govState.stamp.enabled = document.getElementById('v151StampEnabled').checked;
      _govState.stamp.label = document.getElementById('v151StampLbl').value.trim();
      _govState.stamp.position = document.getElementById('v151StampPos').value;
      _govState.stamp.scale = Number(document.getElementById('v151StampScale').value || 100);
      _govState.stamp.block_drafts = document.getElementById('v151StampBlockDraft').checked;
    }

    try {
      const res = await api('/api/governance/settings', 'POST', { settings: _govState });
      if (res && res.ok) {
        _govState = res.settings;
        _govBackupSnapshot = JSON.parse(JSON.stringify(_govState));
        try {
          localStorage.setItem('el_houda_stamp_config_v141', JSON.stringify({
            enabled: _govState.stamp.enabled,
            authorizedRoles: ['DIRECTEUR'],
            label: _govState.stamp.label,
            position: _govState.stamp.position,
            scale: _govState.stamp.scale,
            companyName: _govState.company.nom,
            companySub: `${_govState.company.siege_1} | RC: ${_govState.company.rc} | NIF: ${_govState.company.nif}`
          }));
        } catch (e) {}
        if (typeof refreshUndoBtn === 'function') await refreshUndoBtn();
        toast('Paramètres enregistrés en base SQLite (Annulation disponible via Undo)');
      }
    } catch (e) {
      toast(e.message || 'Erreur lors de l\'enregistrement', true);
    }
  };

  function _renderParamView() {
    const mv = document.getElementById('mainView');
    if (!mv || !_govState) return;
    const c = _govState.company;
    const lg = _govState.logo;
    const st = _govState.stamp;

    mv.innerHTML = `
      <div class="view-header">
        <div>
          <h1>Paramètres &amp; Gouvernance Documentaire</h1>
          <div class="sub">Identité légale de la société, Logo, Design des documents A4 et Matrice légale des Visas &amp; Cachets</div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-ghost btn-sm" onclick="v151CancelUnsaved()">Annuler / Vider modifications</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="v151SaveAllGovernance()">Enregistrer tout (SQLite)</button>
        </div>
      </div>

      <div class="v151-tabs">
        <button type="button" class="v151-tab ${_govActiveTab==='societe'?'active':''}" onclick="v151SwitchTab('societe')">1. Société, Logo &amp; Cachet</button>
        <button type="button" class="v151-tab ${_govActiveTab==='documents'?'active':''}" onclick="v151SwitchTab('documents')">2. Modèles A4 &amp; Visas Légaux</button>
        <button type="button" class="v151-tab ${_govActiveTab==='tiers'?'active':''}" onclick="v151SwitchTab('tiers')">3. Tiers (Clients / Fournisseurs / S-T)</button>
      </div>

      ${_govActiveTab === 'societe' ? `
        <div class="card">
          <h3>Identité Légale &amp; Coordonnées (En-tête officiel A4)</h3>
          <div class="form-grid">
            <div><label>RAISON SOCIALE *</label><input type="text" id="v151CoNom" value="${String(c.nom||'').replace(/"/g,'&quot;')}"></div>
            <div style="grid-column:span 2"><label>ACTIVITÉ / OBJET SOCIAL</label><input type="text" id="v151CoAct" value="${String(c.activite||'').replace(/"/g,'&quot;')}"></div>
            <div style="grid-column:span 2"><label>SIÈGE PRINCIPAL (HASSI MESSAOUD)</label><input type="text" id="v151CoS1" value="${String(c.siege_1||'').replace(/"/g,'&quot;')}"></div>
            <div style="grid-column:span 2"><label>SIÈGE SECONDAIRE &amp; CONTACT</label><input type="text" id="v151CoS2" value="${String(c.siege_2||'').replace(/"/g,'&quot;')}"></div>
            <div><label>REGISTRE COMMERCE (RC)</label><input type="text" id="v151CoRC" value="${String(c.rc||'').replace(/"/g,'&quot;')}"></div>
            <div><label>IDENTIFIANT FISCAL (NIF)</label><input type="text" id="v151CoNIF" value="${String(c.nif||'').replace(/"/g,'&quot;')}"></div>
            <div><label>ARTICLE D'IMPOSITION (AI)</label><input type="text" id="v151CoAI" value="${String(c.ai||'').replace(/"/g,'&quot;')}"></div>
            <div><label>IDENTIFIANT STATISTIQUE (NIS)</label><input type="text" id="v151CoNIS" value="${String(c.nis||'').replace(/"/g,'&quot;')}"></div>
            <div style="grid-column:span 2"><label>COMPTE BANCAIRE / RIB</label><input type="text" id="v151CoRIB" value="${String(c.rib||'').replace(/"/g,'&quot;')}"></div>
          </div>
        </div>

        <div class="card">
          <h3>Gestion du Logo &amp; Paramètres du Cachet Officiel</h3>
          <div class="form-grid">
            <div>
              <label>APERÇU LOGO ACTUEL</label>
              <div style="display:flex;align-items:center;gap:12px">
                <img id="v151LogoPreview" src="${lg.url || '/static/logo.png'}" style="width:68px;height:68px;object-fit:contain;border:1px solid #CBD5E1;border-radius:8px;padding:4px">
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange="v151UploadLogo(this)">
              </div>
            </div>
            <div>
              <label>POSITION DU LOGO SUR A4</label>
              <select id="v151LogoPos">
                <option value="left" ${lg.position==='left'?'selected':''}>À gauche de l'en-tête</option>
                <option value="right" ${lg.position==='right'?'selected':''}>À droite de l'en-tête</option>
              </select>
            </div>
            <div>
              <label>TAILLE DU LOGO (PX)</label>
              <input type="number" min="40" max="130" id="v151LogoSize" value="${lg.width_px || 68}">
            </div>
            <div>
              <label>ACTIVATION DU CACHET</label>
              <label class="v151-toggle" style="margin-top:8px"><input type="checkbox" id="v151StampEnabled" ${st.enabled?'checked':''}><span>Activer le cachet sur les documents validés</span></label>
            </div>
            <div>
              <label>PROTECTION LÉGALE BROUILLONS</label>
              <label class="v151-toggle" style="margin-top:8px"><input type="checkbox" id="v151StampBlockDraft" ${st.block_drafts!==false?'checked':''}><span>Interdire le cachet final sur Brouillon / Annulé</span></label>
            </div>
            <div>
              <label>POSITION DU CACHET</label>
              <select id="v151StampPos">
                <option value="bottom-right" ${st.position==='bottom-right'?'selected':''}>Bas à droite</option>
                <option value="bottom-left" ${st.position==='bottom-left'?'selected':''}>Bas à gauche</option>
              </select>
            </div>
            <div>
              <label>TAILLE CACHET (%)</label>
              <input type="number" min="60" max="150" id="v151StampScale" value="${st.scale || 100}">
            </div>
            <div style="grid-column:span 2">
              <label>LIBELLÉ OFFICIEL DU CACHET</label>
              <input type="text" id="v151StampLbl" value="${String(st.label||'').replace(/"/g,'&quot;')}">
            </div>
          </div>
        </div>
      ` : ''}

      ${_govActiveTab === 'documents' ? `
        <div class="card">
          <h3>Matrice des Documents A4, Visas Légaux &amp; Signatures</h3>
          <div class="v151-legal-note">
            <b>Règle légale &amp; administrative :</b> Chaque type de document possède ses propres autorités de visa et états autorisés au cachet (ex. : le <b>BR</b> est visé par le Magasinier à réception, puis cacheté après <b>Feu Vert Finance</b> ; l'<b>Inventaire</b> est cacheté uniquement après <b>Clôture par le Directeur</b>).
          </div>

          <div class="form-grid" style="background:#F8FAFC;padding:10px;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:10px">
            <div><label>CODE DOCUMENT</label><input type="text" id="v151DocCode" readonly class="ro" placeholder="Cliquez sur une ligne..."></div>
            <div style="grid-column:span 2"><label>TITRE OFFICIEL DU DOCUMENT A4</label><input type="text" id="v151DocTitle"></div>
            <div><label>ORIENTATION</label><select id="v151DocOrient"><option value="portrait">Portrait (A4)</option><option value="landscape">Paysage (A4)</option></select></div>
            <div><label>RÔLES HABILITÉS AU VISA</label><input type="text" id="v151DocVisaRoles" placeholder="DIRECTEUR, COMPTABLE..."></div>
            <div><label>ÉTATS AUTORISÉS AU CACHET</label><input type="text" id="v151DocStampStatuses" placeholder="VALIDÉ, CLÔTURÉ..."></div>
            <div><label>BLOC SIGNATURE 1</label><input type="text" id="v151DocSig1"></div>
            <div><label>BLOC SIGNATURE 2</label><input type="text" id="v151DocSig2"></div>
            <div><label>BLOC SIGNATURE 3 (DIRECTION)</label><input type="text" id="v151DocSig3"></div>
            <div style="grid-column:span 3;display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-primary btn-sm" onclick="v151ApplyDocFormToState()">Appliquer au modèle sélectionné</button>
              <button type="button" class="btn btn-gold btn-sm" onclick="v151CopyStampToAllDocs()">Transférer autorité Visa vers tous les documents</button>
            </div>
          </div>

          <div class="v151-smart-bar">
            <input type="text" id="v151DocQ" placeholder="Recherche intelligente dans les modèles de documents..." oninput="_docSmartQ=this.value;_renderDocsTable()">
            <label class="v151-toggle"><input type="checkbox" ${_docSmartFilter?'checked':''} onchange="_docSmartFilter=this.checked;_renderDocsTable()"><span>Filtrer (sinon surligner)</span></label>
            <button type="button" class="btn btn-primary btn-sm" onclick="v151ToggleColPanel()">Colonnes</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="_docFilters={};_docSmartQ='';if(document.getElementById('v151DocQ'))document.getElementById('v151DocQ').value='';_renderDocsTable()">Reset</button>
          </div>
          <div id="v151ColPanel" class="v151-col-panel">
            <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px">Colonnes :</b><button type="button" class="btn btn-ghost btn-sm" onclick="v151ShowAllCols()">Tout afficher</button></div>
            <div id="v151ColChips" class="v151-col-chips"></div>
          </div>

          <div id="v151PinTop" class="v151-pin top"></div>
          <div class="tbl-wrap" id="v151TblWrap" style="max-height:360px">
            <table class="dt" data-v38-custom="1" data-sort-init="1">
              <thead id="v151DocsHead"></thead>
              <tbody id="v151DocsBody"></tbody>
            </table>
          </div>
          <div id="v151PinBot" class="v151-pin bot"></div>
        </div>
      ` : ''}

      ${_govActiveTab === 'tiers' ? `
        <div class="card">
          <h3>Gestion Sécurisée des Tiers (Clients, Fournisseurs &amp; Sous-Traitants)</h3>
          <p style="font-size:12px;color:#475569;margin-bottom:10px">Accédez directement aux fiches maîtresses pour mettre à jour les coordonnées fiscales (RC, NIF, AI, RIB), adresses et téléphones qui apparaissent automatiquement sur les factures, bons de commande et états financiers :</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary" onclick="navTo('clients')">Clients (${(CACHE?.clients||[]).length})</button>
            <button type="button" class="btn btn-primary" onclick="navTo('fournisseurs')">Fournisseurs (${(CACHE?.fournisseurs||[]).length})</button>
            <button type="button" class="btn btn-primary" onclick="navTo('sous_traitants')">Sous-Traitants (${(CACHE?.sous_traitants||[]).length})</button>
          </div>
        </div>
      ` : ''}
    `;

    if (_govActiveTab === 'documents') {
      const tw = document.getElementById('v151TblWrap');
      if (tw) tw.addEventListener('scroll', _updateDocPins, { passive: true });
      window.addEventListener('scroll', _updateDocPins, { passive: true });
      _renderDocsTable();
    }
  }

  window.viewParametres = async function() {
    const res = await api('/api/governance/settings');
    _govState = res.settings;
    _govBackupSnapshot = JSON.parse(JSON.stringify(_govState));
    _govActiveTab = 'societe';
    _docFilters = {};
    _docSmartQ = '';
    _docSelectedCode = '';
    _renderParamView();
  };

  const _origNav151 = window.navTo;
  if (typeof _origNav151 === 'function') {
    window.navTo = async function(viewId, extra = null) {
      _ensureParamModuleAllowed();
      if (viewId === 'parametres') {
        CURRENT_VIEW = 'parametres';
        let tab = TABS.find(t => t.viewId === 'parametres');
        if (!tab) {
          tab = { id: 'tab_' + Date.now(), viewId: 'parametres', title: '⚙️ Paramètres & Documents', dirty: false, extra };
          TABS.push(tab);
        }
        ACTIVE_TAB_ID = tab.id;
        if (typeof renderTabBar === 'function') renderTabBar();
        if (typeof renderSidebar === 'function') renderSidebar();
        await window.viewParametres();
        if (typeof markTabDirty === 'function') markTabDirty(false);
        if (typeof refreshUndoBtn === 'function') refreshUndoBtn();
        return;
      }
      return _origNav151(viewId, extra);
    };
  }
})();





// === NAMESPACE REGISTRATION: window.ElHoudaERP.direction ===
(function() {
  window.ElHoudaERP = window.ElHoudaERP || {};
  window.ElHoudaERP.direction = {
    viewAudit,
    viewSauvegardes,
    viewUtilisateurs
  };
})();

