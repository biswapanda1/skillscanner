#!/usr/bin/env node
/**
 * Command-line scanner: node cli.js <file...>
 * Exits 1 when critical/high findings are present (useful in CI).
 */
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { scanFiles } from './src/scanner.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('-')));

if (!args.length) {
  console.error('Usage: node cli.js <file...> [--json]');
  process.exit(2);
}

const files = args.map((p) => {
  const abs = resolve(p);
  return { name: basename(abs), content: readFileSync(abs, 'utf8') };
});

const report = scanFiles(files, { source: 'cli' });

if (flags.has('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  printReport(report);
}

const fatal = report.summary.bySeverity.critical > 0 || report.summary.bySeverity.high > 0;
process.exit(fatal ? 1 : 0);

function printReport(report) {
  const C = {
    critical: '\x1b[41m\x1b[97m',
    high: '\x1b[31m',
    medium: '\x1b[33m',
    low: '\x1b[36m',
    info: '\x1b[90m',
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
  };

  const { summary } = report;
  console.log(`\n${C.bold}SkillScanner${C.reset} — ${summary.files} file(s), ${summary.findings} finding(s)`);
  console.log(
    `Score: ${C.bold}${summary.score}/100${C.reset}  Grade: ${C.bold}${summary.grade}${C.reset}  ` +
      `[${C.critical} ${summary.bySeverity.critical} critical ${C.reset}] ` +
      `[${C.high}${summary.bySeverity.high} high${C.reset}] ` +
      `[${C.medium}${summary.bySeverity.medium} medium${C.reset}] ` +
      `[${C.low}${summary.bySeverity.low} low${C.reset}]\n`,
  );

  for (const file of report.files) {
    console.log(
      `${C.bold}${file.name}${C.reset} ${C.dim}(${file.type})${C.reset} — ${file.findings.length} finding(s)`,
    );
    for (const f of file.findings) {
      const loc = f.line ? `:${f.line}${f.column ? ':' + f.column : ''}` : '';
      const color = C[f.severity] || '';
      console.log(`  ${color}${f.severity.toUpperCase().padEnd(8)}${C.reset} ${f.title} ${C.dim}${loc}${C.reset}`);
      if (f.snippet) console.log(`           ${C.dim}${f.snippet}${C.reset}`);
    }
    console.log('');
  }
}
