/**
 * Scan engine: runs every rule against every uploaded file and returns a report.
 */
import { randomUUID } from 'node:crypto';
import { classifyFile } from './parsers.js';
import { rules } from './rules/index.js';
import { scoreFindings } from './scoring.js';

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export function makeFile(name, content) {
  const normalized = String(content ?? '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  return {
    name,
    content: normalized,
    lines,
    type: classifyFile(name, normalized),
    size: Buffer.byteLength(normalized, 'utf8'),
  };
}

/** Find every match of a regex on a single line. */
function regexFind(line, regex) {
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
  const re = new RegExp(regex.source, flags);
  const out = [];
  let m;
  while ((m = re.exec(line)) !== null) {
    out.push(m);
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

function runRule(rule, file) {
  const findings = [];
  const push = (hit) => {
    findings.push({
      ruleId: rule.id,
      category: rule.category,
      severity: rule.severity,
      title: rule.title,
      description: rule.description,
      recommendation: rule.recommendation,
      tags: rule.tags || [],
      line: hit.line ?? null,
      column: hit.column ?? null,
      snippet: String(hit.snippet ?? '').slice(0, 300),
      match: hit.match ?? null,
      matchLength: hit.matchLength ?? (hit.match ? String(hit.match).length : null),
    });
  };

  if (typeof rule.detect === 'function') {
    let hits = [];
    try {
      hits = rule.detect(file) || [];
    } catch {
      hits = [];
    }
    for (const hit of hits) push(hit);
    return findings;
  }

  if (rule.regex) {
    file.lines.forEach((line, i) => {
      for (const m of regexFind(line, rule.regex)) {
        push({
          line: i + 1,
          column: m.index + 1,
          snippet: line.trim().slice(0, 300),
          match: m[0],
          matchLength: m[0].length,
        });
      }
    });
  }

  return findings;
}

/**
 * @param {Array<{name?: string, content: string}>} inputFiles
 * @param {{source?: string}} meta
 */
export function scanFiles(inputFiles, meta = {}) {
  const files = inputFiles.map((input) => {
    const file = makeFile(String(input.name || 'untitled'), input.content ?? '');
    const findings = [];
    const seen = new Set();

    for (const rule of rules) {
      for (const finding of runRule(rule, file)) {
        const key = `${finding.ruleId}:${finding.line}:${finding.column}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push(finding);
      }
    }

    findings.sort(
      (a, b) =>
        (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9) ||
        (a.line ?? 0) - (b.line ?? 0),
    );

    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) if (counts[f.severity] != null) counts[f.severity] += 1;

    return {
      name: file.name,
      type: file.type,
      size: file.size,
      counts,
      findings,
    };
  });

  const all = files.flatMap((f) => f.findings);
  const summary = scoreFindings(all);

  return {
    scanId: randomUUID(),
    scannedAt: new Date().toISOString(),
    source: meta.source || 'upload',
    summary: {
      files: files.length,
      findings: all.length,
      ...summary,
    },
    files,
    findings: all,
  };
}
