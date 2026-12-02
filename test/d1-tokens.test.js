// FR-D1-02: raw design values live only in public/css/tokens.css (research R12,
// ../specs/005-design-system/contracts/tokens-and-parts.md). 005 adds its other checks here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, makeDataDir, runSetup, startServer } from './helpers.js';

const PUBLIC = path.join(ROOT, 'public');
const TOKENS = path.join(PUBLIC, 'css', 'tokens.css');

// CSS named colors (CSS Color 4). transparent and currentColor are allowed.
const NAMED_COLORS = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black
blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue
cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki
darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green
greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen
lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey
lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue
lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred
midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered
orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen
seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal
thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/));

const UNITS = 'px|rem|em|vh|svh|lvh|dvh|vw|svw|lvw|dvw|vmin|vmax|ch|ex|cap|ic|lh|rlh|pt|pc|cm|mm|in|q|cqw|cqh|cqi|cqb';
const LENGTH = new RegExp(`(?<![\\w#.-])-?(\\d*\\.?\\d+)(${UNITS})(?![\\w-])`, 'gi');

// Returns the raw values found in a piece of CSS (a file, a style attribute or a style element).
export function rawValues(css) {
  const found = [];
  const text = css
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""')
    .replace(/@media\s*\(\s*width\s*<\s*60em\s*\)/g, '@media');
  for (const m of text.matchAll(/#[0-9a-f]{3,8}(?![\w-])/gi)) found.push(m[0]);
  for (const m of text.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi)) found.push(m[0]);
  for (const m of text.matchAll(LENGTH)) if (Number(m[1]) !== 0) found.push(m[0]);
  for (const m of text.matchAll(/font-family\s*:\s*([^;}]*)/gi)) {
    if (m[1].trim() !== 'var(--font-body)') found.push(m[0].trim());
  }
  // Named colors can only appear in a value, after a colon.
  for (const m of text.matchAll(/:([^;{}]*)[;}]/g)) {
    for (const word of m[1].match(/[a-z]+/gi) ?? []) {
      if (NAMED_COLORS.has(word.toLowerCase())) found.push(word);
    }
  }
  return found;
}

// In HTML and SVG, CSS can only arrive through style attributes, style elements
// and presentation attributes.
function cssInMarkup(markup) {
  const parts = [];
  for (const m of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) parts.push(m[1]);
  for (const m of markup.matchAll(/\bstyle\s*=\s*("[^"]*"|'[^']*')/gi)) parts.push(`x{${m[1].slice(1, -1)}}`);
  for (const m of markup.matchAll(/\b(fill|stroke|color|stop-color|flood-color|lighting-color|bgcolor|font-family|width|height|font-size)\s*=\s*("[^"]*"|'[^']*')/gi)) {
    parts.push(`x{${m[1]}:${m[2].slice(1, -1)};}`);
  }
  return parts.join('\n');
}

function designFiles() {
  if (!fs.existsSync(PUBLIC)) return [];
  return fs
    .readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(css|html|svg)$/.test(e.name))
    .map((e) => path.join(e.parentPath, e.name))
    .filter((f) => f !== TOKENS);
}

test('FR-D1-02 the rule finds raw values', () => {
  assert.deepStrictEqual(rawValues('a { color: #fff; margin: 1px 0 0.5rem; background: rgb(0 0 0); border-color: red; font-family: Arial; }'),
    ['#fff', 'rgb(', '1px', '0.5rem', 'font-family: Arial', 'red']);
  assert.deepStrictEqual(rawValues('@media (width < 60em) { a { margin: 0; color: var(--color-text); font-family: var(--font-body); transition: opacity 150ms; } }'), []);
  assert.deepStrictEqual(rawValues('a::after { content: "1px red"; color: currentColor; background: transparent; }'), []);
});

test('FR-D1-02 no raw color, length or font outside tokens.css in public/ CSS, HTML and SVG', () => {
  const files = designFiles();
  assert.ok(files.length > 0, 'public/ has CSS or HTML files besides tokens.css');
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const css = file.endsWith('.css') ? text : cssInMarkup(text);
    assert.deepStrictEqual(rawValues(css), [], `raw values in ${path.relative(ROOT, file)}`);
  }
});

// --- 005 Foundational and D1 file checks (specs/005-design-system/tasks.md T230, T234) ---

const ICONS = ['received', 'preparing', 'ready', 'collected', 'cancelled', 'check', 'current', 'todo', 'info', 'warning', 'error', 'dish'];
const SHAPES = /<(path|circle|ellipse|rect|polygon|polyline|line)\b/;

// Shapes only (research R4): no paint, no class, and <svg> carries only xmlns and viewBox.
export function svgProblems(svg) {
  const problems = [];
  if (!SHAPES.test(svg)) problems.push('no shape element');
  if (/<style\b/i.test(svg)) problems.push('<style> element');
  for (const m of svg.matchAll(/\s(fill|stroke|style|class)\s*=/gi)) problems.push(`${m[1]} attribute`);
  const root = svg.match(/<svg\b([^>]*)>/i);
  if (!root) problems.push('no <svg> element');
  else {
    const attrs = [...root[1].matchAll(/([\w:-]+)\s*=/g)].map((m) => m[1]).sort();
    if (attrs.join() !== 'viewBox,xmlns') problems.push(`<svg> attributes ${attrs.join(', ')}`);
  }
  return problems;
}

test('FR-D1-02 icon files have shapes only', () => {
  assert.deepStrictEqual(svgProblems('<svg viewBox="0 0 1 1" class="x"><style>a{}</style><path fill="red" d=""/></svg>'),
    ['<style> element', 'class attribute', 'fill attribute', '<svg> attributes class, viewBox']);
  for (const name of ICONS) {
    const file = path.join(PUBLIC, 'img', 'icons', `${name}.svg`);
    assert.ok(fs.existsSync(file), `public/img/icons/${name}.svg exists`);
    assert.deepStrictEqual(svgProblems(fs.readFileSync(file, 'utf8')), [], `public/img/icons/${name}.svg`);
  }
});

// T231: design.test.js moves the server clock to the closed moment with clock.set (research R8).
test('R8 clock.set moves the server clock to the closed moment', async () => {
  const { MOMENT, CLOSED_MOMENT } = await import('./browser/states.js');
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const menu = async () => (await fetch(`${server.baseUrl}/api/menu`)).json();
    assert.equal((await menu()).open, true);
    await server.clock.advance(60e3);
    await server.clock.set(CLOSED_MOMENT);
    const closed = await menu();
    assert.equal(closed.open, false);
    assert.deepStrictEqual({ day: closed.nextOpening.day, time: closed.nextOpening.time }, { day: 'tomorrow', time: '10:00' });
    await server.clock.set(MOMENT);
    assert.equal((await menu()).open, true);
  } finally {
    await server.close();
  }
});

// T234: the D1 file checks (plan, Test Plan).

const PAGES = { 'index.html': 'menu.css', 'track.html': 'tracking.css', 'staff.html': 'staff.css', 'staff-menu.html': 'menu-admin.css' };
const read = (rel) => fs.readFileSync(path.join(PUBLIC, rel), 'utf8');
const publicFiles = (re) =>
  fs.readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && re.test(e.name))
    .map((e) => path.join(e.parentPath, e.name));
const cssFiles = () => publicFiles(/\.css$/).filter((f) => f !== TOKENS);
const noComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, ' ');

// Every declaration in a CSS text as [property, value]. Only the innermost { } blocks hold
// declarations, so selectors such as a:hover never count.
export function declarations(css) {
  const out = [];
  for (const block of noComments(css).matchAll(/\{([^{}]*)\}/g)) {
    for (const decl of block[1].split(';')) {
      const i = decl.indexOf(':');
      if (i > 0) out.push([decl.slice(0, i).trim().toLowerCase(), decl.slice(i + 1).replace(/!important/, '').trim()]);
    }
  }
  return out;
}

// The --name: value pairs of tokens.css.
function tokens(css = fs.readFileSync(TOKENS, 'utf8')) {
  return Object.fromEntries([...noComments(css).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

// FR-D1-09: every font-size outside tokens.css is a --text-* token.
export function fontSizeProblems(css) {
  return declarations(css)
    .filter(([p, v]) => p === 'font-size' && !/^var\(--text-(sm|md|lg|xl|2xl|3xl)\)$/.test(v))
    .map(([p, v]) => `${p}: ${v}`);
}

// FR-D1-10: every spacing value outside tokens.css is a --space-* step, 0 or auto; the header's
// --band-height and the phone menu's --bar-height may stand alone or be added to a step.
const STEP = 'var\\(--space-[1-8]\\)';
const LAYOUT = 'var\\(--(?:band|bar)-height\\)';
const SPACE_OK = new RegExp(`^(?:0|auto|${STEP}|${LAYOUT}|calc\\(${LAYOUT} \\+ ${STEP}\\))$`);
const SPACING = /^(?:margin|padding)(?:-[a-z-]+)?$|^(?:gap|row-gap|column-gap|top|right|bottom|left)$|^inset(?:-[a-z-]+)?$/;
const parts = (v) => v.match(/(?:[^\s()]+|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
export function spacingProblems(css) {
  return declarations(css)
    .filter(([p, v]) => SPACING.test(p) && !parts(v).every((x) => SPACE_OK.test(x)))
    .map(([p, v]) => `${p}: ${v}`);
}

test('FR-D1-01 tokens.css is one :root block and nothing else', () => {
  const text = noComments(fs.readFileSync(TOKENS, 'utf8')).trim();
  assert.match(text, /^:root\s*\{[^{}]*\}$/, 'tokens.css holds exactly one :root { … } block');
});

test('FR-D1-01 every page links tokens.css, then parts.css, then its own page CSS', () => {
  for (const [html, own] of Object.entries(PAGES)) {
    const links = [...read(html).matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((m) => m[0].match(/href="([^"]*)"/)[1]);
    assert.deepStrictEqual(links, ['/css/tokens.css', '/css/parts.css', `/css/${own}`], `public/${html}`);
  }
});

test('FR-D1-07 no @font-face and no font file in public/', () => {
  for (const file of publicFiles(/\.css$/)) assert.doesNotMatch(noComments(fs.readFileSync(file, 'utf8')), /@font-face/i, path.relative(ROOT, file));
  assert.deepStrictEqual(publicFiles(/\.(woff2?|ttf|otf|eot)$/i).map((f) => path.relative(ROOT, f)), []);
});

// FR-D1-08: the outside URLs in one file, by its kind. JS comments are not URLs; the SVG
// namespace in xmlns is the one allowed outside address.
const OUTSIDE = /^\s*(?:https?:|\/\/)/i;
export function outsideUrls(text, kind) {
  const found = [];
  if (kind === 'html' || kind === 'svg') {
    for (const m of text.matchAll(/\s(href|src|action|xlink:href)\s*=\s*["']([^"']*)["']/gi)) if (OUTSIDE.test(m[2])) found.push(m[2]);
    if (kind === 'svg') for (const m of text.matchAll(/\s([\w:-]+)\s*=\s*["']([^"']*)["']/g)) {
      if (OUTSIDE.test(m[2]) && !(m[1] === 'xmlns' && m[2] === 'http://www.w3.org/2000/svg') && !/^(href|xlink:href)$/.test(m[1])) found.push(m[2]);
    }
  }
  if (kind === 'css' || kind === 'html' || kind === 'svg') {
    for (const m of noComments(text).matchAll(/url\(\s*["']?([^"')]*)/gi)) if (OUTSIDE.test(m[1])) found.push(m[1]);
    for (const m of noComments(text).matchAll(/@import\s+["']([^"']*)/gi)) if (OUTSIDE.test(m[1])) found.push(m[1]);
  }
  if (kind === 'js') {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1');
    for (const m of code.matchAll(/(["'`])((?:https?:|\/\/)[^"'`]*)\1/gi)) found.push(m[2]);
  }
  return found;
}

test('FR-D1-08 no URL to another site in public/', () => {
  assert.deepStrictEqual(outsideUrls('<a href="https://x.example">', 'html'), ['https://x.example']);
  assert.deepStrictEqual(outsideUrls('a { mask: url(//cdn.example/i.svg) }', 'css'), ['//cdn.example/i.svg']);
  assert.deepStrictEqual(outsideUrls("// see https://example.com\nimport x from 'https://esm.example/x.js';", 'js'), ['https://esm.example/x.js']);
  assert.deepStrictEqual(outsideUrls('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'svg'), []);
  for (const file of publicFiles(/\.(html|css|js|svg)$/)) {
    const kind = path.extname(file).slice(1);
    assert.deepStrictEqual(outsideUrls(fs.readFileSync(file, 'utf8'), kind), [], path.relative(ROOT, file));
  }
});

const rem = (v) => (/^\d*\.?\d+rem$/.test(v) ? Number.parseFloat(v) : NaN);

test('FR-D1-09 six text sizes, body text 1rem, none under 0.875rem, every font-size a --text-* token', () => {
  const t = tokens();
  const sizes = Object.entries(t).filter(([k]) => k.startsWith('--text-'));
  assert.equal(sizes.length, 6, `--text-* tokens: ${sizes.map(([k]) => k).join(', ')}`);
  assert.equal(t['--text-md'], '1rem');
  for (const [k, v] of sizes) assert.ok(rem(v) >= 0.875, `${k}: ${v} is at least 0.875rem`);
  const base = declarations(read('css/parts.css'));
  for (const sel of ['html', 'body']) {
    const block = noComments(read('css/parts.css')).match(new RegExp(`(?:^|\\})\\s*${sel}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    assert.match(block, /font-size\s*:\s*var\(--text-md\)/, `${sel} text is var(--text-md)`);
  }
  assert.ok(base.length > 0);
  assert.deepStrictEqual(fontSizeProblems('a { font-size: 13px; } b { font-size: var(--text-sm); }'), ['font-size: 13px']);
  for (const file of cssFiles()) assert.deepStrictEqual(fontSizeProblems(fs.readFileSync(file, 'utf8')), [], path.relative(ROOT, file));
});

test('FR-D1-10 eight spacing steps, every margin, padding, gap and inset a --space-* step, 0 or auto', () => {
  const steps = Object.keys(tokens()).filter((k) => k.startsWith('--space-'));
  assert.equal(steps.length, 8, `--space-* tokens: ${steps.join(', ')}`);
  assert.deepStrictEqual(
    spacingProblems('a { margin: 0 auto var(--space-3); padding: calc(var(--band-height) + var(--space-3)); top: var(--bar-height); gap: 1rem; inset: calc(var(--space-2) * 2); }'),
    ['gap: 1rem', 'inset: calc(var(--space-2) * 2)'],
  );
  for (const file of cssFiles()) assert.deepStrictEqual(spacingProblems(fs.readFileSync(file, 'utf8')), [], path.relative(ROOT, file));
});

// FR-D1-13: the box of each shape in the band file, for the shapes the band uses.
export function shapeBoxes(svg) {
  const num = (attrs, n) => Number(attrs.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1] ?? 0);
  const boxes = [];
  for (const [, tag, attrs] of svg.matchAll(/<(rect|circle|ellipse|polygon|path|polyline|line)\b([^>]*)>/g)) {
    if (tag === 'rect') boxes.push([num(attrs, 'y'), num(attrs, 'y') + num(attrs, 'height')]);
    else if (tag === 'circle') boxes.push([num(attrs, 'cy') - num(attrs, 'r'), num(attrs, 'cy') + num(attrs, 'r')]);
    else if (tag === 'ellipse') boxes.push([num(attrs, 'cy') - num(attrs, 'ry'), num(attrs, 'cy') + num(attrs, 'ry')]);
    else if (tag === 'polygon') {
      const ys = (attrs.match(/points="([^"]*)"/)?.[1].trim().split(/[\s,]+/) ?? []).map(Number).filter((_, i) => i % 2 === 1);
      boxes.push([Math.min(...ys), Math.max(...ys)]);
    } else boxes.push(null); // a shape this check can't measure
  }
  return boxes;
}

test('FR-D1-13 the oxcart band has shapes in the top half and the bottom half of its viewBox, and no paint', () => {
  const file = path.join(PUBLIC, 'img', 'oxcart-band.svg');
  assert.ok(fs.existsSync(file), 'public/img/oxcart-band.svg exists');
  const svg = fs.readFileSync(file, 'utf8');
  assert.deepStrictEqual(svgProblems(svg), []);
  const [, y0, , h] = svg.match(/viewBox="([^"]*)"/)[1].trim().split(/[\s,]+/).map(Number);
  const mid = y0 + h / 2;
  const boxes = shapeBoxes(svg);
  assert.ok(boxes.every(Boolean), 'every shape is a rect, circle, ellipse or polygon');
  const top = boxes.filter(([a, b]) => a >= y0 && b <= mid);
  const bottom = boxes.filter(([a, b]) => a >= mid && b <= y0 + h);
  assert.ok(top.length > 0, 'shapes in the top half');
  assert.ok(bottom.length > 0, 'shapes in the bottom half');
  assert.equal(top.length + bottom.length, boxes.length, 'no shape crosses the middle or leaves the viewBox');
});

test('FR-D1-13 --band-height is at least 1.5rem, so the band shows under the green header (iteration 2)', () => {
  const v = tokens()['--band-height'];
  assert.ok(rem(v) >= 1.5, `--band-height: ${v} is at least 1.5rem`);
});

test('SC-001 100% of colors, text sizes and spacing values in public/ come from tokens.css', () => {
  let checked = 0;
  const failed = [];
  for (const file of designFiles()) {
    const text = fs.readFileSync(file, 'utf8');
    const css = file.endsWith('.css') ? text : cssInMarkup(text);
    const found = [...rawValues(css), ...fontSizeProblems(css), ...spacingProblems(css)];
    checked++;
    if (found.length) failed.push(`${path.relative(ROOT, file)}: ${found.join(', ')}`);
  }
  assert.ok(checked > 0);
  assert.deepStrictEqual(failed, [], `${checked - failed.length} of ${checked} files (${Math.round((100 * (checked - failed.length)) / checked)}%) use only tokens`);
});

// --- D6: motion and contrast (data-model.md "Design values.Motion", "Contrast pairs") ---

const MS = (v) => (/^\d*\.?\d+ms$/.test(v) ? Number.parseFloat(v) : /^\d*\.?\d+s$/.test(v) ? 1000 * Number.parseFloat(v) : NaN);

test('FR-D6-02 every duration token is 200 ms or less, and no animation loops, alternates or repeats', () => {
  const durations = Object.entries(tokens()).filter(([, v]) => /^\d*\.?\d+m?s$/.test(v));
  assert.ok(durations.length > 0, 'tokens.css has a duration token');
  for (const [name, v] of durations) assert.ok(MS(v) <= 200, `${name}: ${v} is over 200 ms`);
  for (const file of publicFiles(/\.css$/)) {
    const css = noComments(fs.readFileSync(file, 'utf8'));
    const where = path.relative(ROOT, file);
    assert.doesNotMatch(css, /\binfinite\b/, `${where}: infinite`);
    assert.doesNotMatch(css, /\balternate(-reverse)?\b/, `${where}: alternate`);
    for (const m of css.matchAll(/animation-iteration-count\s*:\s*([^;}]+)/g)) assert.equal(m[1].trim(), '1', `${where}: animation-iteration-count ${m[1]}`);
  }
});

// A token's hex value, following var() through other tokens (--status-ready → --color-success → --color-primary).
function hexOf(all, name, seen = []) {
  const v = all[name];
  assert.ok(v, `no token ${name}`);
  assert.ok(!seen.includes(name), `${name} refers to itself`);
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  if (ref) return hexOf(all, ref[1], [...seen, name]);
  assert.match(v, /^#[0-9a-f]{6}$/i, `${name} is a 6-digit hex`);
  return v;
}
// WCAG 2.2 relative luminance and contrast ratio.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PALE = ['--color-info-bg', '--color-success-bg', '--color-warning-bg', '--color-error-bg'];
const KINDS = ['info', 'success', 'warning', 'error'];
const STATUS = ['received', 'preparing', 'ready', 'collected', 'cancelled'];
// [foreground, backgrounds, minimum]: one row per row of data-model.md "Contrast pairs", plus each
// status label's text and icon on its own pale background (the status tokens point at the kinds).
const PAIRS = [
  ['--color-text', ['--color-page', '--color-surface', ...PALE], 4.5],
  ['--color-muted', ['--color-page', '--color-surface', ...PALE], 4.5],
  ['--color-on-primary', ['--color-primary', '--color-primary-hover', '--color-primary-pressed'], 4.5],
  ['--color-on-primary', ['--color-danger', '--color-danger-hover'], 4.5],
  ['--color-highlight', ['--color-page', '--color-surface'], 4.5],
  ['--color-on-highlight', ['--color-highlight'], 4.5],
  ...KINDS.map((k) => [`--color-${k}`, [`--color-${k}-bg`], 4.5]),
  ...KINDS.map((k) => [`--color-${k}`, ['--color-page', '--color-surface'], 4.5]),
  ['--color-border', ['--color-page', '--color-surface'], 3],
  ['--color-focus', ['--color-page', '--color-surface', ...PALE], 3],
  // Iteration 2: the Mesa Tica name and the staff links on the green header (text), and the
  // focus ring there (a non-text part).
  ['--color-on-primary', ['--color-primary'], 4.5],
  ['--color-on-primary', ['--color-primary'], 3],
  ...STATUS.map((s) => [`--status-${s}`, [`--status-${s}-bg`], 4.5]),
];

export function contrastProblems(all) {
  const out = [];
  for (const [fg, bgs, min] of PAIRS) {
    for (const bg of bgs) {
      const ratio = contrast(hexOf(all, fg), hexOf(all, bg));
      if (ratio < min) out.push(`${fg} on ${bg}: ${ratio.toFixed(2)} < ${min}`);
    }
  }
  return out;
}

test('FR-D6-04 FR-D6-05 every color pair in data-model.md passes its contrast minimum', () => {
  assert.equal(contrast('#000000', '#FFFFFF').toFixed(1), '21.0', 'the WCAG formula');
  assert.equal(contrast('#777777', '#FFFFFF').toFixed(2), '4.48');
  assert.deepStrictEqual(contrastProblems(tokens()), []);
});
