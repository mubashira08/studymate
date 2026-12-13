import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

router.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { dept, subject, location } = req.query as {
      dept?: string;
      subject?: string;
      location?: string;
    };

    try {
      // Get requester's department for same-dept-first relevance sorting
      const meResult = await query(
        'SELECT department FROM users WHERE id = $1',
        [req.userId]
      );
      const me = meResult.rows as Array<{ department: string }>;
      const myDept = me.length > 0 ? me[0].department : '';

      let sql = `
        SELECT
          u.id, u.email, u.full_name, u.department, u.graduation_year,
          u.gender, u.bio, u.is_active, u.account_status,
          COALESCE(up.preferred_departments, '{}') AS preferred_departments,
          COALESCE(up.subjects_need_help, '{}') AS subjects_need_help,
          COALESCE(up.subjects_can_teach, '{}') AS subjects_can_teach,
          COALESCE(up.study_style_pref, '{}') AS study_style_pref,
          COALESCE(up.group_size_pref, '{}') AS group_size_pref,
          COALESCE(up.time_slots, '{}') AS time_slots,
          COALESCE(s.score, 100) AS accountability_score
        FROM users u
        LEFT JOIN user_preferences up ON up.user_id = u.id
        LEFT JOIN accountability_scores s ON s.user_id = u.id
        WHERE u.id != $1
          AND u.is_active = true
          AND u.account_status = 'active'
      `;

      const params: unknown[] = [req.userId, myDept];
      let paramIndex = 3;

      if (dept) {
        sql += ` AND u.department = $${paramIndex++}`;
        params.push(dept);
      }

      if (subject) {
        sql += ` AND ($${paramIndex} = ANY(up.subjects_can_teach) OR $${paramIndex + 1} = ANY(up.subjects_need_help))`;
        params.push(subject, subject);
        paramIndex += 2;
      }

      if (location) {
        sql += ` AND EXISTS (
          SELECT 1 FROM locations l
          WHERE l.id = ANY(up.preferred_location_ids)
            AND l.block = $${paramIndex}
        )`;
        params.push(location);
        paramIndex++;
      }

      // Relevance sort: same dept first, then score desc, then oldest created
      sql += `
        ORDER BY
          CASE WHEN u.department = $2 THEN 0 ELSE 1 END,
          COALESCE(s.score, 100) DESC,
          u.created_at ASC
        LIMIT 50
      `;

      const poolResult = await query(sql, params);
      const rows = poolResult.rows as Array<{
        id: string;
        email: string;
        full_name: string;
        department: string;
        graduation_year: number;
        gender: string | null;
        bio: string | null;
        is_active: boolean;
        account_status: string;
        accountability_score: number;
        preferred_departments: string[];
        subjects_need_help: string[];
        subjects_can_teach: string[];
        study_style_pref: string[];
        group_size_pref: number[];
        time_slots: string[];
      }>;

      res.json({ pool: rows, success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[pool]', message);
      res.status(500).json({ error: 'Failed to fetch pool', success: false });
    }
  }
);

export default router;
