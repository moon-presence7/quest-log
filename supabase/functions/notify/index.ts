// Pure notification logic: given a user's LifeOS data (S), a device row and the current time, returns what is due.
const WIN = 6; // minutes of tolerance for a missed cron tick
function pad(n: number) { return (n < 10 ? "0" : "") + n; }
function localNow(tz: string, now: Date) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p: any = {}; f.formatToParts(now).forEach((x: any) => { p[x.type] = x.value; });
  const date = p.year + "-" + p.month + "-" + p.day;
  const dow = new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay();
  return { date, min: +p.hour * 60 + +p.minute, dow };
}
function addD(d: string, n: number) { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function dowOf(d: string) { return new Date(d + "T00:00:00Z").getUTCDay(); }
function toM(t: string) { const a = String(t || "0:0").split(":"); return +a[0] * 60 + +a[1]; }
function fmt(m: number) { const h = Math.floor(m / 60) % 24, mm = m % 60, ap = h >= 12 ? "PM" : "AM"; return (h % 12 || 12) + ":" + pad(mm) + " " + ap; }
function fdur(m: number) { return m < 60 ? m + "m" : Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : ""); }
function inQuiet(min: number, q: any) { if (!q || q.length < 2) return false; const s = toM(q[0]), e = toM(q[1]); return s > e ? (min >= s || min < e) : (min >= s && min < e); }
function gymDone(S: any, k: string) { return (S.gym && S.gym.sessions || []).some((s: any) => s.d === k); }
function hval(S: any, h: any, k: string) { const l = S.hlog && S.hlog[k]; return l && l[h.id] != null ? l[h.id] : null; }
function hSched(h: any, k: string) { return (h.days || []).indexOf(dowOf(k)) > -1; }
function hSkipped(S: any, h: any, k: string) { return !!(S.hskip && S.hskip[k] && S.hskip[k][h.id]); }
function hDone(S: any, h: any, k: string) {
  if (h.src === "gym" && gymDone(S, k)) return true;
  const v = hval(S, h, k); if (v == null) return false;
  if (h.kind === "check") return v >= 1; if (h.kind === "count") return v >= h.target; return v <= h.target;
}
function dayHabits(S: any, k: string) { return (S.habits || []).filter((h: any) => hSched(h, k) && !hSkipped(S, h, k)); }
function frozen(S: any, k: string) { return !!(S.freeze && S.freeze.days && S.freeze.days[k]); }
function perfectDay(S: any, k: string) { const hs = dayHabits(S, k); return hs.length > 0 && hs.every((h: any) => hDone(S, h, k)); }
function perfectStreakThrough(S: any, k: string) {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const kk = addD(k, -i), hs = dayHabits(S, kk);
    if (!hs.length) continue;
    if (perfectDay(S, kk)) n++; else if (frozen(S, kk)) continue; else break;
  }
  return n;
}
function todaysGym(S: any, k: string) {
  const g = S.gym; if (!g || !g.types || !g.types.length) return null;
  if (g.mode === "weekday") { const id = g.sched && g.sched[dowOf(k)]; return id ? g.types.filter((t: any) => t.id === id)[0] : null; }
  const last = g.sessions.slice().sort((a: any, b: any) => a.d < b.d ? -1 : 1).pop();
  if (!last) return g.types[0];
  const i = g.types.map((t: any) => t.id).indexOf(last.type);
  if (last.d === k) return g.types.filter((t: any) => t.id === last.type)[0];
  return g.types[(i + 1) % g.types.length];
}
function slotTitle(S: any, s: any) {
  const t = (S.tasks || []).filter((x: any) => x.id === s.task)[0]; if (!t) return null;
  return (t.icon ? t.icon + " " : "") + t.t + (s.parts > 1 ? " (" + s.part + "/" + s.parts + ")" : "");
}
function within(now: number, at: number) { return now >= at && now < at + WIN; }
function due(S: any, prefs: any, tz: string, nowDate: Date) {
  const out: any[] = [];
  if (!S || !prefs) return out;
  const L = localNow(tz || "UTC", nowDate), k = L.date, now = L.min, on = prefs.on || {};
  if (inQuiet(now, prefs.quiet)) return out;
  const slots = (S.slots || []).filter((s: any) => s.d === k).sort((a: any, b: any) => a.s - b.s);
  const left = dayHabits(S, k).filter((h: any) => !hDone(S, h, k));
  if (on.morning && within(now, toM(prefs.morningAt || "07:30"))) {
    const nx = slots.filter((s: any) => s.s >= now)[0];
    const nh = dayHabits(S, k).length;
    out.push({ key: "morning:" + k, tag: "morning", title: "Good morning ☀️", body: slots.length + " task" + (slots.length === 1 ? "" : "s") + " and " + nh + " habit" + (nh === 1 ? "" : "s") + " today." + (nx ? " First task: " + slotTitle(S, nx) + " at " + fmt(nx.s) + "." : "") });
  }
  if (on.task) {
    const lead = +prefs.lead || 10;
    slots.forEach((s: any) => { if (within(now, s.s - lead) && now < s.s + 1) { const ti = slotTitle(S, s); if (ti) out.push({ key: "task:" + s.id + ":" + k + ":" + s.s, tag: "task", title: "Coming up: " + ti, body: "Starts at " + fmt(s.s) + " · " + fdur(s.len) }); } });
  }
  if (on.workout) {
    const typ = S.types && S.types[(S.cfg && S.cfg.dayType || {})[L.dow]];
    const gb = typ && (typ.blocks || []).filter((b: any) => b.gym)[0];
    if (gb && !gymDone(S, k) && !(S.skip && S.skip[k] && S.skip[k][gb.id])) {
      const wl = +prefs.workoutLead || 10, tg = todaysGym(S, k);
      if (within(now, gb.s - wl) && now < gb.s + 1) out.push({ key: "workout:" + k, tag: "workout", title: "Workout time 🏋️", body: (tg ? "Today: " + tg.n + ". " : "") + "Starts at " + fmt(gb.s) + "." });
    }
  }
  if (on.habit && left.length && within(now, toM(prefs.habitAt || "20:00"))) {
    out.push({ key: "habit:" + k, tag: "habit", title: "Habits still to do", body: left.map((h: any) => (h.icon ? h.icon + " " : "") + h.t + (h.kind === "count" ? " (" + (hval(S, h, k) || 0) + "/" + h.target + ")" : "")).join(", ") });
  }
  if (on.streak && left.length && within(now, toM(prefs.streakAt || "21:00"))) {
    const st = perfectStreakThrough(S, addD(k, -1));
    if (st >= 3) out.push({ key: "streak:" + k, tag: "streak", title: "🔥 " + st + "-day streak at risk", body: left.map((h: any) => h.t).join(", ") + " still to do today." + (S.freeze && S.freeze.have > 0 ? " You have a streak freeze as backup." : "") });
  }
  if (on.week && L.dow === 0 && within(now, toM(prefs.weekAt || "18:00"))) {
    out.push({ key: "week:" + k, tag: "week", title: "Plan your week 🗓️", body: "Take two minutes to plan the week ahead." });
  }
  return out;
}
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON = Deno.env.get("CRON_SECRET") || "";
webpush.setVapidDetails("mailto:noreply@example.com", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "content-type": "application/json" };
const reply = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: CORS });

async function push(admin: any, sub: any, n: any) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({ title: n.title, body: n.body, tag: n.tag, url: "./" }), { TTL: 3600, urgency: "normal" });
    return "sent";
  } catch (e: any) {
    if (e && (e.statusCode === 404 || e.statusCode === 410)) { await admin.from("push_subs").delete().eq("endpoint", sub.endpoint); return "gone"; }
    return "error:" + (e && (e.statusCode || e.message));
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(SB_URL, SRK);
  let body: any = {}; try { body = await req.json(); } catch (_) { /* no body */ }
  const isCron = CRON !== "" && req.headers.get("x-cron-secret") === CRON;

  if (!isCron) {
    // Signed-in user asking for a test notification on their own devices
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
    const { data } = await admin.auth.getUser(tok);
    if (!data || !data.user) return reply({ error: "unauthorized" }, 401);
    const { data: subs } = await admin.from("push_subs").select("*").eq("user_id", data.user.id);
    if (!subs || !subs.length) return reply({ sent: 0, note: "No devices are registered yet." });
    const res: string[] = [];
    for (const s of subs) res.push(await push(admin, s, { title: "LifeOS test ✅", body: "Notifications are working on this device.", tag: "test" }));
    return reply({ sent: res.filter((r) => r === "sent").length, results: res });
  }

  const now = body.now ? new Date(body.now) : new Date();
  const { data: subs } = await admin.from("push_subs").select("*");
  const byUser: Record<string, any[]> = {};
  (subs || []).forEach((s: any) => { (byUser[s.user_id] = byUser[s.user_id] || []).push(s); });
  const report: any[] = [];
  for (const uid of Object.keys(byUser)) {
    const { data: row } = await admin.from("lifeos").select("data").eq("user_id", uid).maybeSingle();
    if (!row || !row.data) continue;
    for (const s of byUser[uid]) {
      const list = due(row.data, s.prefs, s.tz || "UTC", now);
      const sent = Object.assign({}, s.sent || {});
      const cutoff = now.getTime() - 3 * 86400000;
      Object.keys(sent).forEach((k) => { if (sent[k] < cutoff) delete sent[k]; });
      let changed = false;
      for (const n of list) {
        if (sent[n.key]) continue;
        if (body.dry) { report.push({ user: uid, n }); continue; }
        const r = await push(admin, s, n);
        report.push({ user: uid, key: n.key, r });
        if (r === "sent" || r === "gone") { sent[n.key] = now.getTime(); changed = true; }
      }
      if (changed && !body.dry) await admin.from("push_subs").update({ sent }).eq("endpoint", s.endpoint);
    }
  }
  return reply({ ok: true, at: now.toISOString(), report });
});
