import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePlainText,
  normalizePhoneNumber,
  evaluatePasswordStrength,
  validateRegistrationInput,
  resolvePortalAccessGate,
  mapFirebaseAuthError,
} from './authSecurity';

test('sanitizePlainText strips HTML tags, control characters, and enforces max length', () => {
  assert.equal(sanitizePlainText('  <b>Zaid</b> <script>alert(1)</script> Ahmed  ', 40), 'Zaid alert(1) Ahmed');
  assert.equal(sanitizePlainText('Line1\n\tLine2\u0000', 40), 'Line1 Line2');
  assert.equal(sanitizePlainText('A'.repeat(200), 12), 'AAAAAAAAAAAA');
});

test('normalizePhoneNumber normalizes international formats into deterministic lockId and blocks invalid inputs', () => {
  const pk1 = normalizePhoneNumber('+92 300-1234567');
  const pk2 = normalizePhoneNumber('0092 (300) 123.4567');
  assert.equal(pk1.ok, true);
  assert.equal(pk2.ok, true);
  if (pk1.ok && pk2.ok) {
    assert.equal(pk1.lockId, '923001234567');
    assert.equal(pk1.e164, '+923001234567');
    assert.equal(pk1.lockId, pk2.lockId);
    assert.match(pk1.lockId, /^[a-zA-Z0-9_-]+$/);
  }

  const tooShort = normalizePhoneNumber('+12345');
  assert.equal(tooShort.ok, false);

  const nonDigits = normalizePhoneNumber('+92-ABC-123456');
  assert.equal(nonDigits.ok, false);

  const allZeros = normalizePhoneNumber('0000000000');
  assert.equal(allZeros.ok, false);
});

test('evaluatePasswordStrength enforces min 8 chars, upper, lower, number, and special char', () => {
  const weak = evaluatePasswordStrength('password');
  assert.equal(weak.isValid, false);
  assert.equal(weak.score, 2);

  const missingSpecial = evaluatePasswordStrength('Noorly2026');
  assert.equal(missingSpecial.isValid, false);
  assert.equal(missingSpecial.checks.hasSpecial, false);

  const strong = evaluatePasswordStrength('Noorly@2026!');
  assert.equal(strong.isValid, true);
  assert.equal(strong.score, 5);
  assert.equal(strong.label, 'Strong');
  assert.equal(strong.unmetRequirements.length, 0);
});

test('validateRegistrationInput blocks admin registration, bot honeypot, and weak passwords', () => {
  // Bot honeypot filled
  const botAttempt = validateRegistrationInput({
    fullName: 'Bot User',
    email: 'bot@example.com',
    phone: '+923001234567',
    role: 'student',
    password: 'Strong@Password1',
    confirmPassword: 'Strong@Password1',
    honeypot: 'http://spam.bot',
  });
  assert.equal(botAttempt.ok, false);
  if (!botAttempt.ok) assert.equal(botAttempt.isBot, true);

  // Admin role attempt blocked
  const adminAttempt = validateRegistrationInput({
    fullName: 'Attacker',
    email: 'attacker@example.com',
    phone: '+923001234567',
    role: 'admin',
    password: 'Strong@Password1',
    confirmPassword: 'Strong@Password1',
  });
  assert.equal(adminAttempt.ok, false);

  // Valid student signup -> active after email verification
  const validStudent = validateRegistrationInput({
    fullName: '  Ibrahim <b>Hassan</b> ',
    email: 'IBRAHIM@Example.com',
    phone: '+44 7700 900123',
    role: 'student',
    password: 'Strong@Password1',
    confirmPassword: 'Strong@Password1',
  });
  assert.equal(validStudent.ok, true);
  if (validStudent.ok) {
    assert.equal(validStudent.sanitized.fullName, 'Ibrahim Hassan');
    assert.equal(validStudent.sanitized.email, 'ibrahim@example.com');
    assert.equal(validStudent.sanitized.phoneLockId, '447700900123');
    assert.equal(validStudent.sanitized.initialStatus, 'active');
  }

  // Valid teacher signup -> MUST start as pending
  const validTeacher = validateRegistrationInput({
    fullName: 'Qari Salman',
    email: 'qari.salman@example.com',
    phone: '+923009998877',
    role: 'teacher',
    password: 'Strong@Password1',
    confirmPassword: 'Strong@Password1',
  });
  assert.equal(validTeacher.ok, true);
  if (validTeacher.ok) {
    assert.equal(validTeacher.sanitized.role, 'teacher');
    assert.equal(validTeacher.sanitized.initialStatus, 'pending');
  }
});

test('resolvePortalAccessGate strictly enforces email verification, pending teacher approval, kill switch, and admin isolation', () => {
  // Unauthenticated
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: null,
      profile: null,
      isVerifiedAdmin: false,
    }),
    'unauthenticated'
  );

  // Unverified student MUST be blocked on verify_email
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: { uid: 'u1', email: 's@test.com', emailVerified: false },
      profile: {
        ownerId: 'u1',
        email: 's@test.com',
        displayName: 'Student One',
        phone: '+923001112222',
        phoneLockId: '923001112222',
        role: 'student',
        status: 'active',
        feeStatus: 'unpaid',
        discount: 0,
      },
      isVerifiedAdmin: false,
    }),
    'verify_email'
  );

  // Verified pending teacher MUST be locked on pending_approval
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: { uid: 't1', email: 't@test.com', emailVerified: true },
      profile: {
        ownerId: 't1',
        email: 't@test.com',
        displayName: 'Teacher Pending',
        phone: '+923001113333',
        phoneLockId: '923001113333',
        role: 'teacher',
        status: 'pending',
        feeStatus: 'unpaid',
        discount: 0,
      },
      isVerifiedAdmin: false,
    }),
    'pending_approval'
  );

  // Verified suspended user MUST be locked on revoked_suspended
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: { uid: 'u2', email: 's2@test.com', emailVerified: true },
      profile: {
        ownerId: 'u2',
        email: 's2@test.com',
        displayName: 'Suspended Student',
        phone: '+923001114444',
        phoneLockId: '923001114444',
        role: 'student',
        status: 'suspended',
        feeStatus: 'unpaid',
        discount: 0,
      },
      isVerifiedAdmin: false,
    }),
    'revoked_suspended'
  );

  // Verified active student enters student_active
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: { uid: 'u3', email: 's3@test.com', emailVerified: true },
      profile: {
        ownerId: 'u3',
        email: 's3@test.com',
        displayName: 'Active Student',
        phone: '+923001115555',
        phoneLockId: '923001115555',
        role: 'student',
        status: 'active',
        feeStatus: 'paid',
        discount: 10,
      },
      isVerifiedAdmin: false,
    }),
    'student_active'
  );

  // Verified admin enters admin_active
  assert.equal(
    resolvePortalAccessGate({
      authReady: true,
      firebaseUser: { uid: 'admin-uid', email: 'mnc.sahjavi@gmail.com', emailVerified: true },
      profile: null,
      isVerifiedAdmin: true,
    }),
    'admin_active'
  );
});

test('mapFirebaseAuthError handles brute-force, invalid credentials, and duplicate phone locks cleanly', () => {
  assert.match(mapFirebaseAuthError({ code: 'auth/too-many-requests' }), /rate-limited/i);
  assert.match(mapFirebaseAuthError({ code: 'auth/invalid-credential' }), /Invalid email address or password/i);
  assert.match(mapFirebaseAuthError(new Error('PHONE_ALREADY_REGISTERED')), /already registered/i);
});
