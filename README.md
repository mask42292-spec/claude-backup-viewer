# Claude Backup Viewer

> 纯前端离线 Claude 对话备份浏览工具 — 上传即用，数据零外泄。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Pure Frontend](https://img.shields.io/badge/Frontend-100%25-brightgreen)]()
[![No Server](https://img.shields.io/badge/Server-None-red)]()

---

## 项目简介

Claude Backup Viewer 是一款**纯前端**工具，用于离线浏览和分析从 Claude 官方导出的聊天备份文件（ZIP 格式）。无需后端服务器、无需账号注册、**所有数据仅在本地浏览器中处理**，不上传至任何服务器。

### 解决什么痛点

- Claude 官方备份导出后，无法方便地按时间线浏览历史对话
- 缺乏全局搜索、摘要预览、批量导出的能力
- 第三方工具通常需要上传数据到云端，存在隐私风险

### 核心功能

| 功能 | 说明 |
|------|------|
| ZIP 导入 | 拖拽或点击上传 Claude 官方导出的 `.zip` 备份 |
| 自动摘要 | 纯前端 TF-IDF 规则引擎生成对话标题和概要 |
| 全局搜索 | 按标题或概要关键词实时搜索，Ctrl+K 快速聚焦 |
| 对话预览 | 点击侧边栏在预览区查看聊天内容 |
| 详情弹窗 | 双击打开全屏弹窗，逐条浏览完整对话 + 代码高亮 |
| 深色模式 | 一键切换，localStorage 记忆设置 |
| 导出 TXT | 导出所有对话摘要为纯文本文件 |
| 导出 Excel | 导出为结构化 `.xlsx` 表格（含序号/标题/概要/轮数/时间）|
| 离线持久化 | IndexedDB 存储，刷新页面数据不丢失 |

### 技术栈

| 层 | 技术 |
|----|------|
| 解压 | [JSZip](https://stuk.github.io/jszip/) 3.10.1 |
| 存储 | IndexedDB |
| 导出 | [SheetJS](https://sheetjs.com/) (XLSX) |
| 代码高亮 | [highlight.js](https://highlightjs.org/) 11.9 |
| 摘要 | 自研 TF 加权 + 句位评分规则引擎 |
| 运行时 | 纯 HTML + CSS + 原生 JavaScript，零构建工具 |

---

## 快速开始

### 方式一：直接打开（推荐）

1. 从 [Releases](https://github.com/chiyuweifen/claude-backup-viewer/releases) 下载最新版本，或克隆本仓库
2. 用任意浏览器打开 `index.html`
3. 拖入 Claude 官方导出的 `.zip` 备份文件即可

### 方式二：本地开发

```bash
git clone https://github.com/chiyuweifen/claude-backup-viewer.git
cd claude-backup-viewer
```

然后直接用浏览器打开 `index.html`（无需启动任何本地服务器）。

### 获取 Claude 备份文件

1. 登录 [Claude.ai](https://claude.ai)
2. 点击左下角头像 → **Settings** → **Account**
3. 在 **Export Data** 区域点击导出
4. 等待邮件通知后下载 ZIP 文件

---

## 项目结构

```
claude-backup-viewer/
├── index.html              # 主页面，CDN 引用 + DOM 结构
├── css/
│   ├── style.css           # 主样式表（Claude 暖色系）
│   └── dark.css            # 深色模式覆盖
├── js/
│   ├── app.js              # 应用入口，事件编排
│   ├── ui.js               # DOM 渲染、搜索、弹窗、主题
│   ├── parser.js           # ZIP 解压 + JSON 解析 + 字段兼容
│   ├── summary.js          # TF 加权 + 句位评分摘要引擎
│   ├── storage.js          # IndexedDB CRUD
│   └── export.js           # TXT + Excel 导出
├── README.md
└── LICENSE
```

---

## 核心设计

### 摘要生成算法

不使用 LLM，完全在浏览器本地运行。流程如下：

```
原始对话文本
  → 中文字符分句（。！？\n 分隔）
  → 正向最大匹配中文分词 + 停用词过滤
  → 构建 TF 词频表（取 TF ≥ 2 的前 15 词）
  → 逐句加权评分：
      位置分 × 0.3 + 关键词密度 × 0.5 + 信号词 × 0.2
  → Top 3 高分句子按原文顺序拼接（≤ 120 字）
  → 低分兜底：输出话题关键词列表
```

**权重细则**：
- 位置分：前 3 句 × 1.5 / 末 3 句 × 1.3 / 中间 × 1.0
- 信号词加成：方案、建议、优化、总结等 + 0.5
- 停用词表：约 80 个中文常用功能词

### 数据流

```
用户拖拽 ZIP
  → JSZip 前端解压 → 查找 conversations.json
  → Parser 解析 + 字段兼容（多版本兼容）
  → SummaryEngine 生成标题 + 摘要
  → Store 写入 IndexedDB
  → UI 渲染侧边栏列表
```

### 字段兼容

Claude 不同时期的导出格式略有差异，Parser 兼容以下变体：

| 字段 | 兼容值 |
|------|--------|
| 对话标识 | `uuid` / `id` / `conversation_id` |
| 消息列表 | `chat_messages` / `messages` / `conversation` |
| 消息角色 | `human` / `user` / `assistant` / `claude` |
| 消息文本 | `text` / `content` / `message`（含数组格式） |
| 时间戳 | 秒级 Unix、毫秒级 Unix、ISO 字符串 |

---

## 隐私与安全

- **零网络请求**：除 CDN 加载外部库（JSZip / SheetJS / highlight.js）外，不向任何服务器发送数据
- **纯本地存储**：所有对话数据仅存在于浏览器的 IndexedDB 中
- **不上传**：不收集、不上传任何用户数据或使用统计
- **可验证**：所有代码为纯前端 JavaScript，可在浏览器开发者工具中审查

---

## 浏览器兼容性

| 浏览器 | 最低版本 | 备注 |
|--------|----------|------|
| Chrome | 80+ | 推荐 |
| Edge | 80+ | 兼容 Chromium |
| Firefox | 78+ | 支持 |
| Safari | 14+ | 需注意 IndexedDB 存储限制 |

---

## 路线图

- [ ] 对话标签系统与分类
- [ ] 按日期范围筛选
- [ ] 多备份合并
- [ ] 导出 PDF
- [ ] 数据统计仪表盘（对话趋势、活跃时段）
- [ ] PWA 离线安装支持
- [ ] 音频消息回放

---

## 贡献指南

欢迎提交 Issue 和 Pull Request。

1. Fork 本仓库
2. 创建特性分支：`git checkout -b feature/amazing-feature`
3. 提交更改：`git commit -m '添加某个很棒的特性'`
4. 推送分支：`git push origin feature/amazing-feature`
5. 提交 Pull Request

---

## License

MIT License © 2026 chiyuweifen

---

## 致谢

- [JSZip](https://stuk.github.io/jszip/) — 前端 ZIP 解压
- [SheetJS](https://sheetjs.com/) — Excel 导出
- [highlight.js](https://highlightjs.org/) — 代码语法高亮
- Claude 暖色系设计语言启发
