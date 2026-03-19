import { Router } from 'express';
import { indexDocument } from '../services/ragService.js';

const router = Router();

// POST /api/prs/:project/:repo/:prId/feedback
// body: { reviewToStore, reviewSource ('local'|'claude'), judge, title }
router.post('/:project/:repo/:prId/feedback', async (req, res) => {
  const { project, repo, prId } = req.params;
  const { reviewToStore, reviewSource, judge, title } = req.body;
  if (!reviewToStore || !judge) return res.status(400).json({ error: 'Missing reviewToStore or judge' });

  const sourceLabel = reviewSource === 'claude' ? 'Claude' : '地端 LLM';
  const docName = `feedback::${project}/${repo}/${prId}::${reviewSource}`;

  const content = [
    `# PR Review 優質範例（${sourceLabel} 產出）`,
    `PR：${title}（${project}/${repo} #${prId}）`,
    `採納來源：${sourceLabel}`,
    `Claude 評分：${judge.overallScore}/10`,
    ``,
    `## Review 內容`,
    JSON.stringify(reviewToStore, null, 2),
    ``,
    `## Claude 評語`,
    judge.feedback,
    ``,
    `## 優點`,
    (judge.highlights || []).map(h => `- ${h}`).join('\n'),
    ``,
    `## 改進方向`,
    (judge.improvements || []).map(i => `- ${i}`).join('\n'),
  ].join('\n');

  console.log(`[feedback] indexDocument 開始，docName=${docName}`);
  const result = await indexDocument(docName, content);
  console.log(`[feedback] indexDocument 完成：chunks=${result.chunks}`);
  res.json({ ok: true, ...result });
});

export default router;
