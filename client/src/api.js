const BASE = import.meta.env.VITE_API_URL || '';

async function apiFetch(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  getPRs: () => apiFetch('/api/prs'),
  getDiff: (p, r, id) => apiFetch(`/api/prs/${p}/${r}/${id}/diff`),
  getChanges: (p, r, id) => apiFetch(`/api/prs/${p}/${r}/${id}/changes`),
  reviewPR: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  publishReview: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/publish`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  chat: (body) => apiFetch('/api/chat', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  listDocuments: () => apiFetch('/api/documents'),
  uploadDocument: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch(BASE + '/api/documents', { method: 'POST', body: fd }).then(async r => {
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: r.statusText }));
        throw new Error(err.error || `HTTP ${r.status}`);
      }
      return r.json();
    });
  },
  deleteDocument: (name) => apiFetch(`/api/documents/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  judgeReview: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/judge`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  createJudgeTask: (body) => apiFetch('/api/judge/tasks', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  getJudgeTask: (taskId) => apiFetch(`/api/judge/tasks/${taskId}`),
  saveFeedback: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/feedback`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  claudeReview: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/claude-review`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  fullReview: (p, r, id, body) => apiFetch(`/api/prs/${p}/${r}/${id}/full-review`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
};
