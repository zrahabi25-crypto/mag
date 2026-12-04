/* ============================================================================
   SARL EL HOUDA TRANS — ERP : finance_ext.js  (v192 → v197)
   Extension finance : rapports périodiques Du…Au, caisses, avances, relevés.
   À charger APRÈS le script principal d'index.html (aucune déclaration globale).
   ============================================================================ */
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

        <div class="card" style="border-top:3px solid #b45309">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <h3 style="margin:0">Contrôle Paie ↔ Avances</h3>
            <button type="button" class="btn btn-gold btn-sm" onclick="v198LoadReconcile()">Vérifier la concordance</button>
          </div>
          <div style="margin:6px 0;font-size:12px;color:#64748b">Compare l'avance saisie dans chaque paie (PCPAIE et paie classique) aux avances réellement déduites. Aucune donnée n'est modifiée sans votre confirmation.</div>
          <div id="v198Reco"></div>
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
    if (_prType === 'ENGIN_CONSO' || _prType === 'ENGIN_ACTIVITE') return _prOptionsCache.engins;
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
              <option value="ENGIN_ACTIVITE" ${_prType==='ENGIN_ACTIVITE'?'selected':''}>Activité par Engin (jours &amp; CA)</option>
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

      if (_prType === 'ENGIN_ACTIVITE') {
        out.innerHTML = window.v198RenderActivite(res, du, au);
        return;
      }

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
        if (!cnom) cnom = ((tr.children[1]?.textContent || '').split('\n')[0] || '').trim();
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
        const fnom = ((tr.children[1]?.textContent || '').split('\n')[0] || '').trim();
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


// === V198 : DÉDUCTION DES AVANCES SUR PAIE — contrôle de concordance & alerte d'échec ===
(function() {
  const _e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const _f = n => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const _jq = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  // Alerte visible si la déduction d'avance échoue à l'enregistrement d'une paie (au lieu d'un échec silencieux)
  if (!window.__v198ApiWrapped && typeof window.api === 'function') {
    const _orig = window.api;
    window.api = async function() {
      const r = await _orig.apply(this, arguments);
      try { if (r && r.avance_warning && typeof toast === 'function') toast(r.avance_warning, true); } catch (_) {}
      return r;
    };
    window.__v198ApiWrapped = true;
  }

  window.v198LoadReconcile = async function() {
    const box = document.getElementById('v198Reco');
    if (!box) return;
    box.innerHTML = '<div style="font-size:12px">Analyse en cours…</div>';
    try {
      const r = await api('/api/avances_employes/reconcile');
      const items = r.items || [];
      if (!items.length) {
        box.innerHTML = '<div style="font-size:12px;color:#15803d"><b>Aucun écart</b> : toutes les avances saisies en paie sont déduites.</div>';
        return;
      }
      const canApply = typeof SESSION !== 'undefined' && ['DIRECTEUR', 'DIRECTION_GENERALE'].includes(SESSION.role);
      const lbl = { A_REGULARISER: 'À régulariser', SANS_AVANCE: 'Aucune avance enregistrée' };
      box.innerHTML = `
        <div style="margin-bottom:6px;font-size:12px"><b>${r.a_regulariser || 0}</b> à régulariser • <b>${r.sans_avance || 0}</b> montant(s) saisi(s) en paie sans avance enregistrée (à vérifier, non modifiés).</div>
        <div class="tbl-wrap" style="max-height:320px"><table class="dt">
          <thead><tr><th>Mois</th><th>Employé</th><th>Source paie</th><th class="num">Saisi en paie (DA)</th><th class="num">Déjà déduit (DA)</th><th class="num">À déduire (DA)</th><th>Statut</th><th>Action</th></tr></thead>
          <tbody>${items.map(x => `<tr>
            <td>${_e(x.mois)}</td>
            <td><b>${_e(x.nom)} ${_e(x.prenom)}</b></td>
            <td>${_e((x.sources || []).join(' + '))}</td>
            <td class="num">${_f(x.avance_saisie)}</td>
            <td class="num">${_f(x.deja_applique)}</td>
            <td class="num"><b>${x.statut === 'A_REGULARISER' ? _f(x.a_deduire) : '-'}</b></td>
            <td><span class="bdg ${x.statut === 'A_REGULARISER' ? 'bdg-warn' : ''}">${_e(lbl[x.statut] || x.statut)}</span></td>
            <td>${x.statut === 'A_REGULARISER' && canApply ? `<button type="button" class="btn btn-primary btn-sm" onclick="v198ApplyReconcile('${_jq(x.mois)}','${_jq(x.nom)}','${_jq(x.prenom)}')">Régulariser</button>` : ''}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;
    } catch (e) {
      box.innerHTML = '<div style="font-size:12px;color:#b91c1c">Contrôle impossible : ' + _e(e && e.message ? e.message : e) + '</div>';
    }
  };

  window.v198ApplyReconcile = async function(mois, nom, prenom) {
    if (!confirm('Déduire de l\'avance le montant saisi en paie pour ' + nom + ' ' + prenom + ' (' + mois + ') ?\nL\'opération peut être annulée avec le bouton Annuler.')) return;
    try {
      const r = await api('/api/avances_employes/reconcile/apply', 'POST', { mois: mois, nom: nom, prenom: prenom });
      if (typeof toast === 'function') toast('Avance régularisée (' + ((r.regularises || []).length) + ')');
      if (typeof window.v193SwitchCaisseTab === 'function') await window.v193SwitchCaisseTab('avances');
      await window.v198LoadReconcile();
    } catch (e) {
      if (typeof toast === 'function') toast(e && e.message ? e.message : 'Régularisation impossible', true);
    }
  };
})();


// === V198 : ACTIVITÉ PAR ENGIN (jours facturés, stand-by, pénalités, gasoil, CA net HT) ===
(function() {
  const _e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const _f = n => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const _j = n => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  window.v198RenderActivite = function(res, du, au) {
    const sum = res.summary || [];
    const det = res.lignes || [];
    const notes = [];
    if (res.note) notes.push(_e(res.note));
    if (res.lignes_sans_mois_ignorees) notes.push(res.lignes_sans_mois_ignorees + ' pointage(s) sans mois lisible exclu(s) de la période.');
    return `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-lbl">Engins Actifs</div><div class="k-val">${sum.length}</div><div class="k-sub">${_e(du || 'Début')} → ${_e(au || 'Fin')}</div></div>
        <div class="kpi gold"><div class="k-lbl">Jours Facturés</div><div class="k-val">${_j(res.total_jours)}</div><div class="k-sub">Stand-by : ${_j(res.total_standby_jours)} j</div></div>
        <div class="kpi red"><div class="k-lbl">Pénalités</div><div class="k-val">${_f(res.total_penalite)} DA</div><div class="k-sub">Gasoil : ${_f(res.total_gasoil)} DA</div></div>
        <div class="kpi green"><div class="k-lbl">CA Net HT</div><div class="k-val">${_f(res.total_ca_ht)} DA</div><div class="k-sub">Pointages clients</div></div>
      </div>
      ${notes.length ? `<div style="margin:6px 2px;font-size:12px;color:#64748b">${notes.join(' • ')}</div>` : ''}
      <div class="card">
        <h3>Synthèse par Engin (${sum.length})</h3>
        <div class="tbl-wrap" style="max-height:340px"><table class="dt">
          <thead><tr><th>Engin / Immatriculation</th><th>Propriétaire</th><th class="ctr">Mois</th><th class="num">Jours facturés</th><th class="num">Stand-by (j)</th><th class="num">Pénalités (DA)</th><th class="num">Gasoil (DA)</th><th class="num">CA net HT (DA)</th></tr></thead>
          <tbody>${sum.length ? sum.map(r => `<tr>
            <td><b>${_e(r.engin)}</b></td><td>${_e(r.proprietaire)}</td><td class="ctr">${r.nb_mois}</td>
            <td class="num">${_j(r.jours)}</td><td class="num">${_j(r.standby_jours)}</td>
            <td class="num">${_f(r.penalite)}</td><td class="num">${_f(r.gasoil)}</td><td class="num"><b>${_f(r.ca_ht)}</b></td>
          </tr>`).join('') : '<tr><td colspan="8" class="ctr" style="color:#64748b">Aucune activité trouvée sur cette période.</td></tr>'}</tbody>
        </table></div>
      </div>
      <div class="card">
        <h3>Détail par Mois (${det.length})</h3>
        <div class="tbl-wrap" style="max-height:340px"><table class="dt">
          <thead><tr><th>Mois</th><th>Engin</th><th>Client</th><th>Site</th><th>N° Facture</th><th class="num">Jours</th><th class="num">Tarif/jour (DA)</th><th class="num">Stand-by (j)</th><th class="num">CA net HT (DA)</th></tr></thead>
          <tbody>${det.length ? det.map(l => `<tr>
            <td>${_e(l.mois)}</td><td>${_e(l.engin)}</td><td>${_e(l.client)}</td><td>${_e(l.site)}</td><td>${_e(l.num_facture)}</td>
            <td class="num">${_j(l.jours)}</td><td class="num">${_f(l.tarif_jour)}</td><td class="num">${_j(l.standby_jours)}</td><td class="num"><b>${_f(l.ca_ht)}</b></td>
          </tr>`).join('') : '<tr><td colspan="9" class="ctr" style="color:#64748b">Aucune ligne sur cette période.</td></tr>'}</tbody>
        </table></div>
      </div>`;
  };
})();
