/**
 * bitbucketService.js
 * 直接呼叫 Bitbucket Server REST API，不透過 Claude Agent SDK
 */
import { config } from '../config.js';

const PR_CACHE_TTL = 30_000; // 30 秒
const cache = { data: null, expiresAt: 0 };

export function invalidatePRCache() {
  cache.data = null;
  cache.expiresAt = 0;
}

function headers() {
  return {
    'Authorization': `Bearer ${config.bitbucketToken}`,
    'Content-Type': 'application/json',
  };
}

async function bbFetch(path, options = {}) {
  const url = `${config.bitbucketUrl}/rest/api/1.0${path}`;
  const res = await fetch(url, { ...options, headers: { ...headers(), ...options.headers } });
  if (!res.ok) {
    const text = await res.text();
    let message;
    try { message = JSON.parse(text).errors?.[0]?.message; } catch { /* ignore */ }
    const err = new Error(message || `Bitbucket API ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function mapPR(pr) {
  return {
    id: pr.id,
    title: pr.title,
    project: pr.toRef.repository.project.key,
    repo: pr.toRef.repository.slug,
    author: pr.author.user.displayName,
  };
}

/** 取得 inbox + 自己發的 PR，結果快取 30 秒 */
export async function getAllPRs(limit = 30) {
  if (cache.data && Date.now() < cache.expiresAt) return cache.data;

  const [inboxData, authoredData] = await Promise.all([
    bbFetch(`/inbox/pull-requests?limit=${limit}`),
    bbFetch(`/dashboard/pull-requests?role=AUTHOR&state=OPEN&limit=${limit}`),
  ]);

  const inbox = inboxData.values.map(mapPR);
  const authored = authoredData.values.map(mapPR);
  const seen = new Set(inbox.map(pr => `${pr.project}/${pr.repo}/${pr.id}`));
  const merged = [...inbox, ...authored.filter(pr => !seen.has(`${pr.project}/${pr.repo}/${pr.id}`))];

  cache.data = merged;
  cache.expiresAt = Date.now() + PR_CACHE_TTL;
  return merged;
}

/** @deprecated 改用 getAllPRs */
export async function getInboxPRs(limit = 30) {
  return getAllPRs(limit);
}

/** @deprecated 改用 getAllPRs */
export async function getAuthoredPRs(limit = 30) {
  return getAllPRs(limit);
}

/** 將 Bitbucket diff JSON 轉成可讀的 unified diff 文字 */
function formatDiff(diffData) {
  const lines = [];
  for (const file of diffData.diffs || []) {
    const from = file.source?.toString ?? '/dev/null';
    const to   = file.destination?.toString ?? '/dev/null';
    lines.push(`--- ${from}`, `+++ ${to}`);
    for (const hunk of file.hunks || []) {
      lines.push(`@@ -${hunk.sourceLine},${hunk.sourceSpan} +${hunk.destinationLine},${hunk.destinationSpan} @@`);
      for (const seg of hunk.segments || []) {
        const prefix = seg.type === 'ADDED' ? '+' : seg.type === 'REMOVED' ? '-' : ' ';
        for (const l of seg.lines || []) lines.push(`${prefix}${l.line}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** 取得 PR diff（回傳 unified diff 字串） */
export async function getPRDiff(project, repo, prId) {
  const data = await bbFetch(
    `/projects/${project}/repos/${repo}/pull-requests/${prId}/diff?contextLines=5&whitespace=IGNORE_ALL`
  );
  return formatDiff(data);
}

/** 取得 PR 異動檔案清單 */
export async function getPRChanges(project, repo, prId) {
  const data = await bbFetch(
    `/projects/${project}/repos/${repo}/pull-requests/${prId}/changes?limit=100`
  );
  return (data.values || []).map(c => ({
    path: c.path?.toString ?? c.path?.name ?? '?',
    type: c.type, // MODIFY / ADD / DELETE
  }));
}

/** 取得 PR 基本資訊（version 欄位用於 update review status） */
export async function getPRVersion(project, repo, prId) {
  const data = await bbFetch(`/projects/${project}/repos/${repo}/pull-requests/${prId}`);
  return data.version ?? 0;
}

/** 發佈整體 review comment */
export async function addComment(project, repo, prId, text) {
  return bbFetch(`/projects/${project}/repos/${repo}/pull-requests/${prId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

/** 發佈 inline comment（行內） */
export async function addLineComment(project, repo, prId, { file, line, lineType = 'ADDED', text }) {
  return bbFetch(`/projects/${project}/repos/${repo}/pull-requests/${prId}/comments`, {
    method: 'POST',
    body: JSON.stringify({
      text,
      anchor: {
        line,
        lineType,
        fileType: 'TO',
        path: file,
      },
    }),
  });
}

/** 更新 review 狀態：APPROVED / NEEDS_WORK / UNAPPROVED */
export async function updateReviewStatus(project, repo, prId, status) {
  const version = await getPRVersion(project, repo, prId);
  return bbFetch(
    `/projects/${project}/repos/${repo}/pull-requests/${prId}/participants/${encodeURIComponent(config.bitbucketUsername)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ status, version }),
    }
  );
}
