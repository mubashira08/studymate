import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';
import { recomputeUserScore } from './scores';

const router = Router();

// GET /sessions/:id — session details + participants
router.get(
  '/:id',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      const sessionResult = await query(
        `SELECT id, type, subject, topic, location_id, scheduled_start_at,
                scheduled_end_at, actual_start_at, actual_end_at, status,
                pomodoro_remaining_seconds, pomodoro_is_running, pomodoro_mode,
                pomodoro_enabled, pomodoro_total_sets, pomodoro_sets_completed,
                created_by, created_at
         FROM study_sessions WHERE id = $1`,
        [id]
      );
      const session = sessionResult.rows as Array<{
        id: string;
        type: string;
        subject: string | null;
        topic: string | null;
        location_id: string | null;
        scheduled_start_at: Date | null;
        scheduled_end_at: Date | null;
        actual_start_at: Date | null;
        actual_end_at: Date | null;
        status: string;
        pomodoro_remaining_seconds: number;
        pomodoro_is_running: boolean;
        pomodoro_mode: string;
        pomodoro_enabled: boolean;
        pomodoro_total_sets: number;
        pomodoro_sets_completed: number;
        created_by: string;
        created_at: Date;
      }>;

      if (session.length === 0) {
        res.status(404).json({ error: 'Session not found', success: false });
        return;
      }

      const participantsResult = await query(
        `SELECT sp.user_id, sp.role, sp.joined_at, sp.left_at,
                u.full_name, u.department
         FROM session_participants sp
         JOIN users u ON u.id = sp.user_id
         WHERE sp.session_id = $1
         ORDER BY sp.joined_at`,
        [id]
      );
      const participants = participantsResult.rows as Array<{
        user_id: string;
        role: string;
        joined_at: Date | null;
        left_at: Date | null;
        full_name: string;
        department: string;
      }>;

      res.json({
        session: session[0],
        participants,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions GET]', message);
      res.status(500).json({ error: 'Failed to fetch session', success: false });
    }
  }
);

// POST /sessions/:id/start — mark session as started
router.post(
  '/:id/start',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      const startResult = await query(
        `UPDATE study_sessions
         SET status = 'active', actual_start_at = now()
         WHERE id = $1 AND status = 'scheduled'
         RETURNING id`,
        [id]
      );
      const result = startResult.rows as Array<{ id: string }>;

      if (result.length === 0) {
        res.status(409).json({
          error: 'Session not found or already started',
          success: false,
        });
        return;
      }

      res.json({ message: 'Session started', success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions start]', message);
      res.status(500).json({ error: 'Failed to start session', success: false });
    }
  }
);

// POST /sessions/:id/complete — mark session as completed
router.post(
  '/:id/complete',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      const completeResult = await query(
        `UPDATE study_sessions
         SET status = 'completed', actual_end_at = now()
         WHERE id = $1 AND status = 'active'
         RETURNING id, created_by`,
        [id]
      );
      const result = completeResult.rows as Array<{ id: string; created_by: string }>;

      if (result.length === 0) {
        res.status(409).json({
          error: 'Session not found or not active',
          success: false,
        });
        return;
      }

      const session = result[0];

      // Award accountability event to both participants
      const participantsResult = await query(
        `SELECT user_id FROM session_participants WHERE session_id = $1`,
        [id]
      );
      const participants = participantsResult.rows as Array<{ user_id: string }>;

      for (const p of participants) {
        await query(
          `INSERT INTO accountability_events (user_id, event_type, points_delta, session_id)
           VALUES ($1, 'session_completed', 10, $2)`,
          [p.user_id, id]
        );
        await recomputeUserScore(p.user_id);
      }

      // Mark match_request as completed so it drops out of pending requests
      await query(
        `UPDATE match_requests SET status = 'completed' WHERE session_id = $1 AND status = 'accepted'`,
        [id]
      );

      res.json({
        message: 'Session completed',
        session_id: session.id,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions complete]', message);
      res.status(500).json({ error: 'Failed to complete session', success: false });
    }
  }
);

// PATCH /sessions/:id/timer — update pomodoro timer state (synced across participants)
router.patch(
  '/:id/timer',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const {
      remaining_seconds,
      is_running,
      mode,
      pomodoro_enabled,
      pomodoro_total_sets,
      pomodoro_sets_completed,
    } = req.body as {
      remaining_seconds?: number;
      is_running?: boolean;
      mode?: 'focus' | 'break';
      pomodoro_enabled?: boolean;
      pomodoro_total_sets?: number;
      pomodoro_sets_completed?: number;
    };

    try {
      const updates: string[] = [];
      const params: unknown[] = [id];
      let paramIndex = 2;

      if (typeof remaining_seconds === 'number') {
        updates.push(`pomodoro_remaining_seconds = $${paramIndex++}`);
        params.push(Math.max(0, remaining_seconds));
      }
      if (typeof is_running === 'boolean') {
        updates.push(`pomodoro_is_running = $${paramIndex++}`);
        params.push(is_running);
      }
      if (typeof mode === 'string' && ['focus', 'break'].includes(mode)) {
        updates.push(`pomodoro_mode = $${paramIndex++}`);
        params.push(mode);
      }
      if (typeof pomodoro_enabled === 'boolean') {
        updates.push(`pomodoro_enabled = $${paramIndex++}`);
        params.push(pomodoro_enabled);
      }
      if (typeof pomodoro_total_sets === 'number') {
        updates.push(`pomodoro_total_sets = $${paramIndex++}`);
        params.push(pomodoro_total_sets);
      }
      if (typeof pomodoro_sets_completed === 'number') {
        updates.push(`pomodoro_sets_completed = $${paramIndex++}`);
        params.push(pomodoro_sets_completed);
      }

      if (updates.length === 0) {
        res.status(400).json({ error: 'No timer fields to update', success: false });
        return;
      }

      const result = await query(
        `UPDATE study_sessions
         SET ${updates.join(', ')}
         WHERE id = $1
         RETURNING id, pomodoro_remaining_seconds, pomodoro_is_running, pomodoro_mode,
          pomodoro_enabled, pomodoro_total_sets, pomodoro_sets_completed`,
        params
      );
      const rows = result.rows as Array<{
        id: string;
        pomodoro_remaining_seconds: number;
        pomodoro_is_running: boolean;
        pomodoro_mode: string;
        pomodoro_enabled: boolean;
        pomodoro_total_sets: number;
        pomodoro_sets_completed: number;
      }>;

      if (rows.length === 0) {
        res.status(404).json({ error: 'Session not found', success: false });
        return;
      }

      res.json({
        message: 'Timer updated',
        session: rows[0],
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions timer]', message);
      res.status(500).json({ error: 'Failed to update timer', success: false });
    }
  }
);

// POST /sessions/:id/join — participant joins
router.post(
  '/:id/join',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      await query(
        `INSERT INTO session_participants (session_id, user_id, role, joined_at)
         VALUES ($1, $2, 'participant', now())
         ON CONFLICT (session_id, user_id) DO UPDATE
           SET joined_at = now(), left_at = NULL`,
        [id, req.userId]
      );

      res.json({ message: 'Joined session', success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions join]', message);
      res.status(500).json({ error: 'Failed to join session', success: false });
    }
  }
);

// POST /sessions/:id/leave — participant leaves
router.post(
  '/:id/leave',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      await query(
        `UPDATE session_participants
         SET left_at = now()
         WHERE session_id = $1 AND user_id = $2 AND left_at IS NULL`,
        [id, req.userId]
      );

      res.json({ message: 'Left session', success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sessions leave]', message);
      res.status(500).json({ error: 'Failed to leave session', success: false });
    }
  }
);

export default router;
