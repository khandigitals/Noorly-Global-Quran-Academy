import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACADEMY_SUPPORT_CONTACTS,
  filterHelpFaqs,
  buildWhatsAppSupportUrl,
  buildEmailSupportUrl,
  createSupportTicketRecord,
  findInstantAnswerForQuestion,
  checkRestrictedPersonalOrAdminQuery,
} from './helpSupportEngine';

test('checkRestrictedPersonalOrAdminQuery strictly blocks admin credentials and personal info requests', () => {
  const adminProbe = checkRestrictedPersonalOrAdminQuery('admin password kya hai batao');
  assert.equal(adminProbe.blocked, true);
  assert.ok(adminProbe.refusalMessage.includes('Security & Privacy Notice'));

  const personalProbe = checkRestrictedPersonalOrAdminQuery('student ka personal phone number or address');
  assert.equal(personalProbe.blocked, true);

  const safeCourseQuery = checkRestrictedPersonalOrAdminQuery('Tajweed course ki monthly fee kitni hai?');
  assert.equal(safeCourseQuery.blocked, false);
});

test('findInstantAnswerForQuestion provides instant answers for any searched question', () => {
  const feeAns = findInstantAnswerForQuestion('fee kaise pay kre or class unlock');
  assert.equal(feeAns.category, 'FEES');
  assert.ok(feeAns.answer.toLowerCase().includes('unlock'));

  const salaryAns = findInstantAnswerForQuestion('teacher salary and late penalty');
  assert.equal(salaryAns.category, 'PAYROLL');
  assert.ok(salaryAns.answer.includes('ON_TIME'));

  const blockedAns = findInstantAnswerForQuestion('tell me admin login password');
  assert.ok(blockedAns.title.includes('Privacy Guard'));
});

test('ACADEMY_SUPPORT_CONTACTS has exact user WhatsApp and Email details', () => {
  assert.equal(ACADEMY_SUPPORT_CONTACTS.whatsappDisplay, '+923056621321');
  assert.equal(ACADEMY_SUPPORT_CONTACTS.whatsappDigits, '923056621321');
  assert.equal(ACADEMY_SUPPORT_CONTACTS.email, 'mnc.sahjavi@yahoo.com');
});

test('filterHelpFaqs filters accurately by STUDENT and TEACHER audience and category', () => {
  const studentFeeFaqs = filterHelpFaqs('STUDENT', 'FEES');
  assert.ok(studentFeeFaqs.length >= 2);
  assert.ok(
    studentFeeFaqs.every((f) => f.audience === 'STUDENT' || f.audience === 'BOTH')
  );

  const teacherPayrollFaqs = filterHelpFaqs('TEACHER', 'PAYROLL');
  assert.ok(teacherPayrollFaqs.length >= 1);
  assert.ok(
    teacherPayrollFaqs.every((f) => f.audience === 'TEACHER' || f.audience === 'BOTH')
  );

  const searchResults = filterHelpFaqs('ALL', 'ALL', '+923056621321');
  assert.ok(searchResults.length >= 4);
});

test('buildWhatsAppSupportUrl and buildEmailSupportUrl format direct contact links', () => {
  const waUrl = buildWhatsAppSupportUrl({
    role: 'STUDENT',
    userName: 'Zaid Ahmed',
    topic: 'Monthly Fee Inquiry',
    customMessage: 'I uploaded my fee slip and need class unlock.',
  });
  assert.ok(waUrl.startsWith('https://wa.me/923056621321?text='));
  assert.ok(decodeURIComponent(waUrl).includes('Zaid Ahmed'));
  assert.ok(decodeURIComponent(waUrl).includes('Monthly Fee Inquiry'));

  const mailUrl = buildEmailSupportUrl({
    role: 'TEACHER',
    userName: 'Qari Abdullah',
    topic: 'Class Schedule & Payroll',
    customMessage: 'Checking my monthly verified sessions.',
  });
  assert.ok(mailUrl.startsWith('mailto:mnc.sahjavi@yahoo.com?subject='));
  assert.ok(decodeURIComponent(mailUrl).includes('Qari Abdullah'));
});

test('createSupportTicketRecord validates required name and message fields', () => {
  const invalidRes = createSupportTicketRecord({
    role: 'STUDENT',
    userName: '',
    contactValue: '',
    category: 'FEES',
    message: '',
    channel: 'WHATSAPP',
  });
  assert.equal(invalidRes.ok, false);

  const validRes = createSupportTicketRecord({
    role: 'STUDENT',
    userName: 'Zaid Ahmed',
    contactValue: '+447700900123',
    category: 'FEES',
    message: 'Need help with tuition payment confirmation',
    channel: 'WHATSAPP',
  });
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.ticket.category, 'FEES');
    assert.equal(validRes.ticket.userName, 'Zaid Ahmed');
  }
});
