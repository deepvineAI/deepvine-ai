// GET /api/slots?tz=America/Chicago
// Open Growth Strategy Call times for the next three weeks, grouped by day in the visitor's time zone.
import { configured, canBook, freeSlots, safeTz, minutes, json } from './_ghl.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
    // Until the GHL settings exist the dialog shows its backup link instead of failing at confirm.
    if (!configured()) return json({ ok: false, error: 'not_configured' }, 503);
    const tz = safeTz(new URL(request.url, 'https://www.deepvine.ai').searchParams.get('tz'));
    try {
      if (!(await canBook())) return json({ ok: false, error: 'booking_unavailable' }, 503);
      const days = await freeSlots(21, tz);
      return json({ ok: true, days, minutes: minutes(), tz }, 200, { 'Cache-Control': 's-maxage=60, stale-while-revalidate=120' });
    } catch (e) {
      console.error('slots:', e && e.message);
      return json({ ok: false, error: 'unavailable' }, 503);
    }
  },
};
