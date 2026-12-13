# Security Specification — MENACE SCRIPT

## 1. Data Invariants

1. **Public Read, Single-Owner Write**: Anyone (authenticated or anonymous visitor) may `get` and `list` documents in `/posts/{postId}`. Only an authenticated Google user whose token has `email_verified == true` and `email == 'ddhyey379@gmail.com'` may `create`, `update`, or `delete` documents in `/posts/{postId}`.
2. **Default Deny Safety Net**: Every other Firestore path matches `/{document=**}` and is explicitly denied (`allow read, write: if false;`).
3. **Strict Schema & Bounds**: Every `VideoPost` document must contain exactly `['title', 'videoUrl', 'authorUid', 'createdAt', 'updatedAt']` plus optional `['description', 'thumbnailUrl']`. String lengths (`title <= 140`, `videoUrl <= 1000`, `description <= 600`, `thumbnailUrl <= 1000`, `authorUid <= 128`) and `https?://` URI patterns are enforced at the rule boundary.
4. **Temporal & Identity Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` and `authorUid` are immutable on update; `updatedAt` must equal `request.time` on update. `authorUid` must equal `request.auth.uid`.
5. **PII Isolation**: Owner email address is never stored inside public `/posts/{postId}` documents; authorization is evaluated exclusively from the verified Firebase Auth token.

## 2. Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated Create**: `request.auth = null` attempting `create` on `/posts/post_1`.
2. **Non-Owner Authenticated Create**: `request.auth.token.email = "attacker@gmail.com"`, `email_verified = true` attempting `create` on `/posts/post_1`.
3. **Unverified Owner Email Spoof**: `request.auth.token.email = "ddhyey379@gmail.com"`, `email_verified = false` attempting `create` or `update` or `delete`.
4. **Non-Owner Update**: Authenticated non-owner attempting `update` on an existing `/posts/post_1`.
5. **Non-Owner Delete**: Authenticated non-owner attempting `delete` on an existing `/posts/post_1`.
6. **Shadow / Ghost Field Injection**: Verified owner attempting `create` with extra field `{ ..., isAdmin: true }`.
7. **Shadow Field on Update**: Verified owner attempting `update` with `affectedKeys` including an unallowed key such as `authorUid` or `createdAt`.
8. **Identity Spoofing**: Verified owner attempting `create` with `authorUid: "someone-else-uid"` (`!= request.auth.uid`).
9. **Client Timestamp Forgery**: Verified owner attempting `create` with `createdAt: Timestamp(2020-01-01)` (`!= request.time`).
10. **JavaScript URI Injection (XSS Vector)**: Verified owner attempting `create` with `videoUrl: "javascript:alert(1)"` (fails `^https?://.+`).
11. **Denial-of-Wallet Oversized Payload**: Verified owner attempting `create` with 5,000-char `title` or 500-char `postId`.
12. **Arbitrary Collection Write**: Verified owner attempting `create` on `/admins/hack` or `/users/u1` (blocked by default-deny catch-all).
