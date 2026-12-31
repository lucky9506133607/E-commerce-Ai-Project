import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.post('/', (req: AuthRequest, res: Response): void => {
  try {
    const { title, summary, severity, category, page_name, page_url, device, viewport, browser: browserName, steps_to_reproduce, expected_behaviour, actual_behaviour, console_errors, screenshot_path, claude_analysis, session_id, screen_resolution } = req.body;
    if (!title) { res.status(400).json({ error: 'Title is required' }); return; }

    const bug = db.createBug({
      id: uuidv4(), session_id: session_id || null, user_id: req.userId!,
      title, summary: summary || '', severity: severity || 'Medium', category: category || 'UI',
      status: 'Open', page_name: page_name || '', page_url: page_url || '',
      device: device || 'Desktop', viewport: viewport || '1280x720', browser: browserName || 'Chromium',
      reported_by: 'AI (Claude)', screen_resolution: screen_resolution || '',
      steps_to_reproduce: steps_to_reproduce || '',
      expected_behaviour: expected_behaviour || '', actual_behaviour: actual_behaviour || '',
      console_errors: console_errors || '', screenshot_path: screenshot_path || '',
      claude_analysis: claude_analysis || '',
    });
    res.status(201).json(bug);
  } catch (error) {
    console.error('Create bug error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', (req: AuthRequest, res: Response): void => {
  res.json(db.getBugsByUser(req.userId!));
});

router.get('/:id', (req: AuthRequest, res: Response): void => {
  const bug = db.getBugById(req.params.id, req.userId!);
  if (!bug) { res.status(404).json({ error: 'Bug not found' }); return; }
  res.json(bug);
});

router.delete('/:id', (req: AuthRequest, res: Response): void => {
  db.deleteBug(req.params.id, req.userId!);
  res.json({ message: 'Bug deleted' });
});

export default router;
