/**
 * judgeTasks.js — 背景 Task 化的 Judge，支援多個並行評審
 */
import { Router } from 'express';
import { randomUUID } from 'crypto';
import { judgeReview } from '../services/judgeService.js';
import { reviewPR as claudeReviewPR } from '../services/providers/claudeAgent.js';

const router = Router();

/** 簡易 in-memory task store，超過 2 小時自動清除 */
const tasks = new Map();
const TASK_TTL = 2 * 60 * 60 * 1000;

function pruneOldTasks() {
  const now = Date.now();
  for (const [id, task] of tasks) {
    if (now - task.startedAt > TASK_TTL) tasks.delete(id);
  }
}

// POST /api/judge/tasks — 建立背景評審任務
router.post('/', async (req, res) => {
  const { project, repo, prId, review, title } = req.body;
  if (!review) return res.status(400).json({ error: 'Missing review' });

  pruneOldTasks();

  const taskId = randomUUID();
  tasks.set(taskId, { status: 'running', result: null, error: null, startedAt: Date.now() });

  // 背景執行，不 await
  (async () => {
    const task = tasks.get(taskId);
    try {
      console.log(`[judgeTask:${taskId.slice(0, 8)}] 1/2 judgeReview 啟動`);
      const judge = await judgeReview({ title, project, repo, review });
      console.log(`[judgeTask:${taskId.slice(0, 8)}] 1/2 ✅ overallScore=${judge.overallScore}`);

      let claudeReview = null, claudeError = null;
      try {
        console.log(`[judgeTask:${taskId.slice(0, 8)}] 2/2 claudeReviewPR 啟動`);
        claudeReview = await claudeReviewPR({ prId: Number(prId), project, repo, title });
        console.log(`[judgeTask:${taskId.slice(0, 8)}] 2/2 ✅ score=${claudeReview?.score}`);
      } catch (e) {
        console.warn(`[judgeTask:${taskId.slice(0, 8)}] 2/2 ⚠️ claudeReviewPR 失敗：${e.message}`);
        claudeError = e.message;
      }

      task.status = 'done';
      task.result = { judge, claudeReview, claudeError };
    } catch (e) {
      console.error(`[judgeTask:${taskId.slice(0, 8)}] ❌ 失敗：${e.message}`);
      task.status = 'error';
      task.error = e.message;
    }
  })();

  res.json({ taskId });
});

// GET /api/judge/tasks/:taskId — 查詢任務狀態
router.get('/:taskId', (req, res) => {
  const task = tasks.get(req.params.taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

export default router;
