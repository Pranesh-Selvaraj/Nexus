import { z } from 'zod';

/** A short fact the learner asked Nexus to remember about them. */
export const memoryInputSchema = z.object({
  content: z.string().trim().min(3).max(500),
});

export interface MemoryDTO {
  id: string;
  content: string;
  createdAt: string;
}
