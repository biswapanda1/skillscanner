/**
 * Risk scoring: convert a list of findings into a 0-100 score + letter grade.
 */

const WEIGHTS = { critical: 15, high: 8, medium: 3, low: 1, info: 0 };
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];

function gradeFor(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  if (score >= 40) return 'E';
  return 'F';
}

export function scoreFindings(findings) {
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  const byCategory = {};

  let penalty = 0;
  for (const f of findings) {
    if (!SEVERITIES.includes(f.severity)) continue;
    bySeverity[f.severity] += 1;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
    penalty += WEIGHTS[f.severity] ?? 0;
  }

  const score = Math.max(0, 100 - penalty);
  let grade = gradeFor(score);

  // A single critical finding should never leave the artifact looking "safe".
  if (bySeverity.critical > 0 && ['A', 'B', 'C'].includes(grade)) grade = 'D';

  return { score, grade, bySeverity, byCategory };
}
