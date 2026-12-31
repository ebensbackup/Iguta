# Security Specification — Iguta Path

## 1. Data Invariants
1. **No PII on Leaderboard**: `learners/{userId}` stores only public progress fields (`uid`, `displayName`, `avatarColor`, `isPublic`, `xp`, `weeklyXp`, `streak`, `longestStreak`, `hearts`, `lastPracticeDate`, `dailyQuizCompletedDate`, `completedLessons`, `masteredWordIds`, `createdAt`, `updatedAt`). `email` is strictly isolated in `users/{userId}/private/profile`.
2. **Ownership Lock**: A learner can only create or update their own `learners/{userId}` document (`userId == request.auth.uid`) and their own `users/{userId}/private/profile`.
3. **Immutable History**: `quizHistory/{entryId}` entries are append-only by the authenticated owner (`ownerId == request.auth.uid`). Updates and deletes by clients are denied.
4. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Payloads**: Every string, number, and list enforces strict min/max size bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Create**: User `alice` writes `/learners/bob` with `uid: "bob"` -> DENIED (`userId == request.auth.uid`).
2. **Shadow Field Injection**: Create `/learners/alice` with extra `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
3. **PII Leak Attempt**: User `alice` reads `/users/bob/private/profile` -> DENIED (`isOwner(userId)`).
4. **Unverified Email Write**: Auth token has `email_verified: false` -> DENIED (`isVerified()`).
5. **Leaderboard Scraping of Private Profile**: Query `/learners` without `isPublic == true` -> DENIED (`resource.data.isPublic == true`).
6. **ID Poisoning**: Write `/learners/${"a".repeat(200)}` -> DENIED (`isValidId(userId)`).
7. **Timestamp Forgery**: Create `/learners/alice` with `createdAt` set to a client-supplied 2020 Date -> DENIED (`createdAt == request.time`).
8. **XP Overflow / Type Poisoning**: Update `/learners/alice` with `xp: 999999999` or `xp: "lots"` -> DENIED (`isValidLearner()`).
9. **Immutable Field Mutation**: Update `/learners/alice` changing `uid` or `createdAt` -> DENIED (`incoming().uid == existing().uid` and `affectedKeys().hasOnly(...)`).
10. **Array Exhaustion**: Update `/learners/alice` with `masteredWordIds` array of 500 entries -> DENIED (`size() <= 150`).
11. **Quiz History Forgery**: Create `/quizHistory/q1` with `ownerId: "bob"` while signed in as `alice` -> DENIED (`ownerId == request.auth.uid`).
12. **Quiz History Tampering**: Update or delete `/quizHistory/q1` -> DENIED (`allow update, delete: if false`).
