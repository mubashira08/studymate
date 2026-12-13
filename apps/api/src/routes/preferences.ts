import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

router.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const prefsResult = await query(
        `SELECT preferred_location_ids, walk_radius, preferred_departments,
                department_tolerance, year_tolerance, group_size_pref,
                study_style_pref, time_slots, subjects_need_help,
                subjects_can_teach, gender_pref, created_at, updated_at
         FROM user_preferences WHERE user_id = $1`,
        [req.userId]
      );
      const raw = prefsResult.rows as Array<Record<string, unknown>>;

      if (raw.length === 0) {
        res.status(404).json({ error: 'Preferences not found', success: false });
        return;
      }

      // Guarantee array shape even when columns are NULL
      const row = raw[0];
      const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
      res.json({
        preferences: {
          ...row,
          preferred_location_ids: asArray(row.preferred_location_ids),
          preferred_departments: asArray(row.preferred_departments),
          group_size_pref: asArray(row.group_size_pref),
          study_style_pref: asArray(row.study_style_pref),
          time_slots: asArray(row.time_slots),
          subjects_need_help: asArray(row.subjects_need_help),
          subjects_can_teach: asArray(row.subjects_can_teach),
        },
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[preferences GET]', message);
      res.status(500).json({ error: 'Failed to fetch preferences', success: false });
    }
  }
);

router.put(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const {
      preferred_location_ids,
      walk_radius,
      preferred_departments,
      department_tolerance,
      year_tolerance,
      group_size_pref,
      study_style_pref,
      time_slots,
      subjects_need_help,
      subjects_can_teach,
      gender_pref,
    } = req.body as {
      preferred_location_ids?: string[];
      walk_radius?: string;
      preferred_departments?: string[];
      department_tolerance?: string;
      year_tolerance?: string;
      group_size_pref?: number[];
      study_style_pref?: string[];
      time_slots?: string[];
      subjects_need_help?: string[];
      subjects_can_teach?: string[];
      gender_pref?: string;
    };

    // Normalize scalar values to arrays for array columns
    const normPreferredDepartments = Array.isArray(preferred_departments)
      ? preferred_departments
      : preferred_departments
      ? [preferred_departments]
      : [];
    const normGroupSizePref = Array.isArray(group_size_pref)
      ? group_size_pref
      : group_size_pref !== undefined
      ? [group_size_pref]
      : [];
    const normStudyStylePref = Array.isArray(study_style_pref)
      ? study_style_pref
      : study_style_pref
      ? [study_style_pref]
      : [];
    const normTimeSlots = Array.isArray(time_slots)
      ? time_slots
      : time_slots
      ? [time_slots]
      : [];
    const normSubjectsNeedHelp = Array.isArray(subjects_need_help)
      ? subjects_need_help
      : subjects_need_help
      ? [subjects_need_help]
      : [];
    const normSubjectsCanTeach = Array.isArray(subjects_can_teach)
      ? subjects_can_teach
      : subjects_can_teach
      ? [subjects_can_teach]
      : [];

    try {
      const existingResult = await query(
        'SELECT user_id FROM user_preferences WHERE user_id = $1',
        [req.userId]
      );
      const existing = existingResult.rows as Array<{ user_id: string }>;

      if (existing.length > 0) {
        await query(
          `UPDATE user_preferences SET
            preferred_location_ids = $1,
            walk_radius = $2,
            preferred_departments = $3,
            department_tolerance = $4,
            year_tolerance = $5,
            group_size_pref = $6,
            study_style_pref = $7,
            time_slots = $8,
            subjects_need_help = $9,
            subjects_can_teach = $10,
            gender_pref = $11,
            updated_at = now()
           WHERE user_id = $12`,
          [
            preferred_location_ids ?? [],
            walk_radius ?? null,
            normPreferredDepartments,
            department_tolerance ?? null,
            year_tolerance ?? null,
            normGroupSizePref,
            normStudyStylePref,
            normTimeSlots,
            normSubjectsNeedHelp,
            normSubjectsCanTeach,
            gender_pref ?? null,
            req.userId,
          ]
        );
      } else {
        await query(
          `INSERT INTO user_preferences (user_id, preferred_location_ids, walk_radius,
            preferred_departments, department_tolerance, year_tolerance,
            group_size_pref, study_style_pref, time_slots, subjects_need_help,
            subjects_can_teach, gender_pref, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), now())`,
          [
            req.userId,
            preferred_location_ids ?? [],
            walk_radius ?? null,
            normPreferredDepartments,
            department_tolerance ?? null,
            year_tolerance ?? null,
            normGroupSizePref,
            normStudyStylePref,
            normTimeSlots,
            normSubjectsNeedHelp,
            normSubjectsCanTeach,
            gender_pref ?? null,
          ]
        );
      }

      // Mark onboarding completed
      await query(
        'UPDATE users SET onboarding_completed_at = now(), updated_at = now() WHERE id = $1',
        [req.userId]
      );

      res.json({ message: 'Preferences saved', success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[preferences PUT]', message);
      res.status(500).json({ error: 'Failed to save preferences', success: false });
    }
  }
);

export default router;
