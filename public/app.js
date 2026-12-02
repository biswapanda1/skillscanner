/* SkillScanner web UI */
const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

const state = {
  files: [],
  report: null,
  labels: {},
  fileIndex: 0,
  filter: 'all',
  annotations: true,
  wrap: true,
  onlyIssues: false,
};

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const BINARY = /\.(png|jpe?g|gif|webp|pdf|zip|gz|tgz|tar|exe|dll|so|dylib|woff2?|ttf|otf|mp4|mp3|wav|ico|bin)$/i;

init();

async function init() {
  wire();
  renderSamples();
  try {
    const res = await fetch('/api/rules');
    const data = await res.json();
    state.labels = data.categories || {};
    $('ruleCount').textContent = `${data.rules.length} rules`;
    $('ruleCount2').textContent = `(${data.rules.length})`;
    renderRules(data.rules);
  } catch {
    $('ruleCount').textContent = 'rules unavailable';
  }
}

function wire() {
  const dz = $('dropzone');
  const input = $('fileInput');

  dz.addEventListener('click', () => input.click());
  dz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', () => {
    addFiles([...input.files]);
    input.value = '';
  });

  ['dragenter', 'dragover'].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.add('drag');
    }),
  );
  ['dragleave', 'drop'].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
    }),
  );
  dz.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) addFiles([...e.dataTransfer.files]);
  });

  $('clearBtn').addEventListener('click', () => {
    state.files = [];
    state.report = null;
    renderFiles();
    $('results').hidden = true;
    $('results').innerHTML = '';
    document.querySelector('main').classList.remove('wide');
  });
  $('scanBtn').addEventListener('click', scan);

  const loadAll = $('loadAllBtn');
  if (loadAll) {
    loadAll.addEventListener('click', () => {
      const samples = window.SKILL_SAMPLES || [];
      samples.forEach(addSample);
      showNotice(`Loaded ${samples.length} samples — click “Scan files”.`);
    });
  }
}

/* ---------------- samples ---------------- */

function renderSamples() {
  const grid = $('sampleGrid');
  const samples = window.SKILL_SAMPLES || [];
  if (!grid || !samples.length) return;

    grid.innerHTML = samples
      .map(
        (s) => `<button class="sample-card" type="button" data-id="${esc(s.id)}" title="Load ${esc(s.file)}">
          <span class="sample-top">
            <span class="sample-title">${esc(s.title)}</span>
            <span class="grade-pill grade-${esc(s.expect)}" title="Expected grade">${esc(s.expect)}</span>
          </span>
          <span class="sample-file">${esc(s.file)}</span>
          <span class="sample-blurb">${esc(s.blurb)}</span>
          <span class="sample-tags">${(s.tags || [])
            .map((t) => `<span class="tag">${esc(t)}</span>`)
            .join('')}</span>
        </button>`,
      )
      .join('');

  const loadAll = $('loadAllBtn');
  if (loadAll) loadAll.textContent = `Load all ${samples.length}`;

  grid.querySelectorAll('.sample-card').forEach((card) =>
    card.addEventListener('click', () => {
      const sample = samples.find((s) => s.id === card.dataset.id);
      if (!sample) return;
      addSample(sample);
      showNotice(`Loaded ${sample.file} — click “Scan files”.`);
    }),
  );
}

function addSample(sample) {
  const existing = state.files.findIndex((f) => f.name === sample.file);
  const entry = { name: sample.file, content: sample.content };
  if (existing >= 0) state.files[existing] = entry;
  else state.files.push(entry);
  renderFiles();
}

async function addFiles(files) {
  const notes = [];
  for (const f of files) {
    if (BINARY.test(f.name)) {
      notes.push(`${f.name}: binary files are skipped`);
      continue;
    }
    if (f.size > 2 * 1024 * 1024) {
      notes.push(`${f.name}: too large (max 2 MB)`);
      continue;
    }
    try {
      const entry = { name: f.name, content: await f.text() };
      const existing = state.files.findIndex((s) => s.name === f.name);
      if (existing >= 0) state.files[existing] = entry;
      else state.files.push(entry);
    } catch {
      notes.push(`${f.name}: could not be read`);
    }
  }
  renderFiles();
  if (notes.length) showNotice(notes.join(' · '));
}

function renderFiles() {
  const list = $('fileList');
  list.innerHTML = state.files
    .map(
      (f, i) => `<li class="file-row">
        <span class="fname">${esc(f.name)}</span>
        <span class="fsize">${formatSize(f.content.length)}</span>
        <button class="icon-btn" data-i="${i}" title="Remove" type="button">×</button>
      </li>`,
    )
    .join('');
  list.querySelectorAll('.icon-btn').forEach((b) =>
    b.addEventListener('click', () => {
      state.files.splice(Number(b.dataset.i), 1);
      renderFiles();
    }),
  );
  $('scanBtn').disabled = state.files.length === 0;
}

async function scan() {
  if (!state.files.length) return;
  const btn = $('scanBtn');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Scanning…';
  hideNotice();
  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: state.files }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Scan failed');
    renderReport(data);
  } catch (err) {
    showNotice(err.message || 'Scan failed');
  } finally {
    btn.textContent = label;
    btn.disabled = state.files.length === 0;
  }
}

/* ---------------- report ---------------- */

function renderReport(report) {
  state.report = report;
  state.fileIndex = 0;
  state.filter = 'all';
  state.annotations = true;
  state.wrap = true;
  state.onlyIssues = false;

  // Attach original content to each report file (client already holds it).
  report.files.forEach((f, i) => {
    const src =
      state.files[i] && state.files[i].name === f.name ? state.files[i] : state.files.find((s) => s.name === f.name);
    f.content = src ? src.content : '';
  });

  const s = report.summary;
  const verdict = verdictFor(s.grade);
  const sevKeys = ['critical', 'high', 'medium', 'low'];

  const chips = sevKeys
    .map((k) => `<span class="chip ${k}"><span class="dot ${k}"></span>${s.bySeverity[k]} ${k}</span>`)
    .join('');

  const cats = Object.entries(s.byCategory || {}).sort((a, b) => b[1] - a[1]);
  const catLine = cats.map(([k, v]) => `${esc(state.labels[k] || k)} ${v}`).join(' · ');

  $('results').innerHTML = `
    <div class="summary-card">
      <div class="score-ring" style="--score:${s.score};--ring:${ringColor(s.grade)}">
        <div class="score-inner">
          <span class="score-num">${s.score}</span>
          <span class="score-grade">Grade ${esc(s.grade)}</span>
        </div>
      </div>
      <div class="summary-meta">
        <p class="verdict">${verdict.title}</p>
        <p class="verdict-sub">${verdict.sub}</p>
        <div class="sev-chips">${chips}</div>
        ${catLine ? `<div class="category-line">${catLine}</div>` : ''}
      </div>
    </div>

    <div class="workspace">
      <aside class="ws-rail ws-files">
        <div class="rail-title">Files</div>
        <div id="fileTabs"></div>
      </aside>

      <section class="ws-viewer">
        <div class="viewer-toolbar">
          <div class="file-title">
            <span class="fname" id="viewerName"></span>
            <span class="type-badge" id="viewerType"></span>
            <span class="meta" id="viewerMeta"></span>
          </div>
          <div class="controls">
            <div class="filters" id="viewerFilters">
              <button class="filter-btn active" data-sev="all" type="button">All</button>
              ${sevKeys
                .map((k) => `<button class="filter-btn" data-sev="${k}" type="button">${cap(k)}</button>`)
                .join('')}
            </div>
            <div class="toggles">
              <label class="toggle"><input type="checkbox" id="annToggle" checked /> Annotations</label>
              <label class="toggle"><input type="checkbox" id="wrapToggle" checked /> Wrap</label>
              <label class="toggle"><input type="checkbox" id="onlyToggle" /> Only issues</label>
            </div>
          </div>
        </div>
        <div class="code-scroll" id="codeScroll"></div>
      </section>

      <aside class="ws-rail ws-findings">
        <div class="rail-title">Findings</div>
        <div class="findings-summary">
          <h2 id="findingsCount"></h2>
          <div class="sev-chips" id="sevChips"></div>
        </div>
        <div id="findingRows"></div>
      </aside>
    </div>
  `;

  $('viewerFilters')
    .querySelectorAll('.filter-btn')
    .forEach((btn) =>
      btn.addEventListener('click', () => {
        $('viewerFilters').querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.filter = btn.dataset.sev;
        renderViewer();
      }),
    );

  $('annToggle').addEventListener('change', (e) => {
    state.annotations = e.target.checked;
    renderViewer();
  });
  $('wrapToggle').addEventListener('change', (e) => {
    state.wrap = e.target.checked;
    renderViewer();
  });
  $('onlyToggle').addEventListener('change', (e) => {
    state.onlyIssues = e.target.checked;
    renderViewer();
  });

  $('results').hidden = false;
  document.querySelector('main').classList.add('wide');
  renderViewer();
  $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderViewer() {
  const report = state.report;
  if (!report) return;
  const file = report.files[state.fileIndex];
  if (!file) return;

  const fileFindings = file.findings || [];
  const visible = fileFindings.filter((f) => state.filter === 'all' || f.severity === state.filter);

  // file tabs
  const tabs = $('fileTabs');
  if (tabs) {
    tabs.innerHTML = report.files
      .map((f, i) => {
        const count = f.findings.length;
        return `<button class="file-tab ${i === state.fileIndex ? 'active' : ''}" data-i="${i}" type="button" title="${esc(f.name)}">
          <span class="ft-name">${esc(f.name)}</span>
          <span class="ft-count ${count ? 'danger' : 'clean'}">${count || '✓'}</span>
        </button>`;
      })
      .join('');
    tabs.querySelectorAll('.file-tab').forEach((b) =>
      b.addEventListener('click', () => {
        state.fileIndex = Number(b.dataset.i);
        renderViewer();
      }),
    );
  }

  $('viewerName').textContent = file.name;
  $('viewerType').textContent = file.type;
  const lineCount = (file.content || '').split('\n').length;
  $('viewerMeta').textContent = `${lineCount} lines · ${fileFindings.length} finding(s)`;

  // group visible findings by line
  const byLine = new Map();
  for (const f of visible) {
    if (!byLine.has(f.line)) byLine.set(f.line, []);
    byLine.get(f.line).push(f);
  }
  for (const arr of byLine.values()) arr.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

  const scroll = $('codeScroll');

  if (!fileFindings.length) {
    scroll.innerHTML = `<div class="empty-state">✓ No issues detected in this file<small>Every line looks clean.</small></div>`;
  } else if (!visible.length) {
    scroll.innerHTML = `<div class="empty-state">No ${esc(state.filter)} findings in this file<small>Try a different filter.</small></div>`;
  } else {
    const lines = (file.content || '').split('\n');
    let html = '';
    lines.forEach((text, i) => {
      const line = i + 1;
      const fs = byLine.get(line) || [];
      const sev = fs[0]?.severity;
      const classes = ['line-block', fs.length ? 'has-issues' : '', sev ? `sev-${sev}` : ''].join(' ');
      html += `<div class="${classes}" data-line="${line}">`;
      html += `<div class="code-line">`;
      html += `<span class="ln">${line}</span>`;
      html += `<span class="marker">${fs.length ? `<span class="dot ${sev}"></span>` : ''}</span>`;
      html += `<code class="code">${highlightLine(text, fs)}</code>`;
      if (fs.length) html += `<span class="line-badge ${sev}">${fs.length} ${fs.length === 1 ? 'issue' : 'issues'}</span>`;
      html += `</div>`;
      if (fs.length) {
        html += `<div class="annotations">`;
        for (const f of fs) {
          html += `<div class="annotation sev-${f.severity}">
            <div class="ann-head">
              <span class="sev-badge ${f.severity}">${f.severity}</span>
              <span class="rule-title">${esc(f.title)}</span>
              <span class="rule-id">${esc(f.ruleId)}</span>
              ${f.column ? `<span class="ann-col">col ${f.column}</span>` : ''}
            </div>
            <p class="ann-desc">${esc(f.description)}</p>
            <p class="ann-fix"><strong>Fix:</strong> ${esc(f.recommendation)}</p>
          </div>`;
        }
        html += `</div>`;
      }
      html += `</div>`;
    });
    scroll.innerHTML = html;
  }

  scroll.classList.toggle('no-ann', !state.annotations);
  scroll.classList.toggle('wrap', state.wrap);
  scroll.classList.toggle('only-issues', state.onlyIssues);

  scroll.querySelectorAll('.line-block.has-issues .code-line').forEach((el) => {
    el.addEventListener('click', () => el.closest('.line-block').classList.toggle('ann-collapsed'));
  });

  // findings rail
  $('findingsCount').textContent = `${fileFindings.length} finding${fileFindings.length === 1 ? '' : 's'}`;
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of fileFindings) if (counts[f.severity] != null) counts[f.severity]++;
  $('sevChips').innerHTML = ['critical', 'high', 'medium', 'low']
    .filter((k) => counts[k])
    .map((k) => `<span class="chip ${k}">${counts[k]} ${k}</span>`)
    .join('');

  if (!fileFindings.length) {
    $('findingRows').innerHTML = `<div class="empty-state">✓ Clean</div>`;
  } else {
    $('findingRows').innerHTML = visible
      .slice()
      .sort((a, b) => a.line - b.line || SEV_ORDER[a.severity] - SEV_ORDER[b.severity])
      .map(
        (f) => `<button class="finding-row" data-line="${f.line}" type="button">
          <span class="dot ${f.severity}"></span>
          <span class="fr-body">
            <span class="fr-title">${esc(f.title)}</span>
            <span class="fr-meta">${esc(f.ruleId)}</span>
          </span>
          <span class="fr-line">L${f.line}</span>
        </button>`,
      )
      .join('');
    $('findingRows')
      .querySelectorAll('.finding-row')
      .forEach((b) => b.addEventListener('click', () => jumpTo(Number(b.dataset.line))));
  }
}

/** Render a code line, underlining the exact matched span(s) with severity colors. */
function highlightLine(text, findings) {
  const ranges = [];
  for (const f of findings) {
    const len = f.matchLength || (f.match ? String(f.match).length : 0);
    if (!len || !f.column) continue;
    const start = f.column - 1;
    const end = Math.min(text.length, start + len);
    if (start < 0 || start >= text.length || end <= start) continue;
    ranges.push({ start, end, severity: f.severity });
  }
  if (!ranges.length) return esc(text) || ' ';

  ranges.sort((a, b) => a.start - b.start || SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (!last || r.start > last.end) {
      merged.push({ ...r });
    } else {
      last.end = Math.max(last.end, r.end);
      if (SEV_ORDER[r.severity] < SEV_ORDER[last.severity]) last.severity = r.severity;
    }
  }

  let html = '';
  let pos = 0;
  for (const r of merged) {
    if (r.start > pos) html += esc(text.slice(pos, r.start));
    html += `<mark class="tok sev-${r.severity}">${esc(text.slice(r.start, r.end))}</mark>`;
    pos = r.end;
  }
  html += esc(text.slice(pos));
  return html || ' ';
}

function jumpTo(line) {
  const el = document.querySelector(`.line-block[data-line="${line}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1200);
}

/* ---------------- misc ---------------- */

function renderRules(rules) {
  $('rulesList').innerHTML = rules
    .map(
      (r) => `<div class="rule-item" title="${esc(r.description)}">
        <div class="rule-title"><span class="rule-sev ${r.severity}"></span>${esc(r.title)}</div>
        <div class="rule-cat">${esc(state.labels[r.category] || r.category)} · ${esc(r.severity)}</div>
      </div>`,
    )
    .join('');
}

function verdictFor(grade) {
  switch (grade) {
    case 'A':
      return { title: 'Looks clean', sub: 'No significant issues detected in the scanned artifacts.' };
    case 'B':
      return { title: 'Minor issues', sub: 'A few low-risk findings — review and clean up before publishing.' };
    case 'C':
      return { title: 'Needs review', sub: 'Moderate issues found. Address them before trusting this skill.' };
    case 'D':
      return { title: 'High risk', sub: 'Serious findings detected. Do not install or run until fixed.' };
    default:
      return { title: 'Critical risk', sub: 'Dangerous patterns detected. Treat this artifact as untrusted.' };
  }
}

function ringColor(grade) {
  if (grade === 'A' || grade === 'B') return 'var(--good)';
  if (grade === 'C') return 'var(--medium)';
  if (grade === 'D') return 'var(--high)';
  return 'var(--critical)';
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function showNotice(msg) {
  const n = $('notice');
  n.textContent = msg;
  n.hidden = false;
}

function hideNotice() {
  $('notice').hidden = true;
}
