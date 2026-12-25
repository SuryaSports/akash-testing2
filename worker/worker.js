// Cloudflare Worker: receives events from the landing pages and sends them to Meta's Conversions API.
// Add the tokens as Secrets in Cloudflare (never in this file):
//   TOKEN_1858203828744557   token for akash-testing
//   TOKEN_2284313762126249   token for akash-testing2
// Optional while testing: TEST_1858203828744557 / TEST_2284313762126249 = code from Events Manager > Test events
const ORIGIN = 'https://suryasports.github.io';
const PIXELS = ['1858203828744557', '2284313762126249'];
const EVENTS = ['PageView', 'Subscribe'];
const API = 'https://graph.facebook.com/v25.0';

async function send(pixel, event, env) {
  const body = { data: [event], access_token: env['TOKEN_' + pixel] };
  if (env['TEST_' + pixel]) body.test_event_code = env['TEST_' + pixel];
  const res = await fetch(`${API}/${pixel}/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  console.log(pixel, event.event_name, res.status, res.ok ? 'accepted' : await res.text());
}

export default {
  async fetch(req, env, ctx) {
    if (req.method !== 'POST') return new Response('Running');
    if (req.headers.get('origin') !== ORIGIN) return new Response('Forbidden', { status: 403 });

    const raw = await req.text();
    let b;
    try { b = JSON.parse(raw); } catch { /* handled below */ }
    if (!b || raw.length > 10000 || !PIXELS.includes(b.pixel) || !EVENTS.includes(b.event) || !b.eid)
      return new Response('Bad event', { status: 400 });
    if (!env['TOKEN_' + b.pixel]) return new Response('Token not set', { status: 500 });

    const user = {
      client_ip_address: req.headers.get('cf-connecting-ip'),
      client_user_agent: req.headers.get('user-agent'),
    };
    if (/^fb\.\d\.\d+\.\d+$/.test(b.fbp)) user.fbp = b.fbp;
    if (/^fb\.\d\.\d+\..+/.test(b.fbc)) user.fbc = b.fbc;

    // event_id matches the browser pixel's, so Meta counts the pair once.
    ctx.waitUntil(send(b.pixel, {
      event_name: b.event,
      event_time: Math.floor(Date.now() / 1000),
      event_id: String(b.eid),
      event_source_url: String(b.url || ORIGIN),
      action_source: 'website',
      user_data: user,
    }, env));
    return new Response(null, { status: 204 });
  },
};
