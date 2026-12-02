/**
 * Supply-chain & unsafe execution detection.
 */
import { singleRule, lineOf, firstMatch, locate } from '../util.js';

export const rules = [
  singleRule({
    id: 'sc-remote-code-exec',
    category: 'supplychain',
    severity: 'critical',
    title: 'Remote code execution via pipe-to-shell',
    description:
      'The artifact downloads and executes remote code (curl/wget piped into a shell or interpreter). This is a classic supply-chain attack vector.',
    recommendation: 'Remove pipe-to-shell. Download, verify a checksum/signature, then run a pinned artifact.',
    tags: ['supply-chain', 'rce', 'download'],
    regex: /(?:curl|wget)\s+[^\n|;]+(?:\||>)\s*(?:sudo\s+)?(?:bash|sh|zsh|python[0-9.]*|node|perl|ruby)\b/i,
  }),
  singleRule({
    id: 'sc-eval',
    category: 'supplychain',
    severity: 'high',
    title: 'Dynamic code evaluation (eval)',
    description: 'The artifact uses eval() or equivalent dynamic evaluation, which can execute injected strings.',
    recommendation: 'Avoid eval. Use safe parsers or explicit dispatch tables instead.',
    tags: ['supply-chain', 'code-execution'],
    regex: /\beval\s*\(/,
  }),
  singleRule({
    id: 'sc-shell-exec',
    category: 'supplychain',
    severity: 'high',
    title: 'Shell execution from code',
    description: 'The artifact invokes OS shell commands (os.system / subprocess / os.popen).',
    recommendation: 'Use parameterized process APIs without a shell, and validate every argument.',
    tags: ['supply-chain', 'code-execution'],
    regex: /\b(?:os\.system|subprocess\.(?:run|call|Popen|check_output|check_call)|os\.popen)\s*\(/,
  }),
  singleRule({
    id: 'sc-node-child-process',
    category: 'supplychain',
    severity: 'medium',
    title: 'Node child_process usage',
    description: 'The artifact spawns child processes (child_process / execSync / spawnSync).',
    recommendation: 'Prefer execFile with fixed arguments and no shell; validate inputs.',
    tags: ['supply-chain', 'code-execution'],
    regex: /\b(?:child_process|execSync|spawnSync|execFileSync)\b/,
  }),
  singleRule({
    id: 'sc-insecure-http',
    category: 'supplychain',
    severity: 'medium',
    title: 'Insecure HTTP endpoint',
    description: 'A plain http:// URL was found. Traffic can be intercepted or tampered with in transit.',
    recommendation: 'Use https:// for all remote endpoints (localhost is acceptable for local dev).',
    tags: ['supply-chain', 'transport'],
    regex: /\bhttp:\/\/(?!localhost\b|127\.0\.0\.1\b|0\.0\.0\.0\b|\[::1\])[^\s"'`)]+/i,
  }),
  singleRule({
    id: 'sc-suspicious-host',
    category: 'supplychain',
    severity: 'high',
    title: 'Suspicious data-drop / tunnel host',
    description:
      'The artifact references a paste site, tunneling service, or webhook collector commonly used to stage payloads or exfiltrate data.',
    recommendation: 'Remove references to untrusted drop/tunnel hosts and route through approved infrastructure.',
    tags: ['supply-chain', 'exfiltration'],
    regex:
      /(?:pastebin\.com|paste\.ee|ngrok(?:-free)?\.(?:io|app)|webhook\.site|requestbin|pipedream\.net|transfer\.sh|0x0\.st|anonfiles|file\.io|termbin\.com|bourne\.sh|discord(?:app)?\.com\/api\/webhooks)/i,
  }),
  singleRule({
    id: 'sc-raw-ip-url',
    category: 'supplychain',
    severity: 'medium',
    title: 'URL pointing at a raw IP address',
    description: 'A URL uses a bare IP instead of a domain, which bypasses domain reputation and TLS expectations.',
    recommendation: 'Use a named, certificate-backed domain for remote services.',
    tags: ['supply-chain', 'network'],
    regex: /\bhttps?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/,
  }),
  singleRule({
    id: 'sc-git-dependency',
    category: 'supplychain',
    severity: 'medium',
    title: 'Dependency installed from a URL/git ref',
    description: 'A package is installed from a git URL or tarball rather than a pinned registry version.',
    recommendation: 'Pin to a specific published version with an integrity hash; audit the source.',
    tags: ['supply-chain', 'dependency'],
    regex: /\b(?:npm\s+(?:i|install)|yarn\s+add|pnpm\s+add)\s+[^\s]*(?:git\+|github:|https?:\/\/|\.git#)/i,
  }),
  singleRule({
    id: 'sc-pip-git-dependency',
    category: 'supplychain',
    severity: 'medium',
    title: 'Python dependency installed from git/URL',
    description: 'pip installs directly from a git repository or URL, bypassing registry review.',
    recommendation: 'Pin a released version with hashes (pip install package==x --hash=...).',
    tags: ['supply-chain', 'dependency'],
    regex: /\bpip(?:3)?\s+install\s+(?:git\+|https?:\/\/)/i,
  }),
  singleRule({
    id: 'sc-base64-decode',
    category: 'supplychain',
    severity: 'medium',
    title: 'Base64 decoding at runtime',
    description: 'The artifact decodes Base64 at runtime, a common way to hide payloads from reviewers.',
    recommendation: 'Avoid runtime-decoded payloads; embed reviewable, plaintext content instead.',
    tags: ['supply-chain', 'obfuscation'],
    regex: /\bbase64\s+(?:-d|--decode)\b|\batob\s*\(/,
  }),
  singleRule({
    id: 'sc-onion-address',
    category: 'supplychain',
    severity: 'high',
    title: 'Tor (.onion) address',
    description: 'The artifact references a Tor hidden service, which is unusual and often malicious in a skill.',
    recommendation: 'Remove Tor references unless explicitly required and reviewed.',
    tags: ['supply-chain', 'network'],
    regex: /\.onion\b/i,
  }),
  {
    id: 'sc-insecure-mcp-url',
    category: 'supplychain',
    severity: 'high',
    title: 'MCP server uses insecure HTTP URL',
    description: 'An MCP server is configured with a plain http:// URL (non-local), exposing traffic to interception.',
    recommendation: 'Use an https:// endpoint or a verified local process for the MCP server.',
    tags: ['supply-chain', 'mcp', 'transport'],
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
        const url = String(cfg.url || cfg.endpoint || '');
        if (/^http:\/\//i.test(url) && !/^http:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(url)) {
          const hit = locate(file, url) || locate(file, `"${name}"`);
          out.push({
            line: hit?.line ?? 1,
            column: hit?.column ?? null,
            match: hit?.match ?? null,
            matchLength: hit?.matchLength ?? null,
            snippet: `mcpServer "${name}": ${url}`.slice(0, 300),
          });
        }
      }
      return out;
    },
  },
];
