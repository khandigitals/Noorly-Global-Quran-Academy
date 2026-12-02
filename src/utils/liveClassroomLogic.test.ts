import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClassroomShareUrl,
  buildDefaultStudentLastSabaq,
  buildIsolatedClassroomRoomId,
  buildQuranRecitationMediaConstraints,
  calculateClassDurationMinutes,
  deserializeWhiteboardStrokes,
  mapCourseTitleToLiveCourseKey,
  parseRoomIdFromSearch,
  serializeWhiteboardStrokes,
} from './liveClassroomLogic';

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
