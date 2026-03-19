/**
 * localAiService.js
 * 封裝自架 AI API（http://10.10.2.28:8001）的所有呼叫
 * 目前支援：embedding、語意相似度、語意搜尋
 *
 * 使用原生 /embed 端點（OpenAI 相容端點回傳零向量，不可用）
 */
import { config } from '../config.js';

function getBaseUrl() {
  // config.localAiBaseUrl 是 "http://host/v1"，原生端點在 "http://host"
  return config.localAiBaseUrl.replace(/\/v1\/?$/, '');
}

/**
 * 取得 AI server 模型資訊
 */
export async function getModelInfo() {
  const res = await fetch(`${getBaseUrl()}/info`);
  if (!res.ok) throw new Error(`Failed to fetch model info: ${res.status}`);
  return res.json();
}

/**
 * 將文字轉為 embedding 向量（使用原生 /embed 端點）
 * @param {string | string[]} input - 單筆或多筆文字
 * @returns {number[][]} embedding 向量陣列，每筆對應一個 1024 維向量
 */
export async function embed(input) {
  const texts = Array.isArray(input) ? input : [input];
  const res = await fetch(`${getBaseUrl()}/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inputs: texts }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Embed API error ${res.status}: ${err}`);
  }
  // 回傳格式：[[float, ...], [float, ...], ...]
  return res.json();
}

/**
 * 計算兩個向量的 cosine similarity（-1 ~ 1，越大越相似）
 */
export function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new Error('Vector dimension mismatch');
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * 語意相似度比較：計算兩段文字的相似程度
 * @returns {{ similarity: number, percentage: string }}
 */
export async function compareSimilarity(textA, textB) {
  const [vecA, vecB] = await embed([textA, textB]);
  const similarity = cosineSimilarity(vecA, vecB);
  return {
    similarity,
    percentage: `${(similarity * 100).toFixed(1)}%`,
  };
}

/**
 * 語意搜尋：從候選文字清單中找出與 query 最相似的前 N 筆
 * @param {string} query - 搜尋詞
 * @param {string[]} candidates - 候選文字清單
 * @param {number} topK - 回傳前幾筆（預設 5）
 * @returns {{ text: string, similarity: number, index: number }[]}
 */
export async function semanticSearch(query, candidates, topK = 5) {
  if (candidates.length === 0) return [];

  const allTexts = [query, ...candidates];
  const embeddings = await embed(allTexts);
  const queryVec = embeddings[0];
  const candidateVecs = embeddings.slice(1);

  return candidateVecs
    .map((vec, i) => ({
      text: candidates[i],
      similarity: cosineSimilarity(queryVec, vec),
      index: i,
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}
