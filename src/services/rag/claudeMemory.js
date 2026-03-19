/**
 * claudeMemory.js — Claude mode RAG
 *
 * 文件儲存為 Claude Code memory 資料夾內的 .md 檔案。
 * Claude Agent SDK 子程序啟動時會自動讀取 memory 資料夾，
 * 因此 retrieveRelevantRules() 直接回傳空字串即可
 * （coding standards 已在 Claude 的 context 中）。
 */
import fs from 'fs/promises';
import path from 'path';
import { config } from '../../config.js';

function memoryDir() {
  return config.claudeMemoryDir;
}

async function ensureDir() {
  await fs.mkdir(memoryDir(), { recursive: true });
}

/** 將文件存為 memory 資料夾內的 .md 檔案 */
export async function indexDocument(filename, markdownText) {
  await ensureDir();
  // 確保副檔名為 .md
  const safeName = filename.endsWith('.md') ? filename : `${filename}.md`;
  const filePath = path.join(memoryDir(), safeName);

  // 加上 frontmatter 方便 Claude 識別用途
  const content = `---
name: ${safeName}
description: Coding standards from ${filename}
type: project
---

${markdownText}`;

  await fs.writeFile(filePath, content, 'utf-8');
  return { chunks: 1, filename: safeName };
}

/**
 * Claude Agent SDK 子程序自動讀取 memory 資料夾，
 * 所以這裡不需要額外注入 context，直接回傳空字串。
 */
export async function retrieveRelevantRules(_query) {
  return '';
}

/** 列出 memory 資料夾內的 .md 文件 */
export async function listDocuments() {
  try {
    await ensureDir();
    const files = await fs.readdir(memoryDir());
    return files.filter(f => f.endsWith('.md') && f !== 'MEMORY.md');
  } catch {
    return [];
  }
}

/** 刪除 memory 資料夾內的文件 */
export async function deleteDocument(filename) {
  const safeName = filename.endsWith('.md') ? filename : `${filename}.md`;
  const filePath = path.join(memoryDir(), safeName);
  await fs.unlink(filePath).catch(() => {}); // 不存在時靜默忽略
}
