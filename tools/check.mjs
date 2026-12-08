// Validates curriculum.json and every module file.
// Usage: node tools/check.mjs            (check everything)
//        node tools/check.mjs 1.3 1.4    (only modules whose id starts with these prefixes)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const curriculum = JSON.parse(readFileSync(join(root, 'content', 'curriculum.json'), 'utf8'));
const prefixes = process.argv.slice(2);
const wanted = (id) => prefixes.length === 0 || prefixes.some((p) => id === p || id.startsWith(p + '.'));

const errors = [];
const warnings = [];
const seen = new Set();
let total = 0, ready = 0, checked = 0;

const fileFor = (id) => join(root, 'content', 'modules', id.replaceAll('.', '-') + '.md');

for (const phase of curriculum.phases) {
  for (const unit of phase.units) {
    if (!unit.id.startsWith(phase.id + '.')) errors.push(`Unit ${unit.id} is not inside phase ${phase.id}`);
    for (const m of unit.modules) {
      total++;
      const where = `[${m.id}]`;
      if (seen.has(m.id)) errors.push(`${where} duplicate id`);
      seen.add(m.id);
      if (!m.id.startsWith(unit.id + '.')) errors.push(`${where} is not inside unit ${unit.id}`);
      if (![5, 10].includes(m.min)) errors.push(`${where} min must be 5 or 10`);
      if (!['phone', 'laptop'].includes(m.device)) errors.push(`${where} device must be phone or laptop`);
      if (!m.title || !m.goal) errors.push(`${where} missing title or goal`);
      if (m.ready) ready++;
      if (!wanted(m.id)) continue;

      const file = fileFor(m.id);
      if (!m.ready) {
        if (existsSync(file)) warnings.push(`${where} file exists but module is not marked ready`);
        continue;
      }
      checked++;
      if (!existsSync(file)) { errors.push(`${where} marked ready but ${file} is missing`); continue; }
      const md = readFileSync(file, 'utf8');

      for (const h of ['## Learn', '## Do', '## Check']) {
        if (!md.includes(`\n${h}\n`) && !md.startsWith(`${h}\n`)) errors.push(`${where} missing heading "${h}"`);
      }
      if (/^# /m.test(md)) errors.push(`${where} uses a top-level "# " heading (title is rendered by the site)`);

      const quizBlocks = [...md.matchAll(/```quiz\s*\n([\s\S]*?)```/g)];
      if (quizBlocks.length === 0) errors.push(`${where} has no quiz block`);
      for (const [, body] of quizBlocks) {
        let qs;
        try { qs = JSON.parse(body); } catch (e) { errors.push(`${where} quiz JSON invalid: ${e.message}`); continue; }
        if (!Array.isArray(qs) || qs.length === 0) { errors.push(`${where} quiz must be a non-empty array`); continue; }
        qs.forEach((q, i) => {
          const qw = `${where} quiz #${i + 1}`;
          if (typeof q.q !== 'string' || !q.q.trim()) errors.push(`${qw} missing "q"`);
          if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5) errors.push(`${qw} needs 2–5 options`);
          else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) errors.push(`${qw} "answer" out of range`);
          if (typeof q.explain !== 'string' || !q.explain.trim()) errors.push(`${qw} missing "explain"`);
        });
      }

      const prose = md.replace(/```quiz[\s\S]*?```/g, '');
      const words = prose.split(/\s+/).filter(Boolean).length;
      const [lo, hi] = m.min === 5 ? [150, 480] : [280, 780];
      if (words < lo || words > hi) warnings.push(`${where} ${words} words (aim ${m.min === 5 ? '200–400' : '350–650'})`);
    }
  }
}

const modulesDir = join(root, 'content', 'modules');
if (existsSync(modulesDir)) {
  for (const f of readdirSync(modulesDir)) {
    const id = f.replace(/\.md$/, '').replaceAll('-', '.');
    if (!seen.has(id)) warnings.push(`content/modules/${f} has no matching module in curriculum.json`);
  }
}

console.log(`Modules: ${total} total, ${ready} ready, ${checked} checked`);
warnings.forEach((w) => console.log('  warn  ' + w));
errors.forEach((e) => console.log('  ERROR ' + e));
console.log(errors.length ? `\n${errors.length} error(s)` : '\nAll checks passed');
process.exit(errors.length ? 1 : 0);
