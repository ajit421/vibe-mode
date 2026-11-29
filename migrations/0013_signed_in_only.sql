-- Signed-in only. A visitor who isn't signed in with Google sends the server
-- nothing any more: no visit, listening or session reports, no consent id.
-- Everything that is stored belongs to a Google account.
--
-- 1. Cloud copies from before Google sign-in (profiles with no Google account)
--    are deleted with everything that hangs off them, as "Delete my cloud
--    copy" would (server/lib.ts deleteProfile). The modes themselves are still
--    in each of those browsers' localStorage; signing in with Google there
--    starts a new account from them.
UPDATE sessions SET profile_id = NULL, events = NULL
  WHERE profile_id IS NOT NULL AND profile_id NOT IN (SELECT profile_id FROM google_accounts);
UPDATE listeners SET profile_id = NULL
  WHERE profile_id IS NOT NULL AND profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM uploads WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM profile_listens WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM oauth_codes WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM remote_commands WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM remote_state WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DELETE FROM device_keys WHERE profile_id NOT IN (SELECT profile_id FROM google_accounts);
DROP TABLE IF EXISTS passkeys;
DROP TABLE IF EXISTS logins;
DELETE FROM profiles WHERE id NOT IN (SELECT profile_id FROM google_accounts);

-- 2. Tables of features that are gone: passkey challenges and password
--    sign-in (removed in 0010), and the "remember this browser" consent id
--    for returning visitors (0012).
DROP TABLE IF EXISTS challenges;
DROP TABLE IF EXISTS login_failures;
DROP TABLE IF EXISTS visitors;

-- 3. Tabs of visitors who weren't signed in: their per-tab rows go. Daily
--    totals already counted (visits, listen_daily, events_daily) hold no
--    per-person data and stay as history.
DELETE FROM listeners WHERE profile_id IS NULL;
DELETE FROM sessions WHERE profile_id IS NULL;
