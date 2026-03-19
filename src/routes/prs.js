import { Router } from 'express';
import { getPRs } from '../services/claudeService.js';

const router = Router();

router.get('/', async (req, res) => {
  const prs = await getPRs();
  res.json(prs);
});

export default router;
