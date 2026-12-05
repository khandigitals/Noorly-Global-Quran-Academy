rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function isVerified() {
      return isSignedIn() && request.auth.token.email_verified == true;
    }

    function userDocExists() {
      return exists(/databases/$(database)/documents/users/$(request.auth.uid));
    }

    function userData() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }

    function isActiveUser() {
      return isVerified() && userDocExists() && userData().status == 'active';
    }

    function isAdmin() {
      return isVerified() && (
        request.auth.token.admin == true ||
        request.auth.token.role == 'admin' ||
        (userDocExists() && userData().role == 'admin' && userData().status == 'active')
      );
    }

    function isActiveTeacher() {
      return isActiveUser() && userData().role == 'teacher';
    }

    function isActiveStudent() {
      return isActiveUser() && userData().role == 'student';
    }

    function isAssignedTeacherOf(studentUid) {
      return isActiveTeacher() &&
        exists(/databases/$(database)/documents/users/$(studentUid)) &&
        get(/databases/$(database)/documents/users/$(studentUid)).data.assignedTeacherId == request.auth.uid;
    }

    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }

    // 1. User Profiles (Zero Self-Escalation)
    match /users/{uid} {
      allow get: if isSignedIn() && (
        request.auth.uid == uid ||
        isAdmin() ||
        isAssignedTeacherOf(uid)
      );
      allow list: if isAdmin() || (
        isActiveTeacher() && existing().assignedTeacherId == request.auth.uid
      );
      allow create: if isAdmin() || (
        isVerified() &&
        request.auth.uid == uid &&
        incoming().role == 'student' &&
        incoming().status == 'active'
      );
      allow update: if isAdmin() || (
        isActiveUser() &&
        request.auth.uid == uid &&
        !incoming().diff(existing()).affectedKeys().hasAny(['role', 'status', 'assignedTeacherId'])
      );
      allow delete: if isAdmin();
    }

    // 2. Public Academy Config (Announcement, Hotline, Live Fees & Promo Discounts)
    match /academy_public/{docId} {
      allow read: if true;
      allow write: if isAdmin();
    }

    // 3. Executive Admin Global State
    match /academy_state/{docId} {
      allow read, write: if isAdmin();
    }

    // 4. 3-Day Free Trial Leads (Public visitors submit via /api/live/trial-lead Admin SDK)
    match /trial_leads/{leadId} {
      allow get, list: if isAdmin() || (
        isActiveUser() && existing().ownerId == request.auth.uid
      );
      allow create: if isAdmin() || (
        isActiveUser() &&
        incoming().ownerId == request.auth.uid &&
        incoming().keys().hasAll(['name', 'course', 'status']) &&
        incoming().name is string &&
        incoming().name.size() > 0 &&
        incoming().name.size() <= 120
      );
      allow update, delete: if isAdmin();
    }

    // 5. Student Voice Homework (Supports Audio URL, Storage Path & Teacher Review)
    match /voiceHomework/{hwId} {
      allow get: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && (
          existing().teacherId == request.auth.uid ||
          isAssignedTeacherOf(existing().studentId)
        ));
      allow list: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && existing().teacherId == request.auth.uid);
      allow create: if isAdmin() || (
        isActiveStudent() &&
        incoming().studentId == request.auth.uid &&
        (!('teacherId' in incoming()) || isAssignedTeacherOf(request.auth.uid)) &&
        incoming().keys().hasOnly([
          'studentId', 'teacherId', 'studentName', 'course',
          'portion', 'duration', 'audioUrl', 'storagePath',
          'status', 'createdAt', 'updatedAt'
        ]) &&
        incoming().portion is string &&
        incoming().portion.size() > 0 &&
        incoming().portion.size() <= 200 &&
        (!('audioUrl' in incoming()) || (incoming().audioUrl is string && incoming().audioUrl.size() <= 1000)) &&
        (!('storagePath' in incoming()) || (incoming().storagePath is string && incoming().storagePath.size() <= 500))
      );
      allow update: if isAdmin() || (
        isActiveTeacher() &&
        (existing().teacherId == request.auth.uid || isAssignedTeacherOf(existing().studentId)) &&
        incoming().diff(existing()).affectedKeys().hasOnly([
          'feedback', 'tajweedRating', 'status', 'reviewedAt', 'updatedAt'
        ])
      );
      allow delete: if isAdmin();
    }

    // 6. Daily Student Attendance Check-Ins (Teacher List Enabled)
    match /attendanceCheckIns/{checkInId} {
      allow get: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && (
          existing().teacherId == request.auth.uid ||
          isAssignedTeacherOf(existing().studentId)
        ));
      allow list: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && existing().teacherId == request.auth.uid);
      allow create: if isAdmin() || (
        isActiveStudent() &&
        incoming().studentId == request.auth.uid &&
        incoming().keys().hasOnly([
          'studentId', 'teacherId', 'studentName', 'course',
          'checkInDate', 'checkInTime', 'status', 'createdAt'
        ]) &&
        incoming().status in ['Present', 'ON_TIME', 'Late']
      );
      allow update, delete: if isAdmin();
    }

    // 7. Student Daily Diary & Self-Reflection (Teacher List Enabled)
    match /diaryReflections/{reflectionId} {
      allow get: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && (
          existing().teacherId == request.auth.uid ||
          isAssignedTeacherOf(existing().studentId)
        ));
      allow list: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && existing().teacherId == request.auth.uid);
      allow create: if isAdmin() || (
        isActiveStudent() &&
        incoming().studentId == request.auth.uid &&
        incoming().keys().hasOnly([
          'studentId', 'teacherId', 'studentName', 'portion',
          'completed', 'note', 'entryKey', 'createdAt', 'updatedAt'
        ])
      );
      allow update: if isAdmin() || (
        isActiveStudent() &&
        existing().studentId == request.auth.uid &&
        incoming().diff(existing()).affectedKeys().hasOnly([
          'portion', 'completed', 'note', 'updatedAt'
        ])
      );
      allow delete: if isAdmin();
    }

    // 8. Student Academic Progress (Assigned Teacher Only)
    match /studentProgress/{progressId} {
      allow get: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && (
          existing().teacherId == request.auth.uid ||
          isAssignedTeacherOf(existing().studentId)
        ));
      allow list: if isAdmin() ||
        (isActiveStudent() && existing().studentId == request.auth.uid) ||
        (isActiveTeacher() && existing().teacherId == request.auth.uid);
      allow create: if isAdmin() || (
        isActiveTeacher() &&
        incoming().teacherId == request.auth.uid &&
        isAssignedTeacherOf(incoming().studentId)
      );
      allow update: if isAdmin() || (
        isActiveTeacher() &&
        existing().teacherId == request.auth.uid &&
        isAssignedTeacherOf(existing().studentId)
      );
      allow delete: if isAdmin();
    }

    // 9. Live 1-on-1 Classroom Rooms (Assigned Pairs Only)
    match /liveRooms/{roomId} {
      allow get, list: if isAdmin() || (
        isActiveUser() && (
          existing().studentId == request.auth.uid ||
          existing().teacherId == request.auth.uid
        )
      );
      allow create: if isAdmin() ||
        (isActiveTeacher() && incoming().teacherId == request.auth.uid && isAssignedTeacherOf(incoming().studentId)) ||
        (isActiveStudent() && incoming().studentId == request.auth.uid && isAssignedTeacherOf(request.auth.uid));
      allow update: if isAdmin() || (
        isActiveUser() && (
          existing().studentId == request.auth.uid ||
          existing().teacherId == request.auth.uid
        )
      );
      allow delete: if isAdmin();
    }

    // 10. Faculty Leave Requests
    match /teacherLeaves/{leaveId} {
      allow get, list: if isAdmin() || (
        isActiveTeacher() && existing().teacherId == request.auth.uid
      );
      allow create: if isAdmin() || (
        isActiveTeacher() && incoming().teacherId == request.auth.uid
      );
      allow update, delete: if isAdmin();
    }

    // 11. Immutable Security Audit Ledger
    match /security_audit_logs/{logId} {
      allow read: if isAdmin();
      allow create: if isAdmin() || (
        isActiveUser() && incoming().actorUid == request.auth.uid
      );
      allow update, delete: if false;
    }

    // Default Deny
    match /{document=**} {
      allow read, write: if false;
    }
  }
}