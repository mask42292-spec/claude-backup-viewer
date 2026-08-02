/* ============================================================
   ui.js — DOM rendering, search, modal, theme, virtual scroll
   ============================================================ */

const UI = (() => {
  // ── DOM refs ──────────────────────────────────────────
  const els = {};
  function cache() {
    els.sidebar         = document.getElementById('sidebar');
    els.sidebarToggle   = document.getElementById('sidebarToggle');
    els.searchInput     = document.getElementById('searchInput');
    els.themeToggle     = document.getElementById('themeToggle');
    els.convList        = document.getElementById('convList');
    els.convCount       = document.getElementById('convCount');
    els.uploadZone      = document.getElementById('uploadZone');
    els.dropZone        = document.getElementById('dropZone');
    els.fileInput       = document.getElementById('fileInput');
    els.emptySearch     = document.getElementById('emptySearch');
    els.welcomeView     = document.getElementById('welcomeView');
    els.chatPreview     = document.getElementById('chatPreview');
    els.chatMessages    = document.getElementById('chatMessages');
    els.modalOverlay    = document.getElementById('modalOverlay');
    els.modalTitle      = document.getElementById('modalTitle');
    els.modalInfo       = document.getElementById('modalInfo');
    els.modalBody       = document.getElementById('modalBody');
    els.modalClose      = document.getElementById('modalClose');
    els.toastContainer  = document.getElementById('toastContainer');
    els.welcomeUploadBtn= document.getElementById('welcomeUploadBtn');
    els.exportTxtBtn    = document.getElementById('exportTxtBtn');
    els.exportXlsxBtn   = document.getElementById('exportXlsxBtn');
    els.iconSun         = document.querySelector('.icon-sun');
    els.iconMoon        = document.querySelector('.icon-moon');
    els.hlLight         = document.getElementById('hl-light');
    els.hlDark          = document.getElementById('hl-dark');
    els.sidebarList     = document.getElementById('sidebarList');
  }

  // ── State ─────────────────────────────────────────────
  let allConversations = [];
  let activeUuid = null;
  let searchQuery = '';

  // ── Toast ─────────────────────────────────────────────
  function toast(message, duration = 2500) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    els.toastContainer.appendChild(el);

    setTimeout(() => {
      el.classList.add('toast-out');
      el.addEventListener('animationend', () => el.remove());
    }, duration);
  }

  // ── Theme ─────────────────────────────────────────────
  function initTheme() {
    const saved = localStorage.getItem('claude-viewer-theme');
    const isDark = saved === 'dark';
    applyTheme(isDark);
  }

  function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyTheme(!isDark);
  }

  function applyTheme(isDark) {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      els.iconSun.style.display = 'none';
      els.iconMoon.style.display = 'block';
      els.hlLight.disabled = true;
      els.hlDark.disabled = false;
    } else {
      document.documentElement.removeAttribute('data-theme');
      els.iconSun.style.display = 'block';
      els.iconMoon.style.display = 'none';
      els.hlLight.disabled = false;
      els.hlDark.disabled = true;
    }
    localStorage.setItem('claude-viewer-theme', isDark ? 'dark' : 'light');
  }

  // ── Sidebar toggle ────────────────────────────────────
  function toggleSidebar() {
    els.sidebar.classList.toggle('collapsed');
  }

  // ── Render conversation list ──────────────────────────
  function renderList(conversations) {
    allConversations = conversations || allConversations;
    els.convCount.textContent = allConversations.length;

    if (allConversations.length === 0) {
      els.convList.style.display = 'none';
      els.uploadZone.style.display = '';
      els.welcomeView.style.display = '';
      els.chatPreview.style.display = 'none';
      return;
    }

    els.uploadZone.style.display = 'none';
    els.convList.style.display = '';

    const filtered = searchQuery
      ? allConversations.filter(c =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.summary.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : allConversations;

    if (filtered.length === 0 && searchQuery) {
      els.convList.innerHTML = '';
      els.emptySearch.style.display = '';
    } else {
      els.emptySearch.style.display = 'none';
      els.convList.innerHTML = filtered.map(conv => renderConvItem(conv)).join('');
    }
  }

  function formatTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '刚刚';
    if (diffMins < 60) return `${diffMins} 分钟前`;
    if (diffHours < 24) return `${diffHours} 小时前`;
    if (diffDays === 1) return '昨天';
    if (diffDays < 7) return `${diffDays} 天前`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} 周前`;
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function formatFullDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  }

  function renderConvItem(conv) {
    const isActive = conv.uuid === activeUuid;
    const unreadClass = conv.unread ? 'unread' : '';
    const activeClass = isActive ? 'active' : '';
    const title = escapeHtml(conv.title || '未命名对话');
    const summary = escapeHtml(conv.summary || '');
    const time = formatTime(conv.createdAt);
    const fullTime = formatFullDate(conv.createdAt);

    return `
      <div class="conv-item ${unreadClass} ${activeClass}" data-uuid="${conv.uuid}">
        <div class="conv-item-header">
          <span class="unread-dot"></span>
          <span class="conv-title" title="${escapeHtml(conv.title || '')}">${title}</span>
        </div>
        <div class="conv-summary">${summary}</div>
        <div class="conv-time" title="${fullTime}">${time}</div>
      </div>`;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ── Select conversation (show preview) ────────────────
  function selectConversation(conv) {
    activeUuid = conv.uuid;

    // Mark as read
    if (conv.unread) {
      Store.markRead(conv.uuid).then(() => {
        conv.unread = false;
        renderList();
      });
    }

    // Show preview
    els.welcomeView.style.display = 'none';
    els.chatPreview.style.display = '';
    renderChat(conv.messages);

    // Highlight in sidebar
    renderList();
  }

  // ── Render chat messages ──────────────────────────────
  function renderChat(messages) {
    // Collapse consecutive identical messages
    const collapsed = [];
    for (let i = 0; i < messages.length; i++) {
      const prev = collapsed[collapsed.length - 1];
      if (prev && prev.sender === messages[i].sender && prev.text === messages[i].text) {
        prev._repeat = (prev._repeat || 1) + 1;
      } else {
        collapsed.push({ ...messages[i], _repeat: 0 });
      }
    }

    els.chatMessages.innerHTML = collapsed.map(msg => {
      const isUser = msg.sender === 'human';
      let text = formatMessageText(msg.text);

      if (msg._repeat > 0) {
        text += `<div class="msg-repeat-hint">（以上内容重复 ${msg._repeat} 次）</div>`;
      }

      if (isUser) {
        return `<div class="chat-message user"><div class="msg-bubble">${text}</div></div>`;
      }

      return `
        <div class="chat-message assistant">
          <div class="msg-header">
            <div class="msg-avatar">C</div>
            <span class="msg-sender">Claude</span>
          </div>
          <div class="msg-bubble">${text}</div>
        </div>`;
    }).join('');

    // Highlight code blocks
    els.chatMessages.querySelectorAll('pre code').forEach(block => {
      hljs.highlightElement(block);
    });
  }

  function formatMessageText(text) {
    if (!text) return '';

    // Escape HTML first
    let html = escapeHtml(text);

    // Code blocks: ```lang\n...\n```
    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre><code class="language-${lang || 'plaintext'}">${code.trim()}</code></pre>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Newlines to <br>
    html = html.replace(/\n/g, '<br>');

    return html;
  }

  // ── Modal ─────────────────────────────────────────────
  function openModal(conv) {
    els.modalTitle.textContent = conv.title;
    els.modalInfo.textContent = `${formatTime(conv.createdAt)} · ${conv.messageCount} 轮对话`;
    els.modalBody.innerHTML = '';

    conv.messages.forEach(msg => {
      const isUser = msg.sender === 'human';
      const text = formatMessageText(msg.text);
      const wrapper = document.createElement('div');
      wrapper.className = `chat-message ${isUser ? 'user' : 'assistant'}`;

      if (isUser) {
        wrapper.innerHTML = `<div class="msg-bubble">${text}</div>`;
      } else {
        wrapper.innerHTML = `
          <div class="msg-header">
            <div class="msg-avatar">C</div>
            <span class="msg-sender">Claude</span>
          </div>
          <div class="msg-bubble">${text}</div>`;
      }

      els.modalBody.appendChild(wrapper);
    });

    // Highlight code
    els.modalBody.querySelectorAll('pre code').forEach(block => {
      hljs.highlightElement(block);
    });

    els.modalOverlay.style.display = '';
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    els.modalOverlay.style.display = 'none';
    document.body.style.overflow = '';
  }

  // ── Show parsing state ────────────────────────────────
  function showParsing() {
    els.convList.innerHTML = `
      <div class="parsing-overlay">
        <div class="spinner"></div>
        <span>正在解析备份文件…</span>
      </div>`;
    els.convList.style.display = '';
    els.uploadZone.style.display = 'none';
  }

  // ── Data loaded callback ──────────────────────────────
  function onDataLoaded(conversations) {
    allConversations = conversations;
    renderList();
    toast(`已加载 ${conversations.length} 条对话`);
  }

  // ── Event bindings ────────────────────────────────────
  function bindEvents(handlers) {
    // Sidebar toggle
    els.sidebarToggle.addEventListener('click', toggleSidebar);

    // Theme toggle
    els.themeToggle.addEventListener('click', toggleTheme);

    // Search
    let searchTimer;
    els.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        searchQuery = els.searchInput.value.trim();
        renderList();
      }, 300);
    });

    // Upload: drag & drop
    els.dropZone.addEventListener('click', () => els.fileInput.click());
    els.welcomeUploadBtn.addEventListener('click', () => els.fileInput.click());

    els.dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.dropZone.classList.add('drag-over');
    });
    els.dropZone.addEventListener('dragleave', () => {
      els.dropZone.classList.remove('drag-over');
    });
    els.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && handlers.onFile) handlers.onFile(file);
    });

    els.fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file && handlers.onFile) handlers.onFile(file);
      e.target.value = '';
    });

    // Conv list clicks (delegation)
    els.sidebarList.addEventListener('click', (e) => {
      const item = e.target.closest('.conv-item');
      if (!item) return;
      const uuid = item.dataset.uuid;
      const conv = allConversations.find(c => c.uuid === uuid);
      if (conv) {
        if (handlers.onSelect) handlers.onSelect(conv);
        // Double click opens modal
        if (e.detail === 2 && handlers.onDoubleClick) {
          handlers.onDoubleClick(conv);
        }
      }
    });

    // Modal close
    els.modalClose.addEventListener('click', closeModal);
    els.modalOverlay.addEventListener('click', (e) => {
      if (e.target === els.modalOverlay) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.modalOverlay.style.display !== 'none') {
        closeModal();
      }
    });

    // Export
    els.exportTxtBtn.addEventListener('click', () => {
      if (handlers.onExportTxt) handlers.onExportTxt(allConversations);
    });
    els.exportXlsxBtn.addEventListener('click', () => {
      if (handlers.onExportXlsx) handlers.onExportXlsx(allConversations);
    });

    // Keyboard shortcut: Ctrl+K for search focus
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        els.searchInput.focus();
      }
    });
  }

  // ── Init ──────────────────────────────────────────────
  function init() {
    cache();
    initTheme();
  }

  return {
    init, bindEvents, renderList, selectConversation,
    openModal, closeModal, showParsing, onDataLoaded, toast,
    getConversations: () => allConversations
  };
})();
