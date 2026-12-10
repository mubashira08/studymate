import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    const locationsResult = await query(
      'SELECT id, name, block, floor, is_active FROM locations WHERE is_active = true ORDER BY block, name'
    );
    const rows = locationsResult.rows as Array<{ id: string; name: string; block: string; floor: string | null; is_active: boolean }>;

    res.json({ locations: rows, success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[locations]', message);
    res.status(500).json({ error: 'Failed to fetch locations', success: false });
  }
});

export default router;
