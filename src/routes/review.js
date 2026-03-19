import { Router } from 'express';
import { reviewPR } from '../services/claudeService.js';

const router = Router();

router.post('/:project/:repo/:id/review', async (req, res) => {
  const { project, repo, id } = req.params;
  const { title = '' } = req.body;
  const review = await reviewPR({ prId: Number(id), project, repo, title });
  res.json(review);
});

export default router;
