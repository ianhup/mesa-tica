// FR-D1-02: raw design values live only in public/css/tokens.css (research R12,
// ../specs/005-design-system/contracts/tokens-and-parts.md). 005 adds its other checks here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.js';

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
