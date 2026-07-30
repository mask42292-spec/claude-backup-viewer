/* ============================================================
   parser.js — ZIP extraction + conversations.json parsing
   ============================================================ */

const Parser = (() => {

  // ── Parse uploaded ZIP file ───────────────────────────
  async function parseZip(file) {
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

    // Normalize each conversation
    const conversations = rawData.map(normalizeConversation).filter(Boolean);

    if (conversations.length === 0) {
      throw new Error('备份文件中没有找到有效对话记录');
    }

    return conversations;
  }

  // ── Find conversations.json in zip ────────────────────
  function findConversationsFile(zip) {
    const candidates = [
      'conversations.json',
      '/conversations.json'
    ];

    for (const path of candidates) {
      const f = zip.file(path);
      if (f) return f;
    }

    // Fallback: search all files
    const files = zip.file(/conversations\.json$/i);
    return files.length > 0 ? files[0] : null;
  }

  // ── Normalize a single conversation ──────────────────
  function normalizeConversation(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const uuid = raw.uuid || raw.id || raw.conversation_id || crypto.randomUUID();

    // Try multiple field names for messages
    const messagesRaw = raw.chat_messages || raw.messages || raw.conversation || [];

    // Normalize messages
    const messages = (Array.isArray(messagesRaw) ? messagesRaw : [])
      .map(normalizeMessage)
      .filter(Boolean);

    if (messages.length === 0) return null;

    // Generate title and summary using the engine
    const title = SummaryEngine.extractTitle(messages);
    const summary = SummaryEngine.generateSummary(messages);

    // Parse dates
    const createdAt = parseDate(raw.created_at || raw.create_time || raw.timestamp);
    const updatedAt = parseDate(raw.updated_at || raw.update_time || createdAt);

    return {
      uuid,
      name: raw.name || title,
      title,
      summary,
      messages,
      messageCount: messages.length,
      createdAt: createdAt || new Date().toISOString(),
      updatedAt: updatedAt || new Date().toISOString(),
      unread: true
    };
  }

  // ── Normalize a single message ────────────────────────
  function normalizeMessage(raw) {
    if (!raw || typeof raw !== 'object') return null;

    let sender = 'unknown';
    const role = (raw.sender || raw.role || '').toLowerCase();

    if (role === 'human' || role === 'user') sender = 'human';
    else if (role === 'assistant' || role === 'claude' || role === 'ai' || role === 'model') sender = 'assistant';

    const text = raw.text || raw.content || raw.message || '';

    // Handle content array (multimodal)
    let finalText = '';
    if (Array.isArray(text)) {
      finalText = text.map(block => {
        if (typeof block === 'string') return block;
        if (block.type === 'text' || block.text) return block.text || '';
        if (block.type === 'tool_use') return `[工具调用: ${block.name || ''}]`;
        if (block.type === 'tool_result') return `[工具结果]`;
        return '';
      }).filter(Boolean).join('\n');
    } else {
      finalText = String(text);
    }

    const createdAt = parseDate(raw.created_at || raw.timestamp);

    return {
      uuid: raw.uuid || crypto.randomUUID(),
      sender,
      text: finalText,
      createdAt: createdAt || null
    };
  }

  // ── Parse date strings ────────────────────────────────
  function parseDate(val) {
    if (!val) return null;
    if (val instanceof Date && !isNaN(val)) return val.toISOString();

    const str = String(val).trim();
    // Unix timestamp (seconds or ms)
    if (/^\d+$/.test(str)) {
      const num = parseInt(str, 10);
      return new Date(num > 1e12 ? num : num * 1000).toISOString();
    }

    // ISO string
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d.toISOString();

    return null;
  }

  return { parseZip };
})();
