import { memberForKey, overLimit, readText, type Handler } from '../../server/lib';
import { classify, countryOf, type Hints } from '../../server/ua';

// Counts a signed-in tab opening the site, by day, browser, system, device and
// country (migrations/0006_visits.sql). Sent once per tab by
// src/components/Analytics.tsx, and only by a browser signed in with Google:
// a report without a known signed-in key is dropped before anything is
// written, so a visitor who isn't signed in is never counted.
//
// Cost: one billed request and one D1 write per signed-in tab opened.

export const onRequestPost: Handler = async ({ env, request }) => {
  if (overLimit(request, 'visit', 30, 10 * 60_000)) return new Response(null, { status: 204 }); // dropped quietly
  let hints: Hints = {};
  let key: unknown = null;
  try {
    const body = JSON.parse((await readText(request, 400)) ?? '{}');
    hints = { brave: body?.brave === true, touch: body?.touch === true };
    key = body?.key;
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof key !== 'string' || !(await memberForKey(env, key))) return new Response(null, { status: 204 });
  const { browser, os, device } = classify(request.headers.get('User-Agent'), hints);
  if (device === 'bot') return new Response(null, { status: 204 });

  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(
    `INSERT INTO visits (day, browser, os, device, country, count) VALUES (?, ?, ?, ?, ?, 1)
     ON CONFLICT (day, browser, os, device, country) DO UPDATE SET count = count + 1`,
  )
    .bind(day, browser, os, device, countryOf(request))
    .run();
  return new Response(null, { status: 204 });
};
