/* ============================================================
   app.js — Application entry point
   Orchestrates Parser, Store, UI, Exporter
   ============================================================ */

const App = (() => {

  // ── Handle file upload ────────────────────────────────
  async function handleFile(file) {
    if (!file) return;

    UI.showParsing();

    try {
      const conversations = await Parser.parseZip(file);
      await Store.saveAll(conversations);
      UI.onDataLoaded(conversations);
    } catch (err) {
      UI.toast(err.message || '解析失败');
      // Restore UI state
      const existing = await Store.getAll();
      UI.renderList(existing);
      if (existing.length === 0) {
        document.getElementById('uploadZone').style.display = '';
        document.getElementById('welcomeView').style.display = '';
      }
    }
  }

  // ── Handle conversation selection ─────────────────────
  function handleSelect(conv) {
    UI.selectConversation(conv);
  }

  // ── Handle double click (open modal) ──────────────────
  function handleDoubleClick(conv) {
    UI.openModal(conv);
  }

  // ── Handle export ─────────────────────────────────────
  function handleExportTxt(conversations) {
    if (!conversations || conversations.length === 0) {
      UI.toast('没有可导出的对话');
      return;
    }
    try {
      Exporter.exportTxt(conversations);
      UI.toast('TXT 导出成功');
    } catch (err) {
      UI.toast('导出失败: ' + err.message);
    }
  }

  function handleExportXlsx(conversations) {
    if (!conversations || conversations.length === 0) {
      UI.toast('没有可导出的对话');
      return;
    }
    try {
      Exporter.exportXlsx(conversations);
      UI.toast('Excel 导出成功');
    } catch (err) {
      UI.toast('导出失败: ' + (err.message || '请检查 SheetJS 是否加载'));
    }
  }

  // ── Init ──────────────────────────────────────────────
  async function init() {
    UI.init();
    UI.bindEvents({
      onFile: handleFile,
      onSelect: handleSelect,
      onDoubleClick: handleDoubleClick,
      onExportTxt: handleExportTxt,
      onExportXlsx: handleExportXlsx
    });

    // Load existing data
    try {
      const existing = await Store.getAll();
      if (existing.length > 0) {
        UI.onDataLoaded(existing);
      }
    } catch (err) {
      console.warn('IndexedDB load failed:', err);
    }
  }

  return { init };
})();

// ── Bootstrap ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
