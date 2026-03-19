import { Router } from 'express';
import {
  getModelInfo,
  embed,
  compareSimilarity,
  semanticSearch,
} from '../services/localAiService.js';

const router = Router();

// GET /api/embed/info — 查詢 AI server 模型資訊
router.get('/info', async (_req, res) => {
  const info = await getModelInfo();
  res.json(info);
});

// POST /api/embed — 將文字轉為 embedding 向量
// body: { input: string | string[] }
router.post('/', async (req, res) => {
  const { input } = req.body;
  if (!input) return res.status(400).json({ error: 'Missing input' });
  const embeddings = await embed(input);
  const texts = Array.isArray(input) ? input : [input];
  res.json({
    model: req.app.locals.embeddingModel,
    data: texts.map((text, i) => ({
      index: i,
      text,
      embedding: embeddings[i],
      dimensions: embeddings[i].length,
    })),
  });
});

// POST /api/embed/similarity — 計算兩段文字的語意相似度
// body: { textA: string, textB: string }
router.post('/similarity', async (req, res) => {
  const { textA, textB } = req.body;
  if (!textA || !textB) return res.status(400).json({ error: 'Missing textA or textB' });
  const result = await compareSimilarity(textA, textB);
  res.json({ textA, textB, ...result });
});

// POST /api/embed/search — 語意搜尋，從候選清單找最相似的
// body: { query: string, candidates: string[], topK?: number }
router.post('/search', async (req, res) => {
  const { query, candidates, topK = 5 } = req.body;
  if (!query) return res.status(400).json({ error: 'Missing query' });
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return res.status(400).json({ error: 'candidates must be a non-empty array' });
  }
  const results = await semanticSearch(query, candidates, topK);
  res.json({ query, results });
});

export default router;
