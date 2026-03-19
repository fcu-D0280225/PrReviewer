/**
 * judgeService.js — Claude LLM-as-Judge
 * 用 Claude Agent SDK（Claude Code 月租授權）評估自建模型產出的 PR review 品質
 */
import { query } from '@anthropic-ai/claude-agent-sdk';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

// 允許 Agent SDK 在 Claude Code 環境內啟動子程序
delete process.env.CLAUDECODE;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rulesDir = path.join(__dirname, '../../review-rules');
const severities = JSON.parse(readFileSync(path.join(rulesDir, 'comment-severity.json'), 'utf-8')).severities;
const judgeCriteria = JSON.parse(readFileSync(path.join(rulesDir, 'judge-criteria.json'), 'utf-8'));

function buildCriteriaPrompt() {
  const { criteria, recommendation } = judgeCriteria;

  const severitySection = severities
    .map(s => `- ${s.label}（${s.name}）：${s.definition}，合併前必須修正：${s.mustFix ? '是' : '否'}`)
    .join('\n');

  const criteriaSection = criteria
    .filter(c => c.rubric)
    .map(c => {
      const rubricLines = c.rubric
        .map(r => `  - ${r.score} 分（${r.label}）：${r.definition}`)
        .join('\n');
      return `### ${c.label}（${c.key}，權重 ${c.weight}）\n${c.description}\n${rubricLines}`;
    })
    .join('\n\n');

  const recSection = Object.values(recommendation)
    .map(r => `- ${r.label}（${r.name}）：${r.definition}，條件：${r.condition}`)
    .join('\n');

  return { severitySection, criteriaSection, recSection };
}

const { severitySection, criteriaSection, recSection } = buildCriteriaPrompt();

const JUDGE_SYSTEM = `你是一位資深程式碼審查品質評估員，負責評估 AI 生成的 PR review 品質。
請根據以下標準評估 review，回傳 ONLY valid JSON，不要有 markdown 或前言。

## 問題嚴重程度分級定義
${severitySection}

## 評估標準與評分細則
${criteriaSection}

## recommendation 判斷標準
${recSection}

回傳 JSON Schema：
{
  "overallScore": number (1-10),
  "severityAccuracy": number (1-10),
  "clarityScore": number (1-10),
  "actionabilityScore": number (1-10),
  "feedback": string（繁體中文整體評語）,
  "highlights": string[]（做得好的地方，繁體中文）,
  "improvements": string[]（可改進之處，繁體中文）,
  "recommendation": "STORE" | "DISCARD"
}`;

export async function judgeReview({ title, project, repo, review }) {
  const prompt = `${JUDGE_SYSTEM}

請評估以下 PR review 的品質：

PR 標題：${title}
專案：${project} / ${repo}

Review 內容：
${JSON.stringify(review, null, 2)}`;

  console.log(`[judgeService] query() 啟動`);
  let result = '';
  for await (const message of query({
    prompt,
    options: { maxTurns: 1, tools: [] },
  })) {
    if ('result' in message) { result = message.result; break; }
  }
  console.log(`[judgeService] query() 結束，result 長度=${result.length}`);

  const clean = result.replace(/```json\n?|```\n?/g, '').trim();
  return JSON.parse(clean);
}
