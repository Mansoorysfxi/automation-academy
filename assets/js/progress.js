// Progress storage: always saved locally, and synced to Supabase when signed in.
//
// Data shape:
//   { v: 1,
//     completed: { "1.2.3": { done: true, at: "2026-12-08T10:00:00.000Z" } },
//     quiz:      { "1.2.3": { correct: 2, total: 2, at: "..." } } }
//
// Merging is per module: the most recent completed/uncompleted change wins,
// and the best quiz score wins. That makes syncing between devices safe.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const LS_KEY = 'academy.progress.v1';
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const PUSH_DELAY_MS = 1200;

export const emptyData = () => ({ v: 1, completed: {}, quiz: {} });

export function mergeData(a, b) {
  const out = emptyData();
  for (const src of [a, b]) {
    for (const [id, e] of Object.entries(src?.completed ?? {})) {
      const cur = out.completed[id];
      if (!cur || (e.at ?? '') > (cur.at ?? '')) out.completed[id] = { done: Boolean(e.done), at: e.at };
    }
    for (const [id, q] of Object.entries(src?.quiz ?? {})) {
      const cur = out.quiz[id];
      if (!cur || q.correct > cur.correct || (q.correct === cur.correct && (q.at ?? '') > (cur.at ?? ''))) {
        out.quiz[id] = { correct: q.correct, total: q.total, at: q.at };
      }
    }
  }
  return out;
}

function canonical(d) {
  const sortObj = (o) => Object.fromEntries(Object.keys(o ?? {}).sort().map((k) => [k, o[k]]));
  return JSON.stringify({ completed: sortObj(d?.completed), quiz: sortObj(d?.quiz) });
}
export const sameData = (a, b) => canonical(a) === canonical(b);

const dayKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? mergeData(JSON.parse(raw), emptyData()) : emptyData();
  } catch {
    return emptyData();
  }
}
function saveLocal(data) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
}

export class Progress {
  constructor(onChange) {
    this.onChange = onChange;   // (reason) => void; reason: 'local' | 'remote' | 'auth' | 'status'
    this.data = loadLocal();
    this.sb = null;
    this.user = null;
    this.status = this.configured ? 'connecting' : 'local';
    this.lastSync = null;
    this.syncing = false;
    this.syncAgain = false;
    this.pushTimer = null;

    // Keep tabs on the same device in step.
    window.addEventListener('storage', (e) => {
      if (e.key !== LS_KEY) return;
      this.data = loadLocal();
      this.onChange('remote');
    });
  }

  get configured() { return Boolean(SUPABASE_URL && SUPABASE_KEY); }

  async init() {
    if (!this.configured) { this.setStatus('local'); return; }
    try {
      const { createClient } = await import(SUPABASE_CDN);
      this.sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      this.sb.auth.onAuthStateChange((_event, session) => {
        const prevId = this.user?.id;
        this.user = session?.user ?? null;
        if (this.user && this.user.id !== prevId) {
          // Supabase recommends not awaiting other calls inside this callback.
          setTimeout(() => this.sync(), 0);
        } else if (!this.user) {
          this.setStatus('signed-out');
        }
        this.onChange('auth');
      });
      const resync = () => { if (this.user) this.sync(); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resync(); });
      window.addEventListener('online', resync);
      window.addEventListener('offline', () => this.user && this.setStatus('offline'));
    } catch (err) {
      console.error('Could not start cloud sync', err);
      this.setStatus('error');
    }
  }

  setStatus(status) {
    this.status = status;
    this.onChange('status');
  }

  // ---------- Reading ----------
  isDone(id) { return Boolean(this.data.completed[id]?.done); }
  quiz(id) { return this.data.quiz[id] ?? null; }
  doneIds() { return Object.keys(this.data.completed).filter((id) => this.data.completed[id].done); }

  doneToday() {
    const today = dayKey(new Date());
    return this.doneIds().filter((id) => dayKey(this.data.completed[id].at) === today);
  }

  streak() {
    const days = new Set(this.doneIds().map((id) => dayKey(this.data.completed[id].at)));
    const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // today not done yet: streak can still continue
    let count = 0;
    while (days.has(dayKey(d))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }

  // ---------- Writing ----------
  setDone(id, done) {
    this.data.completed[id] = { done, at: new Date().toISOString() };
    this.commit();
  }

  setQuiz(id, correct, total) {
    const cur = this.data.quiz[id];
    if (cur && cur.correct > correct) return; // keep best score
    this.data.quiz[id] = { correct, total, at: new Date().toISOString() };
    this.commit();
  }

  commit() {
    saveLocal(this.data);
    this.onChange('local');
    if (this.user) {
      clearTimeout(this.pushTimer);
      this.pushTimer = setTimeout(() => this.sync(), PUSH_DELAY_MS);
    }
  }

  exportJson() { return JSON.stringify(this.data, null, 2); }

  // ---------- Cloud ----------
  async sync() {
    if (!this.sb || !this.user) return;
    if (this.syncing) { this.syncAgain = true; return; }
    this.syncing = true;
    this.setStatus('syncing');
    try {
      const { data: row, error } = await this.sb
        .from('progress').select('data').eq('user_id', this.user.id).maybeSingle();
      if (error) throw error;
      const remote = row?.data ?? emptyData();
      const merged = mergeData(this.data, remote);
      if (!sameData(merged, this.data)) {
        this.data = merged;
        saveLocal(merged);
        this.onChange('remote');
      }
      if (!row || !sameData(merged, remote)) {
        const { error: upErr } = await this.sb.from('progress').upsert({
          user_id: this.user.id, data: merged, updated_at: new Date().toISOString(),
        });
        if (upErr) throw upErr;
      }
      this.lastSync = new Date();
      this.setStatus('synced');
    } catch (err) {
      console.error('Sync failed', err);
      this.setStatus(navigator.onLine ? 'error' : 'offline');
    } finally {
      this.syncing = false;
      if (this.syncAgain) { this.syncAgain = false; this.sync(); }
    }
  }

  async signIn(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signUp(email, password) {
    const { data, error } = await this.sb.auth.signUp({
      email, password, options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
    return { needsConfirmation: !data.session };
  }

  async signOut() {
    await this.sb.auth.signOut();
    this.user = null;
    this.setStatus('signed-out');
  }
}
