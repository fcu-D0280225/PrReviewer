/**
 * claudeService.js — Provider switcher
 *
 * LLM_PROVIDER=claude  → Claude Agent SDK + Bitbucket MCP
 * LLM_PROVIDER=local   → 自架 LiteLLM + Bitbucket REST API（預設）
 */
const provider = process.env.LLM_PROVIDER ?? 'local';

let impl;
if (provider === 'claude') {
  // Allow Agent SDK to spawn claude subprocess even when running inside Claude Code
  delete process.env.CLAUDECODE;
  impl = await import('./providers/claudeAgent.js');
} else {
  impl = await import('./providers/localLlm.js');
}

console.log(`🤖 LLM provider: ${provider === 'claude' ? 'Claude Agent SDK' : 'LiteLLM (self-hosted)'}`);

export const { getPRs, reviewPR, publishReview, chat } = impl;
