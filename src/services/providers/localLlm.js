import OpenAI from 'openai';
import { jsonrepair } from 'jsonrepair';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { config } from '../../config.js';
import { retrieveRelevantRules } from '../ragService.js';
import * as bb from '../bitbucketService.js';
import { buildFullComment, buildAllInlineComments } from '../reviewFormatter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rulesDir = path.join(__dirname, '../../../review-rules');
const severities = JSON.parse(readFileSync(path.join(rulesDir, 'comment-severity.json'), 'utf-8')).severities;
const judgeCriteria = JSON.parse(readFileSync(path.join(rulesDir, 'judge-criteria.json'), 'utf-8')).criteria;

const QUALITY_GUIDE = `
## 問題嚴重程度分級
${severities.map(s => `- ${s.label}（${s.name}）：${s.definition}，合併前必須修正：${s.mustFix ? '是' : '否'}`).join('\n')}

## 你的 review 將依以下標準被評分，請盡量達到高分
${judgeCriteria.filter(c => c.rubric).map(c => {
  const top = c.rubric.filter(r => r.score >= 8).map(r => `  ${r.score} 分：${r.definition}`).join('\n');
  return `### ${c.label}（${c.description}）\n高分條件：\n${top}`;
}).join('\n\n')}`;

const litellm = new OpenAI({
  apiKey: config.litellmApiKey,
  baseURL: config.litellmBaseUrl,
});

const REVIEW_SYSTEM = `你是一位資深軟體工程師，負責進行嚴謹的程式碼審查。
分析提供的 git diff，並僅回傳有效的 JSON，不要有 markdown 或任何前言。
所有文字欄位（summary、title、description、suggestion、overallComment、positives、suggestions、inlineComments 的 comment）請使用繁體中文。

Schema:
{
  "summary": string,
  "verdict": "APPROVE"|"REQUEST_CHANGES"|"COMMENT",
  "score": number (1-10),
  "categories": {
    "bugs":        { "issues": Issue[] },
    "style":       { "issues": Issue[] },
    "security":    { "issues": Issue[] },
    "performance": { "issues": Issue[] }
  },
  "inlineComments": [{ "file": string, "line": number, "lineType": "ADDED"|"CONTEXT", "comment": string }],
  "overallComment": string,
  "positives": string[],
  "suggestions": string[],
  "_changedFiles": string[]
}

Issue: { "severity":"CRITICAL"|"HIGH"|"MEDIUM"|"LOW", "file":string, "line":string|null, "codeSnippet":string|null, "title":string, "description":string, "suggestion":string }
line：**必須盡量填寫**。只要 diff 中可以定位到該問題所在的函式、方法或陳述式，就必須填入對應行號（填新版檔案中的行號）。僅在問題屬於純架構/設計層級、完全無法對應到任何具體行時才填 null。「在某方法中缺少空值判斷」這類問題必定有明確位置，必須填行號。
codeSnippet：從 diff 中擷取有問題的那幾行原始程式碼（最多 10 行），讓讀者不用打開檔案就能看到問題所在。若無法定位則填 null。
inlineComments 最多 5 則，僅針對 bug 與資安問題。
_changedFiles：列出異動檔案路徑。
overallComment：簡潔的 markdown 摘要，用於發佈至 Bitbucket。

## inlineComments 的 comment 欄位格式（必須嚴格遵守）

所有 comment 使用繁體中文，格式依嚴重程度不同：

### 🔴 CRITICAL / 🟠 HIGH — 必須包含「修改方式」

[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**修改方式**
具體說明應該怎麼改，必要時附上修改後的程式碼範例（用 \`\`\` 包覆）。

### 🟡 MEDIUM / 🔵 LOW — 必須包含「建議方向」

[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**建議方向**
說明正確的做法或設計思路，幫助作者理解根本原因。

範例（HIGH）：
🟠 HIGH

**問題說明**
\`fetchAllMembers()\` 每次呼叫都會撈取全表資料，當資料量增長後會造成嚴重效能問題。

**修改方式**
\`\`\`js
async function fetchAllMembers(page = 1, limit = 50) {
  return db.query('SELECT * FROM members LIMIT ? OFFSET ?', [limit, (page - 1) * limit]);
}
\`\`\`

範例（MEDIUM）：
🟡 MEDIUM

**問題說明**
變數命名 \`d\` 語意不明，難以從名稱判斷用途。

**建議方向**
改為具描述性的名稱如 \`memberData\`，讓程式碼本身說明意圖。`;

function parseJSON(text) {
  const clean = text.replace(/```json\n?|```\n?/g, '').trim();

  const start = clean.search(/[{\[]/);
  if (start !== -1) {
    const opener = clean[start];
    const closer = opener === '[' ? ']' : '}';
    let depth = 0, inString = false, escape = false;
    for (let i = start; i < clean.length; i++) {
      const ch = clean[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\' && inString) { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === opener) depth++;
      else if (ch === closer && --depth === 0) {
        const candidate = clean.slice(start, i + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          return JSON.parse(jsonrepair(candidate));
        }
      }
    }
  }

  try {
    return JSON.parse(clean);
  } catch {
    return JSON.parse(jsonrepair(clean));
  }
}

async function llmChat(systemPrompt, userPrompt) {
  const response = await litellm.chat.completions.create({
    model: config.litellmModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user',   content: userPrompt },
    ],
    max_tokens: 2048,
    temperature: 0.2,
  });
  return response.choices[0].message.content ?? '';
}

export async function getPRs() {
  return bb.getAllPRs();
}

export async function reviewPR({ prId, project, repo, title }) {
  const [diff, changes] = await Promise.all([
    bb.getPRDiff(project, repo, prId),
    bb.getPRChanges(project, repo, prId),
  ]);

  const ragContext = await retrieveRelevantRules(`${title} ${project}/${repo}`).catch((e) => {
    console.warn(`[localLlm] RAG 查詢失敗：${e.message}`);
    return '';
  });
  console.log(`[localLlm] RAG context 長度=${ragContext.length}${ragContext.length === 0 ? '（無相關規則）' : ''}`);
  const changedFilesList = changes.map(c => `${c.type} ${c.path}`).join('\n');

  const userPrompt =
    `Review PR #${prId} titled "${title}" in ${project}/${repo}.\n\n` +
    `Changed files:\n${changedFilesList}\n\n` +
    `Diff:\n${diff.slice(0, 6000)}`; // 避免超過 context limit

  const text = await llmChat(REVIEW_SYSTEM + QUALITY_GUIDE + ragContext, userPrompt);
  return parseJSON(text);
}

export async function publishReview({ prId, project, repo, review }) {
  const VERDICT_STATUS = { APPROVE: 'APPROVED', REQUEST_CHANGES: 'NEEDS_WORK' };
  const log = [];

  // 1. 發佈整體 comment（含所有問題清單）
  try {
    const commentTitle = `🤖 AI Code Review｜自建環境（LiteLLM · ${config.litellmModel}）`;
    await bb.addComment(project, repo, prId, buildFullComment(review, commentTitle));
    log.push({ msg: 'Posted overall comment', ok: true });
  } catch (e) {
    log.push({ msg: `Failed to post comment: ${e.message}`, ok: false });
  }

  // 2. 發佈 inline comments（所有有位置的問題）
  for (const ic of buildAllInlineComments(review)) {
    try {
      await bb.addLineComment(project, repo, prId, {
        file: ic.file,
        line: ic.line,
        lineType: ic.lineType || 'ADDED',
        text: ic.comment,
      });
      log.push({ msg: `Inline comment on ${ic.file}:${ic.line}`, ok: true });
    } catch (e) {
      log.push({ msg: `Skipped inline ${ic.file}:${ic.line} — ${e.message}`, ok: false });
    }
  }

  // 3. 更新 review 狀態
  const bbStatus = VERDICT_STATUS[review.verdict];
  if (bbStatus) {
    try {
      await bb.updateReviewStatus(project, repo, prId, bbStatus);
      log.push({ msg: `Set status to ${bbStatus}`, ok: true });
    } catch (e) {
      const isAuthorError = e.message.includes('Authors may not update their status');
      log.push({
        msg: isAuthorError ? '⚠️ 作者無法對自己的 PR 更新狀態（已略過）' : `Failed to set status: ${e.message}`,
        ok: isAuthorError,
      });
    }
  }

  return { success: true, log };
}

export async function chat({ prTitle, review, messages }) {
  const history = messages.slice(0, -1)
    .map(m => `[${m.role === 'user' ? 'User' : 'Assistant'}]: ${m.content}`)
    .join('\n\n');

  const lastMsg = messages[messages.length - 1];

  const systemPrompt =
    `You are a senior code reviewer. You reviewed PR "${prTitle}" and produced:\n` +
    `${JSON.stringify(review, null, 2)}\n` +
    `Answer in Traditional Chinese. Be specific and reference exact files/lines when relevant.` +
    (history ? `\n\nPrevious conversation:\n${history}` : '');

  return llmChat(systemPrompt, lastMsg.content);
}
