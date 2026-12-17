import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query, transaction } from '../db';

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
                mr.message, mr.status, mr.session_id, mr.expires_at, mr.created_at
         FROM match_requests mr
         JOIN users u ON u.id = mr.receiver_id
         WHERE mr.sender_id = $1 AND mr.status IN ('pending', 'accepted')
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
        session_id: string | null;
        expires_at: Date;
        created_at: Date;
      }>;

      const incomingResult = await query(
        `SELECT mr.id, mr.sender_id, u.full_name, u.department, u.graduation_year,
                mr.message, mr.status, mr.session_id, mr.expires_at, mr.created_at
         FROM match_requests mr
         JOIN users u ON u.id = mr.sender_id
         WHERE mr.receiver_id = $1 AND mr.status IN ('pending', 'accepted')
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
        session_id: string | null;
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

// POST /match-requests/:id/accept — receiver accepts (atomic transaction)
router.post(
  '/:id/accept',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;

    try {
      const result = await transaction(async (client) => {
        // 1. Lock the match_request and verify it's pending and not expired
        const requestResult = await client.query(
          `SELECT id, sender_id, receiver_id, expires_at
           FROM match_requests
           WHERE id = $1 AND status = 'pending' AND expires_at > now()
           FOR UPDATE`,
          [id]
        );
        const request = requestResult.rows as Array<{
          id: string;
          sender_id: string;
          receiver_id: string;
          expires_at: Date;
        }>;

        if (request.length === 0) {
          const err: any = new Error('Request not found, expired, or already resolved');
          err.statusCode = 409;
          throw err;
        }

        const matchRequest = request[0];

        // 2. Lock the receiver and verify they're still available
        const receiverResult = await client.query(
          `SELECT id, is_active FROM users WHERE id = $1 FOR UPDATE`,
          [matchRequest.receiver_id]
        );
        const receiver = receiverResult.rows as Array<{ id: string; is_active: boolean }>;

        if (receiver.length === 0 || !receiver[0].is_active) {
          const err: any = new Error('Receiver is no longer available');
          err.statusCode = 409;
          throw err;
        }

        // 3. Lock the sender and verify they're still available
        const senderResult = await client.query(
          `SELECT id, is_active FROM users WHERE id = $1 FOR UPDATE`,
          [matchRequest.sender_id]
        );
        const sender = senderResult.rows as Array<{ id: string; is_active: boolean }>;

        if (sender.length === 0 || !sender[0].is_active) {
          const err: any = new Error('Sender is no longer available');
          err.statusCode = 409;
          throw err;
        }

        // 4. Accept the match request
        await client.query(
          `UPDATE match_requests
           SET status = 'accepted', responded_at = now()
           WHERE id = $1 AND status = 'pending'`,
          [id]
        );

        // 5. Deactivate both users (they're now in a session)
        await client.query(
          `UPDATE users SET is_active = false, updated_at = now() WHERE id = $1`,
          [matchRequest.sender_id]
        );
        await client.query(
          `UPDATE users SET is_active = false, updated_at = now() WHERE id = $1`,
          [matchRequest.receiver_id]
        );

        // 6. Create study session
        const sessionResult = await client.query(
          `INSERT INTO study_sessions (type, status, actual_start_at, created_by, created_at)
           VALUES ('pair', 'active', now(), $1, now())
           RETURNING id`,
          [matchRequest.sender_id]
        );
        const session = sessionResult.rows as Array<{ id: string }>;
        const sessionId = session[0].id;

        // Record session_id on the match request so the sender can be redirected
        await client.query(
          `UPDATE match_requests SET session_id = $1 WHERE id = $2`,
          [sessionId, id]
        );

        // 7. Create session participants for both
        await client.query(
          `INSERT INTO session_participants (session_id, user_id, role, joined_at)
           VALUES ($1, $2, 'host', now()),
                  ($1, $3, 'participant', now())`,
          [sessionId, matchRequest.sender_id, matchRequest.receiver_id]
        );

        // 8. Create match
        await client.query(
          `INSERT INTO matches (user_a_id, user_b_id, session_id, status, matched_at)
           VALUES ($1, $2, $3, 'active', now())`,
          [matchRequest.sender_id, matchRequest.receiver_id, sessionId]
        );

        // 9. Create conversation (temporary, 2-day expiry)
        const convResult = await client.query(
          `INSERT INTO conversations (type, connection_type, expires_at, session_id, status, created_at)
           VALUES ('direct', 'temporary', now() + interval '2 days', $1, 'open', now())
           RETURNING id`,
          [sessionId]
        );
        const conv = convResult.rows as Array<{ id: string }>;
        const conversationId = conv[0].id;

        // 10. Create conversation participants
        await client.query(
          `INSERT INTO conversation_participants (conversation_id, user_id)
           VALUES ($1, $2), ($1, $3)`,
          [conversationId, matchRequest.sender_id, matchRequest.receiver_id]
        );

        return {
          matchRequestId: id,
          sessionId,
          conversationId,
          senderId: matchRequest.sender_id,
          receiverId: matchRequest.receiver_id,
        };
      });

      res.json({
        message: 'Match accepted',
        ...result,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const statusCode = (err as any).statusCode ?? 500;
      console.error('[match-requests accept]', message);
      res.status(statusCode).json({
        error: statusCode === 409 ? 'They just matched with someone else.' : message,
        success: false,
      });
    }
  }
);

export default router;
