import { Router } from 'express';
import { judgeReview } from '../services/judgeService.js';
import { reviewPR as claudeReviewPR } from '../services/providers/claudeAgent.js';

const router = Router();

// POST /api/prs/:project/:repo/:prId/judge
// 同時回傳：地端 review 的評分 + Claude 自己產出的 review
router.post('/:project/:repo/:prId/judge', async (req, res) => {
  const { project, repo, prId } = req.params;
  const { review, title } = req.body;
  if (!review) return res.status(400).json({ error: 'Missing review' });

  // 依序執行，避免兩個 Claude Agent SDK 子程序同時啟動互相干擾
  console.log(`[judge] ▶ 開始評審 ${project}/${repo} PR#${prId} "${title}"`);

  let judgeResult, claudeReview;

  try {
    console.log(`[judge] 1/2 呼叫 judgeReview（Claude LLM-as-Judge）...`);
    judgeResult = await judgeReview({ title, project, repo, review });
    console.log(`[judge] 1/2 ✅ judgeReview 完成，overallScore=${judgeResult.overallScore}`);
  } catch (e) {
    console.error(`[judge] 1/2 ❌ judgeReview 失敗：${e.message}`);
    return res.status(500).json({ error: `judgeReview 失敗：${e.message}` });
  }

  try {
    console.log(`[judge] 2/2 呼叫 claudeReviewPR（Claude Agent SDK + MCP）...`);
    claudeReview = await claudeReviewPR({ prId: Number(prId), project, repo, title });
    console.log(`[judge] 2/2 ✅ claudeReviewPR 完成，score=${claudeReview?.score}`);
  } catch (e) {
    console.error(`[judge] 2/2 ❌ claudeReviewPR 失敗：${e.message}`);
    // claudeReview 失敗仍回傳 judgeResult，不中斷整個流程
    return res.json({ judge: judgeResult, claudeReview: null, claudeError: e.message });
  }

  res.json({ judge: judgeResult, claudeReview });
});

export default router;
