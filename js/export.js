/* ============================================================
   export.js — Export summaries as TXT or Excel (xlsx)
   ============================================================ */

const Exporter = (() => {

  // ── Format date ───────────────────────────────────────
  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const Y = d.getFullYear();
    const M = String(d.getMonth() + 1).padStart(2, '0');
    const D = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${Y}-${M}-${D} ${h}:${m}`;
  }

  // ── Export as TXT ─────────────────────────────────────
  function exportTxt(conversations) {
    const lines = [];

    lines.push('='.repeat(60));
    lines.push('  Claude 对话备份摘要');
    lines.push(`  导出时间: ${formatDate(new Date().toISOString())}`);
    lines.push(`  对话总数: ${conversations.length}`);
    lines.push('='.repeat(60));
    lines.push('');

    conversations.forEach((conv, i) => {
      lines.push(`【${i + 1}】${conv.title}`);
      lines.push(`  时间: ${formatDate(conv.createdAt)}`);
      lines.push(`  轮数: ${conv.messageCount} 轮`);
      lines.push(`  概要: ${conv.summary}`);
      lines.push('');
    });

    const content = lines.join('\n');
    downloadFile(content, 'claude-summaries.txt', 'text/plain;charset=utf-8');
    return true;
  }

  // ── Export as Excel ───────────────────────────────────
  function exportXlsx(conversations) {
    if (typeof XLSX === 'undefined') {
      throw new Error('SheetJS 未加载，请刷新页面后重试');
    }

    const data = [
      ['序号', '对话标题', '概要', '消息轮数', '创建时间', '更新时间']
    ];

    conversations.forEach((conv, i) => {
      data.push([
        i + 1,
        conv.title,
        conv.summary,
        conv.messageCount,
        formatDate(conv.createdAt),
        formatDate(conv.updatedAt)
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(data);

    // Column widths
    ws['!cols'] = [
      { wch: 6 },
      { wch: 40 },
      { wch: 60 },
      { wch: 10 },
      { wch: 18 },
      { wch: 18 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '对话摘要');

    XLSX.writeFile(wb, 'claude-summaries.xlsx');
    return true;
  }

  // ── Trigger file download ─────────────────────────────
  function downloadFile(content, filename, mimeType) {
    const blob = new Blob(['\uFEFF' + content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return { exportTxt, exportXlsx };
})();
