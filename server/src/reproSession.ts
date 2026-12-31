import db from './db';
import { runTestSession } from './crawler/testRunner';

(async () => {
  const sessionId = 'repro-tc32-session';
  const userId = 'repro-tc32-user';
  const site = process.env.TARGET_URL || 'https://www.thighsociety.com';

  const bugs: any[] = [];
  await new Promise<void>((resolve) => {
    runTestSession(sessionId, userId, site, 'chromium', 1, {
      onPageStart: () => {},
      onPageDone: () => {},
      onBugFound: (b: any) => bugs.push(b),
      onComplete: () => resolve(),
      onPasswordRequired: () => console.log('PASSWORD REQUIRED — store gated'),
    } as any);
  });

  const results = db.getTestResultsBySession(sessionId);
  const tc32 = results.filter((r: any) => (r.test_id === 32 || /TC_32/.test(r.test_name || r.title || '')));
  console.log('--- TC_32 results ---');
  console.log(JSON.stringify(tc32, null, 2));
  console.log('--- TC_32 bugs ---');
  console.log(JSON.stringify(bugs.filter((b) => /TC_32|cart drawer/i.test(b.test_name || b.title || '')), null, 2));

  // cleanup throwaway data
  try { db.deleteSession(sessionId, userId); } catch {}
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
