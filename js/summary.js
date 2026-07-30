/* ============================================================
   summary.js — Rule-based conversation summary generation
   TF-weighted keyword extraction + sentence position scoring
   ============================================================ */

const SummaryEngine = (() => {

  // ── Chinese stop words ──────────────────────────────
  const STOP_WORDS = new Set([
    '的','了','在','是','我','你','他','她','它','们','这','那','就','也',
    '都','和','与','或','但','而','且','因为','所以','如果','虽然','可以',
    '能够','应该','需要','已经','正在','将','会','要','能','被','把','从',
    '到','对','向','往','当','为','以','着','过','得','地','之','吗','呢',
    '吧','啊','哦','嗯','哈','呀','嘛','一个','这个','那个','什么','怎么',
    '怎样','如何','为什么','自己','我们','他们','你们','这里','那里','还是',
    '不是','没有','只是','就是','不过','然后','但是','可是','可能','比较',
    '一些','很多','非常','真的','还是','一下','一点','有点','不要','开始',
    '现在','已经','之前','之后','以后','时候','等下','一下','一直','一种',
    '这种','那种','其他','一样','这样','那样','不同','不会','不能','不用',
    '其实','觉得','知道','让','给','请','还','有','没','不','上','下','中',
    '来','去','做','说','看','想','用','大','小','多','少','好','再','才',
    '太','很','最','更','只','又','刚','先','后','里','外','内','前','后',
    '它','他','她','其'
  ]);

  // ── Signal words (indicative of summary sentences) ──
  const SIGNAL_WORDS = new Set([
    '方案','建议','优化','问题','分析','总结','对比','实现','设计','架构',
    '策略','思路','结论','核心','关键','推荐','最终','总体','综上','概括',
    '因此','所以','总之','目的','目标','需求','选择','采用','使用','基于',
    '通过','利用','考虑','评估','测试','验证','发现','结果','效果','提升',
    '降低','减少','增加','改进','完善','重构','调整'
  ]);

  // ── Simple Chinese word segmentation (bigram fallback) ──
  function segment(text) {
    // Use character bigrams as lightweight segmentation
    const words = [];
    for (let i = 0; i < text.length - 1; i++) {
      const bigram = text.slice(i, i + 2);
      // Skip if contains non-CJK
      if (/[\u4e00-\u9fff]/.test(bigram[0]) && /[\u4e00-\u9fff]/.test(bigram[1])) {
        words.push(bigram);
      }
    }
    return words;
  }

  // ── Check CJK ratio ──────────────────────────────────
  function cjkRatio(text) {
    if (!text) return 0;
    const cjk = text.match(/[\u4e00-\u9fff]/g);
    return cjk ? cjk.length / text.length : 0;
  }

  // ── Split into sentences ──────────────────────────────
  function splitSentences(text) {
    const raw = text.split(/(?<=[。！？\n；])/g);
    return raw
      .map(s => s.trim())
      .filter(s => s.length >= 5 && cjkRatio(s) >= 0.3);
  }

  // ── Clean message text ────────────────────────────────
  function cleanText(text) {
    if (!text) return '';
    return text
      .replace(/```[\s\S]*?```/g, '')   // code blocks
      .replace(/`[^`]*`/g, '')          // inline code
      .replace(/https?:\/\/\S+/g, '')   // URLs
      .replace(/[*-]{3,}/g, '')          // dividers
      .replace(/#{1,6}\s/g, '')          // markdown headings
      .replace(/\*\*(.+?)\*\*/g, '$1')   // bold
      .replace(/\*(.+?)\*/g, '$1')       // italic
      .replace(/\n{3,}/g, '\n\n')        // normalize newlines
      .trim();
  }

  // ── Extract title ─────────────────────────────────────
  function extractTitle(messages) {
    const firstHuman = messages.find(m => m.sender === 'human');
    if (firstHuman && firstHuman.text) {
      const cleaned = cleanText(firstHuman.text).replace(/\n/g, ' ');
      return cleaned.length > 40 ? cleaned.slice(0, 40) + '…' : cleaned;
    }
    const firstAssistant = messages.find(m => m.sender === 'assistant');
    if (firstAssistant && firstAssistant.text) {
      const cleaned = cleanText(firstAssistant.text).replace(/\n/g, ' ');
      return cleaned.length > 40 ? cleaned.slice(0, 40) + '…' : cleaned;
    }
    return '未命名对话';
  }

  // ── Generate summary ──────────────────────────────────
  function generateSummary(messages) {
    // Collect all text
    const allText = messages
      .map(m => cleanText(m.text || ''))
      .filter(Boolean)
      .join('\n');

    const sentences = splitSentences(allText);
    if (sentences.length === 0) return '暂无内容';

    // Build TF table
    const tf = {};
    sentences.forEach(s => {
      const words = segment(s);
      const seen = new Set();
      words.forEach(w => {
        if (STOP_WORDS.has(w)) return;
        if (!seen.has(w)) {
          tf[w] = (tf[w] || 0) + 1;
          seen.add(w);
        }
      });
    });

    // Filter keywords: length >= 2, tf >= 2, not stop word
    const keywords = Object.entries(tf)
      .filter(([w, f]) => w.length >= 2 && f >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([w]) => w);

    if (keywords.length === 0) return sentences.slice(0, 2).join('；').slice(0, 120);

    // Score each sentence
    const n = sentences.length;
    const scored = sentences.map((s, i) => {
      // Position score
      let posScore = 1.0;
      if (i < 3) posScore = 1.5;
      else if (i >= n - 3) posScore = 1.3;

      // Keyword density
      const words = segment(s);
      const kwSum = words.reduce((sum, w) => sum + (tf[w] || 0), 0);
      const kwDensity = words.length > 0 ? kwSum / words.length : 0;

      // Signal word bonus
      const hasSignal = SIGNAL_WORDS.has(s) || 
        Array.from(SIGNAL_WORDS).some(sw => s.includes(sw));
      const signalBonus = hasSignal ? 0.5 : 0;

      const score = posScore * 0.3 + kwDensity * 0.5 + signalBonus * 0.2;
      return { sentence: s, score, index: i };
    });

    // Sort by score descending
    scored.sort((a, b) => b.score - a.score);

    // Check quality threshold
    if (scored[0].score < 0.3) {
      const topKw = keywords.slice(0, 3).join('、');
      return `对话涵盖${topKw}等话题`;
    }

    // Take top 3, restore original order
    const top3 = scored.slice(0, 3).sort((a, b) => a.index - b.index);
    let summary = top3.map(s => s.sentence).join('；');

    // Truncate
    if (summary.length > 120) {
      summary = summary.slice(0, 117) + '…';
    }

    return summary || sentences[0].slice(0, 120);
  }

  // ── Public API ────────────────────────────────────────
  return { extractTitle, generateSummary };
})();
