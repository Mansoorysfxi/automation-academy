import { Progress } from './progress.js';

const MARKED_CDN = 'https://cdn.jsdelivr.net/npm/marked@15/+esm';
const PHONE_ONLY_KEY = 'academy.phoneOnly';

const app = document.getElementById('app');
const syncEl = document.getElementById('sync-status');
const toastEl = document.getElementById('toast');

const S = {
  curriculum: null,
  flat: [],            // every module in course order (with .phase, .unit, .pos, .index)
  byId: new Map(),
  phaseById: new Map(),
  md: new Map(),       // module markdown cache
  marked: null,
  markedReady: null,
  renderSeq: 0,
  quiz: null,          // { moduleId, questions: [], answers: Map<globalIndex, boolean> }
  lastHash: null,
  scroll: new Map(),
};

const progress = new Progress(onProgressChange);

// ---------- Helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inline = (s) => (S.marked ? S.marked.parseInline(String(s ?? '')) : esc(s));
const fileFor = (id) => `content/modules/${id.replaceAll('.', '-')}.md`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const deviceIcon = (m) => (m.device === 'phone' ? '📱' : '💻');
const deviceChip = (m) => (m.device === 'phone' ? '<span class="chip">📱 Phone-friendly</span>' : '<span class="chip">💻 Laptop</span>');
const phaseModules = (p) => p.units.flatMap((u) => u.modules);
const isDone = (m) => progress.isDone(m.id);

function fmtMinutes(min) {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function toast(text) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { toastEl.hidden = true; }, 2400);
}

function nextModule(filter = () => true) {
  return S.flat.find((m) => m.ready && !isDone(m) && filter(m)) ?? null;
}

// ---------- Boot ----------
async function init() {
  S.markedReady = import(MARKED_CDN)
    .then((mod) => { S.marked = mod.marked; })
    .catch((err) => console.error('Markdown library failed to load', err));

  try {
    const res = await fetch('content/curriculum.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    S.curriculum = await res.json();
  } catch (err) {
    app.innerHTML = `<div class="msg err">Couldn't load the course. Check your connection and refresh.</div>`;
    console.error(err);
    return;
  }

  for (const phase of S.curriculum.phases) {
    S.phaseById.set(phase.id, phase);
    for (const unit of phase.units) {
      unit.modules.forEach((m, i) => {
        Object.assign(m, { phase, unit, pos: i + 1, index: S.flat.length });
        S.flat.push(m);
        S.byId.set(m.id, m);
      });
    }
  }

  window.addEventListener('hashchange', () => {
    if (S.lastHash !== null) S.scroll.set(S.lastHash, window.scrollY);
    render();
  });
  app.addEventListener('click', onClick);
  app.addEventListener('change', onChange);
  app.addEventListener('submit', onSubmit);

  updateSyncBadge();
  progress.init();
  render();
}

// ---------- Routing ----------
function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: parts[0] || 'home', arg: parts[1] ? decodeURIComponent(parts[1]) : undefined };
}

async function render() {
  if (!S.curriculum) return;
  const seq = ++S.renderSeq;
  const route = parseRoute();
  const hash = location.hash || '#/';
  const navigated = hash !== S.lastHash;
  S.lastHash = hash;

  if (route.name === 'm') await viewModule(route.arg, seq);
  else if (route.name === 'phase') viewPhase(route.arg);
  else if (route.name === 'account') viewAccount();
  else if (route.name === 'home') viewHome();
  else viewNotFound();

  if (seq !== S.renderSeq || !navigated) return;
  const saved = route.name === 'm' ? 0 : (S.scroll.get(hash) ?? 0);
  window.scrollTo(0, saved);
}

// ---------- Views: Home ----------
function viewHome() {
  document.title = S.curriculum.title;
  const total = S.flat.length;
  const doneMods = S.flat.filter(isDone);
  const minutes = doneMods.reduce((sum, m) => sum + m.min, 0);
  const today = progress.doneToday().filter((id) => S.byId.has(id)).length;
  const streak = progress.streak();
  const next = nextModule();
  const phonePick = nextModule((m) => m.device === 'phone' && m !== next);

  let nextCard;
  if (next) {
    nextCard = `
      <section class="card next">
        <p class="eyebrow">${doneMods.length ? 'Continue where you left off' : 'Start here'}</p>
        <h2>${esc(next.title)}</h2>
        <p>Phase ${esc(next.phase.id)} · ${esc(next.unit.title)} · ${next.min} min · ${deviceIcon(next)}</p>
        <a class="btn" href="#/m/${esc(next.id)}">${doneMods.length ? 'Continue' : 'Start'} →</a>
        ${phonePick && next.device !== 'phone' ? `
          <div class="pick small">
            <span aria-hidden="true">📱</span>
            <div class="txt"><span class="muted">Away from your laptop? Try:</span>
              <b><a href="#/m/${esc(phonePick.id)}">${esc(phonePick.title)}</a></b></div>
            <span class="muted">${phonePick.min} min</span>
          </div>` : ''}
      </section>`;
  } else {
    const pending = S.flat.find((m) => !m.ready && !isDone(m));
    nextCard = `
      <section class="card next">
        <p class="eyebrow">All caught up 🎉</p>
        <h2>You've finished every module written so far</h2>
        <p>${pending
          ? `Phase ${esc(pending.phase.id)} (<b>${esc(pending.phase.title)}</b>) is outlined but not written yet. Ask Claude to write it, then come back.`
          : 'You completed the whole course. Time to land those clients.'}</p>
        ${pending ? `<a class="btn secondary" href="#/phase/${esc(pending.phase.id)}">See what's next</a>` : ''}
      </section>`;
  }

  const phases = S.curriculum.phases.map((p) => {
    const mods = phaseModules(p);
    const done = mods.filter(isDone).length;
    const ready = mods.filter((m) => m.ready).length;
    const writtenLabel = ready === mods.length ? '' : ready === 0 ? 'Outline · lessons coming' : `${ready}/${mods.length} written`;
    return `
      <a class="card phase-card" href="#/phase/${esc(p.id)}">
        <p class="eyebrow">${esc(p.when)}</p>
        <h3><span class="phase-num">${esc(p.id)}</span>${esc(p.title)}</h3>
        <p>${esc(p.summary)}</p>
        <div class="bar" aria-label="${pct(done, mods.length)}% complete"><span style="width:${pct(done, mods.length)}%"></span></div>
        <div class="row"><span>${done}/${mods.length} done</span><span class="spacer"></span><span>${writtenLabel}</span></div>
      </a>`;
  }).join('');

  app.innerHTML = `
    <section class="hero">
      <h1>${esc(S.curriculum.title)}</h1>
      <p>${esc(S.curriculum.tagline)}</p>
      <div class="bar" aria-label="${pct(doneMods.length, total)}% of the course complete"><span style="width:${pct(doneMods.length, total)}%"></span></div>
    </section>
    <div class="stats">
      <div class="card stat"><b>${pct(doneMods.length, total)}%</b><span>Course done</span></div>
      <div class="card stat"><b>${doneMods.length}<small class="muted">/${total}</small></b><span>Modules</span></div>
      <div class="card stat"><b>${fmtMinutes(minutes)}</b><span>Learned${today ? ` · ${today} today` : ''}</span></div>
      <div class="card stat"><b>${streak}${streak ? ' 🔥' : ''}</b><span>Day streak</span></div>
    </div>
    ${nextCard}
    <h2 class="section-title">Your roadmap</h2>
    <div class="phases">${phases}</div>`;
}

// ---------- Views: Phase ----------
function viewPhase(id) {
  const p = S.phaseById.get(id);
  if (!p) return viewNotFound();
  document.title = `Phase ${p.id}: ${p.title}`;
  const phoneOnly = localStorage.getItem(PHONE_ONLY_KEY) === '1';
  const mods = phaseModules(p);
  const done = mods.filter(isDone).length;
  const minutesLeft = mods.filter((m) => !isDone(m)).reduce((s, m) => s + m.min, 0);

  const units = p.units.map((u) => {
    const shown = u.modules.filter((m) => !phoneOnly || m.device === 'phone');
    if (!shown.length) return '';
    const uDone = u.modules.filter(isDone).length;
    const rows = shown.map((m) => {
      const d = isDone(m);
      return `
        <a class="mrow ${d ? 'done' : ''} ${m.ready ? '' : 'locked'}" href="#/m/${esc(m.id)}">
          <span class="status" aria-label="${d ? 'Completed' : 'Not completed'}">${d ? '✓' : ''}</span>
          <span class="t"><b>${esc(m.title)}</b><span>${esc(m.goal)}</span></span>
          <span class="meta">${m.min} min ${deviceIcon(m)}${m.ready ? '' : '<br>Soon'}</span>
        </a>`;
    }).join('');
    return `
      <section class="card unit">
        <div class="unit-head">
          <h2>${esc(u.id)} · ${esc(u.title)}</h2>
          ${u.build ? '<span class="chip build">🛠 Build</span>' : ''}
          <span class="count">${uDone}/${u.modules.length}</span>
        </div>
        ${rows}
      </section>`;
  }).join('');

  app.innerHTML = `
    <nav class="crumbs"><a href="#/">Home</a><span>›</span><span>Phase ${esc(p.id)}</span></nav>
    <header class="phase-head">
      <p class="eyebrow">Phase ${esc(p.id)} · ${esc(p.when)}</p>
      <h1>${esc(p.title)}</h1>
      <p>${esc(p.summary)}</p>
      <div class="bar"><span style="width:${pct(done, mods.length)}%"></span></div>
      <div class="row small muted" style="margin-top:10px">
        <span>${done}/${mods.length} modules · about ${fmtMinutes(minutesLeft)} to go</span>
        <span class="spacer"></span>
        <label class="toggle"><input type="checkbox" data-action="phone-only" ${phoneOnly ? 'checked' : ''}> 📱 Phone-friendly only</label>
      </div>
    </header>
    ${units || '<p class="empty">No phone-friendly modules in this phase.</p>'}`;
}

// ---------- Views: Module ----------
async function loadModule(id) {
  if (S.md.has(id)) return S.md.get(id);
  const res = await fetch(fileFor(id), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const text = await res.text();
  S.md.set(id, text);
  return text;
}

function renderMarkdown(md) {
  const quizzes = [];
  const prepared = md.replace(/```quiz\s*\n([\s\S]*?)```/g, (_, body) => {
    let parsed = null;
    try { parsed = JSON.parse(body); } catch (err) { console.error('Bad quiz JSON', err); }
    quizzes.push(parsed);
    return `\n\n<div class="quiz" data-block="${quizzes.length - 1}"></div>\n\n`;
  });
  const html = S.marked ? S.marked.parse(prepared) : `<pre>${esc(prepared)}</pre>`;
  return { html, quizzes };
}

async function viewModule(id, seq) {
  const m = S.byId.get(id);
  if (!m) return viewNotFound();
  document.title = m.title;

  let body = '';
  let quizzes = [];
  if (m.ready) {
    try {
      const [md] = await Promise.all([loadModule(m.id), S.markedReady]);
      ({ html: body, quizzes } = renderMarkdown(md));
    } catch (err) {
      console.error(err);
      body = `<div class="msg err">Couldn't load this module. Check your connection and refresh.</div>`;
    }
  } else {
    body = `
      <div class="card not-ready">
        <div class="big">✍️</div>
        <div class="nr-title">This module isn't written yet</div>
        <p class="muted">It's part of Phase ${esc(m.phase.id)}, which is outlined but not written. Lessons get written phase by phase as you progress.</p>
      </div>`;
  }
  if (seq !== S.renderSeq) return; // the user navigated elsewhere while loading

  app.innerHTML = `
    <nav class="crumbs">
      <a href="#/">Home</a><span>›</span>
      <a href="#/phase/${esc(m.phase.id)}">Phase ${esc(m.phase.id)}</a><span>›</span>
      <span>${esc(m.unit.title)}</span>
    </nav>
    <header class="mod-head">
      <p class="eyebrow">Module ${esc(m.id)} · ${m.pos} of ${m.unit.modules.length}</p>
      <h1>${esc(m.title)}</h1>
      <div class="row">
        <span class="chip">⏱ ${m.min} min</span>${deviceChip(m)}
        ${m.unit.build ? '<span class="chip build">🛠 Build</span>' : ''}
        ${isDone(m) ? '<span class="chip done">✓ Done</span>' : ''}
      </div>
      <div class="goal"><span aria-hidden="true">🎯</span><div><b>Goal:</b> ${esc(m.goal)}</div></div>
    </header>
    <article class="lesson">${body}</article>
    <footer class="mod-foot" id="mod-foot"></footer>`;

  enhanceLesson(app.querySelector('.lesson'), m, quizzes);
  renderModuleFooter(m);
}

const CALLOUTS = { 'tip': 'tip', 'watch out': 'watch', 'agency angle': 'agency', 'remember': 'remember' };

function enhanceLesson(root, m, quizzes) {
  for (const bq of root.querySelectorAll('blockquote')) {
    const label = bq.querySelector('p:first-child > strong:first-child')?.textContent ?? '';
    const kind = CALLOUTS[label.replace(/:\s*$/, '').trim().toLowerCase()];
    if (kind) bq.classList.add(kind);
  }
  for (const a of root.querySelectorAll('a[href^="http"]')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  for (const pre of root.querySelectorAll('pre')) {
    // Wrap so the button stays put while long lines scroll sideways.
    const wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.replaceWith(wrap);
    wrap.appendChild(pre);
    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.type = 'button';
    btn.dataset.action = 'copy';
    btn.textContent = 'Copy';
    wrap.appendChild(btn);
  }

  // Quizzes: every question in the module gets one global index for scoring.
  const questions = [];
  root.querySelectorAll('.quiz').forEach((el) => {
    const block = quizzes[Number(el.dataset.block)];
    if (!Array.isArray(block)) {
      el.innerHTML = `<div class="msg err">This quiz couldn't be loaded.</div>`;
      return;
    }
    const best = progress.quiz(m.id);
    const cards = block.map((q) => {
      const g = questions.push(q) - 1;
      return `
        <div class="qcard">
          <p class="qn">Quick check</p>
          <p class="q">${inline(q.q)}</p>
          <div class="opts">
            ${q.options.map((o, oi) => `
              <button type="button" class="opt" data-action="answer" data-g="${g}" data-oi="${oi}">
                <span class="letter">${'ABCDE'[oi]}</span><span>${inline(o)}</span>
              </button>`).join('')}
          </div>
          <div class="explain" hidden aria-live="polite"></div>
        </div>`;
    }).join('');
    el.innerHTML = (best && el.dataset.block === '0'
      ? `<p class="quiz-best">Your best score: ${best.correct}/${best.total}</p>` : '') + cards;
  });
  root.querySelectorAll('.qcard .qn').forEach((el, i, all) => { el.textContent = `Question ${i + 1} of ${all.length}`; });
  S.quiz = questions.length ? { moduleId: m.id, questions, answers: new Map() } : null;
}

function renderModuleFooter(m) {
  const foot = document.getElementById('mod-foot');
  if (!foot) return;
  const done = isDone(m);
  const prev = S.flat[m.index - 1];
  const next = S.flat[m.index + 1];
  const qz = S.quiz?.moduleId === m.id ? S.quiz : null;
  const finished = qz && qz.answers.size === qz.questions.length;
  const score = finished ? [...qz.answers.values()].filter(Boolean).length : 0;

  let action = '';
  if (m.ready) {
    action = done
      ? `<div class="done-banner">✓ Completed
           <button type="button" class="btn ghost" data-action="undo" data-id="${esc(m.id)}">Mark as not done</button></div>`
      : `<button type="button" class="btn block" data-action="complete" data-id="${esc(m.id)}">
           Mark complete${next ? ' & continue →' : ''}</button>`;
  }

  foot.innerHTML = `
    ${finished ? `<div class="quiz-summary">You scored ${score}/${qz.questions.length}${
      score === qz.questions.length ? ' 🎯 Perfect!' : ' · Re-read the explanations above, then move on.'}</div>` : ''}
    ${action}
    <nav class="pager">
      ${prev ? `<a href="#/m/${esc(prev.id)}"><small>← Previous</small><b>${esc(prev.title)}</b></a>` : ''}
      ${next ? `<a class="next-link" href="#/m/${esc(next.id)}"><small>Next →</small><b>${esc(next.title)}</b></a>` : ''}
    </nav>`;
}

// ---------- Views: Account ----------
const STATUS_TEXT = {
  local: 'Saved on this device',
  connecting: 'Connecting…',
  'signed-out': 'Sign in to sync',
  syncing: 'Syncing…',
  synced: 'Synced',
  offline: 'Offline · saved on this device',
  error: 'Sync error',
};

function updateSyncBadge() {
  syncEl.dataset.state = progress.status;
  syncEl.querySelector('.sync-label').textContent = STATUS_TEXT[progress.status] ?? '';
  const detail = document.getElementById('acct-status');
  if (detail) {
    detail.textContent = STATUS_TEXT[progress.status] +
      (progress.lastSync ? ` · last synced ${progress.lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '');
  }
}

function viewAccount() {
  document.title = 'Account & sync';
  let main;
  if (!progress.configured) {
    main = `
      <div class="card stack">
        <h2 style="margin:0">Cloud sync isn't set up yet</h2>
        <p class="muted" style="margin:0">Your progress is saved in this browser only. To sync between your phone and laptop,
        add your Supabase project details to <code>assets/js/config.js</code>. The README explains how.</p>
      </div>`;
  } else if (progress.user) {
    main = `
      <div class="card stack">
        <p class="eyebrow" style="margin:0">Signed in</p>
        <h2 style="margin:0;word-break:break-all">${esc(progress.user.email)}</h2>
        <p class="muted" style="margin:0" id="acct-status"></p>
        <div class="row">
          <button type="button" class="btn" data-action="sync">Sync now</button>
          <button type="button" class="btn secondary" data-action="signout">Sign out</button>
        </div>
      </div>`;
  } else if (!progress.sb) {
    main = `<div class="card"><p class="muted" id="acct-status" style="margin:0"></p></div>`;
  } else {
    main = `
      <div class="card stack">
        <div>
          <h2 style="margin:0 0 4px">Sign in to sync</h2>
          <p class="muted" style="margin:0">Use the same account on your phone and laptop. Your progress follows you.</p>
        </div>
        <form class="form" id="auth-form">
          <label>Email <input type="email" name="email" autocomplete="email" required></label>
          <label>Password <input type="password" name="password" autocomplete="current-password" minlength="6" required></label>
          <div id="acct-msg"></div>
          <div class="row">
            <button class="btn" type="submit" value="signin">Sign in</button>
            <button class="btn secondary" type="submit" value="signup">Create account</button>
          </div>
        </form>
      </div>`;
  }

  const doneCount = S.flat.filter(isDone).length;
  app.innerHTML = `
    <nav class="crumbs"><a href="#/">Home</a><span>›</span><span>Account</span></nav>
    <h1 style="margin:6px 0 16px">Account &amp; sync</h1>
    <div class="stack">
      ${main}
      <div class="card stack">
        <h2 style="margin:0;font-size:17px">Your progress</h2>
        <p class="muted" style="margin:0">${doneCount} of ${S.flat.length} modules completed.</p>
        <div class="row"><button type="button" class="btn secondary" data-action="export">Download a backup</button></div>
      </div>
    </div>`;
  updateSyncBadge();
}

function viewNotFound() {
  document.title = 'Not found';
  app.innerHTML = `<div class="empty"><p>That page doesn't exist.</p><a class="btn secondary" href="#/">Go home</a></div>`;
}

// ---------- Events ----------
function onClick(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  if (action === 'answer') return answerQuestion(el);

  if (action === 'complete') {
    const m = S.byId.get(el.dataset.id);
    progress.setDone(m.id, true);
    const unitDone = m.unit.modules.every(isDone);
    toast(unitDone ? `Unit complete: ${m.unit.title} 🎉` : 'Module complete ✓');
    const next = S.flat[m.index + 1];
    location.hash = next ? `#/m/${next.id}` : '#/';
    return;
  }
  if (action === 'undo') {
    progress.setDone(el.dataset.id, false);
    return render();
  }
  if (action === 'copy') {
    const code = el.parentElement.querySelector('pre')?.innerText ?? '';
    navigator.clipboard?.writeText(code.trim()).then(() => {
      el.textContent = 'Copied';
      setTimeout(() => { el.textContent = 'Copy'; }, 1500);
    });
    return;
  }
  if (action === 'sync') return progress.sync();
  if (action === 'signout') return progress.signOut().then(render);
  if (action === 'export') {
    const blob = new Blob([progress.exportJson()], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `academy-progress-${new Date().toISOString().slice(0, 10)}.json`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }
}

function answerQuestion(btn) {
  const qz = S.quiz;
  const g = Number(btn.dataset.g);
  const chosen = Number(btn.dataset.oi);
  if (!qz || qz.answers.has(g)) return;
  const q = qz.questions[g];
  const ok = chosen === q.answer;
  qz.answers.set(g, ok);

  const card = btn.closest('.qcard');
  card.querySelectorAll('.opt').forEach((b) => {
    b.disabled = true;
    const i = Number(b.dataset.oi);
    if (i === q.answer) b.classList.add('correct');
    else if (i === chosen) b.classList.add('wrong');
  });
  const ex = card.querySelector('.explain');
  ex.hidden = false;
  ex.innerHTML = `<b class="${ok ? 'ok' : 'no'}">${ok ? '✓ Correct.' : '✗ Not quite.'}</b> ${inline(q.explain)}`;

  if (qz.answers.size === qz.questions.length) {
    const correct = [...qz.answers.values()].filter(Boolean).length;
    progress.setQuiz(qz.moduleId, correct, qz.questions.length); // triggers footer re-render
    const m = S.byId.get(qz.moduleId);
    if (m) renderModuleFooter(m);
  }
}

function onChange(e) {
  if (e.target.dataset.action === 'phone-only') {
    localStorage.setItem(PHONE_ONLY_KEY, e.target.checked ? '1' : '0');
    viewPhase(parseRoute().arg);
  }
}

async function onSubmit(e) {
  if (e.target.id !== 'auth-form') return;
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('acct-msg');
  const intent = e.submitter?.value ?? 'signin';
  const email = form.email.value.trim();
  const password = form.password.value;
  const buttons = form.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  msg.innerHTML = '';
  try {
    if (intent === 'signup') {
      const { needsConfirmation } = await progress.signUp(email, password);
      msg.innerHTML = needsConfirmation
        ? `<div class="msg info">Account created. Check your email for a confirmation link, then sign in here.</div>`
        : `<div class="msg ok">Account created and signed in. Syncing your progress…</div>`;
    } else {
      await progress.signIn(email, password);
    }
  } catch (err) {
    msg.innerHTML = `<div class="msg err">${esc(err.message || 'Something went wrong. Try again.')}</div>`;
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

function onProgressChange(reason) {
  updateSyncBadge();
  if (!S.curriculum) return;
  const route = parseRoute();
  if (reason === 'status') return;
  if (reason === 'auth') {
    if (route.name === 'account') viewAccount();
    return;
  }
  // Progress data changed ('local' or 'remote').
  if (route.name === 'm') {
    const m = S.byId.get(route.arg);
    if (m) renderModuleFooter(m);
  } else if (reason === 'remote' && route.name !== 'account') {
    render();
  }
}

init();
