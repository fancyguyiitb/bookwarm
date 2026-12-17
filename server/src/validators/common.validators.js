import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, 'Must be a valid ID');

/** A position in a video. z.number() already rejects Infinity and numeric strings. */
export const videoSecondsSchema = z.number().min(0, 'Must be 0 or more');
