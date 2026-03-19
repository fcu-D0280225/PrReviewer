# Bitbucket PR Reviewer — 專案架構

## 系統概覽

```
使用者瀏覽器 (React :5173)
        ↓
Express 後端 (:3001)
        ├── claudeService.js（LLM Provider 切換）
        │       ├── [local]  localLlm.js   → LiteLLM + Qdrant RAG
        │       └── [claude] claudeAgent.js → Claude Agent SDK + Bitbucket MCP
        ├── judgeService.js   → Claude Agent SDK（品質評審）
        └── ragService.js → qdrantRag.js（Qdrant 向量資料庫，兩種模式共用）
```

---

## 目錄結構

```
bitbucket-pr-reviewer/
│
├── client/                        # 前端（React + Vite）
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── api.js                 # 所有後端 API 呼叫
│       ├── constants.js           # SEV / VERDICT_CFG / CATS / 樣式工具
│       └── components/
│           ├── PRList.jsx         # PR 列表頁
│           └── ReviewScreen.jsx   # Review 操作頁（審查/評審/發佈/Chat）
│
├── src/                           # 後端（Express）
│   ├── index.js                   # 入口，掛載所有 router
│   ├── config.js                  # 環境變數集中管理
│   ├── middleware/
│   │   └── errorHandler.js
│   ├── routes/                    # API 路由層
│   │   ├── prs.js                 # GET  /api/prs（取得 PR 列表）
│   │   ├── review.js              # POST /api/prs/:id/review（觸發 AI Review）
│   │   ├── claudeReview.js        # POST /api/prs/:id/claude-review（觸發 Claude Review）
│   │   ├── publish.js             # POST /api/prs/:id/publish（發佈到 Bitbucket）
│   │   ├── judge.js               # POST /api/prs/:id/judge（觸發品質評審）
│   │   ├── feedback.js            # POST /api/prs/:id/feedback（存入 RAG）
│   │   ├── chat.js                # POST /api/chat（追問 AI）
│   │   ├── documents.js           # GET/DELETE /api/documents（RAG 文件管理）
│   │   └── embed.js               # POST /api/embed（上傳文件至向量 DB）
│   └── services/                  # 業務邏輯層
│       ├── claudeService.js       # LLM Provider 切換器（local / claude）
│       ├── judgeService.js        # Claude LLM-as-Judge（永遠用 Claude）
│       ├── ragService.js          # RAG 統一入口（兩種模式皆用 Qdrant）
│       ├── bitbucketService.js    # Bitbucket REST API 封裝
│       ├── localAiService.js      # 本地 AI 輔助服務
│       ├── providers/
│       │   ├── localLlm.js        # LiteLLM + Qdrant RAG（local mode）
│       │   └── claudeAgent.js     # Claude Agent SDK + Bitbucket MCP（claude mode）
│       └── rag/
│           └── qdrantRag.js       # Qdrant 向量搜尋（兩種模式共用）
│
├── review-rules/                  # 審查與評審規則設定
│   ├── comment-severity.json      # CRITICAL / HIGH / MEDIUM / LOW 分級定義
│   └── judge-criteria.json        # 品質評分標準（overallScore / severityAccuracy / clarityScore / actionabilityScore）
│
├── scripts/
│   └── seed-doc.mjs               # 初始化文件進 RAG 向量 DB
│
├── .claude/
│   ├── agents/
│   │   ├── bitbucket-pr-reviewer.md  # Claude Code Agent（服務操作 + 審查規範 + Brand Guidelines）
│   │   └── comment-guidelines.md     # PR comment 撰寫格式規範
│   └── skills/
│       └── judge-review.md           # /judge-review Skill（手動評審 review 品質）
│
├── dist/                          # 前端 build 產物（生產環境由 Express 靜態服務）
├── .env                           # 環境變數（含 LLM_PROVIDER、API keys）
├── docker-compose.yml             # 容器化部署
└── vite.config.js                 # Vite 設定
```

---

## LLM Provider 模式

| 模式 | 設定 | Review 來源 | RAG 來源 |
|------|------|-------------|---------|
| `local`（預設） | `LLM_PROVIDER=local` | LiteLLM（自架 llama-70b） | Qdrant 向量資料庫 |
| `claude` | `LLM_PROVIDER=claude` | Claude Agent SDK + Bitbucket MCP | Qdrant 向量資料庫 |

> **Judge 評審永遠使用 Claude**，不受 `LLM_PROVIDER` 影響。

---

## 核心流程

### 1. AI Review 流程
```
前端「開始 AI Review」
  → POST /api/prs/:id/review
  → claudeService.js（依 LLM_PROVIDER 切換）
      ├── [local]  bitbucketService 抓 diff → RAG 查規則 → LiteLLM 產生 review
      └── [claude] claudeAgent SDK + Bitbucket MCP 抓 diff → 產生 review
  → 回傳 review JSON（含 score / verdict / categories / inlineComments）
```

### 2. Judge 品質評審流程
```
前端「開始評審」
  → POST /api/prs/:id/judge
  → judgeService.js
      → 載入 review-rules/（comment-severity + judge-criteria）
      → Claude Agent SDK 評分（overallScore / severityAccuracy / clarityScore / actionabilityScore）
      → 回傳 judge JSON（含 recommendation: STORE | DISCARD）
  → 前端顯示分數 + 採納按鈕
```

### 3. 存入 RAG 流程
```
前端「採納地端 LLM / 採納 Claude」
  → POST /api/prs/:id/feedback
  → ragService.js → qdrantRag → Qdrant 向量資料庫
```

### 4. 發佈到 Bitbucket 流程
```
前端「發佈 Review 到 Bitbucket」
  → POST /api/prs/:id/publish
  → bitbucketService.js
      → 發佈整體 comment
      → 發佈 inline comments（逐行）
      → 更新 Review 狀態（APPROVED / NEEDS_WORK / UNAPPROVED）
```

---

## API 端點一覽

| Method | 路徑 | 功能 |
|--------|------|------|
| GET | `/health` | 健康檢查 |
| GET | `/api/prs` | 取得 PR 列表（inbox + 自己發的） |
| POST | `/api/prs/:id/review` | 觸發 AI Review（local LLM） |
| POST | `/api/prs/:id/claude-review` | 觸發 Claude Review |
| POST | `/api/prs/:id/publish` | 發佈 review 到 Bitbucket |
| POST | `/api/prs/:id/judge` | 觸發品質評審（LLM-as-Judge） |
| POST | `/api/prs/:id/feedback` | 採納 review，存入 RAG |
| POST | `/api/chat` | 追問 AI Reviewer |
| GET | `/api/documents` | 列出 RAG 中的文件 |
| DELETE | `/api/documents/:id` | 刪除 RAG 文件 |
| POST | `/api/embed` | 上傳文件至向量 DB |
