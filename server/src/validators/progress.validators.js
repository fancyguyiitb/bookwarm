import { z } from 'zod';
import { videoSecondsSchema } from './common.validators.js';

export const saveProgressBody = z
  .strictObject({
    position: videoSecondsSchema,
    // The server cannot see the video, so it can only check the length the player reports.
    duration: z.number().positive('Must be more than 0').optional(),
    version: z.int().positive('Must be more than 0').optional(),
  })
  .refine(({ position, duration }) => duration === undefined || position <= duration, {
    path: ['position'],
    message: 'Must not be past the end of the video',
  });
