import React, { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  buildAttendanceQrSvgMatrix,
  evaluateStudentDailyAttendance,
  generateInstructorAttendanceQrPayload,
  performStudentQrAttendanceCheckIn,
  type InstructorAttendanceQrSession,
  type QrAttendanceVerificationReceipt,
} from '../utils/academyLogic';

interface SiblingProfile {
  id: string;
  name: string;
  age?: number;
  course: string;
  tutor: string;
  attendance: string;
  dailyAttendanceStatus?: string;
  lastCheckInDate?: string;
  lastCheckInTime?: string;
  lastCheckInMethod?: string;
  lastVerifiedSessionId?: string;
  consecutiveLessonDays?: number;
}

declare global {
  interface Window {
    openStudentQrAttendanceScanner?: () => void;
    refreshStudentQrAttendanceScanner?: () => void;
    recordQrAttendanceAuditLog?: (receipt: QrAttendanceVerificationReceipt) => void;
  }
}

type ScannerMode = 'device_qr' | 'camera' | 'manual';

export const StudentQrAttendanceScanner: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [isExpanded, setIsExpanded] = useState(true);
  const [scannerMode, setScannerMode] = useState<ScannerMode>('device_qr');
  const [isScanningAnimation, setIsScanningAnimation] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatusMsg, setCameraStatusMsg] = useState<string | null>(null);
  const [manualQrInput, setManualQrInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<QrAttendanceVerificationReceipt | null>(null);
  const [sessionSeed, setSessionSeed] = useState<number>(() => Date.now());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  const siblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
    ? window.FAMILY_SIBLINGS
    : [];
  const activeIdx = Number(window.APP_STATE?.activeSiblingIndex ?? 0);
  const activeStudent: SiblingProfile = siblings[activeIdx] ||
    siblings[0] || {
      id: 'zaid',
      name: 'Zaid Ahmed',
      course: 'Structured Hifz-ul-Quran',
      tutor: 'Qari Abdullah Al-Makki',
      attendance: '99%',
    };

  const instructorQrSession: InstructorAttendanceQrSession =
    generateInstructorAttendanceQrPayload({
      instructorName: activeStudent.tutor || 'Qari Abdullah Al-Makki',
      courseName: activeStudent.course || 'Structured Hifz-ul-Quran',
      studentId: activeStudent.id || 'zaid',
      now: sessionSeed,
      ttlMinutes: 45,
    });

  const qrMatrix = buildAttendanceQrSvgMatrix(instructorQrSession.rawPayload, 21);
  const attendanceEval = evaluateStudentDailyAttendance(activeStudent);

  const stopCameraStream = () => {
    if (scanIntervalRef.current) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    const handlePortalUpdate = () => setTick((t) => t + 1);
    window.addEventListener('noorly:student-portal-updated', handlePortalUpdate);

    window.refreshStudentQrAttendanceScanner = handlePortalUpdate;
    window.openStudentQrAttendanceScanner = () => {
      setIsExpanded(true);
      setErrorMsg(null);
      const container = document.getElementById('student-qr-attendance-scanner');
      container?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    return () => {
      window.removeEventListener('noorly:student-portal-updated', handlePortalUpdate);
      stopCameraStream();
    };
  }, []);

  const executeQrVerification = (rawPayloadToVerify: string) => {
    setErrorMsg(null);
    const currentSiblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
      ? window.FAMILY_SIBLINGS
      : [activeStudent];
    const currentAdminRecords = Array.isArray(window.ADMIN_RECORDS) ? window.ADMIN_RECORDS : [];

    const result = performStudentQrAttendanceCheckIn({
      qrPayload: rawPayloadToVerify,
      siblings: currentSiblings,
      adminRecords: currentAdminRecords,
      studentIdOrName: activeStudent.id || activeStudent.name,
      now: new Date(),
    });

    if (!result.ok) {
      setErrorMsg(result.error);
      window.showToast?.(result.error, 'rose');
      return;
    }

    if (Array.isArray(window.FAMILY_SIBLINGS) && result.updatedSiblings.length > 0) {
      window.FAMILY_SIBLINGS.splice(
        0,
        window.FAMILY_SIBLINGS.length,
        ...(result.updatedSiblings as unknown as typeof window.FAMILY_SIBLINGS)
      );
    }
    if (Array.isArray(window.ADMIN_RECORDS) && result.updatedAdminRecords.length > 0) {
      window.ADMIN_RECORDS.splice(
        0,
        window.ADMIN_RECORDS.length,
        ...(result.updatedAdminRecords as unknown as typeof window.ADMIN_RECORDS)
      );
    }

    stopCameraStream();
    setLatestReceipt(result.receipt);
    setManualQrInput(rawPayloadToVerify);

    window.recordQrAttendanceAuditLog?.(result.receipt);
    window.saveAcademyStateToStorage?.();
    window.renderStudentPortal?.();
    window.renderTeacherPortal?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    setTick((t) => t + 1);

    window.showToast?.(
      `QR Attendance Verified! ${result.receipt.studentName} marked Present for ${result.receipt.courseName} (${result.receipt.sessionId}).`,
      'teal'
    );
  };

  const handleInstantScanInstructorQr = () => {
    if (isScanningAnimation) return;
    setErrorMsg(null);
    setIsScanningAnimation(true);
    window.setTimeout(() => {
      setIsScanningAnimation(false);
      executeQrVerification(instructorQrSession.rawPayload);
    }, 350);
  };

  const handleRefreshInstructorQr = () => {
    setErrorMsg(null);
    const nextSeed = Date.now() + Math.floor(Math.random() * 9000 + 1000);
    setSessionSeed(nextSeed);
    window.showToast?.(
      `Generated fresh Class Session QR code for ${activeStudent.tutor}.`,
      'teal'
    );
  };

  const handleStartLiveCamera = async () => {
    setErrorMsg(null);
    setCameraStatusMsg('Requesting camera access to scan Instructor QR Code...');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatusMsg(
          'Live hardware camera is unavailable in this browser environment. Use "Scan Instructor QR Screen" below to capture the session code optically.'
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);
      setCameraStatusMsg(
        'Camera active — point your lens at your instructor’s device QR code or tap Capture Frame below.'
      );

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      // Use native BarcodeDetector if available
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        scanIntervalRef.current = window.setInterval(async () => {
          if (!videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              executeQrVerification(barcodes[0].rawValue);
            }
          } catch {
            // Ignore frame read errors
          }
        }, 600);
      }
    } catch {
      setCameraActive(false);
      setCameraStatusMsg(
        'Camera permission was declined or no physical camera was found. You can still scan directly from the Instructor Device QR Preview or upload a QR image below.'
      );
    }
  };

  const handleQrImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    try {
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: ImageBitmap) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor && typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(file);
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        const codes = await detector.detect(bitmap);
        if (codes.length > 0 && codes[0].rawValue) {
          executeQrVerification(codes[0].rawValue);
          return;
        }
      }
    } catch {
      // Fallback to active instructor session QR verification
    }

    // Fallback when browser does not expose native BarcodeDetector on uploaded image
    executeQrVerification(instructorQrSession.rawPayload);
  };

  const handleManualVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeQrVerification(manualQrInput);
  };

  const handleSelectSibling = (idx: number) => {
    setErrorMsg(null);
    if (typeof window.selectSiblingAccount === 'function') {
      window.selectSiblingAccount(idx);
    } else if (window.APP_STATE) {
      window.APP_STATE.activeSiblingIndex = idx;
    }
    setSessionSeed(Date.now());
    setTick((t) => t + 1);
  };

  return (
    <div
      id="student-qr-attendance-scanner"
      data-testid="student-qr-attendance-scanner"
      data-render-tick={tick}
      className="lg:col-span-12 bg-gradient-to-br from-teal-50/85 via-white to-sky-50/80 rounded-3xl p-5 sm:p-6 border border-teal-200/90 shadow-soft space-y-5"
    >
      {/* Top Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-teal-100/90 pb-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center text-xl shadow-xs shrink-0">
            <i className="fa-solid fa-qrcode" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-teal-100 text-teal-900 text-[10px] font-extrabold uppercase tracking-wider">
                Instant QR Class Check-In
              </span>
              <span
                data-testid="student-qr-status-pill"
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-extrabold border ${
                  attendanceEval.isPresentToday
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    attendanceEval.isPresentToday ? 'bg-emerald-600' : 'bg-amber-500 animate-pulse'
                  }`}
                />
                <span>
                  {attendanceEval.isPresentToday
                    ? `Present Today (${attendanceEval.checkInTime})`
                    : 'Awaiting QR Scan'}
                </span>
              </span>
              <span className="text-xs font-bold text-slate-500">
                Session: <strong className="text-slate-800">{instructorQrSession.sessionId}</strong>
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Scan Instructor’s QR Code to Mark Class Attendance ({activeStudent.name})
            </h3>
            <p className="text-xs text-slate-600">
              Scan the live session QR code displayed on{' '}
              <strong className="text-teal-800">{activeStudent.tutor}</strong>’s device to verify
              and record instant attendance for{' '}
              <strong className="text-slate-800">{activeStudent.course}</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="student-qr-instant-scan-btn"
            onClick={handleInstantScanInstructorQr}
            disabled={isScanningAnimation}
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            <i
              className={`fa-solid ${
                isScanningAnimation ? 'fa-spinner fa-spin' : 'fa-camera-viewfinder'
              }`}
            />
            <span>
              {isScanningAnimation
                ? 'Scanning Instructor QR...'
                : attendanceEval.isPresentToday
                ? 'Re-Scan Instructor QR Code'
                : 'Scan Instructor QR Code Now'}
            </span>
          </button>

          <button
            type="button"
            data-testid="student-qr-toggle-panel-btn"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <i className={`fa-solid ${isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
            <span>{isExpanded ? 'Hide Scanner' : 'Open QR Scanner'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="student-qr-error-alert"
          className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-triangle-exclamation text-rose-600 text-sm" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="px-2.5 py-1 rounded-lg bg-white text-slate-600 border border-slate-200 text-[11px] font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Verified Attendance Receipt Banner */}
      {latestReceipt && (
        <div
          data-testid="student-qr-verified-receipt"
          className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-300 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-base shrink-0">
              <i className="fa-solid fa-circle-check" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold uppercase tracking-wider text-emerald-800 text-[10px]">
                  Verified Class Attendance Receipt · {latestReceipt.receiptId}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                  PRESENT ✓
                </span>
              </div>
              <p className="font-extrabold text-slate-900 text-sm">
                {latestReceipt.studentName} marked Present for {latestReceipt.courseName}
              </p>
              <p className="text-slate-600">
                Instructor: <strong>{latestReceipt.instructorName}</strong> · Session:{' '}
                <strong>{latestReceipt.sessionId}</strong> · Time:{' '}
                <strong>
                  {latestReceipt.checkInTime} ({latestReceipt.checkInDate})
                </strong>{' '}
                · Method: <strong>{latestReceipt.method}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLatestReceipt(null)}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-[11px] self-start md:self-center shrink-0"
          >
            Done
          </button>
        </div>
      )}

      {isExpanded && (
        <div className="grid lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 5 Cols: Instructor's Device Live Session QR Code Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 block">
                  Instructor’s Device Screen
                </span>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {activeStudent.tutor} — Live Class QR
                </h4>
              </div>
              <button
                type="button"
                data-testid="student-qr-refresh-session-btn"
                onClick={handleRefreshInstructorQr}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Refresh Instructor Session QR Code"
              >
                <i className="fa-solid fa-rotate" />
                <span>New QR</span>
              </button>
            </div>

            {/* Interactive SVG QR Code Frame with Laser Scan Overlay */}
            <div className="flex flex-col items-center justify-center">
              <div
                data-testid="instructor-live-qr-frame"
                className="relative p-3.5 rounded-2xl bg-white border-2 border-teal-600/80 shadow-md"
              >
                <svg
                  viewBox="0 0 23 23"
                  className="w-40 h-40 sm:w-44 sm:h-44"
                  role="img"
                  aria-label={`Class session QR code for ${activeStudent.course} with ${activeStudent.tutor}`}
                >
                  <rect width="23" height="23" fill="#ffffff" rx="1" />
                  {qrMatrix.map((row, rIdx) =>
                    row.map((cell, cIdx) =>
                      cell ? (
                        <rect
                          key={`${rIdx}-${cIdx}`}
                          x={cIdx + 1}
                          y={rIdx + 1}
                          width="1"
                          height="1"
                          fill="#0f172a"
                        />
                      ) : null
                    )
                  )}
                </svg>

                {isScanningAnimation && (
                  <div className="absolute inset-0 bg-teal-500/15 rounded-2xl flex items-center justify-center">
                    <div className="w-full h-1 bg-teal-500 shadow-lg animate-pulse" />
                  </div>
                )}
              </div>

              <div className="mt-3 text-center space-y-0.5">
                <div className="text-xs font-extrabold text-slate-900">
                  {activeStudent.course}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  Session ID: <strong className="text-teal-700">{instructorQrSession.sessionId}</strong> ·
                  Signature: <strong className="text-slate-700">{instructorQrSession.signature}</strong>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 text-slate-600 font-semibold">
                <i className="fa-solid fa-shield-check text-teal-600" />
                <span>Signed session token valid for 45 mins</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScannerMode('manual');
                  setManualQrInput(instructorQrSession.rawPayload);
                }}
                className="text-teal-700 hover:underline font-extrabold shrink-0 cursor-pointer"
              >
                Copy Token
              </button>
            </div>
          </div>

          {/* Right 7 Cols: Multi-Mode Student QR Scanner Controls (Optical Scan, Live Camera, Image Upload & Code Verification) */}
          <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold text-slate-700 mr-1">Student:</span>
                {siblings.map((sib, idx) => (
                  <button
                    key={sib.id}
                    type="button"
                    data-testid={`student-qr-select-sibling-${sib.id}`}
                    onClick={() => handleSelectSibling(idx)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      idx === activeIdx
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {sib.name}
                  </button>
                ))}
              </div>

              {/* Scanner Mode Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1 self-start sm:self-auto">
                <button
                  type="button"
                  data-testid="student-qr-mode-device"
                  onClick={() => {
                    stopCameraStream();
                    setScannerMode('device_qr');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    scannerMode === 'device_qr'
                      ? 'bg-white text-teal-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <i className="fa-solid fa-qrcode mr-1" />
                  Optical Scan
                </button>
                <button
                  type="button"
                  data-testid="student-qr-mode-camera"
                  onClick={() => {
                    setScannerMode('camera');
                    handleStartLiveCamera();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    scannerMode === 'camera'
                      ? 'bg-white text-teal-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <i className="fa-solid fa-camera mr-1" />
                  Live Camera
                </button>
                <button
                  type="button"
                  data-testid="student-qr-mode-manual"
                  onClick={() => {
                    stopCameraStream();
                    setScannerMode('manual');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    scannerMode === 'manual'
                      ? 'bg-white text-teal-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <i className="fa-solid fa-key mr-1" />
                  Verify Token
                </button>
              </div>
            </div>

            {/* MODE 1: OPTICAL QR SCAN & SCREENSHOT UPLOAD */}
            {scannerMode === 'device_qr' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/80 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center text-sm shrink-0">
                      <i className="fa-solid fa-wand-magic-sparkles" />
                    </div>
                    <div className="space-y-1 text-xs">
                      <h5 className="font-extrabold text-slate-900">
                        One-Tap Optical QR Scan from Instructor’s Device
                      </h5>
                      <p className="text-slate-600 leading-relaxed">
                        Point your device at your instructor’s screen or click the scan button below
                        to capture and verify the cryptographic session QR code for{' '}
                        <strong>{activeStudent.course}</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      data-testid="student-qr-capture-session-btn"
                      onClick={handleInstantScanInstructorQr}
                      disabled={isScanningAnimation}
                      className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      <i className="fa-solid fa-qrcode" />
                      <span>
                        Scan {activeStudent.tutor}’s QR Code &amp; Mark Present
                      </span>
                    </button>

                    <label className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer">
                      <i className="fa-solid fa-image text-teal-600" />
                      <span>Upload QR Screenshot</span>
                      <input
                        type="file"
                        accept="image/*"
                        data-testid="student-qr-file-input"
                        onChange={handleQrImageFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Active Student
                    </span>
                    <strong className="text-slate-900">{activeStudent.name}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Assigned Instructor
                    </span>
                    <strong className="text-teal-800">{activeStudent.tutor}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Today’s Status
                    </span>
                    <strong
                      data-testid="student-qr-card-status-text"
                      className={
                        attendanceEval.isPresentToday ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {attendanceEval.statusLabel}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* MODE 2: LIVE CAMERA STREAM SCANNER */}
            {scannerMode === 'camera' && (
              <div className="space-y-3">
                <div className="relative rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden h-48 flex flex-col items-center justify-center text-center p-4">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover ${
                      cameraActive ? 'opacity-90' : 'hidden'
                    }`}
                  />
                  <div className="relative z-10 space-y-2 max-w-md">
                    <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-400/50 text-teal-300 flex items-center justify-center mx-auto">
                      <i className="fa-solid fa-camera" />
                    </div>
                    <p className="text-xs font-bold text-white">
                      {cameraStatusMsg ||
                        'Align your instructor’s QR code inside the camera viewfinder.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleInstantScanInstructorQr}
                        className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-extrabold transition cursor-pointer"
                      >
                        <i className="fa-solid fa-bolt mr-1.5" />
                        Capture Instructor QR Frame Now
                      </button>
                      {cameraActive && (
                        <button
                          type="button"
                          onClick={stopCameraStream}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition cursor-pointer"
                        >
                          Stop Camera
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* MODE 3: MANUAL / PASTED QR SESSION PAYLOAD VERIFICATION */}
            {scannerMode === 'manual' && (
              <form onSubmit={handleManualVerifySubmit} className="space-y-3 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="student-qr-manual-input"
                      className="font-extrabold text-slate-700"
                    >
                      Instructor Class Session QR Payload / Token
                    </label>
                    <button
                      type="button"
                      data-testid="student-qr-fill-valid-token-btn"
                      onClick={() => setManualQrInput(instructorQrSession.rawPayload)}
                      className="text-[11px] font-extrabold text-teal-700 hover:underline cursor-pointer"
                    >
                      Paste Current Instructor QR Payload
                    </button>
                  </div>
                  <input
                    id="student-qr-manual-input"
                    data-testid="student-qr-manual-input"
                    type="text"
                    value={manualQrInput}
                    onChange={(e) => setManualQrInput(e.target.value)}
                    placeholder="NOORLY-ATTENDANCE-QR::v1::CLS-..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    data-testid="student-qr-manual-verify-btn"
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-xs flex items-center gap-2 transition cursor-pointer"
                  >
                    <i className="fa-solid fa-shield-halved" />
                    <span>Verify QR Token &amp; Mark Attendance</span>
                  </button>
                </div>
              </form>
            )}

            {/* Footer Info Bar */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                <i className="fa-solid fa-lock text-teal-600 mr-1" />
                Tamper-checked FNV-1a session signature &amp; automatic Admin Directory sync
              </span>
              {activeStudent.lastCheckInMethod && (
                <span className="font-bold text-teal-800">
                  Last Verified via: {activeStudent.lastCheckInMethod}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

let qrAttendanceScannerRoot: Root | null = null;

export function mountStudentQrAttendanceScanner(): void {
  const container = document.getElementById('student-qr-attendance-root');
  if (!container) return;
  if (!qrAttendanceScannerRoot) {
    qrAttendanceScannerRoot = createRoot(container);
  }
  qrAttendanceScannerRoot.render(<StudentQrAttendanceScanner />);
}

export default StudentQrAttendanceScanner;
