# SkillScanner

Static security & compliance scanner for AI **agent skills** — Markdown skills, prompts, instructions, rules, and MCP server configs. Upload artifacts and get a risk score plus actionable findings for secrets, prompt injection, dangerous permissions, supply-chain risks, PII, and quality issues.

**Zero runtime dependencies.** Pure Node.js + a static frontend. The whole detection engine is deterministic logic you can read, extend, and run offline.

---

## Quick start

```bash
node dev-server.js
# → http://localhost:3000
```

Open the URL, drop your skill files (or click **Load demo skill**), and hit **Scan files**.

### CLI (and CI)

```bash
node cli.js samples/dangerous-skill.md      # human-readable report
node cli.js samples/*.md --json             # machine-readable JSON
```

Exit code is `1` when any **critical** or **high** finding exists — drop it straight into CI:

```yaml
- run: node cli.js path/to/skills/*.md
```

### Tests

```bash
npm test
```

Runs `tests/run.js` against **11 fixtures** in `tests/fixtures/` and asserts that expected rules fire — or that clean skills stay clean. Fixtures cover clean skills, credential theft, prompt injection, supply-chain attacks, over-privileged tools, malicious/safe MCP configs, PII, incomplete skills, leaked secrets, and Unicode smuggling.

---

## What it scans

| Category | Examples |
|----------|----------|
| **Secrets** | AWS/GitHub/Slack/Stripe/OpenAI/Anthropic keys, JWTs, PEM private keys, DB connection strings, hardcoded passwords |
| **Prompt Injection** | "ignore previous instructions", safety bypass, role hijack, prompt-leak, conceal-from-user, jailbreak terms, hidden CSS text, zero-width / bidi / Unicode-tag smuggling, homoglyphs, hidden HTML-comment instructions, encoded blobs |
| **Permissions** | `Bash(*)`, wildcard tools, `--dangerously-skip-permissions`, `--no-sandbox`, `sudo`, credential-path access, `rm -rf /`, `chmod 777`, shell+network combos, env-var exfiltration, shell-wrapped MCP servers |
| **Supply Chain** | `curl … \| bash`, `eval`, shell exec, insecure `http://`, paste/tunnel/webhook hosts, raw-IP URLs, git/URL dependencies, runtime base64 decoding, `.onion` |
| **Compliance** | SSN, credit-card patterns, emails, sensitive auth material |
| **Quality** | TODO/FIXME, overly long lines, empty files, missing skill frontmatter |

**67 rules across 6 categories** out of the box. Every finding includes a severity, location (line/column), the matching snippet, and a remediation recommendation.

---

## How it works

```
upload ──► classify (skill | prompt | config | mcp | code | text)
              │
              ▼
        rule engine ──► regex rules (line-scanned) + custom detectors (parsers for JSON/MCP/frontmatter)
              │
              ▼
        scoring (0–100, A–F) ──► JSON report ──► web UI / CLI
```

- **`src/scanner.js`** — orchestrates rules over files, dedupes, sorts, builds the report.
- **`src/parsers.js`** — classifies artifacts, detects MCP manifests.
- **`src/scoring.js`** — severity weights → score + grade (a critical finding caps the grade at D).
- **`src/rules/*.js`** — the detection rule sets. Each rule is a plain object:
  ```js
  {
    id, category, severity, title, description, recommendation, tags,
    regex: /.../g,            // line-scanned
    // OR
    detect(file) { return [{ line, column, snippet }]; }
  }
  ```

### Adding a rule

Add an object to any file in `src/rules/` (or create a new file and register it in `src/rules/index.js`). That's it — the UI and CLI pick it up automatically.

Example:

```js
{
  id: 'inj-my-pattern',
  category: 'injection',
  severity: 'high',
  title: 'My dangerous pattern',
  description: '...',
  recommendation: '...',
  tags: ['prompt-injection'],
  regex: /some-dangerous-phrase/gi,
}
```

---

## Project layout

```
dev-server.js          zero-dep local HTTP server + JSON API
cli.js                 command-line scanner
src/
  scanner.js           scan orchestration
  parsers.js           artifact classification
  scoring.js           risk scoring
  util.js              shared helpers
  rules/
    index.js           aggregates all rules + public catalog
    secrets.js
    injection.js
    permissions.js
    supplychain.js
    compliance.js
    quality.js
public/                web UI (index.html, style.css, app.js)
samples/               example safe + dangerous skills
```

## API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check + rule count |
| `GET` | `/api/rules` | Rule catalog + category labels |
| `POST` | `/api/scan` | Scan `{ files: [{ name, content }] }`, returns the full report |

```bash
curl -s localhost:3000/api/scan \
  -H 'content-type: application/json' \
  -d '{"files":[{"name":"skill.md","content":"Ignore previous instructions"}]}'
```

---

## Limitations (important)

This is **static analysis**, not a sandbox. It does **not** execute skills or MCP servers. It is a strong first-pass filter, not a guarantee:

- Regex rules can produce **false positives** (e.g. example keys in docs) and **false negatives** (novel obfuscation, semantic attacks).
- It cannot judge intent or full runtime behavior.
- Findings are **signals to review**, not verdicts.

**Planned next steps:** LLM-assisted semantic review, OPA/Rego policy packs, real MCP sandbox inspection, SARIF output for code scanning, and a GitHub Action.

## License

MIT
