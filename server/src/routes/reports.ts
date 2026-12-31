import { Router, Response } from 'express';
import db from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', (req: AuthRequest, res: Response): void => {
  try {
    const sessionId = req.query.sessionId as string | undefined;
    const reports = db.getReports(req.userId!, sessionId || undefined);
    res.json(reports);
  } catch (error) {
    console.error('Reports error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
