import cron from 'node-cron';
import { query } from './db';

const jobs: Map<string, cron.ScheduledTask> = new Map();

function registerJob(
  name: string,
  pattern: string,
  handler: () => Promise<void>,
): void {
  const task = cron.schedule(pattern, async () => {
    console.log(`[cron:${name}] tick`);
    try {
      await handler();
      console.log(`[cron:${name}] completed`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[cron:${name}] error: ${message}`);
    }
  });
  jobs.set(name, task);
}

export function startJobs(): void {
  for (const [name] of jobs) {
    jobs.get(name)!.start();
    console.log(`[cron] started job: ${name}`);
  }
}

export function stopJobs(): void {
  for (const [name, task] of jobs) {
    task.stop();
    console.log(`[cron] stopped job: ${name}`);
  }
}

// 1. Every 30s: expire stale match_requests (pending → expired)
registerJob(
  'expire-match-requests',
  '*/30 * * * * *',
  async () => {
    const result = await query(
      `UPDATE match_requests
       SET status = 'expired'
       WHERE status = 'pending' AND expires_at < now()`,
    );
    console.log(
      `[cron:expire-match-requests] expired ${result.rowCount} requests`,
    );
  },
);

// 2. Every 30 min: close temporary conversations past expires_at
registerJob(
  'close-expired-conversations',
  '*/30 * * * *',
  async () => {
    await query(
      `UPDATE conversations
       SET status = 'closed'
       WHERE connection_type = 'temporary'
         AND status = 'open'
         AND expires_at IS NOT NULL
         AND expires_at < now()`,
    );

    // notify participants of recently closed conversations (dedup last 60 min)
    await query(
      `INSERT INTO notifications (user_id, type, title, body, data)
       SELECT DISTINCT cp.user_id, 'chat_expiring', 'Chat closed',
             'Your chat has expired. You can re-match anytime.', '{}'
       FROM conversations c
       JOIN conversation_participants cp ON cp.conversation_id = c.id
       WHERE c.connection_type = 'temporary'
         AND c.status = 'closed'
         AND c.expires_at IS NOT NULL
         AND c.expires_at < now()
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.user_id = cp.user_id
             AND n.type = 'chat_expiring'
             AND n.created_at > now() - interval '60 minutes'
         )`,
    );
  },
);

// 3. Every 5 min: detect no-shows (scheduled session, nobody joined within 15 min of start)
registerJob(
  'detect-no-shows',
  '*/5 * * * *',
  async () => {
    const sessions = (await query(
      `SELECT ss.id, ss.created_by
       FROM study_sessions ss
       LEFT JOIN session_participants sp
         ON sp.session_id = ss.id AND sp.joined_at IS NOT NULL
       WHERE ss.status = 'scheduled'
         AND ss.scheduled_start_at IS NOT NULL
         AND ss.scheduled_start_at < now() - interval '15 minutes'
         AND sp.user_id IS NULL
       LIMIT 100`,
    )).rows as Array<{ id: string; created_by: string }>;

    for (const session of sessions) {
      await query(
        `UPDATE study_sessions SET status = 'no_show' WHERE id = $1`,
        [session.id],
      );
      await query(
        `INSERT INTO accountability_events (user_id, event_type, points_delta, session_id)
         VALUES ($1, 'no_show', -20, $2)`,
        [session.created_by, session.id],
      );
      await query(
        `INSERT INTO notifications (user_id, type, title, body, data)
         VALUES ($1, 'session_reminder', $2, $3, $4)`,
        [
          session.created_by,
          'Session marked no-show',
          'You missed a scheduled study session.',
          JSON.stringify({ session_id: session.id }),
        ],
      );
    }
    if (sessions.length > 0) {
      console.log(`[cron:detect-no-shows] marked ${sessions.length} sessions no_show`);
    }
  },
);

// 4. Nightly (03:00): recompute accountability scores from events + focus_timers
registerJob(
  'recompute-scores',
  '0 3 * * *',
  async () => {
    await query(
      `INSERT INTO accountability_scores (user_id, reliability, focus_ratio, score, updated_at)
       SELECT
         u.id,
         COALESCE((
           SELECT 100 + COALESCE(SUM(ae.points_delta), 0)
           FROM accountability_events ae
           WHERE ae.user_id = u.id
         ), 100)::int,
         COALESCE((
           SELECT
             CASE WHEN SUM(ft.duration_min) = 0 THEN 0
                  ELSE ROUND(
                    SUM(CASE WHEN ft.completed THEN ft.duration_min ELSE 0 END)::numeric
                    / SUM(ft.duration_min), 4)
             END
           FROM focus_timers ft
           WHERE ft.user_id = u.id AND ft.type = 'focus'
         ), 0),
         100,
         now()
       FROM users u
       ON CONFLICT (user_id) DO UPDATE SET
         reliability = EXCLUDED.reliability,
         focus_ratio = EXCLUDED.focus_ratio,
         updated_at = now()`,
    );

    await query(
      `UPDATE accountability_scores
       SET score = ROUND(0.6 * reliability + 0.4 * (100 * focus_ratio))::int,
           updated_at = now()`,
    );
    console.log('[cron:recompute-scores] completed nightly recompute');
  },
);
