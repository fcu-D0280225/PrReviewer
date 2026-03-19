---
name: comment-guidelines
description: PR review comment 的撰寫規範，定義分級、問題說明、修改方式與建議方向的格式標準
type: reference
---

# PR Review Comment 撰寫規範

所有 review comment 必須使用**繁體中文**，並遵守以下格式。

---

## 分級

| 等級 | 標籤 | 定義 | 必須修正 |
|------|------|------|----------|
| 嚴重 | `🔴 CRITICAL` | 安全漏洞、資料遺失、系統崩潰風險 | ✅ 合併前必須修正 |
| 高 | `🟠 HIGH` | 邏輯錯誤、效能嚴重劣化、重大可維護性問題 | ✅ 合併前必須修正 |
| 中 | `🟡 MEDIUM` | 不符合團隊規範、潛在 bug、可讀性問題 | 建議修正 |
| 低 | `🔵 LOW` | 風格建議、小幅優化、可選改善 | 可自行決定 |

---

## Comment 格式

格式依嚴重程度不同：

### 🔴 CRITICAL / 🟠 HIGH — 包含「修改方式」

```
[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**修改方式**
具體說明應該怎麼改，必要時附上修改後的程式碼範例。
```

### 🟡 MEDIUM / 🔵 LOW — 包含「建議方向」

```
[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**建議方向**
說明正確的做法或設計思路，幫助作者理解根本原因。
```

---

## 範例

### 🔴 CRITICAL 範例

```
🔴 CRITICAL

**問題說明**
`getUserById()` 直接將使用者輸入的 `id` 拼接進 SQL 字串，存在 SQL Injection 風險。

**修改方式**
改用參數化查詢：
\`\`\`js
// ❌ 現在
const sql = `SELECT * FROM users WHERE id = ${id}`;

// ✅ 修改後
const sql = `SELECT * FROM users WHERE id = ?`;
db.query(sql, [id]);
\`\`\`

**建議方向**
所有外部輸入都不應直接拼接進 SQL，統一使用 ORM 或 prepared statement 處理。
```

---

### 🟠 HIGH 範例

```
🟠 HIGH

**問題說明**
`fetchAllMembers()` 每次呼叫都會撈取全表資料，當資料量增長後會造成嚴重效能問題。

**修改方式**
加入分頁參數：
\`\`\`js
async function fetchAllMembers(page = 1, limit = 50) {
  return db.query('SELECT * FROM members LIMIT ? OFFSET ?', [limit, (page - 1) * limit]);
}
\`\`\`

**建議方向**
列表型查詢應預設加上分頁限制，避免無上限的全表掃描。
```

---

### 🟡 MEDIUM 範例

```
🟡 MEDIUM

**問題說明**
Store Procedure 命名 `sp_getMember` 不符合團隊規範，應使用 `NSP_GameWeb_` 前綴。

**修改方式**
將命名改為 `NSP_GameWeb_Member_Get`。

**建議方向**
參考《資料表設計 SQL Script 撰寫規則》中的 Store Procedure 命名規範，統一前綴有助於快速識別用途與呼叫來源。
```

---

### 🔵 LOW 範例

```
🔵 LOW

**問題說明**
變數名稱 `d` 語意不明，難以從名稱判斷用途。

**修改方式**
改為具描述性的名稱，例如 `memberData` 或 `responseData`。

**建議方向**
避免使用單字母或縮寫變數名，讓程式碼本身就能說明意圖。
```

---

## 撰寫原則

- **對事不對人**：說明問題與程式碼，不評論開發者
- **具體可行**：修改方式要讓作者能直接照做，不寫模糊建議
- **說明原因**：建議方向要解釋「為什麼」，幫助作者學習
- **善用程式碼區塊**：有程式碼範例時一律使用 ` ``` ` 包覆
