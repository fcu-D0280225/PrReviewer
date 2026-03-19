請使用 bitbucket-pr-reviewer agent 執行 PR 審查。

所有回覆請使用**繁體中文**。

## 使用說明

呼叫 bitbucket-pr-reviewer agent，依照以下步驟執行：

1. 若使用者有提供 PR ID、project、repo → 直接觸發審查
2. 若未提供 → 先列出 PR 列表讓使用者選擇

## 參數格式

$ARGUMENTS

## 範例

- `/review-pr 123 GCMS web` → 審查 PR #123
- `/review-pr` → 列出所有 PR 讓使用者選擇
