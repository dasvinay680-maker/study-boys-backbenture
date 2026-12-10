# Student AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every student profile (`/users/{userId}`) and all private subcollections (`notes`, `quizzes`, `planner`, `flashcards`, `activities`, `groupMemberships`) are readable and writable ONLY by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate**: User subcollections require `/users/{userId}` to exist. Collaborative Study Group documents (`/studyGroups/{groupId}`, `/members/{memberId}`, `/posts/{postId}`) require membership in `/studyGroups/{groupId}/members/{request.auth.uid}`.
3. **No Blanket Group Enumeration**: `LIST /studyGroups` and `LIST /groupInvites` are strictly `false`. Classmates join exclusively via exact 6-character code `GET /groupInvites/{inviteCode}` and list their own groups via `/users/{uid}/groupMemberships`.
4. **Minimal PII & Child Privacy**: No email, phone number, or home address fields are permitted in Firestore documents.
5. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `creatorId`, `authorId`, `groupId`, and `createdAt` can never be altered after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Volumetric Limits & Free-Tier Photo Cap**: Every string and array enforces explicit max length/size bounds matching `firebase-blueprint.json`, including `photoDataUrl <= 210000` chars (~150 KB compressed JPEG Base64).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: `GET /users/user_1` with `auth == null`.
2. **Cross-User Profile Read**: `GET /users/user_2` signed in as `user_1`.
3. **Unverified Email Write**: `CREATE /users/user_1` with `email_verified: false`.
4. **Shadow Field Injection on Profile / Group**: `CREATE /users/user_1` or `CREATE /studyGroups/g1` including extra key `isAdmin: true`.
5. **Identity Spoofing on Note / Group Post**: `CREATE /users/user_1/notes/n1` with `ownerId: "user_2"` or `CREATE /studyGroups/g1/posts/p1` with `authorId: "user_2"`.
6. **ID Poisoning Attack**: `CREATE /users/user_1/notes/../../evil` or invalid invite code `../bad`.
7. **Denial-of-Wallet Oversized Payload**: `CREATE /users/user_1/notes/n1` with `content` > 25,000 chars or `photoDataUrl` > 210,000 chars.
8. **Backdated Timestamp Forgery**: `CREATE /users/user_1/quizzes/q1` or `CREATE /studyGroups/g1/posts/p1` with client timestamp != `request.time`.
9. **Immutable Owner / Author Mutation**: `UPDATE /users/user_1/planner/t1` or `UPDATE /studyGroups/g1/posts/p1` changing `ownerId`, `authorId`, `groupId`, or `createdAt`.
10. **Role Privilege Escalation in Study Group**: Non-creator joining `/studyGroups/g1/members/{uid}` with `role: "creator"`.
11. **Non-Member Group Post Snooping**: `GET` or `LIST /studyGroups/g1/posts` by a signed-in user who is NOT in `/studyGroups/g1/members/{uid}`.
12. **Blanket List Query Scraping**: `LIST /users/user_2/notes`, `LIST /studyGroups`, or `LIST /groupInvites`.
