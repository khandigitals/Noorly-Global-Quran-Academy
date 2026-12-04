import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

function sanitizeFirestoreId(raw: string, fallback: string, maxLen = 96): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

function getVerifiedCurrentUser() {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user;
}

export async function persistStudentCheckInToFirestore(params: {
  studentName: string;
  course: string;
  checkInDate: string;
  checkInTime: string;
  status?: 'Present' | 'Late';
}): Promise<boolean> {
  const user = getVerifiedCurrentUser();
  if (!user) return false;

  const dateSlug = sanitizeFirestoreId(params.checkInDate, 'today', 24);
  const checkInId = sanitizeFirestoreId(`${user.uid}_${dateSlug}`, user.uid, 128);
  const path = `attendanceCheckIns/${checkInId}`;
  const ref = doc(db, 'attendanceCheckIns', checkInId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        checkInTime: String(params.checkInTime || 'Present').slice(0, 40),
        status: params.status === 'Late' ? 'Late' : 'Present',
        course: String(params.course || 'Quran Track').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        checkInId,
        studentId: user.uid,
        studentName: String(params.studentName || user.displayName || 'Student').slice(0, 120),
        course: String(params.course || 'Quran Track').slice(0, 120),
        checkInDate: String(params.checkInDate || '').slice(0, 32) || 'today_date',
        checkInTime: String(params.checkInTime || 'Present').slice(0, 40),
        status: params.status === 'Late' ? 'Late' : 'Present',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Non-fatal fallback when offline or profile pending
    }
    return false;
  }
}

export async function persistDiarySelfReflectToFirestore(params: {
  studentName: string;
  portion: string;
  completed: boolean;
  note?: string;
  entryKey?: string;
}): Promise<boolean> {
  const user = getVerifiedCurrentUser();
  if (!user) return false;

  const keySlug = sanitizeFirestoreId(params.entryKey || params.portion, 'daily', 48);
  const reflectId = sanitizeFirestoreId(`${user.uid}_${keySlug}`, user.uid, 128);
  const path = `diaryReflections/${reflectId}`;
  const ref = doc(db, 'diaryReflections', reflectId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        completed: Boolean(params.completed),
        note: String(params.note || '').slice(0, 400),
        portion: String(params.portion || 'Daily Lesson').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        reflectId,
        studentId: user.uid,
        studentName: String(params.studentName || user.displayName || 'Student').slice(0, 120),
        portion: String(params.portion || 'Daily Lesson').slice(0, 160),
        completed: Boolean(params.completed),
        note: String(params.note || '').slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Non-fatal fallback when offline or profile pending
    }
    return false;
  }
}

export async function persistVoiceHomeworkToFirestore(params: {
  teacherId?: string;
  studentName: string;
  course: string;
  portion: string;
  duration: string;
}): Promise<boolean> {
  const user = getVerifiedCurrentUser();
  if (!user) return false;

  const hwId = `hw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `voiceHomework/${hwId}`;
  const ref = doc(db, 'voiceHomework', hwId);

  try {
    let resolvedTeacherId = sanitizeFirestoreId(params.teacherId || '', '', 128);
    if (!resolvedTeacherId) {
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        const assigned = userSnap.data()?.assignedTeacherId;
        if (typeof assigned === 'string' && assigned.trim()) {
          resolvedTeacherId = sanitizeFirestoreId(assigned, 'assigned_teacher', 128);
        }
      } catch {
        // Ignore profile lookup failure
      }
    }
    if (!resolvedTeacherId) {
      resolvedTeacherId = 'assigned_teacher';
    }

    await setDoc(ref, {
      hwId,
      studentId: user.uid,
      teacherId: resolvedTeacherId,
      studentName: String(params.studentName || user.displayName || 'Student').slice(0, 120),
      course: String(params.course || 'Quran Track').slice(0, 120),
      portion: String(params.portion || 'Voice Recitation Submission').slice(0, 200),
      duration: String(params.duration || '00:30').slice(0, 32),
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Non-fatal fallback when offline or profile pending
    }
    return false;
  }
}

export async function persistTeacherLeaveRequestToFirestore(params: {
  teacherName?: string;
  leaveDate: string;
  leaveType: string;
  notes: string;
}): Promise<boolean> {
  const user = getVerifiedCurrentUser();
  if (!user) return false;

  const leaveId = `lv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `leaveRequests/${leaveId}`;
  const ref = doc(db, 'leaveRequests', leaveId);

  try {
    await setDoc(ref, {
      leaveId,
      teacherId: user.uid,
      teacherName: String(params.teacherName || user.displayName || 'Academy Teacher').slice(0, 120),
      leaveDate: String(params.leaveDate || '2026-12-01').slice(0, 32),
      leaveType: String(params.leaveType || 'Personal Leave').slice(0, 80),
      notes: String(params.notes || '').slice(0, 400),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Non-fatal fallback when offline or profile pending
    }
    return false;
  }
}
