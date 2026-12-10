import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

router.patch(
  '/me/active',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { is_active } = req.body as { is_active?: boolean };

    if (typeof is_active !== 'boolean') {
      res.status(400).json({ error: 'is_active must be a boolean', success: false });
      return;
    }

    try {
      await query(
        'UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2',
        [is_active, req.userId]
      );

      res.json({
        message: `Active switch ${is_active ? 'on' : 'off'}`,
        is_active,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[users/me/active]', message);
      res.status(500).json({ error: 'Failed to update active status', success: false });
    }
  }
);

export default router;
