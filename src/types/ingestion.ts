import type { z } from 'zod';
import type { jobSchema } from '../schemas/ingestion.schema';

export type Job = z.infer<typeof jobSchema>;
export type IngestionStage =
  'lease' | 'download' | 'extract' | 'chunk' | 'embed' | 'stage' | 'taxonomy' | 'publish';
