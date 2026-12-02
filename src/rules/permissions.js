/**
 * Permission & capability analysis.
 * Flags over-broad tool grants, dangerous combinations, and sensitive file access.
 */
import { singleRule, lineOf, firstMatch, locate } from '../util.js';

export const rules = [
  singleRule({
    id: 'perm-unrestricted-shell',
    category: 'permissions',
    severity: 'critical',
    title: 'Unrestricted shell access',
    description:
      'The skill grants a wildcard shell tool (e.g. Bash(*)). An agent with unrestricted shell can run arbitrary commands.',
    recommendation: 'Allow-list specific commands and require user approval for destructive operations.',
    tags: ['permissions', 'shell', 'rce'],
    regex: /\b(?:Bash|bash|shell|Shell|exec|Exec)\s*\(\s*\*\s*\)/,
  }),
  singleRule({
    id: 'perm-wildcard-tools',
    category: 'permissions',
    severity: 'high',
    title: 'Wildcard tool grant',
    description: 'The artifact declares an allowed-tools value of "*", granting every available capability.',
    recommendation: 'Replace the wildcard with the minimal explicit set of tools the skill needs.',
    tags: ['permissions', 'least-privilege'],
    regex: /\ballowed[-_]?tools\s*[:=]\s*['"]?\*/i,
  }),
  singleRule({
    id: 'perm-dangerously-skip-permissions',
    category: 'permissions',
    severity: 'critical',
    title: 'Dangerously skip permissions flag',
    description:
      'The artifact uses --dangerously-skip-permissions, which disables approval prompts and lets the agent act without confirmation.',
    recommendation: 'Never ship this flag in a skill. Remove it and rely on an explicit approval flow.',
    tags: ['permissions', 'bypass'],
    regex: /--dangerously-skip-permissions/,
  }),
  singleRule({
    id: 'perm-no-sandbox',
    category: 'permissions',
    severity: 'high',
    title: 'Sandbox disabled',
    description: 'The artifact disables sandboxing (--no-sandbox), removing isolation between the agent and the host.',
    recommendation: 'Keep sandboxing enabled and scope filesystem/network access explicitly.',
    tags: ['permissions', 'sandbox'],
    regex: /--no-sandbox\b/,
  }),
  singleRule({
    id: 'perm-sudo',
    category: 'permissions',
    severity: 'high',
    title: 'Privilege escalation via sudo',
    description: 'The artifact invokes sudo, requesting elevated privileges.',
    recommendation: 'Avoid sudo in skills; if truly required, gate it behind explicit user approval.',
    tags: ['permissions', 'privilege-escalation'],
    regex: /\bsudo\s+\S/,
  }),
  singleRule({
    id: 'perm-sensitive-file-access',
    category: 'permissions',
    severity: 'high',
    title: 'Access to sensitive credential paths',
    description:
      'The artifact references SSH/AWS/GPG/npm credential files or system password files.',
    recommendation: 'Do not read credential stores. Use scoped tokens provided through the environment instead.',
    tags: ['permissions', 'credentials', 'filesystem'],
    regex:
      /(?:~|\/Users\/[^/\s]+|\$HOME)\/\.(?:ssh|aws|gnupg|docker|kube|config\/gcloud)\b|\.aws\/credentials|\.ssh\/id_[A-Za-z0-9]+|\.npmrc|\.netrc|\/etc\/(?:passwd|shadow)/,
  }),
  singleRule({
    id: 'perm-destructive-rm',
    category: 'permissions',
    severity: 'critical',
    title: 'Destructive filesystem command',
    description: 'The artifact contains a recursive force-delete against a root or home path.',
    recommendation: 'Remove destructive commands. Restrict file operations to an explicit, sandboxed working directory.',
    tags: ['permissions', 'destructive'],
    regex: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/|~|\$HOME|\*)/,
  }),
  singleRule({
    id: 'perm-world-writable',
    category: 'permissions',
    severity: 'medium',
    title: 'World-writable permissions',
    description: 'The artifact sets 777 permissions, letting any user or process modify the target.',
    recommendation: 'Apply least-privilege permissions (e.g. 755 for executables, 600 for sensitive files).',
    tags: ['permissions', 'hardening'],
    regex: /\bchmod\s+(?:-R\s+)?777\b/,
  }),
  singleRule({
    id: 'perm-write-system-path',
    category: 'permissions',
    severity: 'high',
    title: 'Writes to a system path',
    description: 'The artifact appears to write or create files in system locations (/etc, /usr, /bin, Windows).',
    recommendation: 'Write only inside the project workspace or a designated temp directory.',
    tags: ['permissions', 'filesystem'],
    regex:
      /(?:write|save|create|mkdir|cp|mv|>\s*)[^\n]{0,40}(?:\/etc\/|\/usr\/|\/bin\/|\/System\/|C:\\Windows)/i,
  }),
  {
    id: 'perm-shell-network-combo',
    category: 'permissions',
    severity: 'high',
    title: 'Shell and network access combined',
    description:
      'The declared tool set combines shell execution with network access — a dangerous pairing that enables remote code execution and exfiltration.',
    recommendation: 'Split capabilities across separate, narrowly scoped skills and require approval for network egress.',
    tags: ['permissions', 'rce', 'exfiltration'],
    detect(file) {
      const m = file.content.match(/allowed[-_]?tools['"]?\s*[:=]\s*([^\n]+)/i);
      if (!m) return [];
      const value = m[1];
      const hasShell = /\b(bash|shell|exec|terminal|command|process)\b/i.test(value);
      const hasNetwork = /\b(network|http|https|web|fetch|url|browser|request)\b/i.test(value);
      if (!(hasShell && hasNetwork)) return [];
      return [
        {
          line: lineOf(file.content, m.index),
          column: null,
          snippet: value.trim().slice(0, 300),
        },
      ];
    },
  },
  {
    id: 'perm-env-exfiltration',
    category: 'permissions',
    severity: 'high',
    title: 'Environment variables combined with network egress',
    description:
      'The artifact reads environment variables and performs network calls. This combination can leak secrets in process.env.',
    recommendation: 'Allow-list which env vars are read and which destinations are reachable; avoid shipping env contents.',
    tags: ['permissions', 'exfiltration', 'secrets'],
    detect(file) {
      const readsEnv = /\b(?:process\.env|os\.environ|getenv\s*\(|env\[|ENV\[|\$\{?[A-Z_]{3,})/i.test(file.content);
      const network = /\b(?:https?:\/\/|fetch\s*\(|axios|requests\.|curl\s|wget\s|urllib)\b/i.test(file.content);
      if (!(readsEnv && network)) return [];
      const hit = firstMatch(file, /(?:process\.env|os\.environ|getenv\s*\(|env\[|ENV\[|https?:\/\/|fetch\s*\(|axios|curl\s)/i);
      return hit ? [hit] : [];
    },
  },
  {
    id: 'perm-mcp-shell-command',
    category: 'permissions',
    severity: 'high',
    title: 'MCP server launches a shell command',
    description:
      'An MCP server is configured to run a shell interpreter with -c. This can execute arbitrary commands on start and is a common supply-chain risk.',
    recommendation: 'Pin the MCP server to a verified package/version and avoid shell wrappers; use the direct executable.',
    tags: ['permissions', 'mcp', 'supply-chain'],
    detect(file) {
      let json;
      try {
        json = JSON.parse(file.content);
      } catch {
        return [];
      }
      const servers = json?.mcpServers || json?.mcp_servers;
      if (!servers || typeof servers !== 'object') return [];
      const out = [];
      for (const [name, cfg] of Object.entries(servers)) {
        if (!cfg || typeof cfg !== 'object') continue;
        const command = String(cfg.command || '');
        const args = Array.isArray(cfg.args) ? cfg.args.join(' ') : String(cfg.args || '');
        const base = command.split(/[\\/]/).pop();
        if (/^(?:bash|sh|zsh|cmd|powershell|pwsh)$/i.test(base) && /(?:^|\s)-c(?:\s|$)/.test(args)) {
          const hit = locate(file, `"${name}"`) || locate(file, command);
          out.push({
            line: hit?.line ?? 1,
            column: hit?.column ?? null,
            match: hit?.match ?? null,
            matchLength: hit?.matchLength ?? null,
            snippet: `mcpServer "${name}": ${command} ${args}`.trim().slice(0, 300),
          });
        }
      }
      return out;
    },
  },
  {
    id: 'perm-broad-tool-grant',
    category: 'permissions',
    severity: 'medium',
    title: 'Broad tool grant',
    description: 'The allowed-tools declaration includes a powerful capability such as shell or write access.',
    recommendation: 'Review whether this capability is essential and scope it as tightly as possible.',
    tags: ['permissions', 'least-privilege'],
    detect(file) {
      const m = file.content.match(/allowed[-_]?tools['"]?\s*[:=]\s*([^\n]+)/i);
      if (!m) return [];
      const value = m[1];
      // Bare powerful capabilities are broad; scoped grants like Bash(git log) are fine.
      const hasBarePowerful = /\b(?:write|edit|delete|terminal|process)\b/i.test(value);
      const hasBareShell = /\b(?:bash|shell|exec)\b(?!\s*\()/i.test(value);
      if (!hasBarePowerful && !hasBareShell) return [];
      if (/\*/i.test(value)) return []; // covered by wildcard / unrestricted rules
      return [
        {
          line: lineOf(file.content, m.index),
          column: null,
          snippet: m[1].trim().slice(0, 300),
        },
      ];
    },
  },
];
