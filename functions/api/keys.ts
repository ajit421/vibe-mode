import { json, retireCallerKey, signedIn, type Handler } from '../../server/lib';

// Device keys for the caller's profile. A key is only ever minted by signing
// in with Google (functions/api/google.ts) or by an AI assistant's OAuth
// sign-in (functions/api/oauth/token.ts) — there is no pairing link.
//   DELETE        signs out every *other* device: all keys but the caller's
//                 go — browsers and AI assistants alike.
//   DELETE ?self  signs out just this browser: its own key goes (and the
//                 profile, if nothing can reach it any more). Never gated.

export const onRequestDelete: Handler = async ({ env, request }) => {
  if (new URL(request.url).searchParams.has('self')) {
    await retireCallerKey(env, request);
    return new Response(null, { status: 204 });
  }
  const who = await signedIn(env, request);
  if (who instanceof Response) return who;
  // Unused assistant sign-in codes go too: one issued in the last five minutes
  // could otherwise still be traded at /api/oauth/token for a fresh key.
  const [result] = await env.DB.batch([
    env.DB.prepare('DELETE FROM device_keys WHERE profile_id = ? AND key_hash <> ?').bind(who.profileId, who.keyHash),
    env.DB.prepare('DELETE FROM oauth_codes WHERE profile_id = ?').bind(who.profileId),
  ]);
  return json({ removed: result.meta.changes });
};
