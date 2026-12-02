# Zero-Trust Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path in Cloud Firestore denies all reads and writes.
2. **Public Signup Restriction**: New `/users/{uid}` creation is strictly limited to `request.auth.uid == uid`, `role in ['student', 'teacher']`, `feeStatus == 'unpaid'`, `discount == 0`, with students created as `status == 'active'` and teachers strictly forced to `status == 'pending'`. Admin self-registration is impossible.
3. **Atomic Duplicate Phone Lock**: Creating `/users/{uid}` requires `existsAfter(/databases/$(database)/documents/phoneLocks/$(incoming().phoneLockId))`, and creating `/phoneLocks/{phoneId}` requires `!exists(...)` and `existsAfter(/databases/$(database)/documents/users/$(request.auth.uid))`. Public `get` and `list` on `phoneLocks` are completely denied to prevent scraping.
4. **Anti-Privilege-Escalation (Immutable Fields)**: Non-admin users can NEVER modify `role`, `status`, `feeStatus`, `discount`, `ownerId`, `email`, `phone`, `phoneLockId`, or `createdAt` via DevTools/F12 or direct REST calls.
5. **Email Verification & Suspension Block**: Unverified, pending, rejected, or suspended users are strictly blocked from reading/writing academy data (`academy_state`, `trial_leads`) and from updating their own profile.
6. **Append-Only Security Audit Logs**: Authenticated users may ONLY create `auditLogs/{logId}` documents for their own `actorUid == request.auth.uid` with `createdAt == request.time`. Only Admin may read (`get`/`list`) `auditLogs`. Nobody can `update` or `delete` any `auditLogs` document.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Admin Self-Registration**: `POST /users/{uid}` with `{ role: "admin", status: "active" }` -> DENIED.
2. **Teacher Auto-Activation Bypass**: `POST /users/{uid}` with `{ role: "teacher", status: "active" }` -> DENIED.
3. **Self-Discount / Paid Fee Injection on Signup**: `POST /users/{uid}` with `{ role: "student", status: "active", feeStatus: "paid", discount: 90 }` -> DENIED.
4. **Orphan Profile Without Atomic PhoneLock**: `POST /users/{uid}` without matching `phoneLocks/{phoneLockId}` in same transaction -> DENIED.
5. **Duplicate Phone Hijack**: `POST /phoneLocks/923001234567` when document already exists -> DENIED.
6. **Phone Directory Scraping**: `GET /phoneLocks/923001234567` or `LIST /phoneLocks` by any authenticated user -> DENIED.
7. **DevTools Role Escalation**: `PATCH /users/{uid}` changing `role` from `"student"` to `"admin"` -> DENIED.
8. **DevTools Fee/Status Tampering**: `PATCH /users/{uid}` changing `feeStatus: "paid"`, `status: "active"`, or `createdAt` -> DENIED.
9. **Ghost / Shadow Field Injection**: `PATCH /users/{uid}` adding `{ isVerified: true }` -> DENIED via `affectedKeys().hasOnly()`.
10. **Unverified / Suspended Academy Data Access**: `GET /academy_state/global` or `POST /trial_leads/TRL-1` when `email_verified == false` or `status == 'suspended'` -> DENIED.
11. **Audit Log Forgery (Spoofed Actor UID)**: `POST /auditLogs/aud_1` where `actorUid != request.auth.uid` or non-admin logging `TEACHER_APPROVED` -> DENIED.
12. **Audit Log Tampering / Deletion & PII Read**: `UPDATE` or `DELETE` on `/auditLogs/{id}`, or `GET /users/{otherUid}` by non-admin -> DENIED.
