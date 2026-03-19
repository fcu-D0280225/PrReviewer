import { Router } from 'express';
import * as claude from '../services/claudeService.js';

const router = Router();

router.post('/chat', async (req, res) => {
  const { prTitle, review, messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing messages array' });
  }
  const reply = await claude.chat({ prTitle, review, messages });
  res.json({ reply });
});

export default router;
