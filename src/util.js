/**
 * Shared helpers for rules and the scanner.
 */

/** 1-based line number for a character index. */
export function lineOf(text, index) {
  if (index == null || index < 0) return null;
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** Return the first content-wide match for a regex, with location + snippet. */
export function firstMatch(file, regex) {
  const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
  const re = new RegExp(regex.source, flags);
  const m = re.exec(file.content);
  if (!m) return null;
  const line = lineOf(file.content, m.index);
  const lineStart = file.content.lastIndexOf('\n', Math.max(0, m.index - 1)) + 1;
  return {
    line,
    column: m.index - lineStart + 1,
    snippet: (file.lines[line - 1] || '').trim().slice(0, 300),
    match: m[0],
    matchLength: m[0].length,
  };
}

/** Locate a literal substring and return a finding-like hit for highlighting. */
export function locate(file, needle) {
  if (!needle) return null;
  const index = file.content.indexOf(needle);
  if (index < 0) return null;
  const line = lineOf(file.content, index);
  const lineStart = file.content.lastIndexOf('\n', Math.max(0, index - 1)) + 1;
  return {
    line,
    column: index - lineStart + 1,
    snippet: (file.lines[line - 1] || '').trim().slice(0, 300),
    match: needle,
    matchLength: needle.length,
  };
}

/**
 * Build a rule that fires on the first content-wide regex match.
 * `def` must include id, category, severity, title, description, recommendation, regex.
 */
export function singleRule(def) {
  const { regex, ...rest } = def;
  return {
    ...rest,
    detect(file) {
      const hit = firstMatch(file, regex);
      return hit ? [hit] : [];
    },
  };
}

/** Human label for a Unicode string, e.g. "U+200B". */
export function codepointLabel(s) {
  return Array.from(s)
    .map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'))
    .join(' ');
}
