# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`topics`, `materials`, `messages`, `quizzes`) belongs solely to `userId` and is only readable/writable by an authenticated, email-verified user where `request.auth.uid == userId`.
2. **Master Gate Parent Integrity**: No `topic`, `material`, `message`, or `quiz` can be created unless the parent `/users/{userId}` profile document already exists.
3. **Immutable Ownership & Timestamps**: `userId` and `createdAt` can never be mutated after document creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Terminal Quiz State**: Once a `PracticeQuiz` reaches `status == 'completed'`, no further updates are permitted.
5. **Volumetric & Schema Guardrails**: All strings enforce exact `.size()` bounds synchronized with `firebase-blueprint.json`, all IDs satisfy `^[a-zA-Z0-9_\-]+$`, and all arrays enforce bounded `.size()` and first-element type checks.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/u1` with `auth == null`.
2. **Unverified Email Write**: Create `/users/u1` with `auth.uid == 'u1'` and `email_verified == false`.
3. **Cross-User Read (PII/Private Data Leak)**: User `u2` attempts `get` on `/users/u1/topics/t1`.
4. **Cross-User Identity Spoofing**: User `u1` creates `/users/u1/topics/t1` with `userId: "u2"`.
5. **Shadow / Ghost Field Injection**: User `u1` creates `/users/u1` with an extra field `isAdmin: true`.
6. **ID Poisoning Attack**: User `u1` writes to `/users/u1/topics/../../../bad$id!` or a 200-char ID.
7. **Orphaned Subcollection Write**: User `u1` creates `/users/u1/topics/t1` before `/users/u1` exists.
8. **Client-Forged Timestamp**: User `u1` creates `/users/u1` with `createdAt` set to a past date instead of `request.time`.
9. **Immutable Field Mutation**: User `u1` updates `/users/u1/topics/t1` trying to alter `createdAt` or `userId`.
10. **Terminal State Bypass**: User `u1` updates a `/users/u1/quizzes/q1` whose existing `status` is `'completed'` to change `score: 100`.
11. **Value Poisoning / Oversized String**: User `u1` updates `/users/u1` with `examPatternSummary` > 4000 chars or `dailyHours: 99`.
12. **Array Overflow / Invalid Type**: User `u1` creates `/users/u1/topics/t1` with 25 items in `subtopics` or `subtopics: [12345]`.
