/**
 * ragService.js — RAG provider
 *
 * 統一使用 Qdrant 向量資料庫，不分 LLM_PROVIDER。
 */
const impl = await import('./rag/qdrantRag.js');

console.log(`📚 RAG provider: Qdrant (vector DB)`);

export const { indexDocument, retrieveRelevantRules, listDocuments, deleteDocument } = impl;
