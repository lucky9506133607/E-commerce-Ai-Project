import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { runTestSession, submitPassword } from '../crawler/testRunner';
import { runWPTestSession } from '../crawler/wordpressRunner';
import { getWss } from '../index';

const router = Router();
router.use(authMiddleware);

router.post('/', (req: AuthRequest, res: Response): void => {
  try {
    const { site_url, browser = 'chromium', platform = 'shopify' } = req.body;
    if (!site_url) { res.status(400).json({ error: 'site_url is required' }); return; }
    try { new URL(site_url); } catch { res.status(400).json({ error: 'Please enter a valid URL starting with http:// or https://' }); return; }

    const validBrowsers = ['chromium', 'firefox', 'webkit'];
    const selectedBrowser = validBrowsers.includes(browser) ? browser : 'chromium';
    const selectedPlatform = platform === 'wordpress' ? 'wordpress' : 'shopify';

    // Get max pages from user settings
    const userSettings = db.getSettings(req.userId!);
    const maxPages = userSettings?.max_pages || 20;

    const sessionId = uuidv4();
    const session = db.createSession({
      id: sessionId, user_id: req.userId!, site_url, browser: selectedBrowser,
      platform: selectedPlatform,
      status: 'running', total_tests: 0, total_bugs: 0, pass_rate: 0, duration: 0,
    });

    const userId = req.userId!;
    setImmediate(() => {
      const callbacks = {
        onPageStart: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number) => {
          broadcast(sessionId, { type: 'page_start', pageUrl, pageName, pageIndex, totalPages });
        },
        onPageDone: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number, bugCount: number) => {
          broadcast(sessionId, { type: 'page_done', pageUrl, pageName, pageIndex, totalPages, bugCount });
        },
        onBugFound: (bug: any) => {
          broadcast(sessionId, { type: 'bug_found', bug });
        },
        onComplete: (stats: any) => {
          db.updateSession(sessionId, {
            status: 'completed',
            total_tests: stats.totalTests,
            total_bugs: stats.totalBugs,
            pass_rate: stats.passRate,
            duration: stats.duration,
            pages_scanned: stats.pagesScanned,
          });
          broadcast(sessionId, { type: 'session_complete', stats });
        },
      };

      if (selectedPlatform === 'wordpress') {
        runWPTestSession(sessionId, userId, site_url, selectedBrowser, maxPages, callbacks);
      } else {
        runTestSession(sessionId, userId, site_url, selectedBrowser, maxPages, {
          ...callbacks,
          onPasswordRequired: () => {
            broadcast(sessionId, { type: 'password_required' });
          },
        });
      }
    });

    res.status(201).json({ session });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', (req: AuthRequest, res: Response): void => {
  res.json(db.getSessionsByUser(req.userId!));
});

router.get('/:id', (req: AuthRequest, res: Response): void => {
  const session = db.getSessionById(req.params.id, req.userId!);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
  const bugs = db.getBugsBySession(req.params.id);
  const test_results = db.getTestResultsBySession(req.params.id);
  res.json({ session, bugs, test_results });
});

router.post('/:id/password', (req: AuthRequest, res: Response): void => {
  const { password } = req.body;
  if (!password) { res.status(400).json({ error: 'password is required' }); return; }
  const session = db.getSessionById(req.params.id, req.userId!);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
  const accepted = submitPassword(req.params.id, password);
  if (!accepted) { res.status(409).json({ error: 'No password prompt is pending for this session' }); return; }
  res.json({ success: true });
});

router.delete('/:id', (req: AuthRequest, res: Response): void => {
  const session = db.getSessionById(req.params.id, req.userId!);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
  db.deleteSession(req.params.id, req.userId!);
  res.json({ success: true });
});

function broadcast(sessionId: string, data: any) {
  try {
    const wss = getWss();
    if (!wss) return;
    const msg = JSON.stringify({ sessionId, ...data });
    wss.clients.forEach((client: any) => {
      if (client.readyState === 1) client.send(msg);
    });
  } catch { /* WebSocket not ready */ }
}

export default router;
