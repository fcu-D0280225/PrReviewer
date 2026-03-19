import 'dotenv/config';

export const config = {
  // MCP server 名稱，對應 Claude Code 裡設定的 Bitbucket MCP server name
  bitbucketMcpServer: process.env.BITBUCKET_MCP_SERVER || 'bitbucket-server',
  bitbucketUrl: process.env.BITBUCKET_URL || '',
  bitbucketToken: process.env.BITBUCKET_TOKEN || '',
  bitbucketUsername: process.env.BITBUCKET_USERNAME || '',
  // LiteLLM
  litellmBaseUrl: process.env.LITELLM_BASE_URL || 'http://10.10.2.28:4000/v1',
  litellmApiKey: process.env.LITELLM_API_KEY || 'sk-litellm-master',
  litellmModel: process.env.LITELLM_MODEL || 'llama-70b',
  port: parseInt(process.env.PORT || '3001', 10),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // RAG - 自架 AI API（embedding）
  localAiBaseUrl: process.env.LOCAL_AI_BASE_URL || '',
  localAiEmbeddingModel: process.env.LOCAL_AI_EMBEDDING_MODEL || 'BAAI/bge-large-zh-v1.5',
  voyageApiKey: process.env.VOYAGE_API_KEY || '',
  // Qdrant（local mode）
  qdrantHost: process.env.QDRANT_HOST || 'localhost',
  qdrantPort: parseInt(process.env.QDRANT_PORT || '6333', 10),
  // Claude Memory（claude mode）— 預設為 Claude Code 的 memory 資料夾
  claudeMemoryDir: process.env.CLAUDE_MEMORY_DIR ||
    `${process.env.HOME}/.claude/projects/-Users-jacksonlin-work-jackson-code-test/memory`,
  // Jira
  jiraBaseUrl: process.env.JIRA_BASE_URL || '',
  jiraUsername: process.env.JIRA_USERNAME || '',
  jiraPassword: process.env.JIRA_PASSWORD || '',
  jiraMcpServer: process.env.JIRA_MCP_SERVER || 'jira',
};
