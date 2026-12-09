import type { NextApiRequest, NextApiResponse } from 'next';
import { searchYouTubeTracks, type YouTubeSearchResult } from '@/lib/server/youtubeSearch';

export type { YouTubeSearchResult };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawQuery = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;
  const sanitized = typeof rawQuery === 'string'
    ? rawQuery.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';

  if (sanitized.length < 2 || sanitized.length > 100) {
    return res.status(400).json({ error: 'Search query must be between 2 and 100 characters.' });
  }

  const { results, cached, source } = await searchYouTubeTracks(sanitized);

  res.setHeader('Cache-Control', 'private, max-age=60');
  return res.status(200).json({ results, cached, source });
}
