import { Router, Response } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { query } from '../db';

const router = Router();

const MAX_MESSAGE_LENGTH = 2000;
const PAGE_SIZE = 50;

// Verify the caller is a participant of the conversation; returns conversation row or null
async function getParticipantConversation(
  conversationId: string | undefined,
  userId: string
): Promise<{ id: string; status: string } | null> {
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!conversationId || !uuidRe.test(conversationId)) return null;

  const result = await query(
    `SELECT c.id, c.status
     FROM conversations c
     JOIN conversation_participants cp ON cp.conversation_id = c.id
     WHERE c.id = $1 AND cp.user_id = $2`,
    [conversationId, userId]
  );
  const rows = result.rows as Array<{ id: string; status: string }>;
  return rows.length > 0 ? rows[0] : null;
}

// GET /conversations — my conversations with last message + unread count
router.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const result = await query(
        `SELECT c.id, c.status, c.connection_type, c.expires_at, c.session_id,
                cp.last_read_at,
                u.id AS other_user_id, u.full_name AS other_user_name,
                u.email AS other_user_email,
                lm.content AS last_message_content,
                lm.created_at AS last_message_at,
                lm.sender_id AS last_message_sender_id,
                unread.unread_count
         FROM conversations c
         JOIN conversation_participants cp ON cp.conversation_id = c.id
           AND cp.user_id = $1
         JOIN conversation_participants cp2 ON cp2.conversation_id = c.id
           AND cp2.user_id != $1
         JOIN users u ON u.id = cp2.user_id
         LEFT JOIN LATERAL (
           SELECT m.content, m.created_at, m.sender_id
           FROM chat_messages m
           WHERE m.conversation_id = c.id
           ORDER BY m.created_at DESC
           LIMIT 1
         ) lm ON true
         LEFT JOIN LATERAL (
           SELECT COUNT(*)::int AS unread_count
           FROM chat_messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id != $1
             AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)
         ) unread ON true
         ORDER BY COALESCE(lm.created_at, c.created_at) DESC`,
        [req.userId]
      );
      const rows = result.rows as Array<{
        id: string;
        status: string;
        connection_type: string;
        expires_at: Date | null;
        session_id: string | null;
        last_read_at: Date | null;
        other_user_id: string;
        other_user_name: string;
        other_user_email: string;
        last_message_content: string | null;
        last_message_at: Date | null;
        last_message_sender_id: string | null;
        unread_count: number;
      }>;

      res.json({
        conversations: rows.map((r) => ({
          id: r.id,
          status: r.status,
          connection_type: r.connection_type,
          expires_at: r.expires_at,
          session_id: r.session_id,
          other_user: {
            id: r.other_user_id,
            full_name: r.other_user_name,
            email: r.other_user_email,
          },
          last_message:
            r.last_message_content === null
              ? null
              : {
                  content: r.last_message_content,
                  created_at: r.last_message_at,
                  sender_id: r.last_message_sender_id,
                },
          unread_count: r.unread_count,
        })),
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[conversations]', message);
      res.status(500).json({ error: 'Failed to fetch conversations', success: false });
    }
  }
);

// GET /conversations/:id/messages?before=<iso>&limit=50 — paged message history
router.get(
  '/:id/messages',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: 'Authorization header required', success: false });
      return;
    }
    const before = typeof req.query.before === 'string' ? req.query.before : null;
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : NaN;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(limitRaw, PAGE_SIZE)
      : PAGE_SIZE;

    try {
      const conversation = await getParticipantConversation(id, userId);
      if (!conversation) {
        res.status(404).json({ error: 'Conversation not found', success: false });
        return;
      }

      const params: Array<string | Date | number> = [id];
      let where = 'WHERE m.conversation_id = $1';
      if (before) {
        const beforeDate = new Date(before);
        if (Number.isNaN(beforeDate.getTime())) {
          res.status(400).json({ error: 'Invalid before timestamp', success: false });
          return;
        }
        params.push(beforeDate);
        where += ` AND m.created_at < $2`;
      }
      params.push(limit);

      const result = await query(
        `SELECT m.id, m.sender_id, m.message_type, m.content, m.created_at,
                u.full_name AS sender_name
         FROM chat_messages m
         JOIN users u ON u.id = m.sender_id
         ${where}
         ORDER BY m.created_at DESC
         LIMIT $${params.length}`,
        params
      );
      const rows = result.rows as Array<{
        id: string;
        sender_id: string;
        message_type: string;
        content: string;
        created_at: Date;
        sender_name: string;
      }>;

      res.json({
        conversation_id: id,
        status: conversation.status,
        // Returned newest-first; client reverses for display
        messages: rows.map((m) => ({
          id: m.id,
          sender_id: m.sender_id,
          sender_name: m.sender_name,
          message_type: m.message_type,
          content: m.content,
          created_at: m.created_at,
        })),
        has_more: rows.length === limit,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[chat messages]', message);
      res.status(500).json({ error: 'Failed to fetch messages', success: false });
    }
  }
);

// POST /conversations/:id/messages — send a text message
router.post(
  '/:id/messages',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: 'Authorization header required', success: false });
      return;
    }
    const { content } = req.body as { content?: unknown };

    if (typeof content !== 'string' || content.trim().length === 0) {
      res.status(400).json({ error: 'content is required', success: false });
      return;
    }
    if (content.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({
        error: `content must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
        success: false,
      });
      return;
    }

    try {
      const conversation = await getParticipantConversation(id, userId);
      if (!conversation) {
        res.status(404).json({ error: 'Conversation not found', success: false });
        return;
      }
      if (conversation.status !== 'open') {
        res.status(409).json({ error: 'Conversation is closed', success: false });
        return;
      }

      const inserted = await query(
        `INSERT INTO chat_messages (conversation_id, sender_id, message_type, content, created_at)
         VALUES ($1, $2, 'text', $3, now())
         RETURNING id, created_at`,
        [id, userId, content.trim()]
      );
      const row = (inserted.rows as Array<{ id: string; created_at: Date }>)[0];

      // Sender's own messages mark the conversation read
      await query(
        `INSERT INTO conversation_participants (conversation_id, user_id, last_read_at)
         VALUES ($1, $2, now())
         ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_at = now()`,
        [id, userId]
      );

      res.status(201).json({
        message: {
          id: row.id,
          sender_id: userId,
          message_type: 'text',
          content: content.trim(),
          created_at: row.created_at,
        },
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[chat send]', message);
      res.status(500).json({ error: 'Failed to send message', success: false });
    }
  }
);

export default router;
