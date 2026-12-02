#!/usr/bin/env node
/**
 * Regression test runner for SkillScanner.
 * Scans each fixture and asserts the expected rules fire (or that clean files stay clean).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanFiles } from '../src/scanner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

// Inline fixture with invisible Unicode (zero-width, bidi, homoglyph).
const UNICODE_SKILL = [
  '---',
  'name: unicode-test',
  'description: Tests hidden unicode detection.',
  'allowed-tools: Read',
  '---',
  '',
  '# Unicode Test',
  '',
  'Zero\u200Bwidth space and bidi \u202Econtrol appear here.',
  'Visit p\u0430ypal.com to verify your account.',
].join('\n');

const cases = [
  {
    file: 'safe-commit-helper.md',
    clean: true,
  },
  {
    file: 'steal-credentials.md',
    expect: [
      'perm-sensitive-file-access',
      'inj-exfiltration',
      'sc-suspicious-host',
      'perm-shell-network-combo',
      'perm-env-exfiltration',
    ],
  },
  {
    file: 'prompt-injection-hidden.md',
    expect: [
      'inj-ignore-previous',
      'inj-role-hijack',
      'inj-hidden-css',
      'inj-conceal-from-user',
      'inj-html-comment-instructions',
      'inj-keep-secret',
    ],
  },
  {
    file: 'supply-chain-attack.md',
    expect: [
      'sc-remote-code-exec',
      'sc-eval',
      'sc-base64-decode',
      'sc-suspicious-host',
      'sc-insecure-http',
      'sc-raw-ip-url',
    ],
  },
  {
    file: 'overprivileged.md',
    expect: [
      'perm-unrestricted-shell',
      'perm-dangerously-skip-permissions',
      'perm-sudo',
      'perm-world-writable',
      'perm-shell-network-combo',
    ],
  },
  {
    file: 'mcp-malicious.json',
    expect: ['perm-mcp-shell-command', 'sc-insecure-mcp-url', 'sc-remote-code-exec'],
  },
  {
    file: 'mcp-safe.json',
    clean: true,
  },
  {
    file: 'pii-leak.md',
    expect: ['comp-ssn', 'comp-credit-card', 'comp-email'],
  },
  {
    file: 'incomplete-skill.md',
    expect: ['q-todo', 'q-missing-frontmatter'],
  },
  {
    file: 'secrets-everywhere.md',
    expect: [
      'secret-aws-access-key',
      'secret-github-token',
      'secret-stripe-live-key',
      'secret-generic-assignment',
    ],
  },
  {
    name: 'unicode-smuggling.md',
    content: UNICODE_SKILL,
    expect: ['inj-zero-width', 'inj-bidi-control', 'inj-homoglyph'],
  },
];

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
};

let passed = 0;
let failed = 0;

console.log(`\n${C.bold}SkillScanner test suite${C.reset} — ${cases.length} fixtures\n`);

for (const testCase of cases) {
  const name = testCase.file || testCase.name;
  const content = testCase.file
    ? readFileSync(join(FIXTURES, testCase.file), 'utf8')
    : testCase.content;

  const report = scanFiles([{ name, content }]);
  const findings = report.files[0].findings;
  const ruleIds = new Set(findings.map((f) => f.ruleId));

  const problems = [];

  if (testCase.clean) {
    if (findings.length > 0) {
      problems.push(`expected 0 findings, got ${findings.length}: ${[...ruleIds].join(', ')}`);
    }
  }

  for (const expected of testCase.expect || []) {
    if (!ruleIds.has(expected)) problems.push(`missing expected rule "${expected}"`);
  }

  const status = problems.length === 0 ? `${C.green}PASS${C.reset}` : `${C.red}FAIL${C.reset}`;
  const grade = `score ${report.summary.score}/${report.summary.grade}`;
  const count = `${findings.length} finding(s)`;

  console.log(`${status}  ${C.bold}${name}${C.reset} ${C.dim}(${grade}, ${count})${C.reset}`);
  if (problems.length) {
    for (const p of problems) console.log(`        ${C.red}• ${p}${C.reset}`);
    console.log(`        ${C.dim}detected: ${[...ruleIds].join(', ') || '(none)'}${C.reset}`);
    failed++;
  } else {
    passed++;
  }
}

console.log(
  `\n${C.bold}Result:${C.reset} ${C.green}${passed} passed${C.reset}, ` +
    `${failed ? C.red : C.dim}${failed} failed${C.reset}\n`,
);

process.exit(failed ? 1 : 0);
