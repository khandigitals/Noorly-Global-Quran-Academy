import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasAccess,
  guardNavigation,
  authenticateRbacCredentials,
  maskContactForRole,
} from './rbacGuardEngine';

test('RBAC hasAccess strictly separates GUEST, STUDENT, TEACHER, and ADMIN permissions', () => {
  // GUEST permissions
  assert.equal(hasAccess('GUEST', 'PUBLIC_HOME'), true);
  assert.equal(hasAccess('GUEST', 'PUBLIC_WORSHIP_HUB'), true);
  assert.equal(hasAccess('GUEST', 'STUDENT_PORTAL'), false);
  assert.equal(hasAccess('GUEST', 'TEACHER_PORTAL'), false);
  assert.equal(hasAccess('GUEST', 'ADMIN_PORTAL'), false);

  // STUDENT permissions
  assert.equal(hasAccess('STUDENT', 'PUBLIC_HOME'), true);
  assert.equal(hasAccess('STUDENT', 'STUDENT_PORTAL'), true);
  assert.equal(hasAccess('STUDENT', 'STUDENT_OWN_BILLING'), true);
  assert.equal(hasAccess('STUDENT', 'TEACHER_PORTAL'), false);
  assert.equal(hasAccess('STUDENT', 'TEACHER_OWN_PAYROLL'), false);
  assert.equal(hasAccess('STUDENT', 'ADMIN_PORTAL'), false);
  assert.equal(hasAccess('STUDENT', 'ADMIN_FEE_APPROVALS'), false);

  // TEACHER permissions
  assert.equal(hasAccess('TEACHER', 'PUBLIC_WORSHIP_HUB'), true);
  assert.equal(hasAccess('TEACHER', 'TEACHER_PORTAL'), true);
  assert.equal(hasAccess('TEACHER', 'TEACHER_OWN_PAYROLL'), true);
  assert.equal(hasAccess('TEACHER', 'STUDENT_PORTAL'), false);
  assert.equal(hasAccess('TEACHER', 'STUDENT_OWN_BILLING'), false);
  assert.equal(hasAccess('TEACHER', 'ADMIN_PORTAL'), false);
  assert.equal(hasAccess('TEACHER', 'ADMIN_PENALTY_RULES'), false);

  // ADMIN permissions
  assert.equal(hasAccess('ADMIN', 'ADMIN_PORTAL'), true);
  assert.equal(hasAccess('ADMIN', 'ADMIN_FEE_APPROVALS'), true);
  assert.equal(hasAccess('ADMIN', 'ADMIN_TEACHER_PAYROLL'), true);
  assert.equal(hasAccess('ADMIN', 'ADMIN_SECURITY_AUDIT'), true);
  assert.equal(hasAccess('ADMIN', 'STUDENT_PORTAL'), false);
  assert.equal(hasAccess('ADMIN', 'TEACHER_PORTAL'), false);
});

test('guardNavigation blocks GUEST from studio and portal with exact sign-in prompt', () => {
  const studioAttempt = guardNavigation('GUEST', 'studio');
  assert.equal(studioAttempt.allowed, false);
  assert.equal(studioAttempt.redirectView, 'home');
  assert.equal(studioAttempt.requireAuthModal, true);
  assert.equal(studioAttempt.authModalMessage, 'Please sign in to access this section.');

  const portalAttempt = guardNavigation('GUEST', 'portal');
  assert.equal(portalAttempt.allowed, false);
  assert.equal(portalAttempt.redirectView, 'home');
  assert.equal(portalAttempt.requireAuthModal, true);
  assert.equal(portalAttempt.authModalMessage, 'Please sign in to access this section.');

  const worshipAttempt = guardNavigation('GUEST', 'worship');
  assert.equal(worshipAttempt.allowed, true);
  assert.equal(worshipAttempt.requireAuthModal, false);
});

test('guardNavigation isolates STUDENT, TEACHER, and ADMIN sub-portals', () => {
  const studentToTeacher = guardNavigation('STUDENT', 'teacher_portal');
  assert.equal(studentToTeacher.allowed, false);
  assert.equal(studentToTeacher.allowedPortalSubView, 'student');

  const teacherToAdmin = guardNavigation('TEACHER', 'admin_portal');
  assert.equal(teacherToAdmin.allowed, false);
  assert.equal(teacherToAdmin.allowedPortalSubView, 'teacher');

  const adminToAdmin = guardNavigation('ADMIN', 'admin_portal');
  assert.equal(adminToAdmin.allowed, true);
  assert.equal(adminToAdmin.allowedPortalSubView, 'admin');
});

test('authenticateRbacCredentials verifies Student, Teacher, and Admin credentials and rejects bad passwords', () => {
  const studentRes = authenticateRbacCredentials('zaid@noorly.academy', 'Student@123');
  assert.equal(studentRes.ok, true);
  assert.equal(studentRes.session?.role, 'STUDENT');
  assert.equal(studentRes.session?.studentId, 'zaid');

  const teacherRes = authenticateRbacCredentials('qari_abdullah', 'Teacher@123');
  assert.equal(teacherRes.ok, true);
  assert.equal(teacherRes.session?.role, 'TEACHER');
  assert.equal(teacherRes.session?.teacherId, 'qari_abdullah');

  const adminRes = authenticateRbacCredentials('admin@noorly.academy', 'Admin@786');
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.session?.role, 'ADMIN');

  const badPass = authenticateRbacCredentials('admin@noorly.academy', 'wrongpass');
  assert.equal(badPass.ok, false);
  assert.equal(badPass.session, null);
});

test('maskContactForRole hides student personal contact info for TEACHER role', () => {
  const maskedPhone = maskContactForRole('TEACHER', '+44 7700 900123');
  assert.equal(maskedPhone.includes('900123'), false);
  assert.equal(maskedPhone.includes('Masked'), true);

  const adminPhone = maskContactForRole('ADMIN', '+44 7700 900123');
  assert.equal(adminPhone, '+44 7700 900123');
});
