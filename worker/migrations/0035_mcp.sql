-- MCP-4 (#mcp-all-dino, KOOL 2 Dec 2026 · rrevx docs/cowork/mcp-all-platforms.md MCP-0 + MCP-4): DinoTrak as a remote
-- MCP server for Claude.ai custom connectors (https://mcp.dinotrak.com/mcp, Worker dinotrak-mcp in worker/mcp/).
-- OAuth 2.1 (DCR + PKCE S256) kept here: codes and tokens are stored as sha256 only, never in the clear.
-- Read only: the tools never touch the shop, amber, purchases or anyone's position.
-- Switch config.mcp_enabled: '0' (off) until KOOL has tried it from Claude.ai — then '1'.

create table mcp_clients (            -- RFC 7591 dynamic registration (public clients, no secret)
  id text primary key,                -- dtc_<random>
  name text,                          -- client_name as sent (shown on the consent page as plain text)
  redirect_uris text not null,        -- JSON array, hosts limited to MCP_REDIRECT_HOSTS + localhost
  created_at text not null
);

create table mcp_codes (              -- authorization codes: 10 minutes, once
  hash text primary key,              -- sha256 of the code
  client_id text not null,
  player_id text not null,
  redirect_uri text not null,
  challenge text not null,            -- PKCE S256
  scope text not null,
  expires_at integer not null,
  grant_id text                       -- set when exchanged; a second exchange revokes this grant
);

create table mcp_grants (             -- one per "connect": what the page "การเชื่อมต่อ AI" lists and revokes
  id text primary key,
  client_id text not null,
  player_id text not null,
  scope text not null,
  created_at text not null,
  last_used_at text,
  revoked_at text
);
create index mcp_grants_player on mcp_grants (player_id);

create table mcp_tokens (             -- access (1 hour) and refresh (30 days, rotated) tokens
  hash text primary key,              -- sha256 of the token
  grant_id text not null,
  kind text not null,                 -- access | refresh
  expires_at integer not null,
  used_at integer                     -- refresh: set when rotated; used again = the grant is revoked
);
create index mcp_tokens_grant on mcp_tokens (grant_id);

create table mcp_audit (              -- mcp.grant / mcp.revoke / mcp.call: no arguments, no answers, no tokens
  id integer primary key,
  at integer not null,
  grant_id text,
  event text not null,
  tool text,
  outcome text
);
create index mcp_audit_grant on mcp_audit (grant_id, at);

insert or ignore into config (key, value) values ('mcp_enabled', '0');
