// === SURVEILLANCE & DIAGNOSTIC LOCAL (FRANÇAIS EXCLUSIF) ===
(function() {
  const MAX_ERRORS = 50;
  const STORAGE_KEY = 'eht_diag_erreurs_v191';
  const QUOTA_LIMIT_BYTES = 5 * 1024 * 1024;

  function loadErrors() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveErrors(list) {
    try {
      const bounded = Array.isArray(list) ? list.slice(-MAX_ERRORS) : [];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
    } catch (_) {}
  }

  function recordError(source, message, detail = '') {
    try {
      const now = new Date();
      const ts = now.toLocaleString('fr-FR');
      const entry = {
        date_heure: ts,
        source: String(source || 'SYSTEME').slice(0, 80),
        message: String(message || 'Erreur inattendue').slice(0, 400),
        detail: String(detail || '').slice(0, 600)
      };
      const cur = loadErrors();
      cur.push(entry);
      saveErrors(cur);
    } catch (_) {}
  }

  function getStorageStats() {
    let totalBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const v = localStorage.getItem(k) || '';
        totalBytes += (k.length + v.length) * 2;
      }
    } catch (_) {}
    const pct = Math.min(100, Math.round((totalBytes / QUOTA_LIMIT_BYTES) * 1000) / 10);
    let niveau = 'NORMAL';
    if (pct >= 90) niveau = 'CRITIQUE';
    else if (pct >= 75) niveau = 'ATTENTION';
    return { octets: totalBytes, pourcentage: pct, niveau };
  }

  async function exportDiagnosticJson() {
    try {
      const stats = getStorageStats();
      const errs = loadErrors();
      let auditEntries = [];
      try {
        if (typeof api === 'function') {
          const r = await api('/api/diagnostics/report', 'GET');
          if (r && Array.isArray(r.audit_entries)) auditEntries = r.audit_entries;
        }
      } catch (_) {}

      const snapshot = {
        application: 'SARL EL HOUDA TRANS — ERP',
        version: 'v191',
        date_export: new Date().toLocaleString('fr-FR'),
        stockage_local: stats,
        journal_erreurs: errs,
        journal_audit: auditEntries
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'diagnostic_el_houda_erp.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (typeof toast === 'function') toast('Diagnostic JSON exporté');
    } catch (e) {
      recordError('EXPORT_DIAGNOSTIC', e && e.message ? e.message : 'Échec export diagnostic');
      if (typeof toast === 'function') toast('Impossible d\'exporter le diagnostic', true);
    }
  }

  function installGlobalHandlers() {
    window.addEventListener('error', function(ev) {
      const msg = ev && ev.message ? ev.message : 'Erreur d\'exécution';
      const src = ev && ev.filename ? `${ev.filename}:${ev.lineno || 0}` : 'FENETRE';
      recordError(src, msg, ev && ev.error && ev.error.stack ? ev.error.stack : '');
    });

    window.addEventListener('unhandledrejection', function(ev) {
      const reason = ev && ev.reason;
      const msg = reason && reason.message ? reason.message : String(reason || 'Promesse rejetée');
      const det = reason && reason.stack ? reason.stack : '';
      recordError('PROMESSE_ASYNC', msg, det);
    });
  }

  window.ElHoudaMonitoring = {
    recordError,
    getErrors: loadErrors,
    getStorageStats,
    exportDiagnosticJson
  };

  installGlobalHandlers();
})();
