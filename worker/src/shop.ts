// P5 (DT-50/51): the shop. Gems are bought on the web with Stripe Checkout (card / PromptPay, THB) and spent on items
// whose contents are written on the button — no gacha, no random boxes (docs/RISKS.md ข้อ 6).
// Money path: page → POST /v1/shop/checkout → Stripe Checkout → back to /dino/?paid=cs_… → POST /v1/shop/verify
// and Stripe's webhook (POST /v1/stripe/webhook) both credit the gems — the Player object credits a session only once.
// Full refund (charge.refunded) takes the gems back (the balance may go below 0).
// The Stripe account is RRevX's (shared with rrevx.com): every session carries metadata game=dinotrak and the webhook
// ignores everything else; rrevx.com's own webhook ignores ours (no metadata it knows).
// DT-193 (Kelvin 5 พ.ย.): 📱 PromptPay QR = Bisedd Pay API (POST /v1/checkout/sessions of the Bisedd org RREVX = บจก. แฮชบีเอ็กซ์ โกลบอล):
// the tracker pays the company's PromptPay on Bisedd's page, Bisedd's checker sees the money arrive, issues the receipt and calls
// POST /v1/bisedd/webhook (payment.succeeded → gems · payment.expired · credit_note.issued = refunded → gems back). 💳 card stays Stripe.
import type { Env } from './env';
import { HttpError } from './env';
import { isAdmin } from './stats';

export interface Pack { id: string; sort: number; gems: number; price_satang: number; name_th: string }
export interface ShopItem { id: string; sort: number; gems: number; name_th: string; note_th: string; grants: string }

const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);

export async function cfg(env: Env, key: string): Promise<string | null> {
  const r = await env.DB.prepare('select value from config where key = ?').bind(key).first<{ value: string }>().catch(() => null);
  return r?.value ?? null;
}
/** '1' = open to everyone · 'admin' = only ADMIN_IDS (a test purchase first, Kelvin 24 ต.ค.) · anything else closed · no key = closed */
export async function shopOpen(env: Env, player: string) {
  const v = await cfg(env, 'shop_open');
  return (!!env.STRIPE_SECRET_KEY || !!env.BISEDD_PAY_KEY) && (v === '1' || (v === 'admin' && isAdmin(env, player)));
}
/** how the tracker can pay: card (Stripe) and/or PromptPay QR (Bisedd) — whichever has its key */
export const payMethods = (env: Env) => ({ card: !!env.STRIPE_SECRET_KEY, promptpay: !!env.BISEDD_PAY_KEY });

const BISEDD_SESSION = /^cs_[0-9a-f]{32}$/;
async function bisedd(env: Env, path: string, body?: Record<string, unknown>, idem?: string): Promise<Record<string, any>> {
  const r = await fetch((env.BISEDD_API ?? 'https://api.bisedd.com') + '/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + env.BISEDD_PAY_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(idem ? { 'Idempotency-Key': idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json<Record<string, any>>().catch(() => ({}));
  if (!r.ok) { console.error('bisedd', path, r.status, JSON.stringify(j).slice(0, 300)); throw new HttpError(502, 'bisedd_error'); }
  return j;
}
// Kelvin 24 ต.ค. "เปิดให้ไดโนเสาร์ปรากฏทั่วไทยและลาว": the game is open in Laos, amber is sold only where config shop_countries
// lists (TH; '*' = everywhere) — selling digital goods across borders needs each country's tax rules first (QUESTIONS Q20).
// The country is Cloudflare's guess from the network, never stored. Admins anywhere (shop tests).
export async function shopCountryOk(env: Env, req: Request, player: string) {
  if (isAdmin(env, player)) return true;
  const list = ((await cfg(env, 'shop_countries')) ?? 'TH').toUpperCase().split(',').map((s) => s.trim());
  const c = ((req as unknown as { cf?: { country?: string } }).cf?.country ?? '').toUpperCase();
  return list.includes('*') || (!!c && list.includes(c));
}
export async function packs(env: Env) { return (await env.DB.prepare('select id, sort, gems, price_satang, name_th from shop_packs where on_sale = 1 order by sort').all<Pack>()).results; }
export async function items(env: Env) { return (await env.DB.prepare('select id, sort, gems, name_th, note_th, grants from shop_items where on_sale = 1 order by sort').all<ShopItem>()).results; }

async function stripe(env: Env, path: string, form?: Record<string, string>): Promise<Record<string, any>> {
  const r = await fetch((env.STRIPE_API ?? 'https://api.stripe.com') + '/v1/' + path, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const j = await r.json<Record<string, any>>().catch(() => ({}));
  if (!r.ok) { console.error('stripe', path, r.status, JSON.stringify(j).slice(0, 300)); throw new HttpError(502, 'stripe_error'); }
  return j;
}

/** where Stripe sends the tracker back: the page's own origin when it is one we serve, else dinotrak.com (main domain since 25 ต.ค.)
 *  (the game is at the root of dinotrak.com; on rrevx.com it was /dino/ — kept while the old page still runs) */
function back(env: Env, req: Request): string {
  const o = req.headers.get('Origin') ?? '';
  const ok = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(o);
  if (!ok) return 'https://dinotrak.com/';
  return o + (/rrevx\.com$/.test(o) ? '/dino/' : '/');
}

// DT-50: make a Checkout session for one gem pack. Under 10 cannot buy · 10–19 needs "my guardian allows this" ticked
// for each purchase and at most minor_daily_cap_satang a Bangkok day · the game has to know the tracker's age band (DT-40).
export async function checkout(env: Env, req: Request, player: string) {
  if (!(await shopOpen(env, player))) throw new HttpError(503, 'shop_closed');
  if (!(await shopCountryOk(env, req, player))) throw new HttpError(403, 'shop_country');
  let b: { pack?: unknown; guardian_ok?: unknown; method?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const method = b.method === 'promptpay' ? 'promptpay' : 'card', pm = payMethods(env);
  if (!pm[method]) throw new HttpError(503, method === 'promptpay' ? 'promptpay_closed' : 'card_closed');
  const pack = (await packs(env)).find((p) => p.id === b.pack);
  if (!pack) throw new HttpError(404, 'no_pack');
  const p = await env.DB.prepare('select age_band, consent_at from players where id = ?').bind(player).first<{ age_band: string | null; consent_at: string | null }>();
  if (!p?.consent_at || !p.age_band) throw new HttpError(403, 'consent_required');
  if (p.age_band === 'u10') throw new HttpError(403, 'age_not_allowed');
  const minor = p.age_band !== '20p';
  if (minor && b.guardian_ok !== true) throw new HttpError(400, 'guardian_required');
  // DT-199 (Kelvin 7 Nov, the shop said "couldn't connect" after 6 unpaid links in an hour): a tap again on the same pack
  // (back from the page, a double tap, a second device) opens the PromptPay link that is still open instead of a new one.
  // A link Bisedd already calls paid (webhook not here yet) is credited now and a new one is made.
  if (method === 'promptpay') {
    const open = (await env.DB.prepare("select * from purchases where player_id = ? and provider = 'bisedd' and status = 'open' and pack_id = ? and created_at >= ? order by created_at desc limit 3")
      .bind(player, pack.id, new Date(Date.now() - 40 * 60_000).toISOString()).all<Purchase>()).results;
    for (const row of open) {
      const s = await bisedd(env, 'checkout/sessions/' + encodeURIComponent(row.id)).catch(() => null);
      if (!s || (await applyPaid(env, row, s))) continue;
      if (s.status === 'expired') { await env.DB.prepare("update purchases set status = 'expired' where id = ? and status = 'open'").bind(row.id).run(); continue; }
      const line = s.line_items?.data?.[0]?.description; // DT-200: a link made before the receipt name changed is not given again
      if (s.status === 'open' && s.payment_status !== 'paid' && typeof s.url === 'string' && (line === undefined || line === `${pack.name_th} · DinoTrak`)) return { url: s.url, session: row.id, method, test: s.livemode === false, reused: true };
    }
  }
  if (minor) {
    const now = Date.now(), cap = +((await cfg(env, 'minor_daily_cap_satang')) ?? 300000);
    const start = new Date(Date.parse(bkkDay(now) + 'T00:00:00+07:00')).toISOString();
    const row = await env.DB.prepare("select coalesce(sum(amount_satang), 0) as s from purchases where player_id = ? and created_at >= ? and (status = 'paid' or (status = 'open' and created_at >= ?))")
      .bind(player, start, new Date(now - 3600_000).toISOString()).first<{ s: number }>();
    if ((row?.s ?? 0) + pack.price_satang > cap) throw new HttpError(409, 'daily_cap');
  }
  const home = back(env, req), name = `${pack.name_th} · DinoTrak`;
  if (method === 'promptpay') {
    // a 📱 PromptPay order: Bisedd's page shows the company's QR · the receipt is Bisedd's (ใบกำกับภาษีอย่างย่อ of RREVX)
    const pending = await env.DB.prepare("select count(*) as n from purchases where player_id = ? and provider = 'bisedd' and status = 'open' and created_at >= ?")
      .bind(player, new Date(Date.now() - 3600_000).toISOString()).first<{ n: number }>();
    if ((pending?.n ?? 0) >= 6) throw new HttpError(429, 'too_many_pending');
    const s = await bisedd(env, 'checkout/sessions', {
      line_items: [{ name, amount: pack.price_satang, quantity: 1 }], // DT-200: "อำพัน 60 ก้อน · DinoTrak" — no notes on the receipt (they are on the shop page)
      client_reference_id: player,
      metadata: { game: 'dinotrak', dino_pack: pack.id, player },
      success_url: home + '?paid={CHECKOUT_SESSION_ID}', cancel_url: home + '?paid=cancel', expires_in: 3600,
    }, crypto.randomUUID());
    if (!BISEDD_SESSION.test(String(s.id)) || typeof s.url !== 'string') throw new HttpError(502, 'bisedd_error');
    await env.DB.prepare("insert into purchases (id, player_id, pack_id, gems, amount_satang, status, age_band, guardian, created_at, provider, livemode) values (?, ?, ?, ?, ?, 'open', ?, ?, ?, 'bisedd', ?)")
      .bind(s.id, player, pack.id, pack.gems, pack.price_satang, p.age_band, minor ? 1 : 0, new Date().toISOString(), s.livemode === false ? 0 : 1).run();
    return { url: s.url, session: s.id, method, test: s.livemode === false };
  }
  const s = await stripe(env, 'checkout/sessions', {
    mode: 'payment', locale: 'th', client_reference_id: player,
    success_url: home + '?paid={CHECKOUT_SESSION_ID}', cancel_url: home + '?paid=cancel',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'thb',
    'line_items[0][price_data][unit_amount]': String(pack.price_satang),
    'line_items[0][price_data][product_data][name]': name,
    'metadata[game]': 'dinotrak', 'metadata[dino_pack]': pack.id, 'metadata[player]': player,
    'payment_intent_data[metadata][game]': 'dinotrak', 'payment_intent_data[metadata][dino_pack]': pack.id,
    'payment_intent_data[description]': `DinoTrak ${pack.gems} gems`,
  });
  if (typeof s.id !== 'string' || typeof s.url !== 'string') throw new HttpError(502, 'stripe_error');
  await env.DB.prepare("insert into purchases (id, player_id, pack_id, gems, amount_satang, status, age_band, guardian, created_at) values (?, ?, ?, ?, ?, 'open', ?, ?, ?)")
    .bind(s.id, player, pack.id, pack.gems, pack.price_satang, p.age_band, minor ? 1 : 0, new Date().toISOString()).run();
  return { url: s.url, session: s.id, method };
}

interface Purchase { id: string; player_id: string; pack_id: string; gems: number; amount_satang: number; status: string; payment_intent: string | null; provider?: string }
const playerObj = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));

/** a paid session → gems into the tracker's Player object (once per session) → the row marked paid */
async function applyPaid(env: Env, row: Purchase, s: Record<string, any>) {
  if (s.payment_status !== 'paid') return false;
  if (row.provider === 'bisedd' && s.livemode === false && env.BISEDD_TEST_CREDIT !== '1') return false; // a sk_test_ payment: no gems unless asked
  if (s.amount_total !== row.amount_satang || String(s.currency).toLowerCase() !== 'thb' || s.metadata?.player !== row.player_id) {
    console.error('dino purchase mismatch', row.id); return false;
  }
  if (row.status === 'refunded') return false;
  const r = await playerObj(env, row.player_id).fetch('https://player/gems/credit', { method: 'POST', body: JSON.stringify({ id: row.id, gems: row.gems }) });
  if (!r.ok) throw new HttpError(500, 'credit_failed');
  await env.DB.prepare("update purchases set status = 'paid', paid_at = coalesce(paid_at, ?), payment_intent = coalesce(payment_intent, ?) where id = ? and status in ('open', 'expired', 'paid')")
    .bind(new Date().toISOString(), typeof s.payment_intent === 'string' ? s.payment_intent : typeof s.payment === 'string' ? s.payment : null, row.id).run();
  return true;
}

// DT-202 (Kelvin 7 Nov "ทำปุ่มประวัติการซื้อด้วย"): the tracker's own purchases, newest first (≤ 50) · a PromptPay one that is paid
// gets its receipt number from Bisedd (payments/<py_…>.document) once, then it is kept · an open link past its hour shows expired
// DT-203 (Kelvin 7 Nov "ขึ้นหน้าละ 10 รายการ มีเลขเลือกหน้าได้"): ?page=N, 10 a page, with the total and the number of pages
export const HIST_PER = 10;
export async function history(env: Env, player: string, pageNo = 1) {
  const total = (await env.DB.prepare('select count(*) as n from purchases where player_id = ?').bind(player).first<{ n: number }>())?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / HIST_PER)), page = Math.min(Math.max(1, Math.floor(pageNo) || 1), pages);
  const rows = (await env.DB.prepare("select p.id, p.pack_id, p.gems, p.amount_satang, p.status, p.provider, p.payment_intent, p.receipt_no, p.created_at, p.paid_at, p.refunded_at, k.name_th from purchases p left join shop_packs k on k.id = p.pack_id where p.player_id = ? order by p.created_at desc, p.id limit ? offset ?")
    .bind(player, HIST_PER, (page - 1) * HIST_PER).all<{ id: string; pack_id: string; gems: number; amount_satang: number; status: string; provider: string | null; payment_intent: string | null; receipt_no: string | null; created_at: string; paid_at: string | null; refunded_at: string | null; name_th: string | null }>()).results;
  let asked = 0;
  for (const r of rows) {
    if (r.provider !== 'bisedd' || r.status !== 'paid' || r.receipt_no || !r.payment_intent || !/^py_\w{4,200}$/.test(r.payment_intent) || !env.BISEDD_PAY_KEY || asked >= 5) continue;
    asked++;
    const py = await bisedd(env, 'payments/' + encodeURIComponent(r.payment_intent)).catch(() => null);
    const no = py?.document?.doc_number;
    if (typeof no === 'string' && no) { r.receipt_no = no; await env.DB.prepare('update purchases set receipt_no = ? where id = ?').bind(no, r.id).run(); }
  }
  const now = Date.now();
  return {
    page, pages, total, per: HIST_PER,
    purchases: rows.map((r) => ({
      ref: r.id.slice(-8), pack: r.name_th ?? r.pack_id, gems: r.gems, amount_satang: r.amount_satang,
      method: r.provider === 'bisedd' ? 'promptpay' : 'card',
      status: r.status === 'open' && now - Date.parse(r.created_at) > 3600_000 ? 'expired' : r.status,
      created_at: r.created_at, paid_at: r.paid_at, refunded_at: r.refunded_at,
      receipt: r.receipt_no ?? null,
    })),
  };
}

// DT-50: back from Stripe — the page asks; we ask Stripe (the webhook may not have come yet)
export async function verify(env: Env, req: Request, player: string) {
  let b: { session?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const id = typeof b.session === 'string' && /^cs_[\w]{4,200}$/.test(b.session) ? b.session : '';
  if (!id) throw new HttpError(400, 'bad_session');
  const row = await env.DB.prepare('select * from purchases where id = ?').bind(id).first<Purchase>();
  if (!row || row.player_id !== player) throw new HttpError(404, 'no_purchase');
  let paid = row.status === 'paid';
  if (!paid && row.status !== 'refunded') {
    if (row.provider === 'bisedd') {
      if (!env.BISEDD_PAY_KEY) throw new HttpError(503, 'shop_closed');
      const s = await bisedd(env, 'checkout/sessions/' + encodeURIComponent(id));
      paid = await applyPaid(env, row, s);
      if (!paid && s.status === 'expired') await env.DB.prepare("update purchases set status = 'expired' where id = ? and status = 'open'").bind(id).run();
    } else {
      if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'shop_closed');
      paid = await applyPaid(env, row, await stripe(env, 'checkout/sessions/' + encodeURIComponent(id)));
    }
  }
  const g = await (await playerObj(env, player).fetch('https://player/gems')).json<{ gems: number }>();
  return { paid, status: paid ? 'paid' : row.status, gems: row.gems, balance: g.gems };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function signatureOk(secret: string, header: string, body: string, now = Date.now()): Promise<boolean> {
  const parts = header.split(',').map((x) => x.split('=') as [string, string]);
  const t = parts.find(([k]) => k === 't')?.[1], v1 = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !v1.length || Math.abs(now / 1000 - +t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`)));
  return v1.some((v) => v.length === want.length && crypto.subtle.timingSafeEqual(new TextEncoder().encode(v), new TextEncoder().encode(want)));
}

// DT-51: Stripe's webhook (its own endpoint + signing secret in the RRevX Stripe account) — only sessions of this game
export async function webhook(env: Env, req: Request): Promise<{ received: boolean; handled?: string }> {
  const body = await req.text();
  if (!env.STRIPE_WEBHOOK_SECRET || !(await signatureOk(env.STRIPE_WEBHOOK_SECRET, req.headers.get('Stripe-Signature') ?? '', body)))
    throw new HttpError(400, 'bad_signature');
  let ev: { type?: string; data?: { object?: Record<string, any> } };
  try { ev = JSON.parse(body); } catch { throw new HttpError(400, 'bad_json'); }
  const o = ev.data?.object ?? {}, type = ev.type ?? '';
  if (type.startsWith('checkout.session.')) {
    if (o.metadata?.game !== 'dinotrak' || typeof o.id !== 'string') return { received: true };
    const row = await env.DB.prepare('select * from purchases where id = ?').bind(o.id).first<Purchase>();
    if (!row) return { received: true, handled: 'unknown_session' };
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      return { received: true, handled: (await applyPaid(env, row, o)) ? 'paid' : 'not_paid' };
    }
    if (type === 'checkout.session.expired' || type === 'checkout.session.async_payment_failed') {
      await env.DB.prepare("update purchases set status = 'expired' where id = ? and status = 'open'").bind(o.id).run();
      return { received: true, handled: 'expired' };
    }
    return { received: true };
  }
  if (type === 'charge.refunded' && o.refunded === true && typeof o.payment_intent === 'string') {
    // a charge of rrevx.com has no purchase row here → nothing happens
    const row = await env.DB.prepare("select * from purchases where payment_intent = ? and status = 'paid'").bind(o.payment_intent).first<Purchase>();
    if (!row) return { received: true };
    const r = await playerObj(env, row.player_id).fetch('https://player/gems/debit', { method: 'POST', body: JSON.stringify({ id: row.id, gems: row.gems }) });
    if (!r.ok) throw new HttpError(500, 'debit_failed');
    await env.DB.prepare("update purchases set status = 'refunded', refunded_at = ? where id = ?").bind(new Date().toISOString(), row.id).run();
    return { received: true, handled: 'refunded' };
  }
  return { received: true };
}

// DT-193: Bisedd Pay API webhook (endpoint of the org RREVX › ตั้งค่า › API › Webhook) — every sale of that org comes here
// (also the car Tokens of rrevx.com): only sessions with metadata game=dinotrak count. Bisedd-Signature = t=…,v1=HMAC-SHA256(t.body).
// Sent at least once: payment.succeeded twice credits once (Player object + row status).
export async function biseddWebhook(env: Env, req: Request): Promise<{ received: boolean; handled?: string }> {
  const body = await req.text();
  if (!env.BISEDD_WEBHOOK_SECRET || !(await signatureOk(env.BISEDD_WEBHOOK_SECRET, req.headers.get('Bisedd-Signature') ?? '', body)))
    throw new HttpError(400, 'bad_signature');
  let ev: { type?: string; data?: { object?: Record<string, any> } };
  try { ev = JSON.parse(body); } catch { throw new HttpError(400, 'bad_json'); }
  const o = ev.data?.object ?? {}, type = ev.type ?? '';
  if (o.metadata?.game !== 'dinotrak' && type !== 'credit_note.issued') return { received: true };
  if ((type === 'payment.succeeded' || type === 'payment.expired') && BISEDD_SESSION.test(String(o.id))) {
    const row = await env.DB.prepare("select * from purchases where id = ? and provider = 'bisedd'").bind(o.id).first<Purchase>();
    if (!row) return { received: true, handled: 'unknown_session' };
    if (type === 'payment.succeeded') return { received: true, handled: (await applyPaid(env, row, o)) ? 'paid' : 'not_paid' };
    await env.DB.prepare("update purchases set status = 'expired' where id = ? and status = 'open'").bind(o.id).run();
    return { received: true, handled: 'expired' };
  }
  // the company transferred the money back and recorded it in Bisedd → the credit note → the gems go back (balance may go below 0)
  if (type === 'credit_note.issued' && /^py_[0-9a-f]{32}$/.test(String(o.id)) && o.status === 'refunded') {
    const row = await env.DB.prepare("select * from purchases where payment_intent = ? and provider = 'bisedd' and status = 'paid'").bind(o.id).first<Purchase>();
    if (!row) return { received: true };
    const r = await playerObj(env, row.player_id).fetch('https://player/gems/debit', { method: 'POST', body: JSON.stringify({ id: row.id, gems: row.gems }) });
    if (!r.ok) throw new HttpError(500, 'debit_failed');
    await env.DB.prepare("update purchases set status = 'refunded', refunded_at = ? where id = ?").bind(new Date().toISOString(), row.id).run();
    return { received: true, handled: 'refunded' };
  }
  return { received: true };
}

// what the shop shows: open or not, packs (web only), items, the tracker's gems and upgrades, the age rule
export async function shop(env: Env, player: string, req: Request) {
  const [open, ps, its, p, g, countryOk] = await Promise.all([
    shopOpen(env, player), packs(env), items(env),
    env.DB.prepare('select age_band from players where id = ?').bind(player).first<{ age_band: string | null }>(),
    playerObj(env, player).fetch('https://player/gems').then((r) => r.json<Record<string, unknown>>()),
    shopCountryOk(env, req, player),
  ]);
  const band = p?.age_band ?? null;
  return { open, methods: payMethods(env), country_ok: countryOk, packs: ps, items: its.map(({ grants, ...i }) => ({ ...i, grants: JSON.parse(grants) })), ...g,
    age_band: band, can_buy: band !== 'u10' && !!band, guardian_needed: band === '10_19',
    minor_daily_cap_satang: +((await cfg(env, 'minor_daily_cap_satang')) ?? 300000), stickers_on: (await cfg(env, 'stickers_on')) === '1' };
}

// #dino-line-store (Kelvin 28 ต.ค. 00:52): สติกเกอร์ LINE 3 ชุดเปิดขายแล้ว — ในเกมแค่พาไปร้าน LINE (ไม่ขาย ไม่ใช้อำพัน)
// เปิดปุ่มด้วย config stickers_on · เปิดได้เฉพาะเมื่อหน้าร้าน LINE STORE ขึ้นจริงทั้ง 3 ชุด (เพิ่งเปิดขาย LINE ยังขึ้น "ไม่พบรายการ" ได้สักพัก) · force = เปิดเลย
export const STICKER_IDS = [37527101, 37527901, 37527920];
const storeUrl = (id: number) => `${'https://store.line.me'}/stickershop/product/${id}/th`;
export async function stickersAdmin(env: Env, req: Request) {
  const check = async () => Promise.all(STICKER_IDS.map(async (id) => {
    const r = await fetch(env.LINE_STORE_URL ? `${env.LINE_STORE_URL}/${id}` : storeUrl(id), { headers: { 'User-Agent': 'Mozilla/5.0 DinoTrak-check' }, redirect: 'follow' }).catch(() => null);
    return { id, status: r ? r.status : 0 };
  }));
  if (req.method === 'POST') {
    const b = await req.json<{ on?: boolean; force?: boolean }>().catch(() => ({} as { on?: boolean; force?: boolean }));
    if (b.on) {
      const st = await check();
      if (!b.force && st.some((x) => x.status !== 200)) return { ok: false, error: 'store_not_ready', on: (await cfg(env, 'stickers_on')) === '1', store: st };
    }
    await env.DB.prepare("insert or replace into config (key, value) values ('stickers_on', ?)").bind(b.on ? '1' : '0').run();
  }
  return { ok: true, on: (await cfg(env, 'stickers_on')) === '1', store: req.method === 'GET' && new URL(req.url).searchParams.get('check') ? await check() : undefined };
}

export async function buy(env: Env, req: Request, player: string) {
  let b: { item?: unknown };
  try { b = await req.json(); } catch { throw new HttpError(400, 'bad_json'); }
  const it = (await items(env)).find((x) => x.id === b.item);
  if (!it) throw new HttpError(404, 'no_item');
  return playerObj(env, player).fetch('https://player/shop/buy', { method: 'POST', body: JSON.stringify({ item: { id: it.id, gems: it.gems, grants: JSON.parse(it.grants) } }) });
}
