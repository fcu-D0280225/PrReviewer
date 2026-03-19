import { Router } from 'express';
import { reviewPR } from '../services/providers/claudeAgent.js';

const router = Router();

// POST /api/prs/:project/:repo/:prId/claude-review
// 強制使用 Claude Agent SDK，不管 LLM_PROVIDER 設定
router.post('/:project/:repo/:prId/claude-review', async (req, res) => {
  const { project, repo, prId } = req.params;
  const { title = '' } = req.body;
  const review = await reviewPR({ prId: Number(prId), project, repo, title });
  res.json(review);
});

export default router;
