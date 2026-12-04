# Zero-Trust Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path in Cloud Firestore denies all reads and writes.
2. **Strict Server-Backed Admin Check**: `isAdmin()` verifies `isEmailVerified()` plus either custom claim `request.auth.token.admin == true` or server-provisioned `/admins/$(request.auth.uid)` lookup—never hardcoded emails or placeholder UIDs.
3. **Public Signup Restriction**: New `/users/{uid}` creation is strictly limited to `request.auth.uid == uid`, `role in ['student', 'teacher']`, `feeStatus == 'unpaid'`, `discount == 0`, with students created as `status == 'active'` and teachers strictly forced to `status == 'pending'`. Admin self-registration is impossible.
4. **Atomic Duplicate Phone Lock**: Creating `/users/{uid}` requires `existsAfter(/databases/$(database)/documents/phoneLocks/$(incoming().phoneLockId))`, and creating `/phoneLocks/{phoneId}` requires `!exists(...)` and `existsAfter(/databases/$(database)/documents/users/$(request.auth.uid))`. Public `get` and `list` on `phoneLocks` are completely denied to prevent scraping.
5. **Anti-Privilege-Escalation (Immutable Fields)**: Non-admin users can NEVER modify `role`, `status`, `feeStatus`, `discount`, `ownerId`, `email`, `phone`, `phoneLockId`, or `createdAt` via DevTools/F12 or direct REST calls.
6. **Admin-Only Global State & Public Config Separation**: `/academy_state/{docId}` contains directory/financial snapshots and is strictly readable (`get`/`list`) and writable ONLY by `isAdmin()`. Public announcement/hotline/pricing configuration lives separately at `/academy_public/config` (public `get`, `list` denied, writable only by `isAdmin()`).
7. **Trial Lead Ownership & Admin Conversion**: `/trial_leads/{leadId}` requires `incoming().ownerId == request.auth.uid` on `create` only, preserving `incoming().ownerId == existing().ownerId` on `update` so Admins can assign and convert student-owned trial leads without `PERMISSION_DENIED`.
8. **LiveKit SFU Room & Cross-Room Board Isolation**: `/liveRooms/{roomId}` stores LiveKit SFU room metadata (`livekitRoomName`, `recordingEnabled`, `status`, camera/Purdah flags) with zero legacy P2P `offerSdp`, `answerSdp`, or `iceCandidates`. Both `get` and `write` on `/liveRooms/{roomId}/boardState/{stateId}` are restricted strictly to `isAdmin() || isParentRoomParticipant(roomId)`.
9. **Append-Only Security Audit Logs**: Authenticated users may ONLY create `auditLogs/{logId}` documents for their own `actorUid == request.auth.uid` with `createdAt == request.time`. Only Admin may read (`get`/`list`) `auditLogs`. Nobody can `update` or `delete` any `auditLogs` document.
10. **Assigned Teacher Roster, Voice Homework, Leave Requests, Attendance & Reflections**: `/users/{uid}` `allow list` permits Admin, the user (`ownerId`), or a teacher listing assigned students (`role == 'student' && assignedTeacherId == request.auth.uid`) without any `get()` calls inside `allow list`. `/voiceHomework/{hwId}` lets students submit (`status == 'submitted'`) and assigned teachers/Admin review (`['feedback', 'tajweedRating', 'status', 'reviewedAt', 'updatedAt']`). `/leaveRequests/{leaveId}` lets active teachers create pending leaves and only Admin approve/decline. `/attendanceCheckIns/{checkInId}` and `/diaryReflections/{reflectId}` let active students record their own check-ins and diary reflections.

## 2. Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Admin Self-Registration**: `POST /users/{uid}` with `{ role: "admin", status: "active" }` -> DENIED.
2. **Teacher Auto-Activation Bypass**: `POST /users/{uid}` with `{ role: "teacher", status: "active" }` -> DENIED.
3. **Self-Discount / Paid Fee Injection on Signup**: `POST /users/{uid}` with `{ role: "student", status: "active", feeStatus: "paid", discount: 90 }` -> DENIED.
4. **Orphan Profile Without Atomic PhoneLock**: `POST /users/{uid}` without matching `phoneLocks/{phoneLockId}` in same transaction -> DENIED.
5. **Duplicate Phone Hijack**: `POST /phoneLocks/923001234567` when document already exists -> DENIED.
6. **Phone Directory Scraping**: `GET /phoneLocks/923001234567` or `LIST /phoneLocks` by any authenticated user -> DENIED.
7. **DevTools Role Escalation**: `PATCH /users/{uid}` changing `role` from `"student"` to `"admin"` -> DENIED.
8. **DevTools Fee/Status Tampering**: `PATCH /users/{uid}` changing `feeStatus: "paid"`, `status: "active"`, or `createdAt` -> DENIED.
9. **Ghost / Shadow Field Injection**: `PATCH /users/{uid}` adding `{ isVerified: true }` -> DENIED via `affectedKeys().hasOnly()`.
10. **Non-Admin Academy State Read**: `GET /academy_state/global` by any active student or teacher -> DENIED (`isAdmin()` required).
11. **Public Config Tampering**: `PATCH /academy_public/config` by non-admin -> DENIED (`isAdmin()` required).
12. **Cross-Room Whiteboard Injection**: `POST` or `PATCH /liveRooms/{otherRoomId}/boardState/current` by non-participant active user -> DENIED (`isAdmin() || isParentRoomParticipant(roomId)` required).
13. **Audit Log Forgery & Tampering**: `POST /auditLogs/aud_1` with spoofed `actorUid`, `UPDATE`/`DELETE` on `/auditLogs/{id}`, or `GET /users/{otherUid}` by non-admin -> DENIED.
14. **Self-Approve Leave or Voice Homework**: Teacher updating own `/leaveRequests/{id}` to `approved` or student updating own `/voiceHomework/{id}` to `reviewed` -> DENIED.

## 3. Authorized Admin Actions (Must Succeed)
1. **Admin Trial Lead Conversion**: Admin updates a student-owned `/trial_leads/{leadId}` (`existing().ownerId == studentUid`) to `status: "Converted"` while preserving `ownerId` -> ALLOWED.
2. **Teacher Assigned Roster Query**: Teacher queries `/users` filtered by `role == 'student'` and `assignedTeacherId == teacherUid` -> ALLOWED.
