import { Router, Response, Request } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

// Pure scoring function — reliability (0-100 clamp) + focus ratio
function computeScore(
  reliabilityPointsDeltaSum: number,
  focusCompletedMin: number,
  focusAttemptedMin: number
): { reliability: number; focusRatio: number; score: number } {
  // Reliability: starts at 100, applies deltas, clamps 0-100
  const reliability = Math.max(0, Math.min(100, 100 + reliabilityPointsDeltaSum));

  // Focus: completed minutes / attempted minutes
  const focusRatio = focusAttemptedMin === 0 ? 0 : focusCompletedMin / focusAttemptedMin;
  const focus = 100 * focusRatio;

  // Overall: 0.6 * reliability + 0.4 * focus
  const score = Math.round(0.6 * reliability + 0.4 * focus);

  return { reliability, focusRatio: Math.round(focusRatio * 10000) / 10000, score };
}

// GET /score/me — my cached accountability score
router.get(
  '/me',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const meResult = await query(
        `SELECT reliability, focus_ratio, score, updated_at
         FROM accountability_scores WHERE user_id = $1`,
        [req.userId]
      );
      const row = meResult.rows as Array<{ reliability: number; focus_ratio: number; score: number; updated_at: Date }>;

      if (row.length === 0) {
        res.status(404).json({ error: 'Score not found', success: false });
        return;
      }

      res.json({
        reliability: row[0].reliability,
        focus_ratio: Number(row[0].focus_ratio),
        score: row[0].score,
        updated_at: row[0].updated_at,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[score/me]', message);
      res.status(500).json({ error: 'Failed to fetch score', success: false });
    }
  }
);

// GET /score/me/events — recent accountability events (score history)
router.get(
  '/me/events',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const eventsResult = await query(
        `SELECT id, event_type, points_delta, session_id, created_at
         FROM accountability_events
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 20`,
        [req.userId]
      );
      const events = eventsResult.rows as Array<{
        id: string;
        event_type: string;
        points_delta: number;
        session_id: string | null;
        created_at: Date;
      }>;

      res.json({
        events: events.map((e) => ({
          id: e.id,
          event_type: e.event_type,
          points_delta: e.points_delta,
          session_id: e.session_id,
          created_at: e.created_at,
        })),
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[score/me/events]', message);
      res.status(500).json({ error: 'Failed to fetch score history', success: false });
    }
  }
);

// GET /users/:id/score — another user's cached score (public)
const userScoreRouter = Router();
userScoreRouter.get(
  '/:id/score',
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(id)) {
      res.status(400).json({ error: 'Invalid user id', success: false });
      return;
    }

    try {
      const rowResult = await query(
        `SELECT reliability, focus_ratio, score, updated_at
         FROM accountability_scores WHERE user_id = $1`,
        [id]
      );
      const row = rowResult.rows as Array<{ reliability: number; focus_ratio: number; score: number; updated_at: Date }>;

      if (row.length === 0) {
        res.status(404).json({ error: 'Score not found', success: false });
        return;
      }

      res.json({
        user_id: id,
        reliability: row[0].reliability,
        focus_ratio: Number(row[0].focus_ratio),
        score: row[0].score,
        updated_at: row[0].updated_at,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[score/:id]', message);
      res.status(500).json({ error: 'Failed to fetch score', success: false });
    }
  }
);

// Recompute a single user's score from events + focus_timers (used by cron/session complete)
export async function recomputeUserScore(userId: string): Promise<void> {
  // Reliability deltas from accountability_events
  const eventsResult = await query(
    `SELECT COALESCE(SUM(points_delta), 0) AS total_delta
     FROM accountability_events WHERE user_id = $1`,
    [userId]
  );
  const totalDelta = Number(
    (eventsResult.rows as Array<{ total_delta: string | number }>)[0]?.total_delta ?? 0
  );

  // Focus ratio from focus_timers (type='focus' only)
  const focusResult = await query(
    `SELECT
       COALESCE(SUM(CASE WHEN completed THEN duration_min ELSE 0 END), 0) AS completed_min,
       COALESCE(SUM(duration_min), 0) AS attempted_min
     FROM focus_timers
     WHERE user_id = $1 AND type = 'focus'`,
    [userId]
  );
  const focusRow = (focusResult.rows as Array<{
    completed_min: string | number;
    attempted_min: string | number;
  }>)[0] ?? { completed_min: 0, attempted_min: 0 };
  const focusCompletedMin = Number(focusRow.completed_min);
  const focusAttemptedMin = Number(focusRow.attempted_min);

  const { reliability, focusRatio, score } = computeScore(
    totalDelta,
    focusCompletedMin,
    focusAttemptedMin
  );

  await query(
    `INSERT INTO accountability_scores (user_id, reliability, focus_ratio, score, updated_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (user_id) DO UPDATE SET
       reliability = $2,
       focus_ratio = $3,
       score = $4,
       updated_at = now()`,
    [userId, reliability, focusRatio, score]
  );
}

export { computeScore };
export { userScoreRouter };

export default router;
