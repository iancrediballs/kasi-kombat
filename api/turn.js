// GET /api/turn -> { iceServers: [...] } with short-lived TURN relay credentials for online play.
// The secret stays on the server (Vercel env vars); the browser only ever sees 24-hour credentials.
// Cloudflare Realtime TURN: CF_TURN_KEY_ID + CF_TURN_API_TOKEN   (or)   Metered: METERED_DOMAIN + METERED_API_KEY
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { CF_TURN_KEY_ID, CF_TURN_API_TOKEN, METERED_DOMAIN, METERED_API_KEY } = process.env;
  try {
    if (CF_TURN_KEY_ID && CF_TURN_API_TOKEN) {
      const clean = v => v.trim().replace(/^['"]|['"]$/g, '').trim(), id = clean(CF_TURN_KEY_ID), tok = clean(CF_TURN_API_TOKEN), auth = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, tried = [];
      for (const path of ['generate-ice-servers', 'generate']) {   // Cloudflare's newer and older credential endpoints
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/${path}`, { method: 'POST', headers: auth, body: JSON.stringify({ ttl: 86400 }) });
        tried.push(`${path}:${r.status}`);
        if (!r.ok) continue;
        const j = await r.json(); const ice = Array.isArray(j.iceServers) ? j.iceServers : [j.iceServers];
        return res.status(200).json({ relay: 'cloudflare', iceServers: ice.concat(STUN) });
      }
      throw new Error(`cloudflare ${tried.join(' ')} (key id ${id.slice(0, 4)}…${id.slice(-4)}, ${id.length} chars; token ${tok.length} chars)`);
    }
    if (METERED_DOMAIN && METERED_API_KEY) {
      const r = await fetch(`https://${METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${encodeURIComponent(METERED_API_KEY)}`);
      if (!r.ok) throw new Error('metered ' + r.status);
      return res.status(200).json({ relay: 'metered', iceServers: (await r.json()).concat(STUN) });
    }
    return res.status(200).json({ relay: null, iceServers: STUN });
  } catch (e) {
    return res.status(200).json({ relay: null, error: String(e.message || e), iceServers: STUN });
  }
};
