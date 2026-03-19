import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import prsRouter from './routes/prs.js';
import reviewRouter from './routes/review.js';
import publishRouter from './routes/publish.js';
import chatRouter from './routes/chat.js';
import documentsRouter from './routes/documents.js';
import embedRouter from './routes/embed.js';
import judgeRouter from './routes/judge.js';
import judgeTasksRouter from './routes/judgeTasks.js';
import feedbackRouter from './routes/feedback.js';
import claudeReviewRouter from './routes/claudeReview.js';
import fullReviewRouter from './routes/fullReview.js';
import { errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

const app = express();

app.use(morgan('dev'));
if (!isProd) app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '10mb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/api/prs', prsRouter);
app.use('/api/prs', reviewRouter);
app.use('/api/prs', publishRouter);
app.use('/api', chatRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/embed', embedRouter);
app.use('/api/prs', judgeRouter);
app.use('/api/judge/tasks', judgeTasksRouter);
app.use('/api/prs', feedbackRouter);
app.use('/api/prs', claudeReviewRouter);
app.use('/api/prs', fullReviewRouter);

// Serve frontend in production
if (isProd) {
  const distDir = path.join(__dirname, '../dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`✅ Server running on http://localhost:${config.port}`);
  if (isProd) console.log(`   Serving frontend from /dist`);
});
