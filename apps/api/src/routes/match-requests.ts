import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

// POST /match-requests — sender creates a pending match request (expires in 120s)
router.post(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { receiver_id, message } = req.body as {
      receiver_id?: string;
      message?: string;
    };

    if (!receiver_id) {
      res.status(400).json({ error: 'receiver_id is required', success: false });
      return;
    }

    if (receiver_id === req.userId) {
      res.status(400).json({ error: 'Cannot send request to yourself', success: false });
      return;
    }

    try {
      // Verify receiver exists and is active
      const receiverResult = await query(
        'SELECT id, is_active FROM users WHERE id = $1',
        [receiver_id]
      );
      const receiver = receiverResult.rows as Array<{ id: string; is_active: boolean }>;

      if (receiver.length === 0) {
        res.status(404).json({ error: 'User not found', success: false });
        return;
      }

      if (!receiver[0].is_active) {
        res.status(400).json({ error: 'User is not available right now', success: false });
        return;
      }

      // Check for existing pending request between these two users
      const existingResult = await query(
        `SELECT id, status, expires_at FROM match_requests
         WHERE sender_id = $1 AND receiver_id = $2 AND status = 'pending'
         AND expires_at > now()`,
        [req.userId, receiver_id]
      );
      const existing = existingResult.rows as Array<{ id: string }>;

      if (existing.length > 0) {
        res.status(409).json({
          error: 'You already have a pending request with this user',
          success: false,
        });
        return;
      }

      const expiresAt = new Date(Date.now() + 120 * 1000); // 2-minute window

      const insertedResult = await query(
        `INSERT INTO match_requests (sender_id, receiver_id, message, status, expires_at, created_at)
         VALUES ($1, $2, $3, 'pending', $4, now())
         RETURNING id, expires_at`,
        [req.userId, receiver_id, message ?? null, expiresAt]
      );
      const inserted = insertedResult.rows as Array<{ id: string; expires_at: Date }>;

      res.status(201).json({
        message: 'Match request sent',
        request: {
          id: inserted[0].id,
          expires_at: inserted[0].expires_at,
          expires_in_seconds: 120,
        },
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[match-requests POST]', message);
      res.status(500).json({ error: 'Failed to send match request', success: false });
    }
  }
);

// GET /match-requests/pending — outgoing + incoming pending requests for the user
router.get(
  '/pending',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const outgoingResult = await query(
        `SELECT mr.id, mr.receiver_id, u.full_name, u.department, u.graduation_year,
                mr.message, mr.status, mr.expires_at, mr.created_at
         FROM match_requests mr
         JOIN users u ON u.id = mr.receiver_id
         WHERE mr.sender_id = $1 AND mr.status = 'pending'
         ORDER BY mr.created_at DESC`,
        [req.userId]
      );
      const outgoing = outgoingResult.rows as Array<{
        id: string;
        receiver_id: string;
        full_name: string;
        department: string;
        graduation_year: number;
        message: string | null;
        status: string;
        expires_at: Date;
        created_at: Date;
      }>;

      const incomingResult = await query(
        `SELECT mr.id, mr.sender_id, u.full_name, u.department, u.graduation_year,
                mr.message, mr.status, mr.expires_at, mr.created_at
         FROM match_requests mr
         JOIN users u ON u.id = mr.sender_id
         WHERE mr.receiver_id = $1 AND mr.status = 'pending'
         ORDER BY mr.created_at DESC`,
        [req.userId]
      );
      const incoming = incomingResult.rows as Array<{
        id: string;
        sender_id: string;
        full_name: string;
        department: string;
        graduation_year: number;
        message: string | null;
        status: string;
        expires_at: Date;
        created_at: Date;
      }>;

      res.json({
        outgoing,
        incoming,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[match-requests GET pending]', message);
      res.status(500).json({ error: 'Failed to fetch pending requests', success: false });
    }
  }
);

// POST /match-requests/:id/decline — receiver declines a pending request
router.post(
  '/:id/decline',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      const declineResult = await query(
        `UPDATE match_requests
         SET status = 'rejected', responded_at = now()
         WHERE id = $1 AND receiver_id = $2 AND status = 'pending'
         RETURNING id`,
        [id, req.userId]
      );
      const result = declineResult.rows as Array<{ id: string }>;

      if (result.length === 0) {
        res.status(404).json({ error: 'Request not found or already resolved', success: false });
        return;
      }

      res.json({ message: 'Request declined', success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[match-requests decline]', message);
      res.status(500).json({ error: 'Failed to decline request', success: false });
    }
  }
);

export default router;
