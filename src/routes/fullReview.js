import { Router } from 'express';
import { fullReviewPR } from '../services/fullReviewService.js';

const router = Router();

router.post('/:project/:repo/:id/full-review', async (req, res) => {
  const { project, repo, id } = req.params;
  const { title = '' } = req.body;
  const result = await fullReviewPR({ prId: Number(id), project, repo, title });
  res.json(result);
});

export default router;
