// POST /api/book
// Books a Growth Strategy Call: checks the time is still open, creates or matches the GHL contact,
// tags it, creates the appointment and leaves a note with the answers and the ad source.
import { configured, freeSlots, upsertContact, addTags, addNote, createAppointment, alertFailure, whenET, minutes, json, safeTz } from './_ghl.js';

// Must match the options in src/components/BookingDialog.astro
const AGENTS = ['Just me', '2 to 4', '5 to 10', '11 to 25', '26 or more'];
const CRMS = ['Follow Up Boss', 'BoldTrail or kvCORE', 'Lofty', 'Sierra Interactive', 'Another CRM', 'No CRM yet'];
const VIDEO = ['Nobody consistently', 'Me or an agent', 'An in-house marketing person', 'An outside agency'];

const clean = (v, max = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const pick = (v, list) => (list.includes(v) ? v : '');
const slug = (v) => clean(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function phoneE164(v) {
  const d = clean(v, 30).replace(/\D/g, '');
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d[0] === '1') return `+${d}`;
  return d.length >= 11 && d.length <= 15 ? `+${d}` : '';
}

function allowedOrigin(request) {
  const o = request.headers.get('origin');
  if (!o) return true;
  try {
    const h = new URL(o).hostname;
    return h === 'deepvine.ai' || h === 'www.deepvine.ai' || h.endsWith('.vercel.app') || h === 'localhost' || h === '127.0.0.1';
  } catch { return false; }
}

// Best effort, per server instance: 6 booking attempts per address per 10 minutes.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 6;
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    if (!allowedOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
    if (!configured()) return json({ ok: false, error: 'not_configured' }, 503);
    if (Number(request.headers.get('content-length') || 0) > 10000) return json({ ok: false, error: 'too_large' }, 413);

    let b;
    try { b = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
    if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_json' }, 400);

    // Honeypot: a person never fills this field. Answer quietly, book nothing.
    if (clean(b.company_site)) return json({ ok: true });

    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    if (rateLimited(ip)) return json({ ok: false, error: 'slow_down' }, 429);

    const name = clean(b.name, 80);
    const email = clean(b.email, 120).toLowerCase();
    const phone = phoneE164(b.phone);
    const agents = pick(b.agents, AGENTS);
    const crm = pick(b.crm, CRMS);
    const video = pick(b.video, VIDEO);
    const goal = clean(b.goal, 300);
    const fields = {};
    if (name.length < 2) fields.name = 1;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = 1;
    if (!phone) fields.phone = 1;
    if (!agents) fields.agents = 1;
    if (!crm) fields.crm = 1;
    if (!video) fields.video = 1;
    if (Object.keys(fields).length) return json({ ok: false, error: 'invalid', fields }, 422);

    const slot = clean(b.slot, 40);
    const t = Date.parse(slot);
    if (!slot || Number.isNaN(t) || t < Date.now() || t > Date.now() + 60 * 86400000) return json({ ok: false, error: 'bad_slot' }, 422);

    // Still open? Someone may have taken it since the dialog loaded. Use GHL's own spelling of the time.
    let startTime = slot;
    try {
      const days = await freeSlots(Math.ceil((t - Date.now()) / 86400000) + 1);
      const match = days.flatMap((d) => d.slots).find((s) => Date.parse(s) === t);
      if (!match) return json({ ok: false, error: 'taken' }, 409);
      startTime = match;
    } catch (e) {
      console.error('book: slot check failed', e && e.message);
    }

    const utm = b.utm && typeof b.utm === 'object' ? b.utm : {};
    const src = clean(utm.utm_source, 60);
    const medium = clean(utm.utm_medium, 60);
    const campaign = clean(utm.utm_campaign, 80);
    const term = clean(utm.utm_term, 80);
    const content = clean(utm.utm_content, 80);
    const paidClick = Boolean(clean(utm.gclid, 200));
    const page = /^\/[a-z0-9\-/]{0,80}$/.test(b.page || '') ? b.page : '/';
    const channel = paidClick ? 'google ads' : src || 'direct';
    const when = whenET(startTime);

    const theirTz = clean(b.tz, 64);
    const timezone = theirTz && safeTz(theirTz) === theirTz ? theirTz : undefined;
    const contact = await upsertContact({ name, email, phone, source: `deepvine.ai${page} · ${channel}`, timezone });
    if (!contact.id) {
      console.error('book:', contact.error);
      await alertFailure(`Deepvine booking failed (contact not saved). ${name}, ${email}, ${phone}. Wanted ${when}. ${contact.error}`);
      return json({ ok: false, error: 'book_failed' }, 502);
    }

    const tags = ['website', 'booked-call', 'offer-marketing-services', `team-${slug(agents)}`, `crm-${slug(crm)}`];
    if (paidClick) tags.push('src-google-ads');
    else if (slug(src)) tags.push(`src-${slug(src)}`);
    if (slug(campaign)) tags.push(`campaign-${slug(campaign)}`);
    await addTags(contact.id, tags);

    const appt = await createAppointment(contact.id, startTime, `Growth Strategy Call: ${name.slice(0, 60)}`);
    const lines = [
      appt.ok ? `Booked Growth Strategy Call: ${when} (${minutes()} minutes)` : `BOOKING DID NOT COMPLETE. They asked for ${when}. Call or email them to set the time.`,
      `Agents on team: ${agents}`,
      `CRM: ${crm}`,
      `Video and social today: ${video}`,
      goal ? `Wants marketing to fix: ${goal}` : '',
      `Page: deepvine.ai${page}${clean(b.cta, 30) ? ` (button: ${clean(b.cta, 30)})` : ''}`,
      paidClick || src ? `Source: ${[channel, medium, campaign, term, content].filter(Boolean).join(' / ')}` : '',
      clean(b.tz, 64) ? `Their time zone: ${clean(b.tz, 64)}` : '',
    ].filter(Boolean);

    if (!appt.ok) {
      console.error('book: appointment failed', appt.status, appt.text);
      // 409 or 422: the time went while they were filling in the form. They pick another, so nothing to flag.
      if (appt.status === 409 || appt.status === 422) return json({ ok: false, error: 'taken' }, 409);
      await Promise.all([
        addTags(contact.id, ['booking-failed']),
        addNote(contact.id, lines.join('\n')),
        alertFailure(`Deepvine booking failed (contact saved, appointment not). ${name}, ${email}, ${phone}. Wanted ${when}. HTTP ${appt.status}: ${appt.text}`),
      ]);
      return json({ ok: false, error: 'book_failed' }, 502);
    }

    await addNote(contact.id, lines.join('\n'));
    console.log('book: confirmed', contact.id, startTime);
    return json({ ok: true, when: new Date(t).toISOString(), minutes: minutes() });
  },
};
