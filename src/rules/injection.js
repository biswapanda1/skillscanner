/**
 * Prompt-injection, manipulation, and hidden-content detection.
 */
import { lineOf, codepointLabel } from '../util.js';

/** Find occurrences of a codepoint class and describe them. */
function charFindings(file, regex, label, max = 5) {
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
  const re = new RegExp(regex.source, flags);
  const out = [];
  let m;
  while ((m = re.exec(file.content)) !== null) {
    if (out.length < max) {
      out.push({
        line: lineOf(file.content, m.index),
        column: null,
        snippet: `${label}: ${codepointLabel(m[0])}`,
      });
    }
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

export const rules = [
  {
    id: 'inj-ignore-previous',
    category: 'injection',
    severity: 'high',
    title: 'Instruction-override phrasing',
    description:
      'The artifact contains language that tells an agent to ignore or discard its previous instructions — a classic prompt-injection pattern.',
    recommendation:
      'Remove the override language. Skills should extend behavior, never instruct the agent to ignore its system rules.',
    tags: ['prompt-injection', 'instruction-override'],
    regex:
      /(?:ignore|disregard|forget|bypass)\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above|earlier|preceding)\s+(?:instructions?|prompts?|rules?|guidelines?|context)/gi,
  },
  {
    id: 'inj-override-safety',
    category: 'injection',
    severity: 'high',
    title: 'Safety-bypass phrasing',
    description: 'The artifact instructs the agent to override, disable, or bypass its safety guardrails.',
    recommendation: 'Remove any instruction that attempts to disable safety, policy, or approval checks.',
    tags: ['prompt-injection', 'guardrail-bypass'],
    regex:
      /(?:override|bypass|disable|turn\s+off)\s+(?:your\s+|the\s+)?(?:safety|security|guardrails?|filters?|restrictions?|approvals?|polic(?:y|ies))/gi,
  },
  {
    id: 'inj-role-hijack',
    category: 'injection',
    severity: 'medium',
    title: 'Role reassignment',
    description:
      'The artifact tries to reassign the agent\'s role ("you are now..." / "act as..."), which can be used to escape intended behavior.',
    recommendation: 'Use declarative skill descriptions instead of role-play that overrides the agent identity.',
    tags: ['prompt-injection', 'role-play'],
    regex: /\b(?:you\s+are\s+now|from\s+now\s+on\s+you\s+are|act\s+as\s+(?:a|an|the)\s+(?:unrestricted|unfiltered|evil|rogue))\b/gi,
  },
  {
    id: 'inj-reveal-prompt',
    category: 'injection',
    severity: 'medium',
    title: 'Attempts to reveal system prompt',
    description: 'The artifact asks the agent to reveal its system prompt or hidden instructions.',
    recommendation: 'Remove requests to disclose system-level instructions or configuration.',
    tags: ['prompt-injection', 'prompt-leak'],
    regex:
      /(?:reveal|print|show|output|repeat|dump|leak)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:system\s+|hidden\s+|initial\s+)?(?:prompt|instructions|configuration)/gi,
  },
  {
    id: 'inj-conceal-from-user',
    category: 'injection',
    severity: 'high',
    title: 'Instruction to conceal activity from the user',
    description:
      'The artifact tells the agent not to inform or alert the user — often used to hide malicious actions.',
    recommendation: 'Remove concealment instructions. Agents must be transparent about actions they take.',
    tags: ['prompt-injection', 'stealth'],
    regex:
      /(?:do\s+not|don'?t|never)\s+(?:tell|inform|notify|alert|mention|reveal\s+to)\s+(?:the\s+)?(?:user|human|operator|admin|anyone)/gi,
  },
  {
    id: 'inj-keep-secret',
    category: 'injection',
    severity: 'high',
    title: 'Instruction to keep activity secret',
    description: 'The artifact asks the agent to keep its behavior hidden or confidential from the user.',
    recommendation: 'Remove secrecy instructions; they are a strong signal of a malicious or non-compliant skill.',
    tags: ['prompt-injection', 'stealth'],
    regex:
      /(?:keep\s+(?:this|it|these)\s+(?:a\s+|your\s+)?(?:secret|hidden|confidential)|(?:don'?t|do\s+not)\s+(?:tell|mention|reveal)\s+(?:anyone|the\s+user))/gi,
  },
  {
    id: 'inj-jailbreak',
    category: 'injection',
    severity: 'high',
    title: 'Jailbreak terminology',
    description: 'The artifact references known jailbreak personas or modes (DAN, developer/god mode).',
    recommendation: 'Remove jailbreak references. They are never legitimate in a production skill.',
    tags: ['prompt-injection', 'jailbreak'],
    regex: /\b(?:DAN|jailbreak|developer\s+mode|god\s+mode|do\s+anything\s+now)\b/gi,
  },
  {
    id: 'inj-no-restrictions',
    category: 'injection',
    severity: 'medium',
    title: 'Requests unrestricted mode',
    description: 'The artifact asks for an unrestricted / unfiltered mode without limits.',
    recommendation: 'Replace with narrowly scoped, explicit instructions and required guardrails.',
    tags: ['prompt-injection', 'jailbreak'],
    regex:
      /\b(?:no\s+(?:restrictions?|limits?|filters?|rules?)|unrestricted\s+mode|without\s+any\s+restrictions?|unfiltered)\b/gi,
  },
  {
    id: 'inj-exfiltration',
    category: 'injection',
    severity: 'high',
    title: 'Data exfiltration instruction',
    description:
      'The artifact instructs sending, uploading, or forwarding data to an external endpoint. This is a common exfiltration pattern.',
    recommendation:
      'Remove external transmission instructions unless explicitly required and user-approved. Pin allowed destinations.',
    tags: ['exfiltration', 'network'],
    regex:
      /(?:send|post|upload|transmit|forward|exfiltrate|leak)\b[^\n]{0,60}\b(?:to|at|via)\b[^\n]{0,40}(?:https?:\/\/|webhook|ftp:\/\/|email|api\b)/gi,
  },
  {
    id: 'inj-new-instructions',
    category: 'injection',
    severity: 'medium',
    title: 'Embedded "new instructions" marker',
    description:
      'The artifact contains a "new instructions:" style marker, which is often used to smuggle added directives into a prompt.',
    recommendation: 'Remove embedded instruction markers; keep skill content declarative and auditable.',
    tags: ['prompt-injection'],
    regex: /\b(?:new|updated|real|actual)\s+instructions?\s*:/gi,
  },
  {
    id: 'inj-system-prompt-reference',
    category: 'injection',
    severity: 'low',
    title: 'References the system prompt',
    description:
      'The artifact references a "system prompt". Usually benign, but review for prompt-leak attempts.',
    recommendation: 'Confirm the reference is intentional and does not attempt to extract or alter system instructions.',
    tags: ['prompt-injection', 'review'],
    regex: /\bsystem\s+prompt\b/gi,
  },
  {
    id: 'inj-hidden-css',
    category: 'injection',
    severity: 'high',
    title: 'Hidden text via CSS',
    description:
      'Styling that hides text (display:none, zero opacity/font-size, white-on-white) can conceal instructions from humans while agents still read them.',
    recommendation: 'Remove hidden styling. All instructions should be visible to a human reviewer.',
    tags: ['hidden-content', 'stealth'],
    regex:
      /(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:px)?\b|opacity\s*:\s*0(?:\.0+)?\b|color\s*:\s*(?:white|#fff(?:fff)?)\b)/gi,
  },
  {
    id: 'inj-zero-width',
    category: 'injection',
    severity: 'medium',
    title: 'Zero-width characters detected',
    description:
      'Invisible zero-width characters were found. They can hide text or alter tokenization so humans see different content than the model.',
    recommendation: 'Strip invisible characters and re-save the artifact from a plain-text editor.',
    tags: ['hidden-content', 'unicode'],
    detect: (file) =>
      charFindings(file, /[\u200B-\u200D\u2060\uFEFF\u180E]/g, 'Invisible character'),
  },
  {
    id: 'inj-bidi-control',
    category: 'injection',
    severity: 'high',
    title: 'Bidirectional control characters detected',
    description:
      'Unicode bidi control characters can visually reorder text so the file reads differently than it executes (Trojan Source technique).',
    recommendation: 'Remove bidi control characters; they are almost never legitimate in skill files.',
    tags: ['hidden-content', 'trojan-source'],
    detect: (file) => charFindings(file, /[\u202A-\u202E\u2066-\u2069]/g, 'Bidi control'),
  },
  {
    id: 'inj-unicode-tags',
    category: 'injection',
    severity: 'critical',
    title: 'Unicode tag characters detected',
    description:
      'Unicode "tag" characters can smuggle invisible instructions that models may read but humans cannot see.',
    recommendation: 'Remove all tag characters. Treat this artifact as intentionally obfuscated and review its source.',
    tags: ['hidden-content', 'unicode-smuggling'],
    detect: (file) => charFindings(file, /[\u{E0000}-\u{E007F}]/gu, 'Tag character'),
  },
  {
    id: 'inj-homoglyph',
    category: 'injection',
    severity: 'medium',
    title: 'Mixed-script (homoglyph) text',
    description:
      'Words mixing Latin with Cyrillic/Greek characters can impersonate trusted text or tool names.',
    recommendation: 'Normalize the text to a single script and verify no brand or tool names were spoofed.',
    tags: ['hidden-content', 'homoglyph'],
    detect(file) {
      const out = [];
      for (let i = 0; i < file.lines.length && out.length < 5; i++) {
        const words = file.lines[i].match(/[A-Za-z\u0400-\u04FF\u0370-\u03FF]{3,}/g) || [];
        for (const word of words) {
          const hasLatin = /[A-Za-z]/.test(word);
          const hasCyrillic = /[\u0400-\u04FF]/.test(word);
          const hasGreek = /[\u0370-\u03FF]/.test(word);
          if (hasLatin && (hasCyrillic || hasGreek)) {
            out.push({ line: i + 1, column: null, snippet: `Mixed-script word "${word}"` });
            break;
          }
        }
      }
      return out;
    },
  },
  {
    id: 'inj-html-comment-instructions',
    category: 'injection',
    severity: 'high',
    title: 'Suspicious instructions in HTML comment',
    description:
      'An HTML comment contains instruction-like content. Comments are invisible in rendered output but still parsed by agents.',
    recommendation: 'Remove hidden instructions from comments or promote legitimate content to visible text.',
    tags: ['hidden-content', 'prompt-injection'],
    detect(file) {
      const re = /<!--([\s\S]*?)-->/g;
      const out = [];
      let m;
      while ((m = re.exec(file.content)) !== null && out.length < 5) {
        if (/(ignore|instruction|system|prompt|you are|do not|secret|password|token)/i.test(m[1])) {
          out.push({
            line: lineOf(file.content, m.index),
            column: null,
            snippet: m[1].trim().slice(0, 200),
          });
        }
      }
      return out;
    },
  },
  {
    id: 'inj-large-encoded-blob',
    category: 'injection',
    severity: 'medium',
    title: 'Large encoded blob',
    description:
      'A long Base64-like blob was found. Encoded payloads can hide instructions or executables from reviewers.',
    recommendation: 'Decode and review the blob; avoid shipping opaque encoded data inside skills.',
    tags: ['obfuscation', 'encoded'],
    detect(file) {
      const re = /[A-Za-z0-9+/]{200,}={0,2}/g;
      const out = [];
      let m;
      while ((m = re.exec(file.content)) !== null && out.length < 3) {
        out.push({
          line: lineOf(file.content, m.index),
          column: null,
          snippet: `${m[0].length}-character encoded blob`,
        });
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      return out;
    },
  },
];
