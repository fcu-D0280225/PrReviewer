import { Router } from 'express';
import { publishReview } from '../services/claudeService.js';

const router = Router();

router.post('/:project/:repo/:id/publish', async (req, res) => {
  const { project, repo, id } = req.params;
  const { review } = req.body;
  if (!review) return res.status(400).json({ error: 'Missing review in body' });
  const result = await publishReview({ prId: Number(id), project, repo, review });
  res.json(result);
});

export default router;
