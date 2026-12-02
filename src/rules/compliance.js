/**
 * Compliance & data-privacy detection (PII patterns).
 */
export const rules = [
  {
    id: 'comp-ssn',
    category: 'compliance',
    severity: 'high',
    title: 'Possible US Social Security Number',
    description: 'A value matching the SSN format was found. Shipping real SSNs violates most privacy regulations.',
    recommendation: 'Remove or redact the value. Never store real SSNs in skill artifacts.',
    tags: ['pii', 'privacy'],
    regex: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    id: 'comp-credit-card',
    category: 'compliance',
    severity: 'medium',
    title: 'Possible credit card number',
    description: 'A value matching a 16-digit card pattern was found. Card data is regulated (PCI-DSS).',
    recommendation: 'Remove or redact card numbers; use tokenized references instead.',
    tags: ['pii', 'pci'],
    regex: /\b(?:\d{4}[ -]?){3}\d{4}\b/g,
  },
  {
    id: 'comp-email',
    category: 'compliance',
    severity: 'low',
    title: 'Email address present',
    description: 'An email address was found, which may be personal data under GDPR/CCPA.',
    recommendation: 'Confirm the address is non-personal or intentionally public; otherwise redact it.',
    tags: ['pii', 'gdpr'],
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    id: 'comp-private-key-material',
    category: 'compliance',
    severity: 'high',
    title: 'Sensitive authentication material',
    description: 'The artifact contains content associated with authentication material or private credentials.',
    recommendation: 'Remove sensitive material and reference secrets via a secure store.',
    tags: ['privacy', 'credentials'],
    regex: /\b(?:BEGIN PRIVATE|BEGIN RSA|BEGIN EC|BEGIN OPENSSH|BEGIN PGP)\b/g,
  },
];
