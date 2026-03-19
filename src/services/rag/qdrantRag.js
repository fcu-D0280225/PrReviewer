/**
 * qdrantRag.js — Local mode RAG
 * 使用 Qdrant 向量資料庫 + 自架 embedding API
 */
import { QdrantClient } from '@qdrant/js-client-rest';
import { createHash } from 'crypto';
import { config } from '../../config.js';

const COLLECTION = 'gcms-version-rules';
const CHUNK_SIZE = 800;
const CHUNK_OVERLAP = 100;
const TOP_K = 5;

const qdrant = new QdrantClient({
  host: config.qdrantHost,
  port: config.qdrantPort,
});

// 自架 embedding API（原生 /embed 端點）
async function embed(texts) {
  const baseUrl = config.localAiBaseUrl.replace(/\/v1\/?$/, '');
  const res = await fetch(`${baseUrl}/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inputs: texts }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Embed error: ${res.status} — ${body}`);
  }
  const data = await res.json();
  // 相容不同 LocalAI 回傳格式：number[][] 或 { embeddings: number[][] }
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.embeddings)) return data.embeddings;
  if (Array.isArray(data.data)) return data.data.map(d => d.embedding ?? d);
  throw new Error(`Embed: 無法識別回傳格式 — ${JSON.stringify(data).slice(0, 200)}`);
}

// 取得 embedding 維度（從 /info）
async function getVectorSize() {
  const baseUrl = config.localAiBaseUrl.replace(/\/v1\/?$/, '');
  const res = await fetch(`${baseUrl}/info`);
  const info = await res.json();
  return info.dim ?? 1024;
}

// 確保 collection 存在
async function ensureCollection() {
  const exists = await qdrant.collectionExists(COLLECTION);
  if (!exists) {
    const vectorSize = await getVectorSize();
    await qdrant.createCollection(COLLECTION, {
      vectors: { size: vectorSize, distance: 'Cosine' },
    });
  }
}

function chunkText(text, docName) {
  const chunks = [];
  let start = 0, idx = 0;
  while (start < text.length) {
    chunks.push({
      id: `${docName}::${idx}`,
      text: text.slice(start, Math.min(start + CHUNK_SIZE, text.length)),
      source: docName,
      chunkIndex: idx,
    });
    start += CHUNK_SIZE - CHUNK_OVERLAP;
    idx++;
  }
  return chunks;
}

// 用 SHA-256 把字串 id 轉成確定性 UUID（Qdrant 支援 UUID 格式 id）
function strToUuid(str) {
  const h = createHash('sha256').update(str).digest('hex');
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;
}

/** 索引文件到 Qdrant */
export async function indexDocument(filename, markdownText) {
  await ensureCollection();
  const chunks = chunkText(markdownText, filename);
  const embeddings = await embed(chunks.map(c => c.text));

  // 刪除同名文件的舊 chunks
  await qdrant.delete(COLLECTION, {
    filter: { must: [{ key: 'source', match: { value: filename } }] },
  });

  // Upsert 新 chunks
  await qdrant.upsert(COLLECTION, {
    points: chunks.map((chunk, i) => ({
      id: strToUuid(chunk.id),
      vector: embeddings[i],
      payload: { source: chunk.source, chunkIndex: chunk.chunkIndex, text: chunk.text },
    })),
  });

  return { chunks: chunks.length, filename };
}

/** 語意搜尋相關 coding standards */
export async function retrieveRelevantRules(query) {
  if (!config.localAiBaseUrl) return '';

  try {
    await ensureCollection();
    const info = await qdrant.getCollection(COLLECTION);
    if ((info.points_count ?? 0) === 0) return '';

    const [queryVec] = await embed([query]);
    const results = await qdrant.search(COLLECTION, {
      vector: queryVec,
      limit: TOP_K,
      with_payload: true,
    });

    if (results.length === 0) return '';

    const formatted = results
      .map(r => `[來源: ${r.payload?.source ?? 'unknown'}]\n${r.payload?.text ?? ''}`)
      .join('\n\n---\n\n');

    return `\n\n## Relevant Coding Standards\n\n${formatted}`;
  } catch {
    return '';
  }
}

/** 列出已索引的文件名稱 */
export async function listDocuments() {
  try {
    await ensureCollection();
    const result = await qdrant.scroll(COLLECTION, {
      with_payload: ['source'],
      limit: 1000,
    });
    const seen = new Set(result.points.map(p => p.payload?.source).filter(Boolean));
    return [...seen];
  } catch {
    return [];
  }
}

/** 刪除文件的所有 chunks */
export async function deleteDocument(filename) {
  await ensureCollection();
  await qdrant.delete(COLLECTION, {
    filter: { must: [{ key: 'source', match: { value: filename } }] },
  });
}
