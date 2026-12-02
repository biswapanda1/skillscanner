/**
 * Aggregate every rule set and expose a public catalog for the UI.
 */
import { rules as secrets } from './secrets.js';
import { rules as injection } from './injection.js';
import { rules as permissions } from './permissions.js';
import { rules as supplychain } from './supplychain.js';
import { rules as compliance } from './compliance.js';
import { rules as quality } from './quality.js';

export const CATEGORY_LABELS = {
  secrets: 'Secrets',
  injection: 'Prompt Injection',
  permissions: 'Permissions',
  supplychain: 'Supply Chain',
  compliance: 'Compliance',
  quality: 'Quality',
};

export const rules = [
  ...secrets,
  ...injection,
  ...permissions,
  ...supplychain,
  ...compliance,
  ...quality,
];

export const catalog = rules.map((r) => ({
  id: r.id,
  category: r.category,
  severity: r.severity,
  title: r.title,
  description: r.description,
  recommendation: r.recommendation,
  tags: r.tags || [],
}));
