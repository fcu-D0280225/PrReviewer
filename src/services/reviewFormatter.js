/**
 * reviewFormatter.js — 組 Bitbucket comment 與 inline comments 的共用邏輯
 */

const SEV_ICON    = { CRITICAL: '🔴', HIGH: '🟠', MEDIUM: '🟡', LOW: '🔵' };
const CAT_LABEL   = { bugs: '🐛 Bugs', style: '🎨 Style', security: '🔒 Security', performance: '⚡ Performance' };
const VERDICT_LABEL = { APPROVE: '✅ APPROVED', REQUEST_CHANGES: '❌ NEEDS_WORK', COMMENT: '💬 COMMENT' };

/** 組整體 comment 文字（含所有問題清單） */
export function buildFullComment(review, title = '🤖 AI Code Review') {
  const verdict = VERDICT_LABEL[review.verdict] || '💬 COMMENT';
  const parts = [];

  // 標題摘要
  parts.push(`**評分：${review.score}/10 ｜ ${verdict}**\n\n${review.summary}`);

  // 問題清單
  const sections = [];
  for (const [cat, { issues }] of Object.entries(review.categories || {})) {
    if (!issues?.length) continue;
    const label = CAT_LABEL[cat] || cat;
    const lines = issues.map(issue => {
      const icon = SEV_ICON[issue.severity] || '⚪';
      const loc = [issue.file, issue.line ? `L${issue.line}` : null].filter(Boolean).join(' · ');
      return `- ${icon} **[${issue.severity}] ${issue.title}**${loc ? `  \`${loc}\`` : ''}`;
    });
    sections.push(`### ${label} (${issues.length})\n${lines.join('\n')}`);
  }
  if (sections.length) {
    parts.push(`---\n\n## 📋 問題清單\n\n${sections.join('\n\n')}`);
  }

  // 做得好的地方
  if (review.positives?.length) {
    parts.push(`---\n\n## ✅ 做得好的地方\n${review.positives.map(p => `- ${p}`).join('\n')}`);
  }

  // 整體建議
  if (review.suggestions?.length) {
    parts.push(`## 💡 整體建議\n${review.suggestions.map(s => `- ${s}`).join('\n')}`);
  }

  return `## ${title}\n\n${parts.join('\n\n')}`;
}

/** 組 inline comment 文字 */
function formatInlineComment(issue) {
  const icon = SEV_ICON[issue.severity] || '⚪';
  const needsFix = issue.severity === 'CRITICAL' || issue.severity === 'HIGH';
  const actionLabel = needsFix ? '**修改方式**' : '**建議方向**';
  return [
    `${icon} ${issue.severity}`,
    '',
    '**問題說明**',
    issue.description,
    '',
    actionLabel,
    issue.suggestion,
  ].join('\n');
}

/** 從 categories 收集所有有明確位置的 issue，合併 LLM 產生的 inlineComments */
export function buildAllInlineComments(review) {
  const fromCategories = Object.values(review.categories || {})
    .flatMap(({ issues }) => issues || [])
    .filter(issue => issue.file && issue.line)
    .map(issue => ({
      file: issue.file,
      line: Number(issue.line),
      lineType: 'ADDED',
      comment: formatInlineComment(issue),
    }));

  const seen = new Set(fromCategories.map(ic => `${ic.file}:${ic.line}`));
  const fromLlm = (review.inlineComments || [])
    .filter(ic => ic.file && ic.line && !seen.has(`${ic.file}:${ic.line}`));

  return [...fromCategories, ...fromLlm];
}
