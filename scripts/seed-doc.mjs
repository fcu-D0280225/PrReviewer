/**
 * 一次性腳本：將文件內容直接寫入 Qdrant RAG
 * 用法：node scripts/seed-doc.mjs
 */
import { indexDocument } from '../src/services/ragService.js';

const FILENAME = 'api-service-controller-rules.md';

const CONTENT = `# API Service / Controller 規則

## 一、Service：回傳結果必須搭配 _.isEmpty + Exceptions

在 Service 層呼叫 Repository 取得資料後，**必須**對回傳結果做空值判斷，並在無資料時拋出 \`Exceptions\`，讓 API 回傳正確的 HTTP 狀態（例如無符合資料）。

### 規則

1. 從 Repository 取得 \`res\`（或類似變數）後，若該 API 語意是「要有資料才回傳」，則要加上 \`_.isEmpty(res)\` 判斷。
2. 當 \`_.isEmpty(res)\` 為 true 時，應 \`throw new Exceptions(HttpStatusCode.STATUS_NO_MATCH_DATA)\`（或專案內適當的 status）。
3. 需 import：\`Exceptions\`（來自 \`../../models/Exceptions\` 或專案對應路徑）、\`HttpStatusCode\`（來自 \`../../config/enum.http\`）、\`_\`（lodash）。

### 範例

\`\`\`typescript
// ✅ GOOD：有 _.isEmpty 判斷並 throw Exceptions
const res = await this.repository.getSomeData(params);
if (_.isEmpty(res)) {
  throw new Exceptions(HttpStatusCode.STATUS_NO_MATCH_DATA);
}
return { res };
\`\`\`

\`\`\`typescript
// ❌ BAD：直接回傳，沒有空資料判斷
const res = await this.repository.getSomeData(params);
return { res };
\`\`\`

若回傳為陣列且「空陣列也算合法結果」（例如查詢列表可為 0 筆），則可不拋錯，但需在註解或命名上區分清楚；多數「查單筆／要有結果」的 API 應套用上述規則。

---

## 二、Controller：對非 validate 必填欄位做 isUndefined 預設

在 Controller 讀取 \`ctx.request.body.reqData\` 時，**若某欄位沒有在 \`validate\` 裡被標成必填，但後續 Service / Repository 會使用該欄位**，必須先用 \`_.isUndefined\` 做預設轉換，避免傳入 \`undefined\`。

### 規則

1. 判斷欄位是否存在時，優先使用 \`_.isUndefined(data.xxx)\`：
   - **字串型態**（如 \`search\`, \`brand\`）：\`_.isUndefined(data.xxx) ? '' : String(data.xxx)\`。
   - **數值 / ID 型態**（如 \`mchId\`, \`groupSerial\`）：\`_.isUndefined(data.xxx) ? -1 : Number(data.xxx)\`。
   - **陣列型態**（如 \`siteIdList\`, \`gameType\`）：\`_.isUndefined(data.xxx) ? [] : data.xxx\`（同時確保為陣列）。
2. 若欄位已在 \`validate\` 規則中標成必填，Controller 可以直接使用，不需再做 \`isUndefined\` 預設處理。
3. Controller 中同樣需 import：\`_\`（lodash）。

### 範例

\`\`\`typescript
// ✅ GOOD：Controller 對非必填欄位先做預設值
const data = ctx.request.body.reqData || {};
const search = _.isUndefined(data.search) ? '' : String(data.search);
const mchId = _.isUndefined(data.mchId) ? -1 : Number(data.mchId);
const siteIdList = _.isUndefined(data.siteIdList) || !Array.isArray(data.siteIdList)
  ? []
  : data.siteIdList;

const param = { search, mchId, siteIdList };
ctx.body = new BaseResponse(await this.service.getSomething(param));
\`\`\`

\`\`\`typescript
// ❌ BAD：直接把可能是 undefined 的值往下傳
const data = ctx.request.body.reqData;
const param = {
  search: data.search,        // 可能是 undefined
  mchId: data.mchId,          // 可能是 undefined
  siteIdList: data.siteIdList // 可能是 undefined 或非陣列
};
ctx.body = new BaseResponse(await this.service.getSomething(param));
\`\`\`

---

## 三、Service：輸入參數型別禁止使用「?」optional 屬性

Service 層的方法，**不要**在參數型別上使用 TypeScript 的 optional 屬性（\`foo?: string\`）。所有需要的欄位應由 Controller 先做好預設與型別處理。

### 規則

1. Service 方法的參數型別不使用 \`?\`。
2. 若某欄位可能為空，請使用明確 union 型別：\`search: string | null\` 或 \`search: string | undefined\`，但需在 Controller 先控制好只傳這兩種型別。
3. Controller 負責處理 reqData → Service 參數的所有 \`undefined\`、型別修正與預設值，Service 假設收到的參數已是「乾淨且型別固定」。

### 範例

\`\`\`typescript
// ✅ GOOD：Service 參數沒有使用 ?，型別固定
public async getBingoHallMonitoring(params: {
  searchDate: string;
  search: string;
  brand: string;
  issuesOnly: number;
  siteIdList: string[];
}): Promise<any> { }

// ❌ BAD：Service 參數使用 ? optional
public async getBingoHallMonitoring(params: {
  searchDate?: string;
  search?: string;
  brand?: string;
}): Promise<any> { }
\`\`\`
`;

const result = await indexDocument(FILENAME, CONTENT);
console.log(`✅ 寫入完成：${result.filename}，共 ${result.chunks} 個 chunks`);
