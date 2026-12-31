import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HELP = `judge.mjs <command> [options]   (state lives in ./.frame-judge, or --dir / FRAME_JUDGE_DIR)

  init     --brief "..." | --brief-file <file|->  [--kind frontend,graphic,motion,video,3d,game] [--ref image]...
           [--max-rounds 3] [--min-confidence 0.6] [--bar 3] [--critic-model alias] [--unslop] [--force]
  brief    [--add "the user's exact words"]
  set      critic-model | max-rounds | min-confidence | bar | kind | unslop  <value>
  scout    --builder-model <your model>   print the messages for the two scouts (unslop mode)
  avoid    --file <slop scout reply> --file <model scout reply>   check, merge and save the avoid list
  pick     --variant <capture dir>[,<dir>...] --variant ...   blind side-by-side bundle: a critic picks the strongest direction
  pick-gate --review <file|-> [--transcript auto|<file.jsonl>]   check the pick and record the winner
  bundle   <capture dir|file>... [--include-video] [--force]
  gate     --review <file|->  [--reviewer subagent|headless|human|self] [--model name]
           [--transcript auto|<file.jsonl>]   verify coverage and code-blindness from the critic's real tool calls
  requests [--run]   turn the critic's capture requests into capture commands (and run them with --run)
  respond  <finding-id> fixed|disputed|wont-fix "<note>" [--evidence image] [--quote "brief words"]
  status   [--json]
  doctor   what this machine can capture with, which critic runners exist, and what to use`;

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFS = path.join(SKILL_DIR, 'references');
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v']);
const KINDS = ['frontend', 'graphic', 'motion', 'video', '3d', 'game'];
const SEVERITY = ['blocker', 'major', 'minor', 'nit'];
const FINDING_KIND = ['quality', 'missing', 'contradicts', 'unrequested'];
const PRIOR_STATUS = ['resolved', 'still_open', 'regressed', 'cannot_tell'];
const ASK_STATUS = ['met', 'partial', 'missing', 'contradicted', 'cannot_tell', 'not_visual'];
const MAX_BEFORE = 6; // round 2+: at most this many "before" frames from the previous round, for open must-fix findings
const VERDICT = ['pass', 'revise', 'rethink'];
const REVIEWERS = ['subagent', 'headless', 'human', 'self'];
const OPEN = new Set(['open', 'still_open', 'regressed', 'cannot_tell']);
const REGATE = new Set(['RERUN_CRITIC', 'STOP_CRITIC_UNRELIABLE']);
const BUCKET_RANK = { must_fix: 0, verify: 1, polish: 2, ignored: 3 };
const WARN_IMAGES = 20;
const MAX_IMAGES = 40;
const MAX_ZOOMS = 6; // round 2+: at most this many close-ups of regions earlier findings boxed
const DEFAULT_BAR = 3; // every scored rubric criterion must reach this, or it becomes a must-fix "lift"
const BOOLEAN_FLAGS = new Set(['force', 'include-video', 'json', 'help', 'unslop', 'run']);

const die = (msg, code = 1) => { console.error(`frame-judge: ${msg}`); process.exit(code); };
const readText = (p) => fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
const readJson = (p) => JSON.parse(readText(p));
const writeJson = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
// Slop checklist rows in the rubrics: "| `P7` | **Invented proof:** ..." -> { P7: 'Invented proof' }
const slopPatternsOf = (rubric) => Object.fromEntries([...rubric.matchAll(/^\|\s*`([A-Z]\d{1,2})`\s*\|\s*\*\*([^*]+?):?\*\*/gm)].map((m) => [m[1], m[2].trim()]));
// An "at" that says where but not what: "top", "middle", "region". Only flagged on boxed (one-spot) findings.
const VAGUE_AT = /^(the )?(whole|entire|full|all)?\s*(image|screen|page|frame|tile|strip|sheet|top|bottom|left|right|middle|centre|center|area|region)?s?$/i;
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const now = () => new Date().toISOString();
const rel = (p) => path.relative(process.cwd(), p) || '.';
const trunc = (s, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const norm = (s) => String(s ?? '')
  .toLowerCase()
  .replace(/[‘’‚‛]/g, "'")
  .replace(/[“”„‟]/g, '"')
  .replace(/[–—]/g, '-')
  .replace(/\s+/g, ' ')
  .trim();

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && a.length > 2) {
      let key = a.slice(2);
      let val;
      const eq = key.indexOf('=');
      if (eq > -1) { val = key.slice(eq + 1); key = key.slice(0, eq); }
      else if (BOOLEAN_FLAGS.has(key)) val = true;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) val = argv[++i];
      else val = true;
      out[key] = key in out ? [].concat(out[key], val) : val;
    } else out._.push(a);
  }
  return out;
}
const one = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
const many = (v) => (v === undefined ? [] : [].concat(v).filter((x) => x !== true));
const csv = (v) => many(v).flatMap((x) => String(x).split(',')).map((s) => s.trim()).filter(Boolean);

function stateDir(args) {
  return path.resolve(one(args.dir) || process.env.FRAME_JUDGE_DIR || '.frame-judge');
}
function loadLedger(dir) {
  const p = path.join(dir, 'ledger.json');
  if (!exists(p)) die(`no ${rel(p)}. Run "judge.mjs init" first.`);
  return readJson(p);
}
const saveLedger = (dir, ledger) => writeJson(path.join(dir, 'ledger.json'), ledger);
const lastRound = (ledger) => ledger.rounds[ledger.rounds.length - 1];
const lastGated = (ledger) => [...ledger.rounds].reverse().find((r) => r.gated_at && !REGATE.has(r.decision));

function readStdin() {
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
}

function quoteInBrief(quote, briefText) {
  const briefNorm = norm(briefText);
  const q = norm(quote).replace(/^["'\s]+|["'\s.,;:!?]+$/g, '');
  if (!q) return false;
  const parts = q.split(/\s*(?:\.\.\.|…)\s*/).filter(Boolean);
  return parts.length > 0 && parts.every((p) => briefNorm.includes(p));
}

function sanitizeBrief(md) {
  return md.replace(/(^|\n)(```|~~~)[^\n]*\n([\s\S]*?)\n\2[ \t]*(?=\n|$)/g,
    (_m, pre, _fence, body) => `${pre}[code block omitted by frame-judge: ${body.split('\n').length} lines]`);
}

function slugId(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'artifact';
}

// Width and height of a PNG or JPEG, read from its header (no decoding), or null.
function imageSize(file) {
  let b;
  try { b = fs.readFileSync(file); } catch { return null; }
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

// A finding's region on its artifact: [x, y, w, h] as fractions of the image (0 to 1). Pixels and
// percentages are converted when they clearly are ones. Returns null when there's no usable box.
function parseBox(raw, size) {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  let v = raw.map(Number);
  if (!v.every(Number.isFinite) || v.some((n) => n < 0)) return null;
  if (Math.max(...v) > 1) {
    if (size && v[0] + v[2] <= size.w * 1.01 && v[1] + v[3] <= size.h * 1.01) v = [v[0] / size.w, v[1] / size.h, v[2] / size.w, v[3] / size.h];
    else if (Math.max(...v) <= 100) v = v.map((n) => n / 100);
    else return null;
  }
  const [x, y] = v.map((n) => Math.min(1, n));
  const w = Math.min(v[2], 1 - x);
  const h = Math.min(v[3], 1 - y);
  if (!(w > 0.002 && h > 0.002)) return null;
  return [x, y, w, h].map((n) => Number(n.toFixed(4)));
}

function hasFfmpeg() {
  try { return !spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', windowsHide: true }).error; } catch { return false; }
}

// Crop a boxed region (padded) out of an image and enlarge it, or draw the box onto a copy. ffmpeg only.
function ffImage(src, dest, box, mode) {
  const [x, y, w, h] = box;
  let filter;
  if (mode === 'zoom') {
    const px = Math.max(0, x - w * 0.25), py = Math.max(0, y - h * 0.25);
    const pw = Math.min(1 - px, w * 1.5), ph = Math.min(1 - py, h * 1.5);
    filter = `crop=w=iw*${pw.toFixed(4)}:h=ih*${ph.toFixed(4)}:x=iw*${px.toFixed(4)}:y=ih*${py.toFixed(4)},scale=w='min(1568\\,iw*3)':h=-2:flags=lanczos`;
  } else {
    filter = `drawbox=x=iw*${x}:y=ih*${y}:w=iw*${w}:h=ih*${h}:color=0xff1744@0.95:t=4`;
  }
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-vf', filter, '-frames:v', '1', '-update', '1', dest], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 && exists(dest);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out.sort();
}

const isReview = (v) => Array.isArray(v.findings);
const isPick = (v) => Array.isArray(v.ranking) || typeof v.winner === 'string';
function extractJson(raw, match = isReview) {
  const s = String(raw ?? '').replace(/^﻿/, '').trim();
  const tryParse = (t) => { try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch { return null; } };
  const unwrap = (v, depth = 0) => {
    if (!v || depth > 3) return null;
    if (match(v)) return v;
    if (v.structured_output && typeof v.structured_output === 'object') return unwrap(v.structured_output, depth + 1);
    if (typeof v.result === 'string') return extractJson(v.result, match);
    return null;
  };
  let v = unwrap(tryParse(s));
  if (v) return v;
  for (const m of s.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) { v = unwrap(tryParse(m[1].trim())); if (v) return v; }
  for (let start = s.indexOf('{'); start !== -1; start = s.indexOf('{', start + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < s.length; i++) {
      const c = s[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) { v = unwrap(tryParse(s.slice(start, i + 1))); if (v) return v; break; }
    }
  }
  return null;
}

function cmdInit(args) {
  const dir = stateDir(args);
  if (exists(path.join(dir, 'ledger.json'))) {
    if (!args.force) die(`${rel(dir)} already exists. Run "judge.mjs status" to continue, or add --force to start over (the old folder is renamed, not deleted).`);
    const moved = `${dir}-old-${now().replace(/[:.]/g, '-')}`;
    fs.renameSync(dir, moved);
    console.log(`moved the previous session to ${rel(moved)}`);
  }
  let brief = null;
  if (args.brief !== undefined && args.brief !== true) brief = String(one(args.brief));
  else if (args['brief-file'] !== undefined) {
    const f = String(one(args['brief-file']));
    brief = f === '-' ? readStdin() : readText(path.resolve(f));
  }
  if (!brief || !brief.trim()) die('give the user\'s request verbatim: --brief "..." or --brief-file <file> (use - for stdin)');

  const kinds = csv(args.kind);
  for (const k of kinds) if (!KINDS.includes(k)) die(`unknown --kind "${k}" (use ${KINDS.join(', ')})`);
  const maxRounds = args['max-rounds'] !== undefined ? parseInt(one(args['max-rounds']), 10) : 3;
  if (!(maxRounds >= 1)) die('--max-rounds must be 1 or more');
  const minConf = args['min-confidence'] !== undefined ? Number(one(args['min-confidence'])) : 0.6;
  if (!(minConf > 0 && minConf <= 1)) die('--min-confidence must be between 0 and 1');
  const bar = args.bar !== undefined ? parseInt(one(args.bar), 10) : DEFAULT_BAR;
  if (!(bar >= 1 && bar <= 5)) die('--bar must be a whole number from 1 (off) to 5');

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.gitignore'), '*\n');
  const briefMd = `## Original request\n\n${brief.trim()}\n`;
  fs.writeFileSync(path.join(dir, 'brief.md'), briefMd);

  const refs = [];
  for (const r of many(args.ref)) {
    const src = path.resolve(String(r));
    const ext = path.extname(src).toLowerCase();
    if (!exists(src)) die(`reference image not found: ${r}`);
    if (!IMAGE_EXT.has(ext)) die(`reference must be an image (${[...IMAGE_EXT].join(' ')}): ${r}`);
    fs.mkdirSync(path.join(dir, 'refs'), { recursive: true });
    const file = `refs/ref-${refs.length + 1}${ext}`;
    fs.copyFileSync(src, path.join(dir, file));
    refs.push({ file, original: path.basename(src) });
  }

  const ledger = {
    version: 1,
    created_at: now(),
    kinds,
    max_rounds: maxRounds,
    min_confidence: minConf,
    quality_bar: bar,
    critic_model: args['critic-model'] ? String(one(args['critic-model'])) : null,
    unslop: Boolean(args.unslop),
    refs,
    brief_sha256: sha256(briefMd),
    rounds: [],
    findings: {},
  };
  saveLedger(dir, ledger);
  console.log(`frame-judge: initialized ${rel(dir)}`);
  console.log(`  brief: ${trunc(brief, 100)}`);
  console.log(`  kinds: ${kinds.length ? kinds.join(', ') : 'auto (from captures)'} · max rounds: ${maxRounds} · quality bar: ${bar}/5 · critic model: ${ledger.critic_model || 'not chosen yet: ask the user before round 1'}`);
  if (refs.length) console.log(`  reference images: ${refs.length}`);
  if (ledger.unslop) console.log('  unslop: ON. Next run "judge.mjs scout" and send the slop scout out BEFORE you build.');
  console.log('next: build, capture (capture-page.mjs / video-frames.mjs), then "judge.mjs bundle <capture dirs>"');
}

function cmdScout(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  if (!ledger.unslop) die('unslop mode is off. If the user wants it: judge.mjs set unslop on');
  const given = args['builder-model'] !== undefined ? one(args['builder-model']) : ledger.builder_model;
  if (!given || given === true) die('pass --builder-model with the model YOU (the builder) run on, e.g. --builder-model claude-opus-5-5. If you really don\'t know it: --builder-model unknown');
  const builder = String(given).replace(/[\r\n`]/g, ' ').trim().slice(0, 80);
  if (!builder) die('--builder-model is empty');
  ledger.builder_model = builder;
  saveLedger(dir, ledger);
  const brief = path.join(dir, 'brief.md');
  const request = `You are the slop scout. Read ${path.join(REFS, 'scout-brief.md')} and follow it exactly. The user's request is in ${brief}. Search the web, open nothing else on this machine, write no files, and reply with the avoid list only.`;
  const model = `You are the model scout. Read ${path.join(REFS, 'model-scout-brief.md')} and follow it exactly. The builder model is: ${builder}. The user's request is in ${brief}. Search the web, open nothing else on this machine, write no files, and reply with the model tells only.`;
  fs.writeFileSync(path.join(dir, 'scout.txt'), request + '\n');
  fs.writeFileSync(path.join(dir, 'model-scout.txt'), model + '\n');
  console.log('Spawn TWO fresh scout subagents that can search the web, in parallel if you can (no fork, nothing else added). Each gets exactly its message.\n');
  console.log('1) Slop scout: how AIs in general get this request wrong\n');
  console.log(request);
  console.log(`\n2) Model scout: what ${builder} itself tends to make, against other models, plus the over-correction traps\n`);
  console.log(model);
  console.log('\nSave each reply to its own file, then: judge.mjs avoid --file <slop scout reply> --file <model scout reply>');
}

const AVOID_PARTS = {
  request: { heading: /^#\s+Avoid list\s*$/m, file: 'avoid-request.md', label: 'slop scout', min: 3 },
  model: { heading: /^#\s+Model tells\s*$/m, file: 'avoid-model.md', label: 'model scout', min: 3 },
};

function parseScoutReply(raw) {
  let text = raw;
  const fenced = text.match(/```(?:markdown|md)?\s*\n([\s\S]*?)\n```/);
  const kindAt = (t) => Object.entries(AVOID_PARTS).map(([k, v]) => [k, t.search(v.heading)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1])[0];
  let found = kindAt(text);
  if (fenced && (!found || found[1] > text.indexOf('```'))) { const f = kindAt(fenced[1]); if (f) { text = fenced[1]; found = f; } }
  if (!found) return { error: 'no "# Avoid list" or "# Model tells" heading in the reply. Run that scout again.' };
  const [kind, start] = found;
  text = text.slice(start).trim() + '\n';
  const part = AVOID_PARTS[kind];
  const patterns = [...text.matchAll(/^##\s+\d+\.\s+(.+)$/gm)].map((m) => m[1].trim());
  const urls = new Set(text.match(/https?:\/\/[^\s)>\],]+/g) || []);
  const problems = [];
  if (patterns.length < part.min) problems.push(`only ${patterns.length} pattern(s)`);
  if (urls.size < 2) problems.push(`only ${urls.size} source URL(s); the list has to be researched, not made up`);
  const withoutInstead = text.split(/^##\s+\d+\.\s+/m).slice(1).filter((s) => !/\*\*Instead:\*\*/.test(s.split(/^##\s/m)[0])).length;
  if (withoutInstead) problems.push(`${withoutInstead} pattern(s) without an "Instead"`);
  let traps = 0;
  if (kind === 'model') {
    const sec = text.match(/^##\s+Over-correction traps\s*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
    traps = sec ? (sec[1].match(/^\s*-\s+\S/gm) || []).length : 0;
    if (!traps) problems.push('no "## Over-correction traps" section with at least one trap');
    if (!/^Builder model:/m.test(text)) problems.push('no "Builder model:" line');
  }
  if (problems.length) return { error: `the ${part.label}'s list isn't usable: ${problems.join('; ')}. Run that scout again.` };
  return { kind, text, patterns, urls, traps };
}

function cmdAvoid(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const srcs = many(args.file);
  if (!srcs.length) die('usage: judge.mjs avoid --file <slop scout reply|-> [--file <model scout reply>]');
  const parsed = srcs.map((src) => {
    const p = parseScoutReply(src === '-' ? readStdin() : readText(path.resolve(String(src))));
    if (p.error) die(`${src}: ${p.error}`);
    return p;
  });
  const kinds = parsed.map((p) => p.kind);
  if (new Set(kinds).size !== kinds.length) die('two replies from the same scout. Pass one slop scout reply and one model scout reply.');
  for (const p of parsed) fs.writeFileSync(path.join(dir, AVOID_PARTS[p.kind].file), p.text);
  const parts = Object.keys(AVOID_PARTS).filter((k) => exists(path.join(dir, AVOID_PARTS[k].file)));
  const combined = parts.map((k) => readText(path.join(dir, AVOID_PARTS[k].file)).trim()).join('\n\n---\n\n') + '\n';
  fs.writeFileSync(path.join(dir, 'avoid.md'), combined);
  const all = parts.map((k) => parseScoutReply(readText(path.join(dir, AVOID_PARTS[k].file))));
  const patterns = all.flatMap((p) => p.patterns);
  const urls = new Set(all.flatMap((p) => [...p.urls]));
  const traps = all.reduce((n, p) => n + p.traps, 0);
  ledger.avoid = { patterns: patterns.length, sources: urls.size, traps, parts, sha256: sha256(combined), saved_at: now() };
  saveLedger(dir, ledger);
  console.log(`frame-judge: saved avoid list with ${patterns.length} patterns${traps ? ` and ${traps} over-correction trap(s)` : ''} from ${urls.size} sources (${parts.map((k) => AVOID_PARTS[k].label).join(' + ')})`);
  for (const p of patterns) console.log(`  - ${p}`);
  const missing = Object.keys(AVOID_PARTS).filter((k) => !parts.includes(k));
  if (missing.length) console.log(`  warning: no ${missing.map((k) => AVOID_PARTS[k].label).join(' or ')} list yet. Add it with judge.mjs avoid --file <reply>; until then the build only avoids half of it.`);
  console.log('Read .frame-judge/avoid.md before you build. Design around it, and stay clear of the over-correction traps too: the opposite of slop is not the goal. It goes to the critic as well.');
}

function cmdBrief(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const p = path.join(dir, 'brief.md');
  if (args.add === undefined) { process.stdout.write(readText(p)); return; }
  const text = String(one(args.add) === true ? readStdin() : one(args.add)).trim();
  if (!text) die('empty clarification. Pass the user\'s exact words.');
  const n = (readText(p).match(/^## Clarification /gm) || []).length + 1;
  fs.appendFileSync(p, `\n## Clarification ${n} (from the user)\n\n${text}\n`);
  ledger.brief_sha256 = sha256(readText(p));
  saveLedger(dir, ledger);
  console.log(`frame-judge: added clarification ${n} to brief.md`);
}

function cmdSet(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const [key, value] = args._;
  if (!key || value === undefined) die('usage: judge.mjs set critic-model|max-rounds|min-confidence|bar|kind|unslop <value>');
  if (key === 'critic-model') ledger.critic_model = String(value);
  else if (key === 'bar' || key === 'quality-bar') {
    const n = parseInt(value, 10);
    if (!(n >= 1 && n <= 5)) die('bar must be a whole number from 1 (off) to 5');
    ledger.quality_bar = n;
  }
  else if (key === 'unslop') {
    if (!/^(on|off|true|false|yes|no)$/i.test(value)) die('unslop must be on or off');
    ledger.unslop = /^(on|true|yes)$/i.test(value);
  }
  else if (key === 'max-rounds') {
    const n = parseInt(value, 10);
    if (!(n >= 1)) die('max-rounds must be 1 or more');
    ledger.max_rounds = n;
  } else if (key === 'min-confidence') {
    const n = Number(value);
    if (!(n > 0 && n <= 1)) die('min-confidence must be between 0 and 1');
    ledger.min_confidence = n;
  } else if (key === 'kind' || key === 'kinds') {
    const kinds = csv(value);
    for (const k of kinds) if (!KINDS.includes(k)) die(`unknown kind "${k}"`);
    ledger.kinds = kinds;
  } else die(`unknown setting "${key}"`);
  saveLedger(dir, ledger);
  console.log(`frame-judge: ${key} = ${value}`);
}

// Every ask an earlier (usable) review quoted from the brief, with the status it last had. A fresh critic
// re-reads the brief each round, so without this an ask that was met in round 1 can silently drop off the list.
const asksOverlap = (x, y) => { const a = norm(x), b = norm(y); return Boolean(a && b && (a.includes(b) || b.includes(a))); };
function earlierAsks(dir, ledger, round) {
  const seen = [];
  for (const r of ledger.rounds) {
    if (r.round >= round || !r.gated_at || REGATE.has(r.decision)) continue;
    const gp = path.join(dir, `round-${r.round}`, 'gate.json');
    if (!exists(gp)) continue;
    let g;
    try { g = readJson(gp); } catch { continue; }
    for (const a of g.asks || []) {
      if (!a || !a.quote) continue;
      const i = seen.findIndex((x) => asksOverlap(x.quote, a.quote));
      if (i > -1) seen[i].status = a.status; else seen.push({ quote: a.quote, status: a.status });
    }
  }
  return seen;
}

function cmdBundle(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const last = lastRound(ledger);
  const reuse = last && (!last.gated_at || REGATE.has(last.decision));
  const round = reuse ? last.round : (last ? last.round + 1 : 1);
  const force = !!args.force;

  if (!reuse && last) {
    if (['PASS', 'SELF_PASS'].includes(last.decision) && last.brief_sha256 === ledger.brief_sha256 && !force)
      die(`round ${last.round} already passed. If the user asked for more changes, add their words with "judge.mjs brief --add" first (or use --force).`);
    if (['STOP_PLATEAU', 'RETHINK'].includes(last.decision) && !force)
      die(`round ${last.round} ended with ${last.decision}. Report to the user first, and continue with --force only once they agree.`);
  }
  if (round > ledger.max_rounds && !force)
    die(`the round cap is ${ledger.max_rounds}. Report to the user and ask before going on. If they agree: judge.mjs set max-rounds ${round}`);

  if (round > 1 && !reuse) {
    const unanswered = Object.entries(ledger.findings)
      .filter(([, f]) => f.bucket === 'must_fix' && OPEN.has(f.status) && !(f.response && f.response.round >= f.last_open_round))
      .map(([id]) => id);
    if (unanswered.length && !force)
      die(`answer every must-fix finding before the next round (judge.mjs respond <id> fixed|disputed|wont-fix "..."): ${unanswered.join(', ')}`);
  }

  const sources = args._;
  if (!sources.length) die('usage: judge.mjs bundle <capture dir|file>... (the folders capture-page.mjs / video-frames.mjs wrote)');
  const includeVideo = !!args['include-video'];
  const roundDir = path.join(dir, `round-${round}`);
  const bundleDir = path.join(roundDir, 'bundle');
  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(bundleDir, 'artifacts'), { recursive: true });

  const artifacts = [];
  const measurements = {};
  const skipped = [];
  const ids = new Set();
  const kindHints = new Set();
  const uniqueId = (base) => {
    const b = slugId(base);
    let id = b, n = 2;
    while (ids.has(id)) id = `${b}-${n++}`;
    ids.add(id);
    return id;
  };
  const addFile = (absFile, meta = {}) => {
    const ext = path.extname(absFile).toLowerCase();
    const isImg = IMAGE_EXT.has(ext);
    const isVid = VIDEO_EXT.has(ext);
    if (!isImg && !(isVid && includeVideo)) { skipped.push(rel(absFile)); return null; }
    if (!exists(absFile)) { skipped.push(`${rel(absFile)} (missing)`); return null; }
    const id = uniqueId(meta.id || path.basename(absFile, ext));
    const file = `artifacts/${id}${ext}`;
    fs.copyFileSync(absFile, path.join(bundleDir, file));
    const entry = { id, file, type: meta.type || (isVid ? 'video' : 'image'), shows: meta.shows || (isVid ? 'a video file' : 'an image (no description recorded)') };
    for (const k of ['viewport', 't', 'window', 'tiles']) if (meta[k] !== undefined) entry[k] = meta[k];
    artifacts.push(entry);
    return id;
  };

  // Builder-side only (bundle.lock.json): where each artifact came from, so "judge.mjs requests" can recapture.
  const origins = [];
  for (const src of sources) {
    const abs = path.resolve(src);
    if (!exists(abs)) die(`not found: ${src}`);
    if (fs.statSync(abs).isDirectory()) {
      const capPath = path.join(abs, 'capture.json');
      if (exists(capPath)) {
        const cap = readJson(capPath);
        for (const k of [].concat(cap.kind_hint || [])) kindHints.add(k);
        const label = path.basename(abs);
        if (cap.measurements && Object.keys(cap.measurements).length) measurements[label] = cap.measurements;
        const origin = { dir: abs, tool: cap.tool || null, source: cap.url || cap.source || null, artifacts: {} };
        for (const a of cap.artifacts || []) {
          if (a.type === 'video' && !includeVideo) continue;
          const id = addFile(path.resolve(abs, a.file), a);
          if (id) origin.artifacts[id] = { viewport: a.viewport ?? null, scroll_y: a.scroll_y ?? null, type: a.type || null, window: a.window ?? null };
        }
        origins.push(origin);
      } else {
        for (const f of walk(abs)) addFile(f);
      }
    } else addFile(abs);
  }

  for (const r of ledger.refs || []) {
    addFile(path.join(dir, r.file), {
      id: path.basename(r.file, path.extname(r.file)),
      type: 'reference',
      shows: `a reference image the user supplied (${r.original}). Compare the work against it.`,
    });
  }

  const disputeIds = {};
  for (const [fid, f] of Object.entries(ledger.findings)) {
    const resp = f.response;
    if (resp && resp.action === 'disputed' && resp.evidence_file && OPEN.has(f.status) && resp.round >= f.last_open_round) {
      const id = addFile(path.join(dir, resp.evidence_file), {
        id: `dispute-${fid}`,
        type: 'dispute_evidence',
        shows: `evidence the builder submitted to dispute prior finding ${fid}`,
      });
      if (id) disputeIds[fid] = id;
    }
  }

  // Before/after: the previous round's frames behind each still-open must-fix finding, so the critic can
  // compare instead of judging "is it fixed?" from a text description.
  const beforeOf = {};
  if (round > 1) {
    const prevRound = [...ledger.rounds].reverse().find((r) => r.round < round && r.gated_at && !REGATE.has(r.decision));
    const prevBundle = prevRound && path.join(dir, `round-${prevRound.round}`, 'bundle');
    if (prevBundle && exists(path.join(prevBundle, 'manifest.json'))) {
      const pm = readJson(path.join(prevBundle, 'manifest.json'));
      let budget = MAX_BEFORE;
      for (const f of Object.values(ledger.findings)) {
        if (!(f.bucket === 'must_fix' && OPEN.has(f.status) && f.status !== 'rejected')) continue;
        for (const e of f.evidence || []) {
          const a = pm.artifacts.find((x) => x.id === e.artifact);
          if (!a || beforeOf[a.id] || budget <= 0 || ['previous_round', 'reference', 'dispute_evidence'].includes(a.type)) continue;
          if (!IMAGE_EXT.has(path.extname(a.file).toLowerCase())) continue;
          const id = addFile(path.join(prevBundle, a.file), {
            id: `before-${a.id}`,
            type: 'previous_round',
            shows: `BEFORE (round ${prevRound.round}): ${a.shows}. Compare it with this round's matching artifact. Never judge the current work from it.`,
          });
          if (id) { beforeOf[a.id] = id; budget--; }
        }
      }
    }
  }

  // Close-ups: where an open finding boxed a region of an artifact that this round has again (same id),
  // crop that region out of THIS round's capture and enlarge it, so the critic can settle it in detail.
  const zoomOf = {};
  if (round > 1 && hasFfmpeg()) {
    const zoomDir = path.join(roundDir, 'zooms');
    fs.rmSync(zoomDir, { recursive: true, force: true });
    let budget = MAX_ZOOMS;
    for (const [fid, f] of Object.entries(ledger.findings)) {
      if (budget <= 0) break;
      if (!['must_fix', 'verify'].includes(f.bucket) || !OPEN.has(f.status)) continue;
      for (const e of f.evidence || []) {
        if (!e.box || budget <= 0) continue;
        const cur = artifacts.find((a) => a.id === e.artifact && !['previous_round', 'reference', 'dispute_evidence', 'zoom'].includes(a.type));
        if (!cur || !IMAGE_EXT.has(path.extname(cur.file).toLowerCase())) continue;
        fs.mkdirSync(zoomDir, { recursive: true });
        const tmp = path.join(zoomDir, `zoom-${slugId(fid)}.png`);
        if (!ffImage(path.join(bundleDir, cur.file), tmp, e.box, 'zoom')) continue;
        const id = addFile(tmp, {
          id: `zoom-${fid}`,
          type: 'zoom',
          shows: `close-up from this round's ${cur.id}: the region prior finding ${fid} pointed at (x ${Math.round(e.box[0] * 100)}–${Math.round((e.box[0] + e.box[2]) * 100)}%, y ${Math.round(e.box[1] * 100)}–${Math.round((e.box[1] + e.box[3]) * 100)}% of the image), enlarged. It adds no detail beyond the capture's resolution.`,
        });
        if (id) { (zoomOf[fid] ||= []).push(id); budget--; }
        break;
      }
    }
  }

  const imageCount = artifacts.filter((a) => IMAGE_EXT.has(path.extname(a.file))).length;
  if (!artifacts.some((a) => !['reference', 'dispute_evidence', 'previous_round'].includes(a.type)))
    die('no visual artifacts found in the given sources (only png/jpg/webp/gif, plus video with --include-video)');
  if (imageCount > MAX_IMAGES && !force)
    die(`${imageCount} images is too many for one critic round (cap ${MAX_IMAGES}). Use fewer slices or viewports, lean on sheets, or pass --force.`);

  let kinds = ledger.kinds && ledger.kinds.length ? [...ledger.kinds] : [...kindHints].filter((k) => KINDS.includes(k));
  if (!kinds.length) kinds = artifacts.some((a) => VIDEO_EXT.has(path.extname(a.file))) ? ['video'] : ['frontend'];
  kinds = KINDS.filter((k) => kinds.includes(k));

  const critic = readText(path.join(REFS, 'critic-brief.md'));
  const rubric = kinds.map((k) => readText(path.join(REFS, `rubric-${k}.md`)).trim()).join('\n\n---\n\n') + '\n';
  const criteria = [...new Set([...rubric.matchAll(/^###\s+`([a-z0-9_-]+)`/gm)].map((m) => m[1]))];
  const slopPatterns = slopPatternsOf(rubric);
  const brief = sanitizeBrief(readText(path.join(dir, 'brief.md')));
  fs.writeFileSync(path.join(bundleDir, 'CRITIC.md'), critic);
  fs.writeFileSync(path.join(bundleDir, 'rubric.md'), rubric);
  fs.writeFileSync(path.join(bundleDir, 'brief.md'), brief);
  const avoidPath = path.join(dir, 'avoid.md');
  const avoid = ledger.unslop && exists(avoidPath) ? readText(avoidPath) : null;
  if (avoid) fs.writeFileSync(path.join(bundleDir, 'avoid.md'), avoid);

  let prior = null;
  if (round > 1) {
    prior = {
      note: 'Findings from earlier rounds. Judge each one only from this round\'s artifacts. The builder\'s claims of having fixed something are deliberately left out. Disputes and refusals are listed with the builder\'s evidence or brief quote, for you to rule on.',
      findings: [],
    };
    const listedBefore = earlierAsks(dir, ledger, round).map((a) => a.quote);
    if (listedBefore.length) {
      prior.asks_listed_before = listedBefore;
      prior.asks_note = 'Asks that earlier critics quoted from the brief. Their statuses are left out on purpose: settle each one yourself from this round\'s artifacts, and add any ask they missed.';
    }
    for (const [fid, f] of Object.entries(ledger.findings)) {
      const include =(f.bucket === 'must_fix' && f.status !== 'rejected') || (['verify', 'polish'].includes(f.bucket) && OPEN.has(f.status));
      if (!include) continue;
      const p = { id: fid, from_round: f.round, kind: f.kind, criterion: f.criterion, severity: f.severity, observation: f.observation, fix: f.fix, last_status: f.status };
      if (f.brief_quote) p.brief_quote = f.brief_quote;
      const before = (f.evidence || []).map((e) => beforeOf[e.artifact]).filter(Boolean);
      if (before.length) p.before_artifacts = before;
      if (zoomOf[fid]) p.zoom_artifacts = zoomOf[fid];
      const resp = f.response;
      const fresh = resp && resp.round >= f.last_open_round && OPEN.has(f.status);
      if (fresh && resp.action === 'disputed' && disputeIds[fid]) p.dispute = { claim: trunc(resp.note, 300), evidence_artifact: disputeIds[fid] };
      if (fresh && resp.action === 'wont-fix') p.declined = { reason: trunc(resp.note, 300), brief_quote: resp.quote };
      prior.findings.push(p);
    }
    writeJson(path.join(bundleDir, 'prior.json'), prior);
  }

  const manifest = {
    round,
    kinds,
    criteria,
    slop_patterns: slopPatterns,
    quality_bar: ledger.quality_bar ?? DEFAULT_BAR,
    note: 'Artifact labels are mechanical descriptions written by capture scripts. They are not claims about quality.',
    image_count: imageCount,
    artifacts,
    measurements,
  };
  writeJson(path.join(bundleDir, 'manifest.json'), manifest);
  writeJson(path.join(roundDir, 'bundle.lock.json'), {
    created_at: now(),
    critic_sha256: sha256(critic),
    rubric_sha256: sha256(rubric),
    brief_sha256: sha256(brief),
    avoid_sha256: avoid ? sha256(avoid) : null,
    kinds,
    origins,
  });

  const textSection = (name, body) => `\n\n======== ${name} ========\n\n${body.trim()}\n`;
  let packet = `# frame-judge review packet, round ${round}\n\nFor a critic that can't open files: paste this whole file into a fresh chat with a vision-capable model, then attach every image listed in manifest.json (from the artifacts/ folder). Paste the JSON reply back to the builder.`;
  packet += textSection('CRITIC.md', critic);
  packet += textSection('brief.md', brief);
  packet += textSection('rubric.md', rubric);
  if (avoid) packet += textSection('avoid.md', avoid);
  packet += textSection('manifest.json', JSON.stringify(manifest, null, 2));
  if (prior) packet += textSection('prior.json', JSON.stringify(prior, null, 2));
  fs.writeFileSync(path.join(bundleDir, 'packet.md'), packet);

  const abs = path.resolve(bundleDir);
  const spawn = `You are the frame critic. Your bundle is ${abs}. Read ${path.join(abs, 'CRITIC.md')} and follow it exactly. Open nothing outside that folder. Reply with the review JSON only.`;
  fs.writeFileSync(path.join(roundDir, 'spawn.txt'), spawn + '\n');

  const entry = { round, bundle: rel(bundleDir), created_at: now(), brief_sha256: ledger.brief_sha256, gated_at: null, attempts: reuse && last ? last.attempts || 0 : 0 };
  if (reuse) ledger.rounds[ledger.rounds.length - 1] = { ...last, ...entry, decision: REGATE.has(last.decision) ? last.decision : undefined };
  else ledger.rounds.push(entry);
  saveLedger(dir, ledger);

  console.log(`frame-judge: round ${round}/${ledger.max_rounds} bundle ready at ${rel(bundleDir)}`);
  console.log(`  ${artifacts.length} artifacts (${imageCount} images) · kinds: ${kinds.join(', ')} · quality bar ${manifest.quality_bar}/5${prior ? ` · prior findings: ${prior.findings.length}` : ''}${Object.keys(zoomOf).length ? ` · close-ups: ${Object.keys(zoomOf).length}` : ''}`);
  if (skipped.length) console.log(`  skipped ${skipped.length} non-visual or missing file(s): ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? ', …' : ''}`);
  if (imageCount > WARN_IMAGES) console.log(`  warning: ${imageCount} images. Past ~20 per request, Claude tightens image limits and cost climbs. Prefer sheets, fewer slices, tighter crops.`);
  console.log(`  critic model: ${ledger.critic_model || 'NOT CHOSEN. Ask the user once, then: judge.mjs set critic-model <alias>'}`);
  if (ledger.unslop) console.log(avoid ? `  unslop: avoid list included (${ledger.avoid ? ledger.avoid.patterns : '?'} patterns)` : '  warning: unslop is on but there is no avoid list yet. Run "judge.mjs scout" first.');
  console.log('\nSpawn a FRESH critic (no fork, no extra context) with exactly this message:\n');
  console.log(spawn);
  console.log(`\nSave its reply to ${rel(path.join(roundDir, 'review.json'))}, then: judge.mjs gate --review ${rel(path.join(roundDir, 'review.json'))} --reviewer subagent`);
}

const pathKey = (p) => {
  const k = String(p).replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/');
  return process.platform === 'win32' ? k.toLowerCase() : k;
};

function readToolUses(file) {
  const uses = new Map();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (o.type === 'tool_use' && o.name && o.id) uses.set(o.id, o);
    for (const v of Object.values(o)) walk(v);
  };
  for (const line of readText(file).split('\n')) {
    if (!line.trim()) continue;
    try { walk(JSON.parse(line)); } catch {}
  }
  return [...uses.values()];
}

function auditTranscript(file, roots) {
  const rootKeys = roots.map((r) => pathKey(path.resolve(r)).replace(/\/+$/, ''));
  const inside = (p) => {
    const k = pathKey(path.resolve(String(p)));
    return rootKeys.some((r) => k === r || k.startsWith(`${r}/`));
  };
  const opened = new Set();
  const leaks = [];
  for (const u of readToolUses(file)) {
    const input = u.input || {};
    if (/^(SubagentHandback|StructuredOutput|TodoWrite|finish|wait|wait_5_seconds)$/i.test(u.name)) continue; // bookkeeping tools (Claude Code, agy) touch no files
    if (u.name === 'Read') {
      const p = String(input.file_path || '');
      if (p && inside(p)) opened.add(p); else leaks.push(`Read ${p}`);
      continue;
    }
    if (/^(Bash|PowerShell)$/i.test(u.name)) {
      const cmd = String(input.command || '');
      const start = cmd.match(/^\s*cd\s+(["']?)([^"'&;|]+)\1\s*(&&|;)/);
      const absPaths = cmd.match(/[A-Za-z]:[\\/][^\s"'`|;&<>]*|\/[a-z]\/[^\s"'`|;&<>]*/g) || [];
      const safe = start && inside(start[2]) && !/(^|[\s"'/\\])\.\.([/\\]|$)/.test(cmd)
        && (cmd.match(/\bcd\s/g) || []).length === 1 && absPaths.every(inside);
      if (!safe) leaks.push(`${u.name}: ${trunc(cmd, 120)}`);
      continue;
    }
    const target = input.file_path || input.path || input.pattern || input.url || '';
    // Listing or searching inside the bundle is harmless (agy: list_dir / find_by_name; Claude: Glob / LS).
    if (/^(list_dir|find_by_name|grep_search|Glob|Grep|LS)$/.test(u.name) && target && inside(target)) continue;
    leaks.push(`${u.name}${target ? ` ${trunc(target, 100)}` : ''}`);
  }
  return { file, opened, leaks };
}

function findTranscript(bundleAbs, sinceMs) {
  const root = path.join(os.homedir(), '.claude', 'projects');
  if (!exists(root)) return null;
  const needles = [bundleAbs, bundleAbs.replace(/\\/g, '/'), JSON.stringify(bundleAbs).slice(1, -1)];
  let best = null;
  for (const proj of fs.readdirSync(root)) {
    let sessions;
    try { sessions = fs.readdirSync(path.join(root, proj), { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { continue; }
    for (const s of sessions) {
      const sub = path.join(root, proj, s.name, 'subagents');
      let files;
      try { files = fs.readdirSync(sub).filter((f) => f.endsWith('.jsonl')); } catch { continue; }
      for (const f of files) {
        const fp = path.join(sub, f);
        const mtime = fs.statSync(fp).mtimeMs;
        if (mtime < sinceMs || (best && mtime <= best.mtime)) continue;
        const text = readText(fp);
        if (needles.some((n) => text.includes(n))) best = { file: fp, mtime };
      }
    }
  }
  return best && best.file;
}

function cmdGate(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const entry = lastRound(ledger);
  if (!entry || (entry.gated_at && !REGATE.has(entry.decision))) die('no round is waiting for a review. Run "judge.mjs bundle" first.');
  const round = entry.round;
  const roundDir = path.join(dir, `round-${round}`);
  const bundleDir = path.join(roundDir, 'bundle');
  const manifest = readJson(path.join(bundleDir, 'manifest.json'));
  const lock = readJson(path.join(roundDir, 'bundle.lock.json'));

  const criticNow = readText(path.join(bundleDir, 'CRITIC.md'));
  const rubricNow = readText(path.join(bundleDir, 'rubric.md'));
  const skillCritic = readText(path.join(REFS, 'critic-brief.md'));
  const skillRubric = lock.kinds.map((k) => readText(path.join(REFS, `rubric-${k}.md`)).trim()).join('\n\n---\n\n') + '\n';
  const tampered = [];
  if (sha256(criticNow) !== lock.critic_sha256 || sha256(criticNow) !== sha256(skillCritic)) tampered.push('CRITIC.md');
  if (sha256(rubricNow) !== lock.rubric_sha256 || sha256(rubricNow) !== sha256(skillRubric)) tampered.push('rubric.md');
  if (lock.avoid_sha256 && (!exists(path.join(bundleDir, 'avoid.md')) || sha256(readText(path.join(bundleDir, 'avoid.md'))) !== lock.avoid_sha256)) tampered.push('avoid.md');
  if (tampered.length) die(`${tampered.join(' and ')} in the bundle ${tampered.length > 1 ? 'were' : 'was'} edited after bundling, so the critic may have been softened. Re-run "judge.mjs bundle" and a fresh critic.`, 2);

  const reviewer = String(one(args.reviewer) || 'subagent');
  if (!REVIEWERS.includes(reviewer)) die(`--reviewer must be one of ${REVIEWERS.join(', ')}`);
  const model = args.model ? String(one(args.model)) : ledger.critic_model || null;
  const reviewArg = one(args.review);
  if (!reviewArg) die('usage: judge.mjs gate --review <file|-> [--reviewer subagent|headless|human|self]');
  const raw = reviewArg === '-' ? readStdin() : readText(path.resolve(String(reviewArg)));
  const attempt = (entry.attempts || 0) + 1;
  fs.writeFileSync(path.join(roundDir, `review.attempt-${attempt}.txt`), raw);
  const minConf = ledger.min_confidence ?? 0.6;
  const warnings = [];
  const notes = [];

  const review = extractJson(raw);
  if (!review) {
    const decision = attempt >= 2 ? 'STOP_CRITIC_UNRELIABLE' : 'RERUN_CRITIC';
    Object.assign(entry, { gated_at: now(), reviewer, model, attempts: attempt, decision, counts: null });
    saveLedger(dir, ledger);
    writeJson(path.join(roundDir, 'gate.json'), { round, decision, reason: 'no JSON object with a findings array found in the review' });
    printDecision({ round, max: ledger.max_rounds, decision, reviewer, model, reason: 'The review contained no JSON object with a "findings" array.' });
    return;
  }

  const verdict = VERDICT.includes(norm(review.verdict)) ? norm(review.verdict) : null;
  if (!verdict) warnings.push(`critic verdict "${review.verdict}" isn't pass, revise or rethink`);

  const artifactIds = new Set(manifest.artifacts.map((a) => a.id));
  const byFile = new Map();
  for (const a of manifest.artifacts) {
    byFile.set(a.file, a.id);
    byFile.set(path.basename(a.file), a.id);
    byFile.set(path.basename(a.file, path.extname(a.file)), a.id);
  }
  const resolveArtifact = (ref) => {
    const r = String(ref ?? '').trim().replace(/\\/g, '/');
    if (artifactIds.has(r)) return r;
    if (byFile.has(r)) return byFile.get(r);
    const base = r.split('/').pop();
    if (byFile.has(base)) return byFile.get(base);
    return null;
  };

  const measurementKeys = new Set();
  const collectKeys = (o) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return;
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) collectKeys(v); else measurementKeys.add(k.toLowerCase());
    }
  };
  collectKeys(manifest.measurements);
  const isMeasurementRef = (ref) => measurementKeys.size > 0 && /measurement/i.test(String(ref ?? ''));
  const namesMeasurement = (text) => [...measurementKeys].some((k) => String(text).toLowerCase().includes(k));

  let audit = null;
  const transcriptArg = args.transcript && args.transcript !== true ? String(one(args.transcript)) : null;
  if (transcriptArg) {
    const tfile = transcriptArg === 'auto'
      ? findTranscript(path.resolve(bundleDir), Date.parse(entry.created_at) - 60000)
      : path.resolve(transcriptArg);
    if (tfile && exists(tfile)) audit = auditTranscript(tfile, [bundleDir, ...many(args['transcript-bundle']).map(String)]);
    else warnings.push(transcriptArg === 'auto' ? 'no critic transcript found for this bundle, so coverage is self-reported' : `transcript not found: ${transcriptArg}`);
  }

  const visual = manifest.artifacts.filter((a) => IMAGE_EXT.has(path.extname(a.file).toLowerCase())).map((a) => a.id);
  const openedRaw = Array.isArray(review.opened) ? review.opened.map(String) : null;
  const observed = audit
    ? new Set([...audit.opened].filter((p) => /[\\/]artifacts[\\/]/.test(p)).map((p) => resolveArtifact(path.basename(p))).filter(Boolean))
    : null;
  const opened = observed || (openedRaw ? new Set(openedRaw.map(resolveArtifact).filter(Boolean)) : null);
  const coverageSource = observed ? 'verified' : openedRaw ? 'self-reported' : 'unknown';
  const skipped = opened ? visual.filter((id) => !opened.has(id)) : visual;
  if (!opened) warnings.push('the critic didn\'t list what it opened ("opened"), so coverage can\'t be checked');
  else {
    if (openedRaw) {
      const unknownOpened = openedRaw.filter((r) => !resolveArtifact(r) && !isMeasurementRef(r));
      if (unknownOpened.length) warnings.push(`"opened" lists unknown artifact(s): ${unknownOpened.join(', ')}`);
    }
    if (observed && openedRaw) {
      const claimedNotOpened = openedRaw.map(resolveArtifact).filter((id) => id && !observed.has(id));
      if (claimedNotOpened.length) notes.push(`the critic claimed to open ${claimedNotOpened.join(', ')}, but its transcript shows it never did`);
    }
    if (skipped.length) notes.push(`coverage (${coverageSource}): the critic opened ${visual.length - skipped.length} of ${visual.length} images and skipped ${skipped.join(', ')}`);
  }
  const leaked = Boolean(audit && audit.leaks.length);
  if (leaked) notes.push(`the critic touched things outside its bundle, so this review isn't code-blind and doesn't count: ${audit.leaks.slice(0, 5).join('; ')}`);

  const sizeCache = new Map();
  const sizeOf = (id) => {
    if (!sizeCache.has(id)) {
      const a = manifest.artifacts.find((x) => x.id === id);
      sizeCache.set(id, a && IMAGE_EXT.has(path.extname(a.file).toLowerCase()) ? imageSize(path.join(bundleDir, a.file)) : null);
    }
    return sizeCache.get(id);
  };
  let droppedBoxes = 0;
  const checkEvidence = (ev) => {
    const list = Array.isArray(ev) ? ev : ev ? [ev] : [];
    const good = [], bad = [], unopened = [];
    for (const e of list) {
      const ref = typeof e === 'string' ? e : e && e.artifact;
      const at = typeof e === 'object' && e ? String(e.at ?? '') : '';
      if (isMeasurementRef(ref)) {
        if (namesMeasurement(at) || namesMeasurement(ref)) good.push({ artifact: 'measurements', at });
        else bad.push(`${ref} (names no real measurement)`);
        continue;
      }
      const id = resolveArtifact(ref);
      if (!id) bad.push(String(ref));
      else if (opened && !opened.has(id)) unopened.push(id);
      else {
        const item = { artifact: id, at };
        if (e && typeof e === 'object' && e.box != null) {
          const box = parseBox(e.box, sizeOf(id));
          if (box) item.box = box; else droppedBoxes++;
        }
        good.push(item);
      }
    }
    return { good, bad, unopened, total: list.length };
  };
  const evidenceErrors = (ev) => [
    ev.bad.length ? `evidence cites unknown artifact(s): ${ev.bad.join(', ')}` : '',
    ev.unopened.length ? `evidence cites artifact(s) the critic never opened: ${ev.unopened.join(', ')}` : '',
  ].filter(Boolean).join('; ');
  const briefText = readText(path.join(bundleDir, 'brief.md'));
  const criteria = new Set(manifest.criteria || []);
  const slopNames = manifest.slop_patterns || null;

  const rawFindings = Array.isArray(review.findings) ? review.findings : [];
  const valid = [];
  const rejected = [];
  const seenIds = new Set();
  rawFindings.forEach((f, i) => {
    f = f && typeof f === 'object' ? f : {};
    let id = typeof f.id === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(f.id) ? f.id : `F${i + 1}`;
    while (seenIds.has(id)) id = `${id}x`;
    seenIds.add(id);
    const errs = [];
    const kind = f.kind == null ? 'quality' : norm(f.kind);
    if (!FINDING_KIND.includes(kind)) errs.push(`unknown kind "${f.kind}"`);
    const severity = norm(f.severity);
    if (!SEVERITY.includes(severity)) errs.push(`unknown severity "${f.severity}"`);
    let confidence = Number(f.confidence);
    if (Number.isFinite(confidence) && confidence > 1 && confidence <= 100) { confidence /= 100; notes.push(`${id}: confidence given as a percentage, read as ${confidence}`); }
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) errs.push(`confidence must be 0 to 1 (got ${JSON.stringify(f.confidence)})`);
    const ev = checkEvidence(f.evidence);
    if (!ev.good.length) errs.push(ev.total ? evidenceErrors(ev) : 'no evidence');
    const observation = String(f.observation ?? '').trim();
    if (!observation) errs.push('no observation');
    const briefQuote = f.brief_quote == null ? null : String(f.brief_quote);
    if (['missing', 'contradicts'].includes(kind)) {
      if (!briefQuote || !briefQuote.trim()) errs.push(`a "${kind}" finding needs a brief_quote`);
      else if (!quoteInBrief(briefQuote, briefText)) errs.push(`brief_quote isn't in brief.md: "${trunc(briefQuote, 80)}"`);
    } else if (briefQuote && !quoteInBrief(briefQuote, briefText)) {
      warnings.push(`${id}: brief_quote isn't in brief.md (ignored, since a ${kind} finding doesn't need one)`);
    }
    const criterion = String(f.criterion ?? (kind === 'quality' ? '' : 'scope')) || (kind === 'quality' ? 'unspecified' : 'scope');
    if (errs.length) { rejected.push({ id, reasons: errs, observation: trunc(observation, 120) }); return; }
    if (kind === 'quality' && criteria.size && !criteria.has(criterion)) warnings.push(`${id}: criterion "${criterion}" isn't in the rubric`);
    if (ev.bad.length || ev.unopened.length) warnings.push(`${id}: dropped some evidence (${evidenceErrors(ev)})`);
    if (ev.good.some((e) => e.box) && ev.good.every((e) => VAGUE_AT.test(e.at.trim()))) warnings.push(`${id}: evidence says where but not what ("${trunc(ev.good[0].at, 30)}"); name the element`);
    let pattern = f.pattern == null || f.pattern === '' ? null : String(f.pattern).trim().toUpperCase();
    if (pattern && !(slopNames ? pattern in slopNames : /^[A-Z]\d{1,2}$/.test(pattern))) { warnings.push(`${id}: pattern "${trunc(String(f.pattern), 20)}" isn't a row of the slop checklist, ignored`); pattern = null; }
    valid.push({
      id, kind, criterion, severity, confidence,
      evidence: ev.good,
      observation,
      problem: String(f.problem ?? '').trim(),
      fix: String(f.fix ?? '').trim(),
      brief_quote: briefQuote && quoteInBrief(briefQuote, briefText) ? briefQuote : null,
      matches_prior: typeof f.matches_prior === 'string' && f.matches_prior.trim() ? f.matches_prior.trim() : null,
      pattern,
    });
  });

  // ---- the asks ledger: every explicit ask and constraint in the brief, accounted for with evidence ----
  const rawAsks = Array.isArray(review.asks) ? review.asks : null;
  const asks = [];
  (rawAsks || []).forEach((a, i) => {
    if (!a || typeof a !== 'object') return;
    const quote = String(a.quote ?? '').trim();
    let status = norm(a.status).replace(/[\s-]+/g, '_');
    if (!ASK_STATUS.includes(status)) { warnings.push(`ask ${i + 1}: unknown status "${a.status}", treated as cannot_tell`); status = 'cannot_tell'; }
    if (!quote || !quoteInBrief(quote, briefText)) { warnings.push(`ask ${i + 1} dropped: its quote isn't in brief.md ("${trunc(quote, 60)}")`); return; }
    const ev = checkEvidence(a.evidence);
    if (!['cannot_tell', 'not_visual'].includes(status) && !ev.good.length) { warnings.push(`ask "${trunc(quote, 40)}" (${status}) cites no valid artifact, so it counts as cannot_tell`); status = 'cannot_tell'; }
    asks.push({ quote, status, evidence: ev.good, note: String(a.note ?? '').trim() });
  });
  // An ask an earlier critic listed and this one left out isn't "met": nothing checked it this round.
  if (rawAsks) {
    for (const e of earlierAsks(dir, ledger, round)) {
      if (asks.some((a) => asksOverlap(a.quote, e.quote)) || !quoteInBrief(e.quote, briefText)) continue;
      const status = e.status === 'not_visual' ? 'not_visual' : 'cannot_tell';
      asks.push({ quote: e.quote, status, evidence: [], note: 'An earlier critic listed this ask and this one left it out, so nothing checked it this round.', carried: true });
      warnings.push(`ask "${trunc(e.quote, 60)}" was listed by an earlier critic and is missing from this review, so it counts as ${status}`);
    }
  }
  // An unmet ask the critic didn't also file as a finding becomes one, so it can't slip through a pass.
  const overlaps = asksOverlap;
  const priorFor = (quote) => Object.entries(ledger.findings).find(([, f]) => f.brief_quote && overlaps(f.brief_quote, quote) && f.status !== 'rejected');
  let askN = 0;
  for (const a of asks) {
    const unmet = ['missing', 'contradicted', 'partial'].includes(a.status);
    if (!unmet && a.status !== 'cannot_tell') continue;
    if (valid.some((f) => f.brief_quote && overlaps(f.brief_quote, a.quote))) continue;
    let id = `A${++askN}`;
    while (seenIds.has(id)) id = `${id}x`;
    seenIds.add(id);
    const prior = priorFor(a.quote);
    valid.push({
      id, kind: a.status === 'contradicted' ? 'contradicts' : 'missing', criterion: 'scope',
      severity: 'major',
      // cannot_tell lands in "verify": the captures don't show this ask, so capture it next round.
      confidence: unmet ? 0.8 : 0.4,
      evidence: a.evidence.length ? a.evidence : [{ artifact: 'measurements', at: 'no artifact shows this ask' }],
      observation: a.note || (unmet ? `The brief asks for "${trunc(a.quote, 80)}", and the critic marked it ${a.status}.` : `No capture shows whether "${trunc(a.quote, 80)}" is met.`),
      problem: unmet ? `An ask from the brief is ${a.status}.` : 'An ask from the brief cannot be checked from these captures.',
      fix: unmet ? `Deliver what the brief says: "${trunc(a.quote, 120)}".` : `Capture the state, viewport or moment that shows "${trunc(a.quote, 80)}".`,
      brief_quote: a.quote,
      matches_prior: prior ? prior[0] : null,
      from_asks: true,
    });
    notes.push(`ask "${trunc(a.quote, 60)}" is ${a.status} and had no finding of its own, so the gate filed it as ${id}${unmet ? ' (must-fix)' : ' (verify: capture it)'}`);
  }
  const askCounts = {
    total: asks.length,
    met: asks.filter((a) => a.status === 'met').length,
    unmet: asks.filter((a) => ['missing', 'contradicted', 'partial'].includes(a.status)).length,
    cannot_tell: asks.filter((a) => a.status === 'cannot_tell').length,
    not_visual: asks.filter((a) => a.status === 'not_visual').length,
  };
  // No render can show these (stack, file layout, load time...). The critic is code-blind, so they go back to
  // the builder, who has to check them and say in the report that the critic didn't.
  const notVisual = asks.filter((a) => a.status === 'not_visual').map((a) => a.quote);
  if (notVisual.length) notes.push(`${notVisual.length} ask(s) can't be seen in any render, so the critic didn't check them. Check each one yourself and report it as self-checked: ${notVisual.map((q) => `"${trunc(q, 60)}"`).join(', ')}`);
  if (asks.length && notVisual.length === asks.length) warnings.push('the critic marked every ask not_visual, so nothing in the brief was checked against the captures. If any of them shows on screen, run a fresh critic.');

  const scores = Array.isArray(review.scores)
    ? review.scores.filter((s) => s && typeof s === 'object').map((s) => ({ criterion: String(s.criterion), score: Number(s.score) }))
    : review.scores && typeof review.scores === 'object'
      ? Object.entries(review.scores).map(([criterion, score]) => ({ criterion, score: Number(score) }))
      : [];
  for (const s of scores) if (!Number.isInteger(s.score) || s.score < 1 || s.score > 5) warnings.push(`score for "${s.criterion}" isn't an integer from 1 to 5`);
  const unexplained = scores.filter((s) => Number.isInteger(s.score) && s.score <= 2 && !valid.some((f) => f.criterion === s.criterion)).map((s) => `${s.criterion} (${s.score})`);
  if (unexplained.length) warnings.push(`low scores with no finding under the same criterion: ${unexplained.join(', ')}`);

  // ---- elevate: what the critic says would raise each criterion, with evidence. Below the quality bar it's a must-fix. ----
  const elevate = [];
  (Array.isArray(review.elevate) ? review.elevate : []).forEach((e, i) => {
    if (!e || typeof e !== 'object') return;
    const criterion = String(e.criterion ?? '').trim();
    const change = String(e.change ?? '').trim();
    const ev = checkEvidence(e.evidence);
    if (!change) { warnings.push(`elevate ${i + 1} dropped: it says no change`); return; }
    if (!ev.good.length) { warnings.push(`elevate ${i + 1} dropped: ${ev.total ? evidenceErrors(ev) : 'no evidence'}`); return; }
    if (criteria.size && !criteria.has(criterion)) warnings.push(`elevate ${i + 1}: criterion "${criterion}" isn't in the rubric`);
    elevate.push({ criterion, change, why: String(e.why ?? '').trim(), evidence: ev.good });
  });
  const bar = ledger.quality_bar ?? DEFAULT_BAR;
  const lifted = new Set();
  let liftN = 0;
  for (const s of scores) {
    if (!Number.isInteger(s.score) || s.score < 1 || s.score >= bar || lifted.has(s.criterion)) continue;
    if (criteria.size && !criteria.has(s.criterion)) continue;
    lifted.add(s.criterion);
    // A confident blocker or major under the same criterion already carries it.
    if (valid.some((f) => f.criterion === s.criterion && ['blocker', 'major'].includes(f.severity) && f.confidence >= minConf)) continue;
    const ups = elevate.filter((e) => e.criterion === s.criterion);
    let id = `L${++liftN}`;
    while (seenIds.has(id)) id = `${id}x`;
    seenIds.add(id);
    const prior = Object.entries(ledger.findings).find(([, f]) => f.from_lift && f.criterion === s.criterion && f.status !== 'rejected');
    valid.push({
      id, kind: 'quality', criterion: s.criterion, severity: 'major',
      confidence: Math.max(minConf, 0.7),
      evidence: ups.length ? ups.flatMap((u) => u.evidence).slice(0, 4) : [{ artifact: 'measurements', at: `scores.${s.criterion}` }],
      observation: `${s.criterion} scored ${s.score}/5, below the quality bar of ${bar}/5.${ups.length && ups[0].why ? ` ${ups.map((u) => u.why).filter(Boolean).join(' ')}` : ''}`,
      problem: `The work doesn't break anything here, but it doesn't reach the quality bar (${bar}: ${bar >= 4 ? 'professional, defensible to a picky senior designer' : 'acceptable'}).`,
      fix: ups.length ? ups.map((u) => u.change).join(' Also: ') : `Lift ${s.criterion} to ${bar}/5 or better, going by the rubric's "${s.criterion}" section. The critic gave no specific upgrade.`,
      brief_quote: null,
      matches_prior: prior ? prior[0] : null,
      from_lift: true,
    });
    if (!ups.length) warnings.push(`${s.criterion} scored ${s.score}/5 (bar ${bar}) and the critic gave no "elevate" entry for it, so the lift ${id} has no specific direction`);
    notes.push(`${s.criterion} scored ${s.score}/5, below the quality bar of ${bar}, so the gate filed lift ${id} (must-fix)`);
  }
  const upgrades = elevate.filter((e) => !lifted.has(e.criterion));
  if (droppedBoxes) warnings.push(`${droppedBoxes} evidence box(es) dropped: a box is [x, y, w, h] as fractions of the image`);

  const bucketOf = (f) => {
    if (f.severity === 'blocker' || f.severity === 'major') return f.confidence >= minConf ? 'must_fix' : 'verify';
    if (f.severity === 'minor') return f.confidence >= 0.5 ? 'polish' : 'ignored';
    return 'ignored';
  };
  const buckets = { must_fix: [], verify: [], polish: [], ignored: [] };
  for (const f of valid) buckets[bucketOf(f)].push(f);
  for (const b of Object.values(buckets)) b.sort((a, c) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(c.severity) || c.confidence - a.confidence);

  // ---- requests: what the critic needs captured, structured so "judge.mjs requests" can turn them into commands ----
  const requests = [];
  for (const r of Array.isArray(review.requests) ? review.requests : []) {
    if (!r || typeof r !== 'object' || !String(r.need ?? '').trim()) continue;
    const q = { need: String(r.need).trim(), why: String(r.why ?? '').trim(), for: r.for == null ? null : String(r.for) };
    const aid = r.artifact != null ? resolveArtifact(r.artifact) : null;
    if (aid) {
      q.artifact = aid;
      const box = r.box != null ? parseBox(r.box, sizeOf(aid)) : null;
      if (box) q.box = box;
    }
    if (Array.isArray(r.window) && r.window.length === 2 && r.window.every((n) => Number.isFinite(Number(n))) && Number(r.window[1]) > Number(r.window[0])) q.window = r.window.map(Number);
    if (typeof r.viewport === 'string' && r.viewport.trim()) q.viewport = r.viewport.trim();
    requests.push(q);
  }

  let expectedPrior = [];
  const priorPath = path.join(bundleDir, 'prior.json');
  if (exists(priorPath)) expectedPrior = (readJson(priorPath).findings || []).map((p) => p.id);
  const rulings = [];
  for (const p of Array.isArray(review.prior) ? review.prior : []) {
    if (!p || typeof p !== 'object') continue;
    const pid = String(p.id ?? '');
    if (!ledger.findings[pid]) { warnings.push(`prior ruling "${pid}" doesn't match any earlier finding`); continue; }
    let status = norm(p.status);
    if (!PRIOR_STATUS.includes(status)) { warnings.push(`prior ruling ${pid}: unknown status "${p.status}", treated as cannot_tell`); status = 'cannot_tell'; }
    const ev = checkEvidence(p.evidence);
    if (status !== 'cannot_tell' && !ev.good.length) { warnings.push(`prior ruling ${pid} (${status}) cites no valid artifact, so it's treated as cannot_tell`); status = 'cannot_tell'; }
    if (!rulings.some((r) => r.id === pid)) rulings.push({ id: pid, status, evidence: ev.good, note: String(p.note ?? '').trim() });
  }
  // A lift is settled by the score itself: once its criterion reaches the bar, it's resolved.
  for (const [pid, f] of Object.entries(ledger.findings)) {
    if (!f.from_lift || !OPEN.has(f.status) || f.status === 'rejected') continue;
    const s = scores.find((x) => x.criterion === f.criterion && Number.isInteger(x.score));
    if (!s) continue;
    const r = rulings.find((x) => x.id === pid);
    if (s.score >= bar) {
      if (r) { r.status = 'resolved'; r.note = `${r.note ? `${r.note} ` : ''}(${f.criterion} scored ${s.score}/5, at or above the bar)`; }
      else rulings.push({ id: pid, status: 'resolved', evidence: [], note: `${f.criterion} scored ${s.score}/5 this round, at or above the bar of ${bar}` });
    } else if (!r) rulings.push({ id: pid, status: 'still_open', evidence: [], note: `${f.criterion} still scores ${s.score}/5, below the bar of ${bar}` });
  }
  // The same review can't both rule a prior finding resolved and raise it again: the new finding wins,
  // so the prior one stays open (not "resolved", and not a regression, which means it came back in a later round).
  for (const [bucket, list] of Object.entries(buckets)) {
    if (bucket === 'ignored') continue;
    for (const f of list) {
      const r = f.matches_prior && rulings.find((x) => x.id === f.matches_prior);
      if (!r || r.status !== 'resolved') continue;
      r.status = 'still_open';
      r.note = `${r.note ? `${r.note} ` : ''}(ruled resolved, but this review raised it again as R${round}-${f.id}, so it stays open)`;
      notes.push(`${r.id}: the critic ruled it resolved and also raised it again as R${round}-${f.id}; it stays open`);
    }
  }
  const unchecked = expectedPrior.filter((pid) => !rulings.some((r) => r.id === pid));
  if (unchecked.length) warnings.push(`critic didn't rule on prior finding(s) ${unchecked.join(', ')}, so they keep their last status`);

  const total = rawFindings.length;
  const unusable = total >= 2 && rejected.length / total >= 0.5;
  if (rejected.length && total) notes.push(`${rejected.length} of ${total} findings rejected for bad evidence or format${rejected.length / total >= 0.3 ? '. That rate suggests the critic is guessing, so consider a stronger critic model.' : ''}`);

  const statusAfter = (pid) => {
    const r = rulings.find((x) => x.id === pid);
    return r ? r.status : ledger.findings[pid].status;
  };
  const priorOpenMustFix = Object.entries(ledger.findings)
    .filter(([pid, f]) => f.bucket === 'must_fix' && f.status !== 'rejected' && OPEN.has(statusAfter(pid)))
    .map(([pid]) => pid);
  const blocking = new Set(priorOpenMustFix);
  for (const f of buckets.must_fix) if (!(f.matches_prior && blocking.has(f.matches_prior))) blocking.add(`R${round}-${f.id}`);
  const verifyBlockers = buckets.verify.filter((f) => f.severity === 'blocker').length;
  const blockingCount = blocking.size + verifyBlockers;
  const resolvedNow = rulings.filter((r) => r.status === 'resolved').length;

  const coverageGap = !opened || skipped.length > 0;
  const noAsks = askCounts.total === 0 && norm(briefText).length > 0;
  let decision;
  if (leaked || unusable) decision = attempt >= 2 ? 'STOP_CRITIC_UNRELIABLE' : 'RERUN_CRITIC';
  else if (blockingCount === 0 && coverageGap) {
    decision = attempt >= 2 ? 'STOP_CRITIC_UNRELIABLE' : 'RERUN_CRITIC';
    notes.push('nothing blocking was found, but a pass needs every image looked at, and this critic skipped some or didn\'t say what it opened.');
  }
  else if (blockingCount === 0 && noAsks) {
    decision = attempt >= 2 ? 'STOP_CRITIC_UNRELIABLE' : 'RERUN_CRITIC';
    notes.push(`nothing blocking was found, but a pass needs the "asks" ledger: every explicit ask in the brief, quoted and checked. This review ${rawAsks ? 'had no ask that quotes brief.md' : 'had no "asks" field'}.`);
  }
  else if (blockingCount === 0) decision = reviewer === 'self' ? 'SELF_PASS' : 'PASS';
  else if (verdict === 'rethink' && buckets.must_fix.some((f) => f.severity === 'blocker')) decision = 'RETHINK';
  else decision = 'REVISE';

  let wouldBe = null;
  if (decision === 'REVISE' || decision === 'RETHINK') {
    const prev = [...ledger.rounds].reverse().find((r) => r.round < round && r.counts);
    if (round >= ledger.max_rounds) { wouldBe = decision; decision = 'STOP_MAX_ROUNDS'; }
    else if (prev && blockingCount >= prev.counts.blocking && resolvedNow === 0) { wouldBe = decision; decision = 'STOP_PLATEAU'; }
  }
  const discard = REGATE.has(decision);
  if (!discard) {
    if (verdict === 'pass' && blockingCount > 0) notes.push('the critic said "pass", but its own findings or prior rulings include must-fix items. The gate overrides it.');
    if (verdict && verdict !== 'pass' && blockingCount === 0) notes.push(`the critic said "${verdict}", but nothing it reported clears the must-fix bar (blocker or major at confidence ≥ ${minConf}). The gate passes it; polish items are listed.`);
  }

  const coverage = opened ? `${visual.length - skipped.length}/${visual.length} ${coverageSource}` : 'unknown';
  const counts = { must_fix: buckets.must_fix.length, verify: buckets.verify.length, polish: buckets.polish.length, ignored: buckets.ignored.length, rejected: rejected.length, resolved: resolvedNow, blocking: blockingCount, coverage, transcript_leaks: audit ? audit.leaks.length : null, asks: askCounts };
  if (!discard) {
    for (const r of rulings) {
      const pf = ledger.findings[r.id];
      pf.status = r.status;
      pf.history.push({ round, status: r.status, note: trunc(r.note, 200) });
      if (OPEN.has(r.status)) pf.last_open_round = round;
    }
    for (const [bucket, list] of Object.entries(buckets)) {
      for (const f of list) {
        const pf = f.matches_prior ? ledger.findings[f.matches_prior] : null;
        if (pf && pf.status !== 'rejected') {
          const wasResolved = pf.status === 'resolved';
          if (bucket !== 'ignored') {
            pf.status = wasResolved ? 'regressed' : 'still_open';
            pf.last_open_round = round;
          }
          if (BUCKET_RANK[bucket] < BUCKET_RANK[pf.bucket]) { pf.bucket = bucket; pf.severity = f.severity; pf.confidence = f.confidence; }
          pf.history.push({ round, status: wasResolved ? 'regressed' : 'raised_again', as: `R${round}-${f.id}`, observation: trunc(f.observation, 200) });
          if (wasResolved && bucket !== 'ignored') warnings.push(`${f.matches_prior} had been resolved and is back (raised again as R${round}-${f.id}): a regression`);
          f.ledger_id = f.matches_prior;
          continue;
        }
        if (f.matches_prior) warnings.push(`R${round}-${f.id}: matches_prior "${f.matches_prior}" isn't a known finding, so it's recorded as new`);
        const gid = `R${round}-${f.id}`;
        const { id: _drop, ...rest } = f;
        ledger.findings[gid] = {
          round, ...rest, bucket,
          status: bucket === 'ignored' ? 'ignored' : 'open',
          last_open_round: round,
          history: [{ round, status: 'raised' }],
        };
        f.ledger_id = gid;
      }
    }
  }
  Object.assign(entry, {
    gated_at: now(), reviewer, model, attempts: attempt, critic_verdict: verdict, decision, counts,
    gut_reaction: trunc(review.gut_reaction, 300), summary: trunc(review.summary, 600),
    not_visual_asks: notVisual,
    scores, quality_bar: bar,
  });
  // For the builder, never the critic: each boxed finding drawn onto a copy of its artifact, plus an enlarged crop.
  const annotated = [];
  if (!discard && hasFfmpeg()) {
    const annDir = path.join(roundDir, 'annotated');
    fs.rmSync(annDir, { recursive: true, force: true });
    for (const bucket of ['must_fix', 'verify', 'polish']) {
      for (const f of buckets[bucket]) {
        const lid = f.ledger_id || `R${round}-${f.id}`;
        for (const e of f.evidence) {
          if (!e.box) continue;
          const a = manifest.artifacts.find((x) => x.id === e.artifact);
          if (!a || !IMAGE_EXT.has(path.extname(a.file).toLowerCase())) continue;
          fs.mkdirSync(annDir, { recursive: true });
          const base = path.join(annDir, `${slugId(lid)}-${slugId(a.id)}`);
          const files = [];
          if (ffImage(path.join(bundleDir, a.file), `${base}.png`, e.box, 'draw')) files.push(`${base}.png`);
          if (ffImage(path.join(bundleDir, a.file), `${base}-zoom.png`, e.box, 'zoom')) files.push(`${base}-zoom.png`);
          if (files.length) { f.annotated = (f.annotated || []).concat(files.map(rel)); annotated.push(...files); }
          if (ledger.findings[lid]) ledger.findings[lid].annotated = f.annotated;
        }
      }
    }
  }
  saveLedger(dir, ledger);
  // The slop tells this review found, by checklist row: what the builder fell into, at a glance.
  const slop = ['must_fix', 'verify', 'polish'].flatMap((b) => buckets[b].filter((f) => f.pattern).map((f) => ({ pattern: f.pattern, name: (slopNames && slopNames[f.pattern]) || null, id: f.ledger_id || `R${round}-${f.id}`, severity: f.severity, bucket: b })));
  const gate = { round, decision, would_be: wouldBe, reviewer, model, critic_verdict: verdict, min_confidence: minConf, quality_bar: bar, counts, asks, buckets, slop, elevate: upgrades, rejected, prior_rulings: rulings, still_open_from_earlier: priorOpenMustFix, keep: review.keep || [], requests, scores, annotated: annotated.map(rel), warnings, notes };
  writeJson(path.join(roundDir, 'gate.json'), gate);
  if (reviewArg === '-' || path.resolve(String(reviewArg)) !== path.resolve(path.join(roundDir, 'review.json'))) writeJson(path.join(roundDir, 'review.json'), review);

  printDecision({ round, max: ledger.max_rounds, decision, wouldBe, reviewer, model, verdict, coverage, asks: askCounts, gut: review.gut_reaction, buckets, rejected, rulings, priorOpenMustFix, requests, upgrades, annotated, bar, scores, slop, warnings, notes, ledger });
}

function printDecision(o) {
  const L = (s = '') => console.log(s);
  L(`frame-judge · round ${o.round}/${o.max} · DECISION: ${o.decision}${o.wouldBe ? ` (would be ${o.wouldBe})` : ''}`);
  L(`critic: ${o.reviewer}${o.model ? ` (${o.model})` : ''}${o.verdict ? ` · critic verdict: ${o.verdict}` : ''}${o.coverage ? ` · images opened: ${o.coverage}` : ''}`);
  if (o.asks && o.asks.total) L(`brief: ${o.asks.met}/${o.asks.total - (o.asks.not_visual || 0)} ${o.asks.not_visual ? 'visual ' : ''}asks met${o.asks.unmet ? ` · ${o.asks.unmet} unmet` : ''}${o.asks.cannot_tell ? ` · ${o.asks.cannot_tell} not shown in the captures` : ''}${o.asks.not_visual ? ` · ${o.asks.not_visual} not visual (yours to check)` : ''}`);
  if (o.scores && o.scores.length) L(`scores (bar ${o.bar}/5): ${o.scores.map((s) => `${s.criterion} ${s.score}${Number.isInteger(s.score) && s.score < o.bar ? '↓' : ''}`).join(' · ')}`);
  if (o.reason) L(`reason: ${o.reason}`);
  if (o.gut) L(`gut reaction: "${trunc(o.gut, 200)}"`);
  if (o.slop && o.slop.length) L(`slop tells: ${o.slop.map((t) => `${t.pattern}${t.name ? ` ${t.name.toLowerCase()}` : ''} (${t.id}, ${t.severity})`).join(' · ')}`);
  const show = (title, list) => {
    if (!list || !list.length) return;
    L(`\n${title}`);
    for (const f of list) {
      const lid = f.ledger_id || `R${o.round}-${f.id}`;
      const merged = f.ledger_id && f.ledger_id !== `R${o.round}-${f.id}` ? ` (critic's ${f.id}, same issue as ${f.ledger_id})` : '';
      L(`  ${lid}${merged}  ${f.severity} ${f.confidence.toFixed(2)}  ${f.from_lift ? `lift ${f.criterion}` : f.kind === 'quality' ? f.criterion : f.kind}${f.pattern ? ` [${f.pattern}]` : ''}: ${trunc(f.observation, 110)}`);
      if (f.fix) L(`      fix: ${trunc(f.fix, 160)}`);
      if (f.annotated && f.annotated.length) L(`      see: ${f.annotated.join('  ')}`);
    }
  };
  if (o.buckets) {
    show('MUST FIX', o.buckets.must_fix);
    show('VERIFY (recapture closer before fixing, don\'t blind-fix)', o.buckets.verify);
    show('POLISH (fix if cheap)', o.buckets.polish);
  }
  if (o.upgrades && o.upgrades.length) {
    L('\nELEVATE (optional: what the critic says would push it higher; do these once must-fix is clear)');
    for (const u of o.upgrades) L(`  ${u.criterion}: ${trunc(u.change, 140)}`);
  }
  if (o.priorOpenMustFix && o.priorOpenMustFix.length) {
    L('\nSTILL OPEN FROM EARLIER ROUNDS');
    for (const pid of o.priorOpenMustFix) { const f = o.ledger.findings[pid]; if (f) L(`  ${pid}  ${f.status}  ${trunc(f.observation, 110)}`); }
  }
  if (o.rulings && o.rulings.length) {
    const res = o.rulings.filter((r) => r.status === 'resolved').map((r) => r.id);
    if (res.length) L(`\nRESOLVED THIS ROUND: ${res.join(', ')}`);
  }
  if (o.rejected && o.rejected.length) {
    L('\nREJECTED (not counted)');
    for (const r of o.rejected) L(`  ${r.id}: ${r.reasons.join('; ')}`);
  }
  if (o.requests && o.requests.length) {
    L('\nCRITIC REQUESTS (capture these for the next round; "judge.mjs requests" prints the commands)');
    for (const r of o.requests) if (r && r.need) L(`  - ${trunc(r.need, 120)}${r.for ? ` (for ${r.for})` : ''}`);
  }
  if (o.annotated && o.annotated.length) L(`\nANNOTATED (for you, not the critic): ${o.annotated.length} image(s) with each boxed finding drawn on it, in ${rel(path.dirname(o.annotated[0]))}`);
  if ((o.warnings && o.warnings.length) || (o.notes && o.notes.length)) {
    L('\nNOTES');
    for (const w of [...(o.notes || []), ...(o.warnings || [])]) L(`  - ${w}`);
  }
  const next = {
    PASS: 'Report to the user ("judge.mjs status" prints the block). Lead with the critic\'s verdict.',
    SELF_PASS: 'Report, and say plainly this was a self-review, not an independent critic.',
    REVISE: 'Fix every must-fix item, answer each with "judge.mjs respond <id> fixed|disputed|wont-fix ...", recapture EVERYTHING, then "judge.mjs bundle ...".',
    RETHINK: 'Stop patching. Tell the user the critic thinks the approach is wrong at the root (summary in gate.json), and agree on a direction before rebuilding.',
    STOP_MAX_ROUNDS: 'Round cap reached. Report what is still open ("judge.mjs status") and ask the user whether to continue (judge.mjs set max-rounds N).',
    STOP_PLATEAU: 'This round resolved nothing. You are going in circles. Report and ask the user how to proceed ("bundle --force" continues anyway).',
    RERUN_CRITIC: 'That review was unusable. Spawn a FRESH critic on the same bundle (same message) and gate again.',
    STOP_CRITIC_UNRELIABLE: 'Two unusable reviews. Suggest a stronger critic model or another fallback (references/platforms.md), then rerun.',
  }[o.decision];
  L(`\nNEXT: ${next}`);
}

function cmdRespond(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const [fid, actionRaw, ...rest] = args._;
  if (!fid || !actionRaw) die('usage: judge.mjs respond <finding-id> fixed|disputed|wont-fix "<note>" [--evidence image] [--quote "brief words"]');
  const f = ledger.findings[fid];
  if (!f) {
    const open = Object.entries(ledger.findings).filter(([, x]) => OPEN.has(x.status) && x.bucket !== 'ignored').map(([id]) => id);
    die(`unknown finding "${fid}". Open findings: ${open.join(', ') || 'none'}`);
  }
  const action = { fixed: 'fixed', fix: 'fixed', disputed: 'disputed', dispute: 'disputed', 'wont-fix': 'wont-fix', wont_fix: 'wont-fix', wontfix: 'wont-fix' }[String(actionRaw).toLowerCase()];
  if (!action) die('action must be fixed, disputed or wont-fix');
  const note = (rest.join(' ') || (args.note && args.note !== true ? String(one(args.note)) : '')).trim();
  if (!note) die('add a short note saying what you did, or why');
  const gated = lastGated(ledger);
  const resp = { action, note: note.slice(0, 500), round: gated ? gated.round : f.round, at: now() };
  if (action === 'disputed') {
    const ev = one(args.evidence);
    if (!ev || ev === true) die('a dispute needs visual evidence: --evidence <image> (a crop, extra frames). Code is not evidence.');
    const src = path.resolve(String(ev));
    const ext = path.extname(src).toLowerCase();
    if (!exists(src) || !IMAGE_EXT.has(ext)) die('evidence must be an existing image file (png, jpg, webp, gif)');
    fs.mkdirSync(path.join(dir, 'evidence'), { recursive: true });
    resp.evidence_file = `evidence/${slugId(fid)}${ext}`;
    fs.copyFileSync(src, path.join(dir, resp.evidence_file));
  }
  if (action === 'wont-fix') {
    const q = one(args.quote);
    if (!q || q === true) die('wont-fix needs --quote "<the user\'s words the fix would violate>"');
    if (!quoteInBrief(String(q), readText(path.join(dir, 'brief.md')))) die('that quote is not in brief.md. A wont-fix has to rest on the user\'s actual words.');
    resp.quote = String(q);
  }
  f.response = resp;
  saveLedger(dir, ledger);
  const pending = Object.entries(ledger.findings)
    .filter(([, x]) => x.bucket === 'must_fix' && OPEN.has(x.status) && !(x.response && x.response.round >= x.last_open_round))
    .map(([id]) => id);
  console.log(`frame-judge: ${fid} → ${action}`);
  console.log(pending.length ? `still unanswered must-fix: ${pending.join(', ')}` : 'all must-fix findings answered. Recapture everything, then bundle.');
}

function cmdStatus(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  if (args.json) { console.log(JSON.stringify(ledger, null, 2)); return; }
  const L = (s = '') => console.log(s);
  const gated = ledger.rounds.filter((r) => r.gated_at && r.counts);
  const last = gated[gated.length - 1];
  const pending = lastRound(ledger);
  L(`frame-judge status · ${ledger.rounds.length} round(s) of max ${ledger.max_rounds} · quality bar ${ledger.quality_bar ?? DEFAULT_BAR}/5 · critic model: ${ledger.critic_model || 'not chosen'} · unslop: ${ledger.unslop ? (ledger.avoid ? `on (${ledger.avoid.patterns} patterns avoided${ledger.avoid.traps ? `, ${ledger.avoid.traps} over-correction traps` : ''}${ledger.builder_model ? `, builder ${ledger.builder_model}` : ''})` : 'on, no avoid list yet') : 'off'}`);
  for (const r of ledger.rounds) {
    L(`  round ${r.round}: ${r.decision || (r.gated_at ? 'gated' : 'awaiting review')}${r.reviewer ? ` · ${r.reviewer}${r.model ? `/${r.model}` : ''}` : ''}${r.counts ? ` · must-fix ${r.counts.must_fix}, verify ${r.counts.verify}, polish ${r.counts.polish}, rejected ${r.counts.rejected}, resolved ${r.counts.resolved}` : ''}`);
  }
  if (pending && !pending.gated_at) L(`  → round ${pending.round} bundle is waiting for a critic: ${pending.bundle}`);
  if (!last) { L('\nNo gated round yet.'); return; }

  const F = Object.entries(ledger.findings);
  const label = (id, f) => `${id} ${trunc(f.observation, 70)}`;
  const fixed = F.filter(([, f]) => f.status === 'resolved' && f.bucket !== 'ignored');
  const open = F.filter(([, f]) => OPEN.has(f.status) && f.bucket !== 'ignored');
  const disputed = F.filter(([, f]) => f.response && f.response.action === 'disputed');
  const unanswered = open.filter(([, f]) => f.bucket === 'must_fix' && !(f.response && f.response.round >= f.last_open_round));
  const firstGut = gated.find((r) => r.gut_reaction);
  const independent = last.reviewer !== 'self';
  const passed = ['PASS', 'SELF_PASS'].includes(last.decision);

  L('\n--- report block (paste this, then add context) ---');
  L(`Critic: ${last.decision} on round ${last.round} of ${ledger.max_rounds} (${last.reviewer}${last.model ? `, model ${last.model}` : ''}, ${independent ? 'code-blind' : 'SELF-REVIEW, not independent'}${last.counts && last.counts.coverage ? `, images opened ${last.counts.coverage}` : ''})`);
  if (last.counts && last.counts.asks && last.counts.asks.total) {
    const A = last.counts.asks;
    const nv = A.not_visual || 0;
    if (A.total - nv > 0) L(`Brief: ${A.met} of ${A.total - nv} ${nv ? 'visual' : 'explicit'} asks met, each checked by the critic against the captures${A.cannot_tell ? ` (${A.cannot_tell} not shown in the captures)` : ''}`);
    if (nv) L(`Not visual, so NOT checked by the critic (say how you checked each one, or that you didn't): ${(last.not_visual_asks || []).map((q) => `"${trunc(q, 70)}"`).join(' · ')}`);
  }
  if (last.scores && last.scores.length) {
    const firstScored = gated.find((r) => r.scores && r.scores.length);
    const was = (c) => { const s = firstScored && firstScored !== last && firstScored.scores.find((x) => x.criterion === c); return s ? `${s.score}→` : ''; };
    L(`Scores (critic, bar ${last.quality_bar ?? ledger.quality_bar ?? DEFAULT_BAR}/5): ${last.scores.map((s) => `${s.criterion} ${was(s.criterion)}${s.score}`).join(' · ')}`);
  }
  if (ledger.pick && ledger.pick.winner) L(`Direction: picked blind from ${ledger.pick.variants} variants by a critic (${ledger.pick.winner_label} won)`);
  if (firstGut) L(`Round ${firstGut.round} gut reaction: "${firstGut.gut_reaction}"`);
  if (!passed) L(`Not passed. ${open.filter(([, f]) => f.bucket === 'must_fix').length} must-fix item(s) still open.`);
  if (fixed.length) L(`Fixed: ${fixed.map(([id, f]) => label(id, f)).join(' · ')}`);
  if (open.length) L(`Open: ${open.map(([id, f]) => `${id} (${f.severity}, ${f.status}) ${trunc(f.observation, 60)}`).join(' · ')}`);
  if (disputed.length) L(`Disputed: ${disputed.map(([id, f]) => `${id} → ${f.status === 'resolved' ? 'critic accepted the dispute' : 'critic upheld it'}`).join(' · ')}`);
  if (unanswered.length) L(`Unanswered must-fix: ${unanswered.map(([id]) => id).join(', ')}`);
  L(`Captures: ${last.bundle}/artifacts`);
}

const VIEWPORT_SPEC = /^(desktop|laptop|tablet|mobile|\d+x\d+(@\d+(\.\d+)?)?)$/i;
const shellQuote = (s) => (/^[\w./:@,=+-]+$/.test(String(s)) ? String(s) : `"${String(s).replace(/(["\\$`])/g, '\\$1')}"`);

function cmdRequests(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  const g = lastGated(ledger);
  if (!g) die('no gated round yet.');
  const roundDir = path.join(dir, `round-${g.round}`);
  const gate = readJson(path.join(roundDir, 'gate.json'));
  const lock = readJson(path.join(roundDir, 'bundle.lock.json'));
  const reqs = [...(gate.requests || [])];
  // A boxed verify item is a request too: the critic suspected something too small to confirm.
  for (const f of (gate.buckets && gate.buckets.verify) || []) {
    const e = (f.evidence || []).find((x) => x.box);
    const fid = f.ledger_id || `R${g.round}-${f.id}`;
    if (e && !reqs.some((r) => r.artifact === e.artifact && r.for && fid.endsWith(r.for))) reqs.push({ need: `a closer capture of the region behind verify item ${fid}`, for: fid, artifact: e.artifact, box: e.box });
  }
  if (!reqs.length) { console.log('frame-judge: the last round has no capture requests.'); return; }
  const origins = lock.origins || [];
  const originOf = (id) => origins.find((o) => o.artifacts && o.artifacts[id]);
  const scripts = path.join(SKILL_DIR, 'scripts');
  const outBase = path.join(dir, 'cap', `requests-r${g.round}`);
  const plan = reqs.map((r, i) => {
    const out = path.join(outBase, `req-${i + 1}`);
    const o = r.artifact ? originOf(r.artifact) : null;
    const meta = o ? o.artifacts[r.artifact] : null;
    const videoOrigin = (o && o.tool === 'video-frames' ? o : null) || origins.find((x) => x.tool === 'video-frames' && x.source);
    let argv = null;
    let hint = null;
    if (r.window && videoOrigin) {
      argv = [path.join(scripts, 'video-frames.mjs'), videoOrigin.source, '--out', out, '--as', 'motion', '--motion', `${r.window[0]}-${r.window[1]}`, '--motion-fps', 'source', '--overview', '0', '--keyframes', '0', '--events', '0'];
    } else if (r.window) {
      hint = 'no video capture in the last bundle to cut this window from: capture the motion first (capture-page --animate, then video-frames --motion a-b --motion-fps source)';
    } else if (o && o.tool === 'capture-page' && meta && meta.type === 'viewport' && meta.viewport && r.box && meta.scroll_y != null) {
      argv = [path.join(scripts, 'capture-page.mjs'), o.source, '--out', out, '--zoom', `${meta.viewport}@${meta.scroll_y}:${r.box.join(',')}`];
    } else if (o && o.tool === 'capture-page' && meta && meta.type === 'state') {
      hint = `that's a state shot: add "clip" (the element's selector) to the actions step that made ${r.artifact}, or a "shot" step right after it, and recapture`;
    } else if (o && o.tool === 'capture-page' && (VIEWPORT_SPEC.test(r.viewport || '') || (meta && meta.viewport))) {
      argv = [path.join(scripts, 'capture-page.mjs'), o.source, '--out', out, '--viewports', VIEWPORT_SPEC.test(r.viewport || '') ? r.viewport : meta.viewport];
    } else if (r.viewport && VIEWPORT_SPEC.test(r.viewport) && origins.some((x) => x.tool === 'capture-page')) {
      argv = [path.join(scripts, 'capture-page.mjs'), origins.find((x) => x.tool === 'capture-page').source, '--out', out, '--viewports', r.viewport];
    } else {
      hint = 'capture it by hand: an actions step with "shot" (and "clip"), another viewport, or a --motion window';
    }
    return { n: i + 1, need: r.need, for: r.for || null, argv, hint, out: argv ? out : null };
  });
  writeJson(path.join(roundDir, 'requests.json'), plan);
  console.log(`frame-judge: ${plan.length} capture request(s) from round ${g.round}`);
  const runs = [];
  for (const p of plan) {
    console.log(`\n  ${p.n}. ${trunc(p.need, 120)}${p.for ? ` (for ${p.for})` : ''}`);
    if (p.argv) {
      console.log(`     node ${p.argv.map(shellQuote).join(' ')}`);
      runs.push(p);
    } else console.log(`     -> ${p.hint}`);
  }
  if (args.run && runs.length) {
    console.log('');
    for (const p of runs) {
      const r = spawnSync(process.execPath, p.argv, { stdio: 'inherit', windowsHide: true });
      console.log(`  request ${p.n}: ${r.status === 0 ? `captured into ${rel(p.out)}` : `FAILED (exit ${r.status})`}`);
    }
  }
  const dirs = runs.map((p) => rel(p.out));
  if (dirs.length) console.log(`\nAfter recapturing EVERYTHING for the next round, add ${args.run ? 'these' : 'the folders these write'} to the bundle too: ${dirs.join(' ')}`);
}

// ---- pick: blind best-of-N. The critic sees 2 to 4 variants under shuffled neutral labels and picks one. ----
function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function cmdPick(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  if (ledger.rounds.length && !args.force) die('pick chooses the direction to build on, so it comes before round 1. Pass --force to run it anyway.');
  const variants = many(args.variant).map((v) => String(v).split(',').map((s) => s.trim()).filter(Boolean));
  if (variants.length < 2 || variants.length > 4) die('usage: judge.mjs pick --variant <capture dir>[,<dir>...] --variant <...>   (2 to 4 variants)');
  const pickDir = path.join(dir, 'pick');
  const bundleDir = path.join(pickDir, 'bundle');
  fs.rmSync(pickDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(bundleDir, 'artifacts'), { recursive: true });

  const labels = ['P', 'Q', 'R', 'S'].slice(0, variants.length);
  const order = shuffled(variants.map((_, i) => i));
  const key = {};
  const artifacts = [];
  const measurements = {};
  const kindHints = new Set();
  for (const [k, label] of labels.entries()) {
    const dirs = variants[order[k]].map((d) => path.resolve(d));
    key[label] = dirs;
    const add = (absFile, meta = {}) => {
      const ext = path.extname(absFile).toLowerCase();
      if (!IMAGE_EXT.has(ext) || !exists(absFile)) return;
      let id = `${label.toLowerCase()}-${slugId(meta.id || path.basename(absFile, ext))}`;
      for (let n = 2; artifacts.some((a) => a.id === id); n++) id = `${label.toLowerCase()}-${slugId(meta.id || path.basename(absFile, ext))}-${n}`;
      const file = `artifacts/${id}${ext}`;
      fs.copyFileSync(absFile, path.join(bundleDir, file));
      const entry = { id, file, variant: label, type: meta.type || 'image', shows: `variant ${label}: ${meta.shows || 'an image'}` };
      for (const f of ['viewport', 't', 'window', 'tiles']) if (meta[f] !== undefined) entry[f] = meta[f];
      artifacts.push(entry);
    };
    // Nothing the builder named (folders, files) may reach the critic: names like "safe" or "my-favorite"
    // would tell it which variant the builder prefers. Capture ids are mechanical; loose files get numbers.
    let loose = 0;
    const addLoose = (f) => add(f, { id: `image-${++loose}` });
    for (const [di, d] of dirs.entries()) {
      if (!exists(d)) die(`not found: ${d}`);
      if (!fs.statSync(d).isDirectory()) { addLoose(d); continue; }
      const capPath = path.join(d, 'capture.json');
      if (!exists(capPath)) { for (const f of walk(d)) addLoose(f); continue; }
      const cap = readJson(capPath);
      for (const k of [].concat(cap.kind_hint || [])) kindHints.add(k);
      if (cap.measurements && Object.keys(cap.measurements).length) measurements[`${label}/capture-${di + 1}`] = cap.measurements;
      for (const a of cap.artifacts || []) if (a.type !== 'video') add(path.resolve(d, a.file), a);
    }
    if (!artifacts.some((a) => a.variant === label)) die(`variant ${variants[order[k]].join(',')} has no images`);
  }
  const imageCount = artifacts.length;
  if (imageCount > MAX_IMAGES && !args.force) die(`${imageCount} images is too many for one pick (cap ${MAX_IMAGES}). Give each variant one viewport set and a contact sheet, or pass --force.`);

  let kinds = ledger.kinds && ledger.kinds.length ? [...ledger.kinds] : [...kindHints].filter((k) => KINDS.includes(k));
  if (!kinds.length) kinds = ['frontend'];
  kinds = KINDS.filter((k) => kinds.includes(k));
  const pickBrief = readText(path.join(REFS, 'pick-brief.md'));
  const rubric = kinds.map((k) => readText(path.join(REFS, `rubric-${k}.md`)).trim()).join('\n\n---\n\n') + '\n';
  const criteria = [...new Set([...rubric.matchAll(/^###\s+`([a-z0-9_-]+)`/gm)].map((m) => m[1]))];
  const brief = sanitizeBrief(readText(path.join(dir, 'brief.md')));
  fs.writeFileSync(path.join(bundleDir, 'PICK.md'), pickBrief);
  fs.writeFileSync(path.join(bundleDir, 'rubric.md'), rubric);
  fs.writeFileSync(path.join(bundleDir, 'brief.md'), brief);
  const avoidPath = path.join(dir, 'avoid.md');
  if (ledger.unslop && exists(avoidPath)) fs.writeFileSync(path.join(bundleDir, 'avoid.md'), readText(avoidPath));
  const manifest = {
    kind: 'pick', variants: labels, kinds, criteria,
    note: 'Variant labels were assigned at random and say nothing about order or quality. Artifact labels are mechanical descriptions written by capture scripts.',
    image_count: imageCount, artifacts, measurements,
  };
  writeJson(path.join(bundleDir, 'manifest.json'), manifest);
  writeJson(path.join(pickDir, 'pick.lock.json'), { created_at: now(), pick_sha256: sha256(pickBrief), rubric_sha256: sha256(rubric), kinds, key });
  const abs = path.resolve(bundleDir);
  const spawn = `You are the frame critic, judging a blind pick. Your bundle is ${abs}. Read ${path.join(abs, 'PICK.md')} and follow it exactly. Open nothing outside that folder. Reply with the pick JSON only.`;
  fs.writeFileSync(path.join(pickDir, 'spawn.txt'), spawn + '\n');
  ledger.pick = { created_at: now(), variants: labels.length, bundle: rel(bundleDir), gated_at: null, attempts: 0 };
  saveLedger(dir, ledger);
  console.log(`frame-judge: pick bundle ready at ${rel(bundleDir)}: ${labels.length} variants, ${imageCount} images, labels shuffled`);
  if (imageCount > WARN_IMAGES) console.log(`  warning: ${imageCount} images. Past ~20, image limits tighten: one contact sheet or 2 to 4 screens per variant is enough to choose a direction.`);
  console.log('\nSpawn a FRESH critic (no fork, no extra context) with exactly this message, or run critic-sandbox.mjs --pick:\n');
  console.log(spawn);
  console.log(`\nSave its reply to ${rel(path.join(pickDir, 'pick.json'))}, then: judge.mjs pick-gate --review ${rel(path.join(pickDir, 'pick.json'))}`);
}

function cmdPickGate(args) {
  const dir = stateDir(args);
  const ledger = loadLedger(dir);
  if (!ledger.pick) die('no pick bundle. Run "judge.mjs pick --variant ... --variant ..." first.');
  const pickDir = path.join(dir, 'pick');
  const bundleDir = path.join(pickDir, 'bundle');
  const lock = readJson(path.join(pickDir, 'pick.lock.json'));
  const manifest = readJson(path.join(bundleDir, 'manifest.json'));
  const pickNow = readText(path.join(bundleDir, 'PICK.md'));
  const rubricNow = readText(path.join(bundleDir, 'rubric.md'));
  const skillRubric = lock.kinds.map((k) => readText(path.join(REFS, `rubric-${k}.md`)).trim()).join('\n\n---\n\n') + '\n';
  if (sha256(pickNow) !== lock.pick_sha256 || sha256(pickNow) !== sha256(readText(path.join(REFS, 'pick-brief.md'))) || sha256(rubricNow) !== lock.rubric_sha256 || sha256(rubricNow) !== sha256(skillRubric))
    die('PICK.md or rubric.md in the pick bundle was edited after bundling. Re-run "judge.mjs pick" and a fresh critic.', 2);
  const reviewArg = one(args.review);
  if (!reviewArg) die('usage: judge.mjs pick-gate --review <file|-> [--transcript auto|<file.jsonl>]');
  const raw = reviewArg === '-' ? readStdin() : readText(path.resolve(String(reviewArg)));
  const attempt = (ledger.pick.attempts || 0) + 1;
  fs.writeFileSync(path.join(pickDir, `pick.attempt-${attempt}.txt`), raw);
  const model = args.model ? String(one(args.model)) : ledger.critic_model || null;
  const notes = [];
  const fail = (why) => {
    const decision = attempt >= 2 ? 'STOP_PICK_UNRELIABLE' : 'RERUN_PICK';
    Object.assign(ledger.pick, { attempts: attempt, decision, gated_at: now(), reason: why });
    saveLedger(dir, ledger);
    console.log(`frame-judge · pick · DECISION: ${decision}\nreason: ${why}`);
    for (const n of notes) console.log(`  - ${n}`);
    console.log(decision === 'RERUN_PICK' ? '\nNEXT: spawn a FRESH critic on the same pick bundle (same message) and pick-gate again.' : '\nNEXT: two unusable picks. Use a stronger critic model, or skip the pick and build on the variant you think fits the brief, and tell the user it was not picked independently.');
  };
  const review = extractJson(raw, isPick);
  if (!review) return fail('no JSON object with a "ranking" found in the reply');

  const labels = manifest.variants;
  const ids = new Map(manifest.artifacts.map((a) => [a.id, a]));
  const resolve = (ref) => {
    const r = String(ref ?? '').trim().replace(/\\/g, '/').split('/').pop();
    if (ids.has(r)) return r;
    const base = r.replace(/\.[a-z0-9]+$/i, '');
    return ids.has(base) ? base : null;
  };
  let audit = null;
  const tArg = args.transcript && args.transcript !== true ? String(one(args.transcript)) : null;
  if (tArg) {
    const tfile = tArg === 'auto' ? findTranscript(path.resolve(bundleDir), Date.parse(ledger.pick.created_at) - 60000) : path.resolve(tArg);
    if (tfile && exists(tfile)) audit = auditTranscript(tfile, [bundleDir, ...many(args['transcript-bundle']).map(String)]);
    else notes.push(tArg === 'auto' ? 'no critic transcript found, so coverage is self-reported' : `transcript not found: ${tArg}`);
  }
  if (audit && audit.leaks.length) return fail(`the critic touched things outside its bundle: ${audit.leaks.slice(0, 3).join('; ')}`);
  const opened = audit
    ? new Set([...audit.opened].filter((p) => /[\\/]artifacts[\\/]/.test(p)).map((p) => resolve(path.basename(p))).filter(Boolean))
    : Array.isArray(review.opened) ? new Set(review.opened.map(resolve).filter(Boolean)) : null;
  if (!opened) return fail('the critic didn\'t list what it opened ("opened")');
  const skipped = [...ids.keys()].filter((id) => !opened.has(id));
  if (skipped.length) return fail(`a pick needs every image looked at; the critic (${audit ? 'verified' : 'self-reported'}) skipped ${skipped.join(', ')}`);

  const ev = (list, label) => (Array.isArray(list) ? list : []).map((e) => {
    const id = resolve(e && e.artifact);
    return id && opened.has(id) && (!label || ids.get(id).variant === label) ? { artifact: id, at: String(e.at ?? '') } : null;
  }).filter(Boolean);
  const ranking = (Array.isArray(review.ranking) ? review.ranking : []).map((x) => String(x).trim().toUpperCase());
  if (ranking.length !== labels.length || !labels.every((l) => ranking.includes(l))) return fail(`"ranking" must list every variant exactly once (${labels.join(', ')}), best first`);
  const winner = ranking[0];
  if (review.winner && String(review.winner).trim().toUpperCase() !== winner) notes.push(`"winner" (${review.winner}) disagrees with ranking[0] (${winner}); the ranking wins`);
  const perVariant = {};
  for (const v of Array.isArray(review.variants) ? review.variants : []) {
    const l = String(v && v.label || '').trim().toUpperCase();
    if (!labels.includes(l)) continue;
    perVariant[l] = {
      scores: (Array.isArray(v.scores) ? v.scores : []).filter((s) => s && Number.isInteger(Number(s.score))).map((s) => ({ criterion: String(s.criterion), score: Number(s.score) })),
      asks_met: Number.isFinite(Number(v.asks_met)) ? Number(v.asks_met) : null,
      asks_total: Number.isFinite(Number(v.asks_total)) ? Number(v.asks_total) : null,
      strengths: (v.strengths || []).map((s) => ({ what: String(s && s.what || ''), evidence: ev(s && s.evidence, l) })).filter((s) => s.what && s.evidence.length),
      weaknesses: (v.weaknesses || []).map((s) => ({ what: String(s && s.what || ''), evidence: ev(s && s.evidence, l) })).filter((s) => s.what && s.evidence.length),
    };
  }
  const missingV = labels.filter((l) => !perVariant[l]);
  if (missingV.length) return fail(`no assessment for variant(s) ${missingV.join(', ')}: each one is judged on its own before they're compared`);
  const decisive = (Array.isArray(review.decisive) ? review.decisive : []).map((d) => ({ what: String(d && d.what || ''), evidence: ev(d && d.evidence) })).filter((d) => d.what && d.evidence.length);
  if (!decisive.length || !decisive.some((d) => d.evidence.some((e) => ids.get(e.artifact).variant === winner))) return fail('the pick cites no valid evidence from the winning variant for why it won');
  const carry = (Array.isArray(review.carry_over) ? review.carry_over : []).map((c) => {
    const from = String(c && c.from || '').trim().toUpperCase();
    return labels.includes(from) && from !== winner ? { from, what: String(c.what || ''), evidence: ev(c.evidence, from) } : null;
  }).filter((c) => c && c.what && c.evidence.length);
  const margin = ['clear', 'slight', 'tie'].includes(norm(review.margin)) ? norm(review.margin) : 'unstated';

  Object.assign(ledger.pick, {
    attempts: attempt, decision: 'PICKED', gated_at: now(), model,
    winner_label: winner, winner: lock.key[winner].map(rel),
    ranking: ranking.map((l) => ({ label: l, dirs: lock.key[l].map(rel), scores: perVariant[l].scores })),
    margin, why: trunc(review.why, 600), carry_over: carry.map((c) => ({ from: c.from, from_dirs: lock.key[c.from].map(rel), what: c.what })),
    coverage: `${opened.size}/${ids.size} ${audit ? 'verified' : 'self-reported'}`,
  });
  saveLedger(dir, ledger);
  writeJson(path.join(pickDir, 'gate.json'), { decision: 'PICKED', winner, ranking, margin, variants: perVariant, decisive, carry_over: carry, key: lock.key, notes });

  const L = (s = '') => console.log(s);
  L(`frame-judge · pick · DECISION: PICKED · images opened ${ledger.pick.coverage}${model ? ` · critic ${model}` : ''}`);
  L(`winner: variant ${winner} (${margin} margin) = ${ledger.pick.winner.join(', ')}`);
  for (const [i, l] of ranking.entries()) {
    const p = perVariant[l];
    L(`  ${i + 1}. ${l}  ${lock.key[l].map(rel).join(', ')}${p.asks_total ? `  asks ${p.asks_met}/${p.asks_total}` : ''}${p.scores.length ? `  scores ${p.scores.map((s) => `${s.criterion} ${s.score}`).join(' · ')}` : ''}`);
  }
  if (review.why) L(`why: ${trunc(review.why, 300)}`);
  if (carry.length) {
    L('\nCARRY OVER (worth taking from the losers):');
    for (const c of carry) L(`  from ${c.from} (${lock.key[c.from].map(rel).join(', ')}): ${trunc(c.what, 140)}`);
  }
  for (const n of notes) L(`  - ${n}`);
  L(`\nNEXT: build on the winner${carry.length ? ', folding in the carry-over items' : ''}. Then capture it and run round 1 as usual (bundle, critic, gate).${margin === 'tie' ? ' The critic called it a tie: say so to the user and let them choose.' : ''}`);
}

async function cmdDoctor() {
  const { spawnSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const { resolveCli } = await import(new URL('./cli.mjs', import.meta.url).href);
  const L = (s = '') => console.log(s);
  const run = (bin, a, shell = false) => {
    const [file, pre] = resolveCli(bin);
    const r = shell ? spawnSync(`${bin} ${a.join(' ')}`, { encoding: 'utf8', shell: true, windowsHide: true, timeout: 20000 })
      : spawnSync(file, [...pre, ...a], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
    return r.error || r.status !== 0 || /not recognized|command not found/i.test(out) ? null : out.split('\n')[0];
  };
  const host = process.env.CLAUDECODE ? 'claude-code'
    : (process.env.CURSOR_AGENT || process.env.CURSOR_TRACE_ID || /cursor/i.test(process.env.TERM_PROGRAM || '')) ? 'cursor'
      : Object.keys(process.env).some((k) => /^ANTIGRAVITY_/.test(k)) ? 'antigravity'
        : Object.keys(process.env).some((k) => /^CODEX_/.test(k)) ? 'codex' : null;
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  let pw = null;
  for (const base of [path.join(process.cwd(), 'noop.js'), fileURLToPath(import.meta.url)]) {
    for (const n of ['playwright', 'playwright-core', '@playwright/test']) { try { createRequire(base).resolve(n); pw = n; break; } catch {} }
    if (pw) break;
  }
  const { findBrowser } = await import(new URL('./cdp.mjs', import.meta.url).href);
  const browser = findBrowser();
  L(`frame-judge doctor`);
  L(`  app: ${host || 'not detected (chat apps use relay mode; see references/platforms.md)'}`);
  L(`  node ${process.versions.node}${nodeMajor < 18 ? '  <- needs 18+' : ''}`);
  L(`  ffmpeg: ${run('ffmpeg', ['-version']) ? 'found' : 'MISSING (needed for video and motion: install ffmpeg)'} · ffprobe: ${run('ffprobe', ['-version']) ? 'found' : 'MISSING'}`);
  L(`  page capture: ${pw ? `Playwright (${pw})` : browser && nodeMajor >= 22 ? `your installed browser over DevTools (${browser}), no install needed` : browser ? `browser found, but capturing without Playwright needs Node 22+` : 'NOTHING: install Chrome/Edge, or Playwright'}`);
  const critics = {
    'claude (critic-sandbox, enforced isolation)': run(process.env.CLAUDE_CODE_EXECPATH && fs.existsSync(process.env.CLAUDE_CODE_EXECPATH) ? process.env.CLAUDE_CODE_EXECPATH : 'claude', ['--version']),
    'agy (critic-sandbox --runner agy, verified isolation)': run('agy', ['--version']),
    'codex (headless fallback)': run('codex', ['--version']),
    'cursor agent (headless fallback)': run('agent', ['--version'], process.platform === 'win32'),
  };
  for (const [k, v] of Object.entries(critics)) L(`  critic runner ${k}: ${v ? `found (${v})` : 'not found'}`);
  L('  -> spawn the critic as a fresh subagent in your app, or run scripts/critic-sandbox.mjs where a runner above was found.');
  L('     Per-app details: references/platforms.md (read only your app\'s section).');
}

const [cmd, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
const commands = { doctor: cmdDoctor, init: cmdInit, brief: cmdBrief, set: cmdSet, scout: cmdScout, avoid: cmdAvoid, pick: cmdPick, 'pick-gate': cmdPickGate, bundle: cmdBundle, gate: cmdGate, requests: cmdRequests, respond: cmdRespond, status: cmdStatus };
if (!cmd || cmd === 'help' || cmd === '--help' || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && cmd !== 'help' && cmd !== '--help' ? 1 : 0);
}
await commands[cmd](args);
