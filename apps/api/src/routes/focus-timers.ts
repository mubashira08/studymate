import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

// POST /focus-timers — start or end a focus block
// Body: { type: 'focus'|'break', session_id?, duration_min, action: 'start'|'end', focus_timer_id? }
// Start: create a new focus_timer with started_at = now()
// End: set ended_at = now(), completed = (elapsed >= duration_min)
router.post(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { type, session_id, duration_min, action, focus_timer_id } =
      req.body as {
        type?: 'focus' | 'break';
        session_id?: string;
        duration_min?: number;
        action?: 'start' | 'end';
        focus_timer_id?: string;
      };

    if (action === 'start') {
      if (!type || !['focus', 'break'].includes(type)) {
        res.status(400).json({ error: "type must be 'focus' or 'break'", success: false });
        return;
      }
      if (!duration_min || duration_min <= 0) {
        res.status(400).json({ error: 'duration_min is required and must be > 0', success: false });
        return;
      }

      try {
        const insertedResult = await query(
          `INSERT INTO focus_timers (user_id, session_id, type, started_at, duration_min, completed)
           VALUES ($1, $2, $3, now(), $4, false)
           RETURNING id, started_at, duration_min`,
          [req.userId, session_id ?? null, type, duration_min]
        );
        const inserted = insertedResult.rows as Array<{ id: string; started_at: Date; duration_min: number }>;

        res.status(201).json({
          message: `${type} block started`,
          focus_timer: {
            id: inserted[0].id,
            type,
            started_at: inserted[0].started_at,
            duration_min: inserted[0].duration_min,
          },
          success: true,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[focus-timers start]', message);
        res.status(500).json({ error: 'Failed to start focus block', success: false });
      }
      return;
    }

    if (action === 'end') {
      if (!focus_timer_id) {
        res.status(400).json({ error: 'focus_timer_id is required to end a block', success: false });
        return;
      }

      try {
        const existingResult = await query(
          `SELECT id, type, started_at, duration_min, completed FROM focus_timers
           WHERE id = $1 AND user_id = $2 AND ended_at IS NULL`,
          [focus_timer_id, req.userId]
        );
        const existing = existingResult.rows as Array<{ id: string; type: string; started_at: Date; duration_min: number; completed: boolean }>;

        if (existing.length === 0) {
          res.status(404).json({ error: 'Active focus block not found', success: false });
          return;
        }

        const block = existing[0];
        const startedAt = new Date(block.started_at).getTime();
        const endedAt = Date.now();
        const elapsedSec = (endedAt - startedAt) / 1000;
        const elapsedMin = elapsedSec / 60;
        const completed = elapsedMin >= block.duration_min;

        await query(
          `UPDATE focus_timers
           SET ended_at = now(), completed = $1
           WHERE id = $2`,
          [completed, focus_timer_id]
        );

        res.json({
          message: `${block.type} block ended`,
          focus_timer: {
            id: block.id,
            type: block.type,
            started_at: block.started_at,
            ended_at: new Date(endedAt).toISOString(),
            duration_min: block.duration_min,
            completed,
            elapsed_min: Math.round(elapsedMin * 100) / 100,
          },
          success: true,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[focus-timers end]', message);
        res.status(500).json({ error: 'Failed to end focus block', success: false });
      }
      return;
    }

    res.status(400).json({ error: "action must be 'start' or 'end'", success: false });
  }
);

export default router;
