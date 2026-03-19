# PR Review 準備清單

## 程式碼脈絡
- [ ] Clone repo 到本地，讓 Claude 能讀相關檔案（不只是 diff）
- [ ] 提供依賴關係檔案（`package.json`、`requirements.txt` 等）
- [ ] 提供相關測試檔，讓 Claude 判斷 PR 有無破壞測試或缺少測試

## 團隊規則與標準
- [ ] 準備 Coding Style Guide（命名規範、格式要求）
- [ ] 建立 `CLAUDE.md` 放在 repo 根目錄（Claude Code 會自動讀取）
- [ ] 提供 Linting 設定（`.eslintrc`、`.prettierrc` 等）
- [ ] 整理架構規範（例如：禁止在 component 裡直接呼叫 API 等隱性規則）

## PR 本身的資訊
- [ ] 確保 PR 有完整描述（解決什麼問題、背景）
- [ ] 附上相關 Jira / ticket 連結（原始需求）
- [ ] 列出有依賴關係的相關 PR

## Review 目標與重點（擇一或多選）
- [ ] 邏輯正確性
- [ ] 安全性（SQL injection、XSS 等）
- [ ] 效能
- [ ] 可讀性 / 可維護性
- [ ] 測試覆蓋率

## CLAUDE.md 範本
建立後填入以下內容（依專案調整）：

```markdown
## PR Review 規則
- 所有 API 呼叫必須有 error handling
- 禁止在 component 直接操作 DOM
- 新功能必須附測試
- 命名用 camelCase
```
