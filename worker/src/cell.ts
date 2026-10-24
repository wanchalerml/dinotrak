// One Durable Object per map cell — reserved for shared, contested things (big rifts / Raids, P6): a request at a time per cell.
// Ordinary rifts need no object: they are derived from the seed (src/rifts.ts). Until P6 it only answers /ping for /v1/health.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

export class Cell extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === '/ping') return new Response('ok');
    return new Response('not_found', { status: 404 });
  }
}
