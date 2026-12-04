// === MESSAGERIE INTERNE LOCALE (WINDOWS 11 UI — FRANÇAIS EXCLUSIF) ===
(function() {
  const state = {
    open: false,
    peer: 'TOUS',
    users: [],
    messages: [],
    unreadCount: 0,
    pollTimer: null,
    loading: false
  };

  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isAuthenticated() {
    return typeof SESSION !== 'undefined' && SESSION && Boolean(SESSION.user);
  }

  function ensureStyles() {
    if (document.getElementById('ehtChatStyles')) return;
    const st = document.createElement('style');
    st.id = 'ehtChatStyles';
    st.textContent = `
      .tb-chat {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #1e293b;
        color: #f8fafc;
        border: 1px solid #334155;
        border-radius: 6px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .tb-chat:hover {
        background: #334155;
        border-color: #60a5fa;
      }
      .tb-chat-badge {
        display: none;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #dc2626;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
      }
      .eht-chat-drawer {
        position: fixed;
        top: 52px;
        right: 14px;
        width: 410px;
        max-width: calc(100vw - 24px);
        height: 560px;
        max-height: calc(100vh - 70px);
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.22);
        display: none;
        flex-direction: column;
        z-index: 9950;
        overflow: hidden;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      }
      .eht-chat-drawer.open {
        display: flex;
      }
      .eht-chat-header {
        background: #0f172a;
        color: #f8fafc;
        padding: 11px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid #1e293b;
      }
      .eht-chat-title {
        font-size: 13.5px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .eht-chat-sub {
        font-size: 11px;
        color: #94a3b8;
        margin-top: 1px;
      }
      .eht-chat-close {
        background: transparent;
        border: 0;
        color: #cbd5e1;
        font-size: 16px;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 5px;
      }
      .eht-chat-close:hover {
        background: #1e293b;
        color: #ffffff;
      }
      .eht-chat-toolbar {
        padding: 8px 12px;
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .eht-chat-toolbar label {
        font-size: 11.5px;
        font-weight: 700;
        color: #334155;
        white-space: nowrap;
        margin: 0;
      }
      .eht-chat-toolbar select {
        flex: 1;
        padding: 5px 8px;
        font-size: 12px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        background: #f8fafc;
        color: #0f172a;
      }
      .eht-chat-feed {
        flex: 1;
        overflow-y: auto;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: #f1f5f9;
      }
      .eht-chat-empty {
        margin: auto;
        text-align: center;
        color: #64748b;
        font-size: 12.5px;
        padding: 18px;
      }
      .eht-chat-msg {
        max-width: 84%;
        padding: 8px 11px;
        border-radius: 8px;
        font-size: 12.5px;
        line-height: 1.4;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        color: #0f172a;
        align-self: flex-start;
        word-break: break-word;
      }
      .eht-chat-msg.mine {
        align-self: flex-end;
        background: #eff6ff;
        border-color: #93c5fd;
      }
      .eht-chat-meta {
        font-size: 10.5px;
        color: #475569;
        margin-bottom: 3px;
        display: flex;
        justify-content: space-between;
        gap: 8px;
      }
      .eht-chat-ref {
        display: inline-block;
        margin-top: 5px;
        padding: 2px 7px;
        border-radius: 5px;
        background: #fef3c7;
        border: 1px solid #fcd34d;
        color: #92400e;
        font-size: 11px;
        font-weight: 700;
      }
      .eht-chat-composer {
        padding: 10px 12px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .eht-chat-ref-row {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .eht-chat-ref-row select {
        width: 125px;
        padding: 4px 6px;
        font-size: 11.5px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        background: #f8fafc;
      }
      .eht-chat-ref-row input {
        flex: 1;
        padding: 4px 8px;
        font-size: 11.5px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
      }
      .eht-chat-input-row {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .eht-chat-input-row input {
        flex: 1;
        padding: 7px 10px;
        font-size: 12.5px;
        border: 1px solid #94a3b8;
        border-radius: 6px;
      }
      .eht-chat-input-row button {
        padding: 7px 13px;
        font-size: 12px;
        font-weight: 600;
        border-radius: 6px;
        border: 0;
        background: #1d4ed8;
        color: #ffffff;
        cursor: pointer;
      }
      .eht-chat-input-row button:hover {
        background: #1e40af;
      }
    `;
    document.head.appendChild(st);
  }

  function ensureUI() {
    ensureStyles();

    const topUserPill = document.getElementById('tbUserPill');
    if (topUserPill && !document.getElementById('btnMessagerieTop')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btnMessagerieTop';
      btn.className = 'tb-chat';
      btn.title = 'Ouvrir la messagerie interne';
      btn.innerHTML = `<span>💬 Messagerie</span><span class="tb-chat-badge" id="ehtChatBadge">0</span>`;
      btn.onclick = function() { toggleChatDrawer(); };
      topUserPill.insertAdjacentElement('beforebegin', btn);
    }

    if (!document.getElementById('ehtChatDrawer')) {
      const drawer = document.createElement('div');
      drawer.id = 'ehtChatDrawer';
      drawer.className = 'eht-chat-drawer';
      drawer.innerHTML = `
        <div class="eht-chat-header">
          <div>
            <div class="eht-chat-title">💬 Messagerie Interne</div>
            <div class="eht-chat-sub">Communication locale entre gestionnaires et utilisateurs</div>
          </div>
          <button type="button" class="eht-chat-close" id="ehtChatCloseBtn" title="Fermer">✕</button>
        </div>
        <div class="eht-chat-toolbar">
          <label for="ehtChatPeerSel">Canal :</label>
          <select id="ehtChatPeerSel">
            <option value="TOUS">Canal Général (Direction &amp; Équipe)</option>
          </select>
        </div>
        <div class="eht-chat-feed" id="ehtChatFeed">
          <div class="eht-chat-empty">Aucun message dans cette conversation.</div>
        </div>
        <div class="eht-chat-composer">
          <div class="eht-chat-ref-row">
            <select id="ehtChatRefType" title="Type de référence">
              <option value="">Sans référence</option>
              <option value="BC">Bon de Commande (BC)</option>
              <option value="BR">Bon de Réception (BR)</option>
              <option value="BS">Bon de Sortie (BS)</option>
              <option value="OM">Ordre de Mission (OM)</option>
              <option value="CONTRAT">Contrat Client</option>
              <option value="ENGIN">Engin / Matériel</option>
            </select>
            <input type="text" id="ehtChatRefCode" placeholder="Réf. optionnelle (ex. CTR-001, BS-120)...">
          </div>
          <div class="eht-chat-input-row">
            <input type="text" id="ehtChatInput" placeholder="Écrire un message en français..." maxlength="1500">
            <button type="button" id="ehtChatSendBtn">Envoyer</button>
          </div>
        </div>
      `;
      document.body.appendChild(drawer);

      document.getElementById('ehtChatCloseBtn').onclick = function() {
        setChatOpen(false);
      };
      document.getElementById('ehtChatPeerSel').onchange = function(e) {
        state.peer = e.target.value || 'TOUS';
        refreshMessages(true);
      };
      document.getElementById('ehtChatSendBtn').onclick = function() {
        sendMessage();
      };
      document.getElementById('ehtChatInput').addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      });
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && state.open) {
          setChatOpen(false);
        }
      });
    }
  }

  function updateBadge(count) {
    state.unreadCount = Math.max(0, Number(count || 0));
    const badge = document.getElementById('ehtChatBadge');
    if (!badge) return;
    if (state.unreadCount > 0) {
      badge.style.display = 'inline-flex';
      badge.textContent = state.unreadCount > 99 ? '99+' : String(state.unreadCount);
    } else {
      badge.style.display = 'none';
      badge.textContent = '0';
    }
  }

  function renderUsersSelect() {
    const sel = document.getElementById('ehtChatPeerSel');
    if (!sel) return;
    const curUser = isAuthenticated() ? String(SESSION.user || '').toUpperCase() : '';
    const opts = [`<option value="TOUS" ${state.peer === 'TOUS' ? 'selected' : ''}>Canal Général (Direction &amp; Équipe)</option>`];
    state.users.forEach(u => {
      const uname = String(u.utilisateur || '').trim();
      if (!uname || uname.toUpperCase() === curUser) return;
      const roleTxt = u.role ? ` (${u.role})` : '';
      const selected = state.peer.toUpperCase() === uname.toUpperCase() ? 'selected' : '';
      opts.push(`<option value="${esc(uname.toUpperCase())}" ${selected}>Message direct : ${esc(uname)}${esc(roleTxt)}</option>`);
    });
    sel.innerHTML = opts.join('');
  }

  function renderMessages() {
    const feed = document.getElementById('ehtChatFeed');
    if (!feed) return;
    if (!state.messages.length) {
      feed.innerHTML = `<div class="eht-chat-empty">Aucun message pour le moment.<br>Saisissez un message ci-dessous pour démarrer l'échange.</div>`;
      return;
    }
    const curUser = isAuthenticated() ? String(SESSION.user || '').toUpperCase() : '';
    const wasAtBottom = (feed.scrollHeight - feed.scrollTop - feed.clientHeight) < 48;

    feed.innerHTML = state.messages.map(m => {
      const mine = String(m.sender || '').toUpperCase() === curUser;
      const refBadge = (m.ref_type || m.ref_code)
        ? `<div><span class="eht-chat-ref">📎 Réf. ${esc(m.ref_type || 'DOC')}${m.ref_code ? ' : ' + esc(m.ref_code) : ''}</span></div>`
        : '';
      return `
        <div class="eht-chat-msg ${mine ? 'mine' : ''}">
          <div class="eht-chat-meta">
            <b>${esc(m.sender)}${m.sender_role ? ' • ' + esc(m.sender_role) : ''}</b>
            <span>${esc(m.created_at)}</span>
          </div>
          <div>${esc(m.message)}</div>
          ${refBadge}
        </div>
      `;
    }).join('');

    if (wasAtBottom) {
      feed.scrollTop = feed.scrollHeight;
    }
  }

  async function markCurrentAsRead() {
    if (!isAuthenticated()) return;
    try {
      await api('/api/chat/read', 'POST', { peer: state.peer });
    } catch (_) {}
  }

  async function refreshMessages(markReadIfOpen = false) {
    if (!isAuthenticated() || state.loading) return;
    state.loading = true;
    try {
      const res = await api(`/api/chat/messages?peer=${encodeURIComponent(state.peer)}`, 'GET');
      if (res && res.ok) {
        state.users = Array.isArray(res.users) ? res.users : [];
        state.messages = Array.isArray(res.messages) ? res.messages : [];
        renderUsersSelect();
        if (state.open) {
          renderMessages();
          if (markReadIfOpen) {
            await markCurrentAsRead();
            updateBadge(0);
          } else {
            updateBadge(res.unread_count || 0);
          }
        } else {
          updateBadge(res.unread_count || 0);
        }
      }
    } catch (_) {
      // Silencieux en arrière-plan pour éviter toute gêne visuelle lors du polling
    } finally {
      state.loading = false;
    }
  }

  async function sendMessage() {
    if (!isAuthenticated()) {
      if (typeof toast === 'function') toast('Veuillez vous connecter pour envoyer un message', true);
      return;
    }
    const inp = document.getElementById('ehtChatInput');
    const refTypeEl = document.getElementById('ehtChatRefType');
    const refCodeEl = document.getElementById('ehtChatRefCode');
    const txt = (inp?.value || '').trim();
    if (!txt) return;

    const btn = document.getElementById('ehtChatSendBtn');
    if (btn) btn.disabled = true;
    try {
      await api('/api/chat/send', 'POST', {
        recipient: state.peer,
        message: txt,
        ref_type: refTypeEl ? refTypeEl.value : '',
        ref_code: refCodeEl ? refCodeEl.value.trim() : ''
      });
      if (inp) inp.value = '';
      if (refCodeEl) refCodeEl.value = '';
      if (refTypeEl) refTypeEl.value = '';
      await refreshMessages(true);
      const feed = document.getElementById('ehtChatFeed');
      if (feed) feed.scrollTop = feed.scrollHeight;
    } catch (e) {
      if (typeof toast === 'function') toast(e.message || 'Erreur lors de l\'envoi du message', true);
    } finally {
      if (btn) btn.disabled = false;
      if (inp) inp.focus();
    }
  }

  function setChatOpen(open) {
    ensureUI();
    state.open = Boolean(open);
    const drawer = document.getElementById('ehtChatDrawer');
    if (!drawer) return;
    if (state.open) {
      drawer.classList.add('open');
      refreshMessages(true);
      const inp = document.getElementById('ehtChatInput');
      if (inp) setTimeout(() => inp.focus(), 40);
    } else {
      drawer.classList.remove('open');
    }
  }

  function toggleChatDrawer() {
    setChatOpen(!state.open);
  }

  function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && isAuthenticated()) {
        refreshMessages(state.open);
      }
    }, 6000);
  }

  function initChat() {
    ensureUI();
    startPolling();
    if (isAuthenticated()) {
      refreshMessages(false);
    }
  }

  window.ElHoudaChat = {
    open: () => setChatOpen(true),
    close: () => setChatOpen(false),
    toggle: toggleChatDrawer,
    refresh: () => refreshMessages(state.open)
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChat);
  } else {
    initChat();
  }
})();
