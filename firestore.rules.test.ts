import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces global default-deny and all core zero-trust primitives', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isAuthenticated\(\)/);
  assert.match(rulesText, /function isEmailVerified\(\)/);
  assert.match(rulesText, /function isAdmin\(\)/);
  assert.match(rulesText, /function isActiveUser\(\)/);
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

test('firestore.rules enforces isolated participant-only access for liveRooms, boardState, studentProgress, and classSessions', () => {
  assert.match(rulesText, /function isValidLiveRoom\(data, roomId\)/);
  assert.match(rulesText, /function isValidLiveBoardState\(data, roomId\)/);
  assert.match(rulesText, /function isValidStudentProgress\(data, studentId\)/);
  assert.match(rulesText, /function isValidClassSession\(data, sessionId\)/);
  assert.match(rulesText, /match \/liveRooms\/\{roomId\}/);
  assert.match(rulesText, /match \/studentProgress\/\{studentId\}/);
  assert.match(rulesText, /match \/classSessions\/\{sessionId\}/);
});

