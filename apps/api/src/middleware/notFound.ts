import { Request, Response } from 'express';

export function notFound(_req: Request, res: Response): Response {
  return res.status(404).json({
    error: 'Not found',
    statusCode: 404,
    success: false,
  });
}
