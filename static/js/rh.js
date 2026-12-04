// === MODULE RESSOURCES HUMAINES, RELÈVES 4x4 / GRUTIERS & PONT PCPAIE (WINDOWS 11 UI — FRANÇAIS EXCLUSIF) ===
(function() {
  function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseDateAny(str) {
    const s = String(str || '').trim();
    if (!s) return null;
    // DD/MM/YYYY
    let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {
      const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    // YYYY-MM-DD
    m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  function getDocComplianceStatus(dateStr, warnDays = 30) {
    const d = parseDateAny(dateStr);
    if (!d) return { status: 'NON_RENSEIGNE', label: 'Non renseigné', badgeClass: 'bdg-warn', daysLeft: null };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diff < 0) {
      return { status: 'EXPIRE', label: `Expiré (${Math.abs(diff)} j)`, badgeClass: 'bdg-err', daysLeft: diff };
    }
    if (diff <= warnDays) {
      return { status: 'BIENTOT_EXPIRE', label: `Bientôt expiré (${diff} j)`, badgeClass: 'bdg-warn', daysLeft: diff };
    }
    return { status: 'VALIDE', label: `Valide (${diff} j)`, badgeClass: 'bdg-ok', daysLeft: diff };
  }

  function auditCraneRotations(employees) {
    const list = Array.isArray(employees) ? employees : [];
    const byCrane = {};
    list.forEach(e => {
      if (String(e.statut || 'ACTIF').toUpperCase() !== 'ACTIF') return;
      const eng = String(e.engin_affecte || '').trim().toUpperCase();
      const poste = String(e.poste || '').toUpperCase();
      if (!eng || eng === 'AUCUN / FIXE' || eng === 'AUCUN') return;
      if (!poste.includes('GRUT') && !eng.includes('GRUE') && !eng.includes('XCMG') && !eng.includes('SANY')) return;
      if (!byCrane[eng]) byCrane[eng] = [];
      byCrane[eng].push(e);
    });

    const alerts = [];
    Object.keys(byCrane).forEach(crane => {
      const drivers = byCrane[crane];
      if (drivers.length < 4) {
        alerts.push({
          crane,
          level: 'WARN',
          message: `${crane} : effectif incomplet (${drivers.length}/4 grutiers affectés pour rotation 2×12h)`
        });
      } else if (drivers.length > 4) {
        alerts.push({
          crane,
          level: 'ERR',
          message: `${crane} : chevauchement détecté (${drivers.length}/4 grutiers affectés simultanément)`
        });
      }
    });
    return alerts;
  }

  function parseCsvPreservingStrings(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) return { headers: [], rows: [], errors: ['Fichier CSV vide ou sans lignes de données.'] };

    const delim = (lines[0].split(';').length >= lines[0].split(',').length) ? ';' : ',';
    const rawHeaders = lines[0].split(delim).map(h => h.trim());
    const normHeaders = rawHeaders.map(h =>
      h.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
    );

    const colIdx = (aliases) => normHeaders.findIndex(h => aliases.includes(h));
    const idxMat = colIdx(['matricule', 'mat', 'code', 'id_emp']);
    const idxNom = colIdx(['nom', 'last_name', 'nom_employe']);
    const idxPre = colIdx(['prenom', 'first_name', 'prenoms']);
    const idxPoste = colIdx(['poste', 'fonction', 'job']);
    const idxDept = colIdx(['departement', 'service', 'dept']);
    const idxSite = colIdx(['site', 'site_actuel', 'affectation', 'chantier']);
    const idxSys = colIdx(['systeme', 'systeme_travail', 'rotation']);
    const idxTel = colIdx(['telephone', 'tel', 'mobile']);
    const idxCnas = colIdx(['num_cnas', 'cnas', 'ss']);
    const idxCin = colIdx(['cin_permis', 'permis', 'cin']);
    const idxRib = colIdx(['rib_ccp', 'ccp', 'rib']);
    const idxSb = colIdx(['salaire_base', 'salaire', 'r030', 'sb']);
    const idxExpP = colIdx(['date_exp_permis', 'exp_permis', 'expiration_permis']);
    const idxExpM = colIdx(['date_exp_visite_med', 'exp_visite', 'visite_medicale']);
    const idxExpH = colIdx(['date_exp_habilit', 'exp_habilitation', 'habilitation']);
    const idxR685 = colIdx(['r685', 'r685_montant', 'prime_r685']);

    if (idxNom === -1 || idxPre === -1) {
      return {
        headers: rawHeaders,
        rows: [],
        errors: ['Colonnes obligatoires manquantes : « NOM » et « PRENOM » sont requises.']
      };
    }

    const validRows = [];
    const errors = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split(delim).map(c => c.trim().replace(/^"(.*)"$/, '$1'));
      if (cells.every(c => !c)) continue;
      const nom = (cells[idxNom] || '').trim();
      const prenom = (cells[idxPre] || '').trim();
      // Preserve leading zeros strictly as string
      const matricule = idxMat !== -1 ? String(cells[idxMat] || '').trim() : '';
      if (!nom || !prenom) {
        errors.push(`Ligne ${i + 1} : Nom ou Prénom manquant.`);
        continue;
      }
      const sbRaw = idxSb !== -1 ? String(cells[idxSb] || '0').replace(/\s+/g, '').replace(',', '.') : '0';
      const r685Raw = idxR685 !== -1 ? String(cells[idxR685] || '0').replace(/\s+/g, '').replace(',', '.') : '0';
      validRows.push({
        matricule,
        nom,
        prenom,
        poste: idxPoste !== -1 ? (cells[idxPoste] || '') : '',
        departement: idxDept !== -1 ? (cells[idxDept] || '') : '',
        site_actuel: idxSite !== -1 ? (cells[idxSite] || '') : '',
        systeme_travail: idxSys !== -1 ? (cells[idxSys] || '') : '',
        telephone: idxTel !== -1 ? String(cells[idxTel] || '') : '',
        num_cnas: idxCnas !== -1 ? String(cells[idxCnas] || '') : '',
        cin_permis: idxCin !== -1 ? String(cells[idxCin] || '') : '',
        rib_ccp: idxRib !== -1 ? String(cells[idxRib] || '') : '',
        salaire_base: Number.isFinite(Number(sbRaw)) ? Number(sbRaw) : 24000,
        date_exp_permis: idxExpP !== -1 ? (cells[idxExpP] || '') : '',
        date_exp_visite_med: idxExpM !== -1 ? (cells[idxExpM] || '') : '',
        date_exp_habilit: idxExpH !== -1 ? (cells[idxExpH] || '') : '',
        r685_montant: Number.isFinite(Number(r685Raw)) ? Number(r685Raw) : 0
      });
    }
    return { headers: rawHeaders, rows: validRows, errors };
  }

  function downloadCsvTemplate() {
    const header = 'MATRICULE;NOM;PRENOM;POSTE;DEPARTEMENT;SITE_ACTUEL;SYSTEME_TRAVAIL;TELEPHONE;NUM_CNAS;CIN_PERMIS;RIB_CCP;SALAIRE_BASE;DATE_EXP_PERMIS;DATE_EXP_VISITE_MED;DATE_EXP_HABILIT;R685';
    const sample = '00155;BENALI;KARIM;GRUTIER;EXPLOITATION;ENTP TP 198;4x4 (28J/28J);0661000000;123456789012;P-998877;00799999000123456789;45000;30/06/2027;15/05/2027;31/12/2027;5000';
    const blob = new Blob(['\uFEFF' + header + '\r\n' + sample + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modele_import_personnel_rh.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openBulkImportModal() {
    const existing = document.getElementById('v190RhImportModal');
    if (existing) existing.remove();

    let parsedRows = [];
    const modal = document.createElement('div');
    modal.id = 'v190RhImportModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;z-index:9960;padding:14px;';
    modal.innerHTML = `
      <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;width:680px;max-width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 16px 36px rgba(15,23,42,0.25)">
        <div style="padding:12px 16px;background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:700;font-size:14px">📥 Importation en Masse du Personnel (CSV / Excel UTF-8)</div>
          <button type="button" id="v190ImpClose" style="background:transparent;border:0;color:#cbd5e1;font-size:16px;cursor:pointer">✕</button>
        </div>
        <div style="padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <span>Les matricules sont conservés strictement en texte (ex. <b>00155</b>) sans perte des zéros initiaux.</span>
            <button type="button" class="btn btn-ghost btn-sm" id="v190DlTplBtn">📄 Télécharger le modèle CSV</button>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <input type="file" id="v190CsvFile" accept=".csv,.txt" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:6px">
            <select id="v190DupMode" style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px">
              <option value="UPDATE">Doublons : Mettre à jour l'existant</option>
              <option value="SKIP">Doublons : Ignorer l'existant</option>
            </select>
          </div>
          <div id="v190ImpStatus" style="color:#475569">Sélectionnez un fichier CSV séparé par point-virgule (;) ou virgule (,).</div>
          <div id="v190ImpPreview" style="max-height:240px;overflow:auto;border:1px solid #e2e8f0;border-radius:6px;display:none"></div>
        </div>
        <div style="padding:10px 16px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn btn-ghost" id="v190ImpCancel">Annuler</button>
          <button type="button" class="btn btn-primary" id="v190ImpConfirm" disabled>Confirmer l'importation</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    document.getElementById('v190ImpClose').onclick = close;
    document.getElementById('v190ImpCancel').onclick = close;
    document.getElementById('v190DlTplBtn').onclick = downloadCsvTemplate;

    document.getElementById('v190CsvFile').onchange = function(ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function(e) {
        const res = parseCsvPreservingStrings(e.target.result);
        parsedRows = res.rows;
        const stEl = document.getElementById('v190ImpStatus');
        const pvEl = document.getElementById('v190ImpPreview');
        const okBtn = document.getElementById('v190ImpConfirm');

        if (res.errors.length && !parsedRows.length) {
          stEl.innerHTML = `<span style="color:#b91c1c;font-weight:700">⚠️ ${esc(res.errors.join(' | '))}</span>`;
          pvEl.style.display = 'none';
          okBtn.disabled = true;
          return;
        }
        stEl.innerHTML = `<span style="color:#15803d;font-weight:700">✅ ${parsedRows.length} ligne(s) valide(s) prête(s) à importer</span>` +
          (res.errors.length ? ` <span style="color:#b45309">(${res.errors.length} ligne(s) ignorée(s))</span>` : '');
        pvEl.style.display = 'block';
        pvEl.innerHTML = `<table class="dt" style="font-size:11.5px"><thead><tr><th>Matricule</th><th>Nom</th><th>Prénom</th><th>Poste</th><th>Site</th><th>Exp. Permis</th><th>Visite Méd.</th></tr></thead><tbody>` +
          parsedRows.slice(0, 30).map(r => `<tr><td><b>${esc(r.matricule || '(Auto)')}</b></td><td>${esc(r.nom)}</td><td>${esc(r.prenom)}</td><td>${esc(r.poste)}</td><td>${esc(r.site_actuel)}</td><td>${esc(r.date_exp_permis || '-')}</td><td>${esc(r.date_exp_visite_med || '-')}</td></tr>`).join('') +
          `</tbody></table>`;
        okBtn.disabled = parsedRows.length === 0;
      };
      reader.readAsText(file, 'UTF-8');
    };

    document.getElementById('v190ImpConfirm').onclick = async function() {
      if (!parsedRows.length) return;
      const btn = this;
      btn.disabled = true;
      try {
        const dupMode = document.getElementById('v190DupMode')?.value || 'UPDATE';
        const resp = await api('/api/rh/import-bulk', 'POST', { rows: parsedRows, duplicate_mode: dupMode });
        if (typeof toast === 'function') {
          toast(`✅ Import terminé : ${resp.inserted} ajouté(s), ${resp.updated} mis à jour, ${resp.skipped} ignoré(s)`);
        }
        close();
        if (typeof viewRH === 'function') await viewRH();
      } catch (err) {
        if (typeof toast === 'function') toast(err.message || 'Erreur lors de l\'importation', true);
        btn.disabled = false;
      }
    };
  }

  function exportPcpaieCsv(mois = '', categorie = '') {
    const qs = new URLSearchParams();
    if (mois) qs.set('mois', mois);
    if (categorie) qs.set('categorie', categorie);
    const url = '/api/rh/pcpaie/export' + (qs.toString() ? '?' + qs.toString() : '');
    window.open(url, '_blank');
  }

  function printAttestationTravail(empIdOrMat) {
    if (!empIdOrMat) return;
    printDoc('ATTESTATION_TRAVAIL', String(empIdOrMat));
  }

  function printPlanningReleves() {
    printDoc('ETAT_RELEVES_RH', 'ACTIFS');
  }

  // Inject RH Compliance Banner & Action Toolbar cleanly when RH or Paie views are active
  async function enhanceActiveRhView() {
    const main = document.getElementById('mainView');
    if (!main) return;
    const h1 = main.querySelector('h1');
    if (!h1) return;
    const titleTxt = h1.textContent || '';

    // 1. Personnel RH view enhancement
    if ((titleTxt.includes('Personnel RH') || titleTxt.includes('Effectif')) && !document.getElementById('v190RhComplianceBar')) {
      try {
        const emps = await api('/api/rh');
        if (!Array.isArray(emps)) return;
        let expiredCnt = 0, soonCnt = 0;
        emps.forEach(e => {
          [e.date_exp_permis, e.date_exp_visite_med, e.date_exp_habilit].forEach(dt => {
            const st = getDocComplianceStatus(dt, 30);
            if (st.status === 'EXPIRE') expiredCnt++;
            else if (st.status === 'BIENTOT_EXPIRE') soonCnt++;
          });
        });
        const craneAlerts = auditCraneRotations(emps);

        const bar = document.createElement('div');
        bar.id = 'v190RhComplianceBar';
        bar.style.cssText = 'margin-bottom:12px;padding:11px 14px;background:#ffffff;border:1px solid #cbd5e1;border-left:4px solid #1d4ed8;border-radius:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;font-size:12.5px';
        bar.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <b>🛡️ Suivi Conformité &amp; Relèves RH :</b>
            <span class="bdg ${expiredCnt > 0 ? 'bdg-err' : 'bdg-ok'}">Documents expirés : ${expiredCnt}</span>
            <span class="bdg ${soonCnt > 0 ? 'bdg-warn' : 'bdg-ok'}">Bientôt expirés (≤30j) : ${soonCnt}</span>
            <span class="bdg ${craneAlerts.length > 0 ? 'bdg-warn' : 'bdg-ok'}">Alertes Relèves Grutiers (4×12h) : ${craneAlerts.length}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="v190OpenImportBtn">📥 Import Excel / CSV</button>
            <button type="button" class="btn btn-gold btn-sm" id="v190PrintRelevesBtn">🖨️ Planning Relèves A4</button>
          </div>
        `;
        const hdr = main.querySelector('.view-header');
        if (hdr) hdr.insertAdjacentElement('afterend', bar);
        else main.prepend(bar);

        document.getElementById('v190OpenImportBtn').onclick = openBulkImportModal;
        document.getElementById('v190PrintRelevesBtn').onclick = printPlanningReleves;
      } catch (_) {}
    }

    // 2. Paie Mensuelle view enhancement (PCPAIE export button)
    if ((titleTxt.includes('Paie Mensuelle') || titleTxt.includes('PCPAIE')) && !document.getElementById('v190PcpaieBar')) {
      const hdrActions = main.querySelector('.view-header .actions') || main.querySelector('.view-header');
      if (hdrActions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'v190PcpaieBar';
        btn.className = 'btn btn-gold btn-sm';
        btn.textContent = '📤 Export CSV DLG PCPAIE (UTF-8)';
        btn.onclick = function() {
          const moisSel = document.getElementById('paieFMois')?.value || '';
          const catSel = document.getElementById('paieFCat')?.value || '';
          exportPcpaieCsv(moisSel, catSel);
        };
        hdrActions.appendChild(btn);
      }
    }
  }

  function initRhModule() {
    const main = document.getElementById('mainView');
    if (main && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        enhanceActiveRhView();
      });
      obs.observe(main, { childList: true });
    }
    enhanceActiveRhView();
  }

  // Expose cleanly under `window.ElHoudaRH` without clobbering existing global sidebar functions
  window.ElHoudaRH = {
    getDocComplianceStatus,
    auditCraneRotations,
    parseCsvPreservingStrings,
    downloadCsvTemplate,
    openBulkImportModal,
    exportPcpaieCsv,
    printAttestationTravail,
    printPlanningReleves
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRhModule);
  } else {
    initRhModule();
  }
})();


// === V193 BRIDGE: CHARGEMENT DIRECT DES AVANCES CAISSE DANS LA PAIE MENSUELLE (SANS DOUBLON) ===
(function() {
  function _injectLoadAvancesBtn() {
    const main = document.getElementById('mainView');
    if (!main) return;
    const h1 = main.querySelector('h1');
    if (!h1 || (!h1.textContent.includes('Paie Mensuelle') && !h1.textContent.includes('PCPAIE'))) return;
    const actions = main.querySelector('.view-header .actions') || main.querySelector('.view-header');
    if (!actions || document.getElementById('v193LoadAvPaieBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'v193LoadAvPaieBtn';
    btn.className = 'btn btn-primary btn-sm';
    btn.textContent = 'Charger Avances Caisse';
    btn.onclick = async function() {
      const moisVal = document.getElementById('ppMoisInp')?.value || '2026-11';
      try {
        const res = await api('/api/pointage-paie/charger-avances', 'POST', { mois: moisVal });
        if (typeof toast === 'function') {
          toast(`${res.updated} fiche(s) mises à jour avec les avances en cours (${res.mois})`);
        }
        if (typeof viewPaie === 'function') await viewPaie(moisVal);
      } catch (e) {
        if (typeof toast === 'function') toast(e.message || 'Erreur lors du chargement des avances', true);
      }
    };
    actions.prepend(btn);
  }

  const mv = document.getElementById('mainView');
  if (mv && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(_injectLoadAvancesBtn);
    obs.observe(mv, { childList: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _injectLoadAvancesBtn);
  } else {
    _injectLoadAvancesBtn();
  }
})();
