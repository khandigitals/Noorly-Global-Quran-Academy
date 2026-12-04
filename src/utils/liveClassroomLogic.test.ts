import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessToken, TokenVerifier } from 'livekit-server-sdk';
import {
  PREVIEW_BACKEND_NOTICE,
  buildClassroomShareUrl,
  buildDefaultStudentLastSabaq,
  buildIsolatedClassroomRoomId,
  buildLiveKitAudioCaptureOptions,
  buildLiveKitRoomConfigOptions,
  buildLiveKitSessionRoomName,
  buildQuranRecitationMediaConstraints,
  calculateClassDurationMinutes,
  deserializeWhiteboardStrokes,
  isStaticPreviewApiFallback,
  mapCourseTitleToLiveCourseKey,
  parseRoomIdFromSearch,
  resolvePurdahCameraState,
  serializeWhiteboardStrokes,
} from './liveClassroomLogic';
import {
  buildSessionRoomName,
  evaluateClassroomJoinEligibility,
  extractBearerToken,
  normalizeLiveKitHttpUrl,
  verifyRoomParticipantAccess,
} from '../../netlify/functions/_liveAuth.js';

test('buildIsolatedClassroomRoomId and parseRoomIdFromSearch generate and parse isolated concurrent class roomIds', () => {
  const room1 = buildIsolatedClassroomRoomId({
    teacherIdOrName: 'Qari Abdullah Al-Makki',
    studentIdOrName: 'Zaid Ahmed',
  });
  const room2 = buildIsolatedClassroomRoomId({
    teacherIdOrName: 'Ustadha Fatima Zahra',
    studentIdOrName: 'Aisha Siddiqui',
  });

  assert.equal(room1, 'room_qari_abdullah_al_makki_zaid_ahmed');
  assert.equal(room2, 'room_ustadha_fatima_zahra_aisha_siddiqui');
  assert.notEqual(room1, room2);

  const shareUrl = buildClassroomShareUrl('https://noorly.academy/index.html', room1);
  assert.equal(
    shareUrl,
    'https://noorly.academy/index.html?roomId=room_qari_abdullah_al_makki_zaid_ahmed'
  );

  const parsed = parseRoomIdFromSearch('?roomId=room_qari_abdullah_al_makki_zaid_ahmed');
  assert.equal(parsed, 'room_qari_abdullah_al_makki_zaid_ahmed');
  assert.equal(parseRoomIdFromSearch('?other=1'), null);
});

test('buildQuranRecitationMediaConstraints enforces echoCancellation, noiseSuppression, autoGainControl, and strict Purdah camera off', () => {
  const normalVideo = buildQuranRecitationMediaConstraints({
    enableVideo: true,
    purdahMode: false,
  });
  assert.deepEqual(normalVideo.audio, {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  });
  assert.notEqual(normalVideo.video, false);

  const purdahStrict = buildQuranRecitationMediaConstraints({
    enableVideo: true,
    purdahMode: true,
  });
  assert.equal(purdahStrict.video, false);
});

test('serializeWhiteboardStrokes and deserializeWhiteboardStrokes preserve normalized coordinates safely', () => {
  const strokes = [
    {
      id: 'st_1',
      color: '#DC2626',
      brushSize: 4,
      points: [
        { x: 0.125, y: 0.25 },
        { x: 0.55, y: 0.75 },
      ],
    },
  ];
  const json = serializeWhiteboardStrokes(strokes);
  const restored = deserializeWhiteboardStrokes(json);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].color, '#DC2626');
  assert.equal(restored[0].points.length, 2);
  assert.equal(restored[0].points[0].x, 0.125);
});

test('buildDefaultStudentLastSabaq, mapCourseTitleToLiveCourseKey, and calculateClassDurationMinutes resolve accurate defaults', () => {
  assert.equal(mapCourseTitleToLiveCourseKey('Interactive Noorani Qaida'), 'qaida');
  assert.equal(mapCourseTitleToLiveCourseKey('Structured Hifz-ul-Quran'), 'hifz');
  assert.equal(mapCourseTitleToLiveCourseKey('Irfan-ul-Quran & Tafseer'), 'tafseer');
  assert.equal(mapCourseTitleToLiveCourseKey('16-Line Tajweed-ul-Quran'), 'nazra');

  const zaidSabaq = buildDefaultStudentLastSabaq({
    id: 'zaid',
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    inProgressParah: 15,
  });
  assert.equal(zaidSabaq.course, 'hifz');
  assert.equal(zaidSabaq.parahNum, 15);
  assert.equal(zaidSabaq.surahNum, 17);

  const duration = calculateClassDurationMinutes(1000, 1000 + 35 * 60 * 1000);
  assert.equal(duration, 35);
});

test('LiveKit room config & Purdah lock enforce 48kHz Opus Qirat settings and hardware lock', () => {
  const audioOn = buildLiveKitAudioCaptureOptions(true);
  assert.equal(audioOn.sampleRate, 48000);
  assert.equal(audioOn.echoCancellation, true);
  assert.equal(audioOn.noiseSuppression, true);
  assert.equal(audioOn.autoGainControl, true);

  const audioStd = buildLiveKitAudioCaptureOptions(false);
  assert.equal(audioStd.noiseSuppression, false);
  assert.equal(audioStd.echoCancellation, true);

  const roomCfg = buildLiveKitRoomConfigOptions(true);
  assert.equal(roomCfg.adaptiveStream, true);
  assert.equal(roomCfg.dynacast, true);
  assert.equal(roomCfg.publishDefaults.dtx, true);

  const purdahLocked = resolvePurdahCameraState(true, true);
  assert.equal(purdahLocked.cameraAllowed, false);
  assert.equal(purdahLocked.effectiveCameraOn, false);
  assert.equal(purdahLocked.lockCameraButton, true);
  assert.equal(purdahLocked.overlayTitle, 'Your Camera is Off — Purdah Mode active');

  const purdahUnlocked = resolvePurdahCameraState(false, true);
  assert.equal(purdahUnlocked.cameraAllowed, true);
  assert.equal(purdahUnlocked.effectiveCameraOn, true);
  assert.equal(purdahUnlocked.lockCameraButton, false);

  const lkRoom = buildLiveKitSessionRoomName({
    teacherId: 'teacher_abdullah',
    studentId: 'zaid',
    sessionId: 'sess_2026_01',
  });
  assert.equal(lkRoom, 'room_teacher_abdullah_zaid_sess_2026_01');
});

test('isStaticPreviewApiFallback detects 404 and HTML SPA preview responses safely', () => {
  assert.equal(PREVIEW_BACKEND_NOTICE, 'Live backend active only on deployed Netlify HTTPS URL');
  assert.equal(isStaticPreviewApiFallback(404, 'application/json'), true);
  assert.equal(isStaticPreviewApiFallback(200, 'text/html; charset=utf-8'), true);
  assert.equal(isStaticPreviewApiFallback(200, 'application/json'), false);
  assert.equal(isStaticPreviewApiFallback(403, 'application/json'), false);
});

test('Netlify backend auth helpers enforce ACTIVE_PAID/trial/staff checks and build valid LiveKit JWT with jti', async () => {
  assert.equal(extractBearerToken({ authorization: 'Bearer abc.123' }), 'abc.123');
  assert.equal(extractBearerToken({ Authorization: 'Bearer xyz' }), 'xyz');
  assert.equal(extractBearerToken({}), null);

  assert.equal(normalizeLiveKitHttpUrl('wss://demo.livekit.cloud/'), 'https://demo.livekit.cloud');
  assert.equal(
    buildSessionRoomName({ teacherId: 'qari1', studentId: 'stu2', sessionId: 's99' }),
    'room_qari1_stu2_s99'
  );

  // Unverified email token must be blocked with 403
  const unverified = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 'u0', email: 'unverified@test.com', email_verified: false },
    userData: { role: 'student', status: 'ACTIVE_PAID', displayName: 'Unverified' },
    hasAdminDoc: false,
  });
  assert.equal(unverified.allowed, false);
  assert.equal(unverified.statusCode, 403);

  // Unpaid student must be blocked with 403
  const unpaid = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 'u1', email: 'stu@test.com', email_verified: true },
    userData: { role: 'student', status: 'active', feeStatus: 'unpaid' },
    hasAdminDoc: false,
  });
  assert.equal(unpaid.allowed, false);
  assert.equal(unpaid.statusCode, 403);

  // ACTIVE_PAID student must be allowed
  const paid = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 'u2', email: 'paid@test.com', email_verified: true },
    userData: { role: 'student', status: 'ACTIVE_PAID', displayName: 'Zaid' },
    hasAdminDoc: false,
  });
  assert.equal(paid.allowed, true);
  assert.equal(paid.role, 'student');
  assert.equal(paid.isStaff, false);

  // Active non-expired trial student must be allowed
  const activeTrial = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 'u3', email: 'trial@test.com', email_verified: true },
    userData: {
      role: 'student',
      status: 'active',
      trialStatus: 'ACTIVE',
      trialEndsAt: Date.now() + 86400000,
    },
    hasAdminDoc: false,
    nowMs: Date.now(),
  });
  assert.equal(activeTrial.allowed, true);

  // Expired trial student must be blocked with 403
  const expiredTrial = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 'u4', email: 'exp@test.com', email_verified: true },
    userData: {
      role: 'student',
      status: 'active',
      trialStatus: 'ACTIVE',
      trialEndsAt: Date.now() - 10000,
    },
    hasAdminDoc: false,
    nowMs: Date.now(),
  });
  assert.equal(expiredTrial.allowed, false);
  assert.equal(expiredTrial.statusCode, 403);

  // Active teacher allowed as staff
  const teacher = evaluateClassroomJoinEligibility({
    decodedToken: { uid: 't1', email: 'qari@test.com', email_verified: true },
    userData: { role: 'teacher', status: 'active', displayName: 'Qari Abdullah' },
    hasAdminDoc: false,
  });
  assert.equal(teacher.allowed, true);
  assert.equal(teacher.isStaff, true);

  // LiveKit AccessToken JWT verification with jti and room grants
  const apiKey = 'devkey_test_123456';
  const apiSecret = 'secret_test_123456789012345678901234567890';
  const jti = 'jti-test-uuid-001';
  const at = new AccessToken(apiKey, apiSecret, {
    identity: 'u2',
    name: 'Zaid',
    ttl: '15m',
    attributes: { jti, role: 'student' },
  });
  (at as unknown as { grants: Record<string, unknown> }).grants.jti = jti;
  at.addGrant({
    roomJoin: true,
    room: 'room_qari1_stu2_s99',
    canPublish: true,
    canSubscribe: true,
  });
  const jwt = await at.toJwt();
  const verifier = new TokenVerifier(apiKey, apiSecret);
  const claims = await verifier.verify(jwt);
  assert.equal(claims.sub, 'u2');
  assert.equal((claims as unknown as Record<string, unknown>).jti, jti);
  assert.equal(claims.video?.roomJoin, true);
  assert.equal(claims.video?.room, 'room_qari1_stu2_s99');
  assert.equal(claims.video?.canPublish, true);
  assert.equal(claims.video?.canSubscribe, true);
});

test('verifyRoomParticipantAccess blocks non-participants and ended liveRooms while allowing assigned teacher, student, or admin', () => {
  const roomDoc = {
    teacherId: 'teacher_uid_1',
    studentId: 'student_uid_1',
    status: 'connected',
  };

  assert.equal(verifyRoomParticipantAccess({ roomData: roomDoc, uid: 'teacher_uid_1', role: 'teacher' }).allowed, true);
  assert.equal(verifyRoomParticipantAccess({ roomData: roomDoc, uid: 'student_uid_1', role: 'student' }).allowed, true);
  assert.equal(verifyRoomParticipantAccess({ roomData: roomDoc, uid: 'admin_uid_1', role: 'admin' }).allowed, true);

  const intruder = verifyRoomParticipantAccess({ roomData: roomDoc, uid: 'intruder_uid', role: 'student' });
  assert.equal(intruder.allowed, false);
  assert.equal(intruder.statusCode, 403);

  const ended = verifyRoomParticipantAccess({
    roomData: { ...roomDoc, status: 'ended' },
    uid: 'student_uid_1',
    role: 'student',
  });
  assert.equal(ended.allowed, false);
  assert.equal(ended.statusCode, 403);
});


