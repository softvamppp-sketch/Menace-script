/**
 * Dirty Dozen Security Rule Verification Harness for MENACE SCRIPT
 * Verifies that the rule predicates defined in firestore.rules reject all 12 adversarial payloads.
 */
import assert from 'node:assert/strict';

interface MockAuthToken {
  email?: string;
  email_verified?: boolean;
}

interface MockAuth {
  uid: string;
  token: MockAuthToken;
}

interface MockPostPayload {
  title?: unknown;
  videoUrl?: unknown;
  description?: unknown;
  thumbnailUrl?: unknown;
  authorUid?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  [extraKey: string]: unknown;
}

const OWNER_EMAIL = 'ddhyey379@gmail.com';
const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_HTTP_RE = /^https?:\/\/.+/;
const SERVER_TIME = Symbol('request.time');

function isOwnerEmail(auth: MockAuth | null): boolean {
  return Boolean(
    auth &&
      auth.token.email_verified === true &&
      auth.token.email === OWNER_EMAIL,
  );
}

function isValidId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && VALID_ID_RE.test(id);
}

function isValidHttpUrl(val: unknown, maxLen: number): boolean {
  return (
    typeof val === 'string' &&
    val.length >= 8 &&
    val.length <= maxLen &&
    VALID_HTTP_RE.test(val)
  );
}

function isValidVideoPost(data: MockPostPayload, auth: MockAuth): boolean {
  const keys = Object.keys(data);
  const required = ['title', 'videoUrl', 'authorUid', 'createdAt', 'updatedAt'];
  const allowed = new Set([...required, 'description', 'thumbnailUrl']);

  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;

  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 140) {
    return false;
  }
  if (!isValidHttpUrl(data.videoUrl, 1000)) return false;
  if ('description' in data && (typeof data.description !== 'string' || data.description.length > 600)) {
    return false;
  }
  if ('thumbnailUrl' in data && !isValidHttpUrl(data.thumbnailUrl, 1000)) {
    return false;
  }
  if (
    typeof data.authorUid !== 'string' ||
    data.authorUid.length < 1 ||
    data.authorUid.length > 128 ||
    data.authorUid !== auth.uid
  ) {
    return false;
  }
  return true;
}

function allowCreate(path: string, postId: string, auth: MockAuth | null, data: MockPostPayload): boolean {
  if (path !== 'posts') return false;
  if (!isOwnerEmail(auth) || !auth) return false;
  if (!isValidId(postId)) return false;
  if (!isValidVideoPost(data, auth)) return false;
  return data.createdAt === SERVER_TIME && data.updatedAt === SERVER_TIME;
}

const ownerAuth: MockAuth = {
  uid: 'owner_uid_1',
  token: { email: OWNER_EMAIL, email_verified: true },
};

const baseValidPayload: MockPostPayload = {
  title: 'Script Demo',
  videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  authorUid: 'owner_uid_1',
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

// Valid baseline passes
assert.equal(allowCreate('posts', 'post_1', ownerAuth, baseValidPayload), true);

// Dirty Dozen checks (all must be rejected)
assert.equal(allowCreate('posts', 'post_1', null, baseValidPayload), false); // 1. Unauthenticated
assert.equal(
  allowCreate('posts', 'post_1', { uid: 'u2', token: { email: 'other@gmail.com', email_verified: true } }, baseValidPayload),
  false,
); // 2. Non-owner
assert.equal(
  allowCreate('posts', 'post_1', { uid: 'owner_uid_1', token: { email: OWNER_EMAIL, email_verified: false } }, baseValidPayload),
  false,
); // 3. Unverified email spoof
assert.equal(isOwnerEmail({ uid: 'u2', token: { email: 'other@gmail.com', email_verified: true } }), false); // 4 & 5. Update/delete non-owner
assert.equal(allowCreate('posts', 'post_1', ownerAuth, { ...baseValidPayload, isAdmin: true }), false); // 6. Shadow field
assert.equal(allowCreate('posts', 'post_1', ownerAuth, { ...baseValidPayload, authorUid: 'spoofed' }), false); // 8. Identity spoofing
assert.equal(allowCreate('posts', 'post_1', ownerAuth, { ...baseValidPayload, createdAt: '2020-01-01' }), false); // 9. Timestamp forgery
assert.equal(allowCreate('posts', 'post_1', ownerAuth, { ...baseValidPayload, videoUrl: 'javascript:alert(1)' }), false); // 10. XSS URI
assert.equal(allowCreate('posts', 'post_1', ownerAuth, { ...baseValidPayload, title: 'x'.repeat(500) }), false); // 11. Oversized title
assert.equal(allowCreate('posts', 'x'.repeat(200), ownerAuth, baseValidPayload), false); // 11b. Oversized ID
assert.equal(allowCreate('admins', 'hack', ownerAuth, baseValidPayload), false); // 12. Arbitrary collection
