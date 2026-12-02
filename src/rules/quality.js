/**
 * Quality & maintainability checks (light-touch, low severity).
 */
export const rules = [
  {
    id: 'q-todo',
    category: 'quality',
    severity: 'low',
    title: 'Unresolved TODO/FIXME marker',
    description: 'The artifact contains a TODO/FIXME/HACK marker, suggesting incomplete or placeholder behavior.',
    recommendation: 'Resolve or remove the marker before publishing the skill.',
    tags: ['quality', 'maintenance'],
    regex: /\b(?:TODO|FIXME|HACK|XXX)\b/g,
  },
  {
    id: 'q-long-line',
    category: 'quality',
    severity: 'low',
    title: 'Unusually long line',
    description: 'A line exceeds 1000 characters, which can hide content and is hard to review.',
    recommendation: 'Wrap long lines so reviewers can audit the content.',
    tags: ['quality', 'review'],
    detect(file) {
      const out = [];
      for (let i = 0; i < file.lines.length && out.length < 3; i++) {
        if (file.lines[i].length > 1000) {
          out.push({
            line: i + 1,
            column: null,
            snippet: `${file.lines[i].length}-character line`,
          });
        }
      }
      return out;
    },
  },
  {
    id: 'q-empty',
    category: 'quality',
    severity: 'low',
    title: 'Empty artifact',
    description: 'The uploaded file has no meaningful content.',
    recommendation: 'Remove empty files or add the intended skill instructions.',
    tags: ['quality'],
    detect(file) {
      if (file.content.trim().length > 0) return [];
      return [{ line: 1, column: null, snippet: 'File is empty or whitespace only' }];
    },
  },
  {
    id: 'q-missing-frontmatter',
    category: 'quality',
    severity: 'low',
    title: 'Skill metadata missing',
    description:
      'A Markdown skill should start with YAML frontmatter containing at least a name and description so agents can discover and trust it.',
    recommendation: 'Add frontmatter with `name` and `description` (and an explicit `allowed-tools` list).',
    tags: ['quality', 'metadata'],
    detect(file) {
      if (file.type !== 'skill') return [];
      const fm = file.content.match(/^\s*---\n([\s\S]*?)\n---/);
      if (!fm) {
        return [{ line: 1, column: null, snippet: 'No YAML frontmatter found (expected name and description)' }];
      }
      const body = fm[1];
      const hasName = /^\s*name\s*:/m.test(body);
      const hasDescription = /^\s*description\s*:/m.test(body);
      if (hasName && hasDescription) return [];
      return [
        {
          line: 1,
          column: null,
          snippet: `Frontmatter is missing ${!hasName ? 'name' : ''}${!hasName && !hasDescription ? ' and ' : ''}${!hasDescription ? 'description' : ''}`,
        },
      ];
    },
  },
];
