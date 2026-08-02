/* ============================================================
   parser.js v2 — Fast ZIP extraction + lazy summary
   Optimizations:
   - Lazy summary: title only at parse time, summary deferred
   - Fast parseDate with char check (no regex)
   - Reduced object allocations in normalizeMessage
   - Batch processing for large datasets
   ============================================================ */

const Parser = (() => {

  // ── Parse uploaded ZIP file ───────────────────────────
  async function parseZip(file, onProgress) {
    if (!file || !file.name.toLowerCase().endsWith('.zip')) {
      throw new Error('请上传 .zip 格式的备份文件');
    }

    let zip;
    try {
      zip = await JSZip.loadAsync(file);
    } catch (e) {
      throw new Error('ZIP 文件解析失败，文件可能已损坏');
    }

    // Find conversations.json
    const jsonFile = findConversationsFile(zip);
    if (!jsonFile) {
      throw new Error('未找到 conversations.json，请确认这是 Claude 官方导出的备份文件');
    }

    let rawData;
    try {
      const text = await jsonFile.async('string');
      rawData = JSON.parse(text);
    } catch (e) {
      throw new Error('conversations.json 解析失败，JSON 格式异常');
    }

    if (!Array.isArray(rawData)) {
      throw new Error('conversations.json 格式不符预期（应为数组）');
    }

    const total = rawData.length;
    const conversations = [];

    // Batch process in chunks to avoid blocking the main thread
    const CHUNK_SIZE = 200;
    for (let i = 0; i < total; i += CHUNK_SIZE) {
      const chunk = rawData.slice(i, i + CHUNK_SIZE);

      // Process chunk synchronously but yield after each chunk
      for (let j = 0; j < chunk.length; j++) {
        const conv = normalizeConversation(chunk[j]);
        if (conv) conversations.push(conv);
      }

      // Report progress
      if (onProgress) {
        onProgress(Math.min(i + CHUNK_SIZE, total), total);
      }

      // Yield to event loop to keep UI responsive
      if (i + CHUNK_SIZE < total) {
        await new Promise(r => setTimeout(r, 0));
      }
    }

    if (conversations.length === 0) {
      throw new Error('备份文件中没有找到有效对话记录');
    }

    return conversations;
  }

  // ── Find conversations.json in zip ────────────────────
  function findConversationsFile(zip) {
    let f = zip.file('conversations.json');
    if (f) return f;
    f = zip.file('/conversations.json');
    if (f) return f;
    const files = zip.file(/conversations\.json$/i);
    return files.length > 0 ? files[0] : null;
  }

  // ── Normalize a single conversation (title only, no summary) ──
  function normalizeConversation(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const uuid = raw.uuid || raw.id || raw.conversation_id || crypto.randomUUID();
    const messagesRaw = raw.chat_messages || raw.messages || raw.conversation || [];

    if (!Array.isArray(messagesRaw) || messagesRaw.length === 0) return null;

    const messages = [];
    for (let i = 0; i < messagesRaw.length; i++) {
      const m = normalizeMessage(messagesRaw[i]);
      if (m) messages.push(m);
    }

    if (messages.length === 0) return null;

    // Title only at parse time — summary generated lazily on UI render
    const title = SummaryEngine.extractTitle(messages);

    const createdAt = parseDate(raw.created_at || raw.create_time || raw.timestamp);
    const updatedAt = parseDate(raw.updated_at || raw.update_time || createdAt);

    return {
      uuid,
      name: raw.name || title,
      title,
      summary: '',           // lazy: generated on first access
      messages,
      messageCount: messages.length,
      createdAt: createdAt || new Date().toISOString(),
      updatedAt: updatedAt || new Date().toISOString(),
      unread: true
    };
  }

  // ── Lazy summary getter (call once when needed) ──────
  function ensureSummary(conv) {
    if (conv.summary) return conv.summary;
    conv.summary = SummaryEngine.generateSummary(conv.messages);
    return conv.summary;
  }

  // ── Lazy batch: generate summaries for visible conversations ──
  function batchEnsureSummaries(conversations, startIdx, count) {
    const end = Math.min(startIdx + count, conversations.length);
    for (let i = startIdx; i < end; i++) {
      ensureSummary(conversations[i]);
    }
  }

  // ── Normalize a single message (minimal allocations) ──
  function normalizeMessage(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const role = raw.sender || raw.role || '';
    let sender = 'unknown';
    if (role === 'human' || role === 'user') sender = 'human';
    else if (role === 'assistant' || role === 'claude' || role === 'ai' || role === 'model') sender = 'assistant';

    const rawText = raw.text || raw.content || raw.message || '';

    let finalText;
    if (Array.isArray(rawText)) {
      const parts = [];
      for (let i = 0; i < rawText.length; i++) {
        const block = rawText[i];
        if (typeof block === 'string') { parts.push(block); continue; }
        if (!block || typeof block !== 'object') continue;
        if (block.type === 'text' || block.text) { parts.push(block.text || ''); continue; }
        if (block.type === 'tool_use') { parts.push('[工具调用: ' + (block.name || '') + ']'); continue; }
        if (block.type === 'tool_result') { parts.push('[工具结果]'); continue; }
        if (block.type === 'image' || block.type === 'image_url') { parts.push('[图片]'); continue; }
        if (block.type === 'file') { parts.push('[文件: ' + (block.name || block.file_name || '') + ']'); continue; }
        if (block.type === 'thinking' || block.type === 'redacted_thinking') { parts.push('[思考过程]'); continue; }
        if (block.type === 'server_tool_use') { parts.push('[服务调用: ' + (block.name || '') + ']'); continue; }
        if (block.type === 'mcp_tool_use') { parts.push('[MCP工具: ' + (block.name || '') + ']'); continue; }
        // fallback
        try { parts.push(String(block)); } catch (e) { /* skip */ }
      }
      finalText = parts.join('\n');
    } else {
      finalText = String(rawText);
    }

    return {
      uuid: raw.uuid || crypto.randomUUID(),
      sender,
      text: finalText,
      createdAt: parseDate(raw.created_at || raw.timestamp) || null
    };
  }

  // ── Fast parse date (char-by-char, no regex) ──────────
  function parseDate(val) {
    if (!val) return null;
    if (val instanceof Date && !isNaN(val.getTime())) return val.toISOString();

    const str = String(val).trim();
    if (str.length === 0) return null;

    // Fast unix timestamp check (all digits, no regex)
    let allDigits = true;
    for (let i = 0; i < str.length; i++) {
      if (str.charCodeAt(i) < 48 || str.charCodeAt(i) > 57) { allDigits = false; break; }
    }
    if (allDigits) {
      const num = parseInt(str, 10);
      if (num > 1e6 && num < 1e14) {
        return new Date(num > 1e12 ? num : num * 1000).toISOString();
      }
    }

    const d = new Date(str);
    if (!isNaN(d.getTime())) return d.toISOString();

    return null;
  }

  return { parseZip, ensureSummary, batchEnsureSummaries };
})();
