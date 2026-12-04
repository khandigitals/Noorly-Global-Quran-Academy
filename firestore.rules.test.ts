import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

function extractBlock(marker: string): string {
  const start = rulesText.indexOf(marker);
  assert.notEqual(start, -1, `Missing rules block: ${marker}`);
  const after = rulesText.slice(start);
  let depth = 0;
  let opened = false;
  for (let i = marker.length; i < after.length; i += 1) {
    if (after[i] === '{') {
      depth += 1;
      opened = true;
    } else if (after[i] === '}') {
      depth -= 1;
      if (opened && depth === 0) {
        return after.slice(0, i + 1);
      }
    }
  }
  return after;
}

test('firestore.rules enforces global default-deny and strict server-backed isAdmin without hardcoded UID or email', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isAuthenticated\(\)/);
  assert.match(rulesText, /function isEmailVerified\(\)/);
  assert.match(rulesText, /function isActiveUser\(\)/);

  const isAdminFn = extractBlock('function isAdmin()');
  assert.match(isAdminFn, /isEmailVerified\(\)/);
  assert.match(isAdminFn, /request\.auth\.token\.admin == true/);
  assert.match(isAdminFn, /exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)/);
  assert.doesNotMatch(isAdminFn, /REPLACE_WITH_YOUR_FIREBASE_ADMIN_UID/);
  assert.doesNotMatch(isAdminFn, /mnc\.sahjavi@gmail\.com/);
});

test('firestore.rules restricts public signup to student(active) and teacher(pending) with atomic phoneLock', () => {
  assert.match(rulesText, /data\.role in \['student', 'teacher'\]/);
  assert.match(rulesText, /data\.role == 'student' && data\.status == 'active'/);
  assert.match(rulesText, /data\.role == 'teacher' && data\.status == 'pending'/);
  assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/phoneLocks\/\$\(incoming\(\)\.phoneLockId\)\)/);
});

test('firestore.rules blocks DevTools/F12 self-modification of role, status, feeStatus, discount, and createdAt', () => {
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rulesText, /incoming\(\)\.status == existing\(\)\.status/);
  assert.match(rulesText, /incoming\(\)\.feeStatus == existing\(\)\.feeStatus/);
  assert.match(rulesText, /incoming\(\)\.discount == existing\(\)\.discount/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['displayName', 'updatedAt'\]\)/);
});

test('firestore.rules blocks phoneLocks scraping and enforces append-only admin-read auditLogs', () => {
  assert.match(rulesText, /match \/phoneLocks\/\{phoneId\}[\s\S]*?allow get, list: if false;/);
  assert.match(rulesText, /match \/phoneLocks\/\{phoneId\}[\s\S]*?!exists\(\/databases\/\$\(database\)\/documents\/phoneLocks\/\$\(phoneId\)\)/);
  assert.match(rulesText, /match \/auditLogs\/\{logId\}[\s\S]*?allow get: if isAdmin\(\)/);
  assert.match(rulesText, /match \/auditLogs\/\{logId\}[\s\S]*?allow list: if isAdmin\(\)/);
  assert.match(rulesText, /match \/auditLogs\/\{logId\}[\s\S]*?allow update, delete: if false;/);
});

test('non-admin active users are denied get on /academy_state/{docId} and public config lives in /academy_public/{docId}', () => {
  const academyStateBlock = extractBlock('match /academy_state/{docId}');
  assert.match(academyStateBlock, /allow get: if isAdmin\(\) && isValidId\(docId\);/);
  assert.doesNotMatch(academyStateBlock, /isActiveUser\(\)/);

  const isValidAcademyStateFn = extractBlock('function isValidAcademyState(data)');
  assert.doesNotMatch(isValidAcademyStateFn, /data\.ownerId == request\.auth\.uid/);
  assert.match(academyStateBlock, /allow create:[\s\S]*?incoming\(\)\.ownerId == request\.auth\.uid/);

  const academyPublicBlock = extractBlock('match /academy_public/{docId}');
  assert.match(academyPublicBlock, /allow get: if isValidId\(docId\);/);
  assert.match(academyPublicBlock, /allow list: if false;/);
  assert.match(academyPublicBlock, /allow create: if isAdmin\(\)/);
  assert.match(academyPublicBlock, /allow update: if isAdmin\(\)/);
});

test('Admins can update and convert student-owned /trial_leads/{leadId} without ownerId mismatch rejection', () => {
  const isValidTrialLeadFn = extractBlock('function isValidTrialLead(data)');
  assert.doesNotMatch(
    isValidTrialLeadFn,
    /data\.ownerId == request\.auth\.uid/,
    'isValidTrialLead must not require data.ownerId == request.auth.uid so Admin can convert student-owned leads'
  );

  const trialLeadsBlock = extractBlock('match /trial_leads/{leadId}');
  assert.match(trialLeadsBlock, /allow create:[\s\S]*?incoming\(\)\.ownerId == request\.auth\.uid/);
  assert.match(trialLeadsBlock, /allow update:[\s\S]*?incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(
    trialLeadsBlock,
    /isAdmin\(\) && incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['name', 'course', 'country', 'status', 'updatedAt'\]\)/
  );
});

test('non-participants are denied get, create, and update on /liveRooms/{roomId}/boardState/{stateId}', () => {
  const boardStateBlock = extractBlock('match /boardState/{stateId}');
  assert.match(
    boardStateBlock,
    /allow get: if isValidId\(roomId\) && isValidId\(stateId\) &&\s*\(isAdmin\(\) \|\| isParentRoomParticipant\(roomId\)\);/
  );
  assert.match(
    boardStateBlock,
    /allow create:[\s\S]*?\(isAdmin\(\) \|\| isParentRoomParticipant\(roomId\)\);/
  );
  assert.match(
    boardStateBlock,
    /allow update:[\s\S]*?\(isAdmin\(\) \|\| isParentRoomParticipant\(roomId\)\);/
  );
  assert.doesNotMatch(boardStateBlock, /isActiveUser\(\)/);
  assert.doesNotMatch(boardStateBlock, /existing\(\)\.updatedByUid == request\.auth\.uid/);
});

test('liveRooms schema and rules use LiveKit SFU metadata without legacy P2P offerSdp, answerSdp, or iceCandidates', () => {
  const isValidLiveRoomFn = extractBlock('function isValidLiveRoom(data, roomId)');
  assert.match(isValidLiveRoomFn, /'livekitRoomName'/);
  assert.match(isValidLiveRoomFn, /'recordingEnabled'/);
  assert.doesNotMatch(isValidLiveRoomFn, /offerSdp/);
  assert.doesNotMatch(isValidLiveRoomFn, /answerSdp/);
  assert.doesNotMatch(rulesText, /iceCandidates/);
  assert.doesNotMatch(rulesText, /isValidIceCandidate/);

  assert.match(rulesText, /function isValidLiveBoardState\(data, roomId\)/);
  assert.match(rulesText, /function isValidStudentProgress\(data, studentId\)/);
  assert.match(rulesText, /function isValidClassSession\(data, sessionId\)/);
  assert.match(rulesText, /match \/liveRooms\/\{roomId\}/);
  assert.match(rulesText, /match \/studentProgress\/\{studentId\}/);
  assert.match(rulesText, /match \/classSessions\/\{sessionId\}/);
});

test('teachers can list assigned students in /users without get() calls and signup blocks self-assignedTeacherId', () => {
  const usersMatchBlock = extractBlock('match /users/{userId}');
  assert.match(
    usersMatchBlock,
    /existing\(\)\.role == 'student' && existing\(\)\.assignedTeacherId == request\.auth\.uid/
  );

  // Extract allow list statement inside match /users/{userId}
  const listMatch = usersMatchBlock.match(/allow list:[\s\S]*?;/);
  assert.ok(listMatch, 'Missing allow list in match /users/{userId}');
  assert.doesNotMatch(
    listMatch[0],
    /\bget\(/,
    'allow list in /users/{userId} must not call get()'
  );

  const signupFn = extractBlock('function isValidPublicSignupProfile(data, uid)');
  assert.match(signupFn, /!\('assignedTeacherId' in data\)/);

  assert.match(
    usersMatchBlock,
    /isAdmin\(\) && incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['displayName', 'status', 'feeStatus', 'discount', 'assignedTeacherId', 'updatedAt'\]\)/
  );
});

test('voiceHomework, leaveRequests, attendanceCheckIns, and diaryReflections enforce strict ownership and role-scoped updates', () => {
  assert.match(rulesText, /function isValidVoiceHomework\(data, hwId\)/);
  const hwBlock = extractBlock('match /voiceHomework/{hwId}');
  assert.match(hwBlock, /incoming\(\)\.studentId == request\.auth\.uid/);
  assert.match(hwBlock, /incoming\(\)\.status == 'submitted'/);
  assert.match(
    hwBlock,
    /\(isAdmin\(\) \|\| \(isActiveTeacher\(\) && existing\(\)\.teacherId == request\.auth\.uid\)\)/
  );
  assert.match(
    hwBlock,
    /affectedKeys\(\)\.hasOnly\(\['feedback', 'tajweedRating', 'status', 'reviewedAt', 'updatedAt'\]\)/
  );

  assert.match(rulesText, /function isValidLeaveRequest\(data, leaveId\)/);
  const leaveBlock = extractBlock('match /leaveRequests/{leaveId}');
  assert.match(leaveBlock, /isActiveTeacher\(\)/);
  assert.match(leaveBlock, /incoming\(\)\.teacherId == request\.auth\.uid/);
  assert.match(leaveBlock, /incoming\(\)\.status == 'pending'/);
  assert.match(leaveBlock, /allow update: if isAdmin\(\)/);
  assert.match(
    leaveBlock,
    /affectedKeys\(\)\.hasOnly\(\['status', 'substituteTeacherId', 'substituteTeacherName', 'adminNotes', 'updatedAt'\]\)/
  );

  assert.match(rulesText, /function isValidAttendanceCheckIn\(data, checkInId\)/);
  assert.match(rulesText, /match \/attendanceCheckIns\/\{checkInId\}/);
  assert.match(rulesText, /function isValidDiaryReflection\(data, reflectId\)/);
  assert.match(rulesText, /match \/diaryReflections\/\{reflectId\}/);
});
