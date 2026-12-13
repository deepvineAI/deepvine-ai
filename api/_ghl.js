// GoHighLevel (LeadConnector) calls for the on-site booking dialog.
// Server-side only: the token is read from the environment and never reaches the browser.
//
// Set in Vercel (Project > Settings > Environment Variables):
//   GHL_TOKEN        private integration token for the Deepvine sub-account
//   GHL_LOCATION_ID  the sub-account (location) id
//   GHL_CALENDAR_ID  the calendar that holds the Growth Strategy Call
// Optional:
//   GHL_OWNER_ID        user id to assign new contacts to
//   BOOKING_MINUTES     call length, default 30 (must match the calendar)
//   LEAD_ALERT_WEBHOOK  Slack or Discord webhook that is told when a booking fails
//
// Token scopes needed: calendars.readonly, calendars/events.readonly, calendars/events.write,
// contacts.readonly, contacts.write.

const BASE = 'https://services.leadconnectorhq.com';
const V_CAL = '2021-04-15';
const V_CONTACTS = '2021-07-28';

export const DEFAULT_TZ = 'America/New_York';
export const minutes = () => Number(process.env.BOOKING_MINUTES) || 30;
export const configured = () => Boolean(process.env.GHL_TOKEN && process.env.GHL_LOCATION_ID && process.env.GHL_CALENDAR_ID);

const headers = (version) => ({
  Authorization: `Bearer ${process.env.GHL_TOKEN}`,
  Version: version,
  Accept: 'application/json',
  'Content-Type': 'application/json',
});

export const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

/** A time zone name the runtime knows, or Eastern. */
export function safeTz(tz) {
  if (typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return DEFAULT_TZ;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return DEFAULT_TZ; }
}

const localDate = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** Retry once on a network error, a 429 or a 5xx. */
async function withRetry(call) {
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      last = await call();
      if (last.ok || (last.status < 500 && last.status !== 429)) return last;
    } catch (e) {
      last = { ok: false, status: 0, text: async () => String(e && e.message) };
    }
    if (i === 0) await new Promise((r) => setTimeout(r, 400));
  }
  return last;
}

/** Open slots from now through `days` ahead, grouped by date in the visitor's time zone. */
export async function freeSlots(days = 21, tz = DEFAULT_TZ) {
  const start = Date.now();
  const end = start + days * 86400000;
  const url = `${BASE}/calendars/${process.env.GHL_CALENDAR_ID}/free-slots?startDate=${start}&endDate=${end}&timezone=${encodeURIComponent(tz)}`;
  const r = await fetch(url, { headers: headers(V_CAL) });
  if (!r.ok) throw new Error(`free-slots HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const all = [];
  for (const [k, v] of Object.entries(j)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && Array.isArray(v.slots)) all.push(...v.slots);
  }
  const earliest = Date.now() + 30 * 60000;
  const byDay = new Map();
  for (const s of all) {
    const t = Date.parse(s);
    if (Number.isNaN(t) || t < earliest) continue;
    const d = localDate(t, tz);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(s);
  }
  return [...byDay.entries()]
    .map(([date, slots]) => ({ date, slots: slots.sort((a, b) => Date.parse(a) - Date.parse(b)) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

let probe = null;
/**
 * Can this token create appointments? Open times are readable with fewer scopes than booking,
 * so check calendar-event access before showing times. Cached for 10 minutes per instance.
 */
export async function canBook() {
  if (probe && Date.now() - probe.at < 600000) return probe.ok;
  const now = Date.now();
  const r = await fetch(
    `${BASE}/calendars/events?locationId=${process.env.GHL_LOCATION_ID}&calendarId=${process.env.GHL_CALENDAR_ID}&startTime=${now}&endTime=${now + 86400000}`,
    { headers: headers(V_CAL) },
  ).catch(() => null);
  probe = { ok: Boolean(r && r.ok), at: now };
  if (!probe.ok) console.error('booking: token cannot read calendar events (check scopes)', r && r.status);
  return probe.ok;
}

/** Create or match the contact by email or phone. Returns the contact id. */
export async function upsertContact({ name, email, phone, source, timezone }) {
  const [firstName, ...rest] = name.split(/\s+/);
  const r = await withRetry(() =>
    fetch(`${BASE}/contacts/upsert`, {
      method: 'POST',
      headers: headers(V_CONTACTS),
      // No tags here: on an existing contact the upsert's tag list replaces the contact's tags.
      body: JSON.stringify({
        locationId: process.env.GHL_LOCATION_ID,
        firstName,
        lastName: rest.join(' ') || undefined,
        name,
        email,
        phone,
        source,
        // Their own time zone, so GHL shows appointment times in confirmations and reminders the way they see them
        timezone: timezone || undefined,
        assignedTo: process.env.GHL_OWNER_ID || undefined,
      }),
    }),
  );
  if (!r.ok) return { error: `contact HTTP ${r.status}: ${(await r.text()).slice(0, 300)}` };
  const j = await r.json();
  const id = j && j.contact && j.contact.id;
  return id ? { id } : { error: 'contact: no id in response' };
}

/** Adds tags without touching the ones already on the contact. Never fatal. */
export const addTags = (contactId, tags) =>
  fetch(`${BASE}/contacts/${contactId}/tags`, { method: 'POST', headers: headers(V_CONTACTS), body: JSON.stringify({ tags }) }).catch(() => null);

/** Never fatal. */
export const addNote = (contactId, body) =>
  fetch(`${BASE}/contacts/${contactId}/notes`, { method: 'POST', headers: headers(V_CONTACTS), body: JSON.stringify({ body }) }).catch(() => null);

export async function createAppointment(contactId, startTime, title) {
  const end = new Date(Date.parse(startTime) + minutes() * 60000);
  const r = await fetch(`${BASE}/calendars/events/appointments`, {
    method: 'POST',
    headers: headers(V_CAL),
    body: JSON.stringify({
      calendarId: process.env.GHL_CALENDAR_ID,
      locationId: process.env.GHL_LOCATION_ID,
      contactId,
      startTime,
      endTime: end.toISOString().replace(/\.\d{3}Z$/, '+00:00'),
      title,
      appointmentStatus: 'confirmed',
      toNotify: true,
    }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e && e.message) }));
  return { ok: r.ok, status: r.status, text: (await r.text()).slice(0, 300) };
}

/** Tell the team a booking did not complete. Never fatal. */
export async function alertFailure(text) {
  const hook = process.env.LEAD_ALERT_WEBHOOK;
  if (!hook) return;
  await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }) }).catch(() => null);
}

export const whenET = (iso) =>
  new Date(iso).toLocaleString('en-US', { timeZone: DEFAULT_TZ, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
