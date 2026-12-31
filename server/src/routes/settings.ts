import { Router, Response } from 'express';
import db from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', (req: AuthRequest, res: Response): void => {
  try {
    res.json(db.getSettings(req.userId!));
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/', (req: AuthRequest, res: Response): void => {
  try {
    const updates: any = {};
    const { email_notification, slack_alerts, bug_assigned_alerts, report_ready_alerts, default_browser, max_pages } = req.body;
    if (email_notification !== undefined) updates.email_notification = email_notification ? 1 : 0;
    if (slack_alerts !== undefined) updates.slack_alerts = slack_alerts ? 1 : 0;
    if (bug_assigned_alerts !== undefined) updates.bug_assigned_alerts = bug_assigned_alerts ? 1 : 0;
    if (report_ready_alerts !== undefined) updates.report_ready_alerts = report_ready_alerts ? 1 : 0;
    if (default_browser !== undefined && ['chromium', 'firefox', 'webkit'].includes(default_browser)) updates.default_browser = default_browser;
    if (max_pages !== undefined) updates.max_pages = Math.max(5, Math.min(50, Number(max_pages) || 20));

    res.json(db.updateSettings(req.userId!, updates));
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
