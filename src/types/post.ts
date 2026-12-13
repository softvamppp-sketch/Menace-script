import type { Timestamp } from 'firebase/firestore';

export const OWNER_EMAIL = 'ddhyey379@gmail.com';

// Blueprint validation constants synchronized with firebase-blueprint.json & firestore.rules
export const POST_LIMITS = {
  TITLE_MIN: 1,
  TITLE_MAX: 140,
  URL_MIN: 8,
  URL_MAX: 1000,
  DESCRIPTION_MAX: 600,
  HTTP_URL_REGEX: /^https?:\/\/.+/,
} as const;

export interface VideoPost {
  id: string;
  title: string;
  videoUrl: string;
  description?: string;
  thumbnailUrl?: string;
  authorUid: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoPostFirestoreDoc {
  title: string;
  videoUrl: string;
  description?: string;
  thumbnailUrl?: string;
  authorUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VideoPostFormValues {
  title: string;
  videoUrl: string;
  description: string;
  thumbnailUrl: string;
}
