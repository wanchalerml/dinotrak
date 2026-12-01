export interface Env {
  DB: D1Database;
  CELL: DurableObjectNamespace;
  PLAYER: DurableObjectNamespace;
  SUPABASE_URL: string;
  /** public anon key (the same one the rrevx.com pages carry) — only used by the HS256 login fallback */
  SUPABASE_ANON_KEY: string;
  /** split from rrevx (docs/SPLIT-PLAN.md): Google OAuth client id(s) the game accepts ID tokens for, comma separated · test: GOOGLE_JWKS_URL */
  GOOGLE_CLIENT_IDS?: string;
  GOOGLE_JWKS_URL?: string;
  /** comma-separated origins allowed to call the API from a browser (rrevx.com; tests add localhost) */
  ALLOWED_ORIGINS: string;
  /** position rules (DT-11/12); the defaults in player.ts apply when unset — the tests shrink them */
  POS_MIN_INTERVAL_MS?: string;
  POS_MAX_KMH?: string;
  POS_MAX_ACC_M?: string;
  POS_GAP_RESET_MS?: string;
  /** rifts + calming (DT-20…23); defaults in src/rifts.ts and src/player.ts — the tests change them */
  RIFT_WINDOW_MS?: string;
  RIFT_CHANCE?: string;
  CALM_RANGE_M?: string;
  CALM_MS?: string;
  CALM_GAP_MS?: string;
  CALM_PHASES?: string;
  BEGIN_NEAR_M?: string; BEGIN_NEAR_BOOST?: string; // DT-176: levels 1–10 — this many times the dinosaurs within this many metres (50 m, ×3)
  CALM_GAMES?: string; // tests: a fixed list of phase games (heart,target,hold,swipe) instead of drawing them
  CALM_ATTEMPTS?: string;
  POS_FRESH_MS?: string;
  /** P2b (DT-27…29) */
  DIG_CHANCE?: string;
  DIG_MS?: string;
  REVEAL_M?: string;
  HOT_BOOST?: string;
  NIGHT_FACTOR?: string;
  /** P3 (DT-30…34) */
  SCAN_RANGE_M?: string;
  SCAN_COOLDOWN_MS?: string;
  EGG_CHANCE?: string;
  EGG_MAX?: string;
  EGG_MAX_KMH?: string;
  EGG_MAX_GAP_MS?: string;
  EGG_M_PER_KM?: string;
  WIDE_RANGE_M?: string;
  FOOD_BONUS_MS?: string;
  /** P4 (DT-40…45) */
  MOVE_LOCK_KMH?: string;
  REPORT_CLOSE?: string;
  REPORTS_PER_DAY?: string;
  MISSION_WALK_M?: string;
  /** P5 (DT-50…53): the shop — secrets set by the workflow from GitHub secrets DINO_STRIPE_* (docs/HANDOVER.md #dino-stripe) */
  STRIPE_SECRET_KEY?: string;
  /** #dino-inapp-login (DT-166): sign in with a one-time email code — Resend API key (wrangler secret, Kelvin adds it), sender, test: RESEND_URL */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  RESEND_URL?: string;
  /** test only: a fake LINE STORE (#dino-line-store check before the stickers button opens) */
  LINE_STORE_URL?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** tests point this at a fake Stripe */
  STRIPE_API?: string;
  /** DT-193 (Kelvin 5 พ.ย. "รับ QR payment ผ่าน PromptPay บริษัท ออกบิลผ่าน bisedd.com"): Bisedd Pay API of the Bisedd org RREVX
   *  (บจก. แฮชบีเอ็กซ์ โกลบอล) — sk_live_/sk_test_ key + whsec_ of this Worker's webhook endpoint (Worker secrets, Kelvin adds them) */
  BISEDD_PAY_KEY?: string;
  BISEDD_WEBHOOK_SECRET?: string;
  /** tests point this at a fake Bisedd · BISEDD_TEST_CREDIT=1 = test-mode (sk_test_) payments give gems too */
  BISEDD_API?: string;
  BISEDD_TEST_CREDIT?: string;
  /** comma-separated Supabase user ids who may open the numbers page (not secret) */
  ADMIN_IDS?: string;
  /** baht per US dollar for the cost estimate on the numbers page */
  USD_THB?: string;
  WEEK_FLUSH_MS?: string;   // P10: how often the Player object writes this week's numbers to D1 (tests: 0)
  WEATHER?: string;         // '0' = never ask MET Norway (tests) · P10 (DT-104)
  TEST_HOOKS?: string;      // '1' only in test/run.mjs: POST /v1/test/xp (never set in wrangler.toml)
  /** P6 (DT-60…66): social — defaults in src/social.ts, src/raid.ts, src/trade.ts; the tests change them */
  TRADE: DurableObjectNamespace;
  RAID: DurableObjectNamespace;
  ARENA: DurableObjectNamespace;
  EVENT_BOOST?: string;
  STATION_EVERY?: string;
  STATION_CD_MS?: string;
  RAID_SLOT_MS?: string;
  RAID_MS?: string;
  RAID_CHANCE?: string;
  RAID_DAY_ONLY?: string;
  RAID_MIN?: string;
  RAID_FIGHT_MS?: string;
  RAID_COUNTDOWN_MS?: string;
  TRADE_RANGE_M?: string;
  /** the 1-minute tutorial (urgent plan 25 ต.ค.): the first rift this far beside a new tracker · its one calm phase */
  TUT_NEAR_M?: string;
  TUT_CALM_MS?: string;
  /** P14 AaiixZ partner shops (DT-140…): calm / check-in range at a shop · footfall radius */
  PARTNER_RANGE_M?: string;
  PARTNER_VISIT_M?: string;
  /** MCP-4 (#mcp-all-dino): https://mcp.dinotrak.com (the OAuth issuer) · redirect hosts a connector may register
   *  (default claude.ai,claude.com; http://localhost always) · calls a minute per connection (default 60) */
  MCP_ISSUER?: string;
  MCP_REDIRECT_HOSTS?: string;
  MCP_RATE_PER_MIN?: string;
  MCP_REGISTER_PER_MIN?: string;
}

export class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
