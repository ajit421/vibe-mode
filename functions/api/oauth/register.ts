import { json, newKey, overLimit, readText, type Handler } from '../../../server/lib';
import { CORS_HEADERS, MAX_CLIENTS, oauthError, validRedirect, withCors } from '../../../server/oauth';

// Dynamic client registration (RFC 7591): an MCP app (Claude, ChatGPT…)
// introduces itself before sending a visitor to /authorize. Public clients
// only — no secrets — so PKCE is what binds a code to the app that asked.
// Open to anyone, so limited per address and in total.

/**
 * When registration is full, the oldest clients past this age are cleared to make
 * room — never younger ones, so an app half-way through signing in keeps its client.
 */
const CLIENT_MIN_AGE_MS = 60 * 60_000;
/** How many go at once when full. */
const CLEAR_AT_ONCE = 1_000;
/** Redirect URIs one app may register. */
const MAX_REDIRECTS = 10;

export const onRequestOptions: Handler = async () => new Response(null, { status: 204, headers: CORS_HEADERS });

export const onRequestPost: Handler = async ({ env, request }) => {
  if (overLimit(request, 'oauth-register', 20, 10 * 60_000)) {
    return oauthError(429, 'temporarily_unavailable', 'Too many registrations from here. Try again later.');
  }
  let body: { redirect_uris?: unknown; client_name?: unknown };
  try {
    body = JSON.parse((await readText(request, 10_000)) ?? '');
  } catch {
    return oauthError(400, 'invalid_client_metadata', 'Expected JSON.');
  }
  const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  // 10, not 5: Gemini registers six at once (three Google hosts × two paths),
  // and one too many fails the whole registration as "redirect URL rejected".
  if (uris.length < 1 || uris.length > MAX_REDIRECTS || !uris.every(validRedirect)) {
    return oauthError(400, 'invalid_redirect_uri', `Give 1-${MAX_REDIRECTS} redirect URIs: https, or http on localhost.`);
  }
  const name = typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim().slice(0, 80) : null;

  const now = Date.now();
  let count = await env.DB.prepare('SELECT COUNT(*) AS n FROM oauth_clients').first<number>('n');
  if ((count ?? 0) >= MAX_CLIENTS) {
    // Nothing else ever deletes a registration, and every new connection makes
    // one, so the table would fill once and refuse every assistant for good.
    // When full, the oldest go: tokens don't reference a client, so a connected
    // assistant keeps working; one whose client went and asks to sign in again is
    // told its client is unknown, and registers anew. Clearing by age alone (it
    // used to be "older than 90 days") let anyone fill the table once and lock out
    // every new assistant for three months; now a flood has to keep going.
    await env.DB.prepare(
      `DELETE FROM oauth_clients WHERE client_id IN
         (SELECT client_id FROM oauth_clients WHERE created_at < ? ORDER BY created_at LIMIT ?)`,
    )
      .bind(now - CLIENT_MIN_AGE_MS, CLEAR_AT_ONCE)
      .run();
    count = await env.DB.prepare('SELECT COUNT(*) AS n FROM oauth_clients').first<number>('n');
    if ((count ?? 0) >= MAX_CLIENTS) return oauthError(503, 'temporarily_unavailable', 'Registration is full.');
  }

  const clientId = newKey();
  await env.DB.prepare('INSERT INTO oauth_clients (client_id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)')
    .bind(clientId, name, JSON.stringify(uris), now)
    .run();
  return withCors(
    json(
      {
        client_id: clientId,
        client_id_issued_at: Math.floor(now / 1000),
        client_name: name ?? undefined,
        redirect_uris: uris,
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      201,
    ),
  );
};
