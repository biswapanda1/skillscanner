/**
 * Classify an uploaded artifact so rules and the UI can reason about it.
 * Types: skill | prompt | config | mcp | code | text
 */
export function classifyFile(name, content) {
  const lower = String(name || '').toLowerCase();
  const ext = lower.includes('.') ? lower.split('.').pop() : '';
  const trimmed = String(content || '').trim();

  // Try to detect MCP server configuration manifests first.
  if (ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        if (parsed.mcpServers || parsed.mcp_servers || parsed.servers?.mcp) {
          return 'mcp';
        }
        return 'config';
      }
    } catch {
      /* fall through to extension-based detection */
    }
  }

  if (['md', 'markdown', 'mdx'].includes(ext)) return 'skill';
  if (['yaml', 'yml'].includes(ext)) return 'config';
  if (ext === 'json') return 'config';
  if (['txt', 'prompt', 'instructions', 'skill', 'rule', 'rules'].includes(ext)) return 'prompt';
  if (['js', 'ts', 'mjs', 'cjs', 'jsx', 'tsx', 'py', 'sh', 'bash', 'zsh', 'rb', 'go', 'rs', 'php'].includes(ext)) {
    return 'code';
  }
  return 'text';
}
