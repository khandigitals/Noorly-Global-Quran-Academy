import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  SubscriptionFeeSystemState,
  getSubscriptionFeeState,
  subscribeSubscriptionFeeState,
  getActivePortalStudentId,
  getStudentSubscription,
  runAutoLockEvaluationPass,
  attemptStudentJoinClass,
  attemptTeacherStartClass,
  verifyPreMountVideoRoom,
  endActiveClassAndInvalidateToken,
  completeInstantOnlinePayment,
  submitStudentManualBankSlip,
  approveStudentManualBankSlip,
  closeInvoiceModal,
  openInvoiceReceiptForRecord,
  updateWhatsAppAutomationConfig,
  dispatchWhatsAppFeeReminder,
  adminExtendStudentGracePeriod,
  adminTogglePauseStudentSubscription,
  adminForceStudentSubscriptionStatus,
  resetSampleTestSubscriptions,
  getReminderQueueForAdmin,
  getDashboardKpisForAdmin,
  exportFeeSystemJsonBackup,
  importFeeSystemJsonBackup,
  syncFeeSystemToFirestore,
} from '../services/subscriptionFeeService';
import {
  StudentSubscriptionRecord,
  SubscriptionStatus,
  PaymentMethodType,
  ReminderStage,
  canStudentJoinLiveClass,
  canTeacherStartLiveClass,
  maskPhoneNumberForTeacher,
  maskEmailForTeacher,
} from '../utils/subscriptionFeeEngine';
import { detectTeacherVideoRoomEarlyJoinAndNotifyStudent } from '../services/teacherAttendancePayrollService';

const CLOUD_FUNCTION_CRON_SNIPPET = `/**
 * READY-TO-DEPLOY FIREBASE CLOUD FUNCTION / NODE CRON
 * Automated Monthly WhatsApp Fee Reminders & Strict Auto-Lock Evaluator
 * Schedule: Every day at 09:00 UTC ("0 9 * * *")
 */
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();
const db = admin.firestore();

export const automatedQuranAcademyFeeCron = functions.pubsub
  .schedule('0 9 * * *')
  .timeZone('UTC')
  .onRun(async () => {
    const snap = await db.doc('academy_state/fee_control_v1').get();
    if (!snap.exists) return null;

    const payload = JSON.parse(snap.data()?.payloadJson || '{}');
    const subscriptions = payload.subscriptions || [];
    const waConfig = payload.whatsappConfig || {};
    const now = new Date();

    for (const sub of subscriptions) {
      // 1. Auto-Lock Evaluation
      const dueMs = new Date(sub.nextDueDate).getTime();
      const graceEndMs = dueMs + (sub.gracePeriodDays || 0) * 86400000;
      if (sub.status === 'TRIAL_ACTIVE' && (new Date(sub.trialEndDate).getTime() <= now.getTime() || sub.trialClassesRemaining <= 0)) {
        sub.status = 'TRIAL_EXPIRED';
      } else if ((sub.status === 'ACTIVE_PAID' || sub.status === 'GRACE_PERIOD') && now.getTime() > graceEndMs) {
        sub.status = 'LOCKED_UNPAID';
      }

      // 2. Determine Reminder Stage (3 Days Before, On Due Date, 1 Day Overdue)
      const diffDays = Math.ceil((dueMs - now.getTime()) / 86400000);
      let stage: string | null = null;
      if (diffDays <= -1) stage = 'OVERDUE_1_DAY_LOCKED';
      else if (diffDays === 0) stage = 'DUE_TODAY';
      else if (diffDays > 0 && diffDays <= 3) stage = 'DUE_IN_3_DAYS';

      const cycleKey = String(sub.nextDueDate).slice(0, 7);
      const alreadySent = (sub.reminderLog || []).some(
        (r: { billingCycleKey: string; stage: string }) => r.billingCycleKey === cycleKey && r.stage === stage
      );

      if (stage && !alreadySent && waConfig.autoRemindersEnabled && waConfig.whatsappApiUrl) {
        await fetch(waConfig.whatsappApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: waConfig.apiToken,
            to: sub.guardianPhone,
            from: waConfig.senderNumber,
            studentId: sub.studentId,
            stage,
            body: \`Assalamu Alaikum! Fee reminder (\${stage}) for \${sub.studentName}: $\${sub.monthlyFee} USD due on \${sub.nextDueDate.slice(0, 10)}.\`
          })
        });
        sub.reminderLog.unshift({
          id: 'CRON-' + Date.now(),
          studentId: sub.studentId,
          studentName: sub.studentName,
          stage,
          billingCycleKey: cycleKey,
          sentAtIso: now.toISOString(),
          channel: 'WHATSAPP_API',
          messageText: 'Automated daily cron WhatsApp reminder dispatched.'
        });
      }
    }

    await db.doc('academy_state/fee_control_v1').set({
      payloadJson: JSON.stringify(payload),
      updatedAt: now.toISOString()
    }, { merge: true });

    return null;
  });`;

function formatBadgeColor(status: SubscriptionStatus): string {
  switch (status) {
    case 'ACTIVE_PAID':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'TRIAL_ACTIVE':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'GRACE_PERIOD':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case 'TRIAL_EXPIRED':
    case 'LOCKED_UNPAID':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40';
    case 'PAUSED':
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
  }
}

function showAppToast(msg: string, type: 'success' | 'error' | 'info' = 'info'): void {
  const win = window as unknown as {
    showToast?: (m: string, t?: string) => void;
  };
  if (typeof win.showToast === 'function') {
    win.showToast(msg, type);
  }
}

function ensurePortalHost(hostId: string, parentSelector: string, prepend = true): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(hostId);
  if (el) return el;
  const parent = document.querySelector(parentSelector);
  if (!parent) return null;
  el = document.createElement('div');
  el.id = hostId;
  if (prepend && parent.firstChild) {
    parent.insertBefore(el, parent.firstChild);
  } else {
    parent.appendChild(el);
  }
  return el;
}

export const SubscriptionFeeControlCenter: React.FC = () => {
  const [sysState, setSysState] = useState<SubscriptionFeeSystemState>(() => getSubscriptionFeeState());
  const [activeStudentId, setActiveStudentId] = useState<string>(() => getActivePortalStudentId());

  // Payment modal state
  const [paymentModalStudentId, setPaymentModalStudentId] = useState<string | null>(null);
  const [paymentTab, setPaymentTab] = useState<'ONLINE_INSTANT' | 'MANUAL_SLIP'>('ONLINE_INSTANT');
  const [selectedGateway, setSelectedGateway] = useState<PaymentMethodType>('STRIPE_CARD');
  const [manualReferenceNo, setManualReferenceNo] = useState<string>('');
  const [manualSlipFileName, setManualSlipFileName] = useState<string>('');

  // Admin dashboard filter & sub-tab state
  const [adminFeeFilter, setAdminFeeFilter] = useState<'ALL' | 'PAID' | 'DUE_SOON' | 'TRIAL_EXPIRING' | 'LOCKED'>('ALL');
  const [adminSubTab, setAdminSubTab] = useState<'STUDENT_TABLE' | 'WHATSAPP_AUTOMATION' | 'VERIFIED_PAYROLL' | 'SECURITY_AUDIT'>('STUDENT_TABLE');
  const [showCronModal, setShowCronModal] = useState<boolean>(false);
  const [whatsappFeedback, setWhatsappFeedback] = useState<string | null>(null);
  const [importJsonModalOpen, setImportJsonModalOpen] = useState<boolean>(false);
  const [importJsonText, setImportJsonText] = useState<string>('');

  // Portal mounts
  const [studentPortalHost, setStudentPortalHost] = useState<HTMLElement | null>(null);
  const [teacherPortalHost, setTeacherPortalHost] = useState<HTMLElement | null>(null);
  const [adminPortalHost, setAdminPortalHost] = useState<HTMLElement | null>(null);
  const [studioPortalHost, setStudioPortalHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const unsub = subscribeSubscriptionFeeState((next) => {
      setSysState({ ...next });
    });

    const mountHosts = () => {
      setStudentPortalHost(ensurePortalHost('student-subscription-lock-root', '#portal-view-student', true));
      setTeacherPortalHost(ensurePortalHost('teacher-portal-security-root', '#portal-view-teacher', true));
      setAdminPortalHost(ensurePortalHost('admin-fee-control-dashboard-root', '#admin-unlocked-workspace', true));
      setStudioPortalHost(ensurePortalHost('studio-premount-security-root', '#studio-view-classroom', true));
    };

    mountHosts();
    const pollId = window.setInterval(mountHosts, 600);

    const win = window as unknown as Record<string, unknown>;
    const originalSwitchStudent = win.switchStudentProfile as ((id: string) => void) | undefined;
    win.switchStudentProfile = (studentId: string) => {
      if (win.appState && typeof win.appState === 'object') {
        (win.appState as { activeStudent?: string }).activeStudent = studentId;
      }
      if (typeof originalSwitchStudent === 'function') {
        originalSwitchStudent(studentId);
      }
      runAutoLockEvaluationPass(new Date());
      setActiveStudentId(studentId);
    };

    win.openStudentFeePaymentModal = (studentId?: string) => {
      const target = studentId || getActivePortalStudentId();
      setPaymentModalStudentId(target);
      setPaymentTab('ONLINE_INSTANT');
    };

    const origToggleCam = win.toggleRealWebRtcCamera as (() => Promise<void>) | undefined;
    if (typeof origToggleCam === 'function' && !win.__webrtcFeeGuardInstalled) {
      win.__webrtcFeeGuardInstalled = true;
      win.toggleRealWebRtcCamera = async () => {
        const check = verifyPreMountVideoRoom();
        if (!check.allowed) {
          showAppToast(check.blockReason || 'Classes Locked — Fee Required', 'error');
          setPaymentModalStudentId(check.subscription.studentId);
          return;
        }
        return origToggleCam();
      };
    }

    return () => {
      unsub();
      window.clearInterval(pollId);
    };
  }, []);

  // Also enforce DOM-level hard lock on legacy student Join Class button & teacher contact masking
  useEffect(() => {
    const activeSub = getStudentSubscription(activeStudentId);
    const allowed = canStudentJoinLiveClass(activeSub);

    const legacyJoinBtns = document.querySelectorAll<HTMLButtonElement>(
      '#portal-view-student button[onclick*="switchTab(\'studio\')"]'
    );
    legacyJoinBtns.forEach((btn) => {
      if (!allowed) {
        btn.disabled = true;
        btn.classList.add('opacity-50', 'cursor-not-allowed', 'bg-rose-900', 'text-rose-200');
        btn.innerHTML = `<i class="fa-solid fa-lock mr-1.5"></i> Classes Locked — Fee Required`;
      } else {
        btn.disabled = false;
        btn.classList.remove('opacity-50', 'cursor-not-allowed', 'bg-rose-900', 'text-rose-200');
        btn.innerHTML = `<i class="fa-solid fa-video mr-1.5"></i> Join Class (Verified)`;
      }
    });

    const teacherRosterBody = document.getElementById('teacher-student-roster-body');
    if (teacherRosterBody) {
      const rows = teacherRosterBody.querySelectorAll('tr');
      rows.forEach((row) => {
        const html = row.innerHTML;
        const matchedSub = sysState.subscriptions.find(
          (s) =>
            html.toLowerCase().includes(s.studentId.toLowerCase()) ||
            html.toLowerCase().includes(s.studentName.split(' ')[0].toLowerCase())
        );
        if (matchedSub) {
          const teacherAllowed = canTeacherStartLiveClass(matchedSub);
          const btns = row.querySelectorAll('button');
          btns.forEach((b) => {
            if (b.textContent?.includes('Start Sabaq') || b.textContent?.includes('LOCKED')) {
              if (!teacherAllowed) {
                b.disabled = true;
                b.className =
                  'px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-400 border border-rose-500/40 text-[10px] font-bold cursor-not-allowed';
                b.innerHTML = `<i class="fa-solid fa-ban mr-1"></i> LOCKED — UNPAID STUDENT`;
                b.onclick = (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  attemptTeacherStartClass(matchedSub.studentId);
                  showAppToast(
                    `Locked: Cannot start class for unpaid student ${matchedSub.studentName}.`,
                    'error'
                  );
                };
              } else {
                b.disabled = false;
                b.className =
                  'px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold hover:bg-emerald-500 hover:text-slate-950 transition';
                b.innerHTML = `<i class="fa-solid fa-video mr-1"></i> Start Verified Class`;
                b.onclick = (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleTeacherStartClass(matchedSub.studentId);
                };
              }
            }
          });
        }
      });
    }
  }, [activeStudentId, sysState]);

  const activeSub = getStudentSubscription(activeStudentId);
  const studentCanJoin = canStudentJoinLiveClass(activeSub);
  const activeToken = sysState.activeTokens[activeSub.studentId] || null;
  const kpis = getDashboardKpisForAdmin();
  const reminderQueue = getReminderQueueForAdmin();

  const handleSelectActiveStudent = (studentId: string) => {
    const win = window as unknown as {
      switchStudentProfile?: (id: string) => void;
    };
    if (typeof win.switchStudentProfile === 'function') {
      win.switchStudentProfile(studentId);
    }
    runAutoLockEvaluationPass(new Date());
    setActiveStudentId(studentId);
  };

  const handleStudentJoinLiveClass = (studentId: string) => {
    const res = attemptStudentJoinClass(studentId);
    if (!res.allowed) {
      showAppToast(res.errorReason || 'Classes Locked — Fee Required', 'error');
      setPaymentModalStudentId(studentId);
      return;
    }
    showAppToast(
      `One-Time Session Token ${res.token?.roomToken} issued! Entering classroom...`,
      'success'
    );
    const win = window as unknown as { switchTab?: (t: string) => void };
    if (typeof win.switchTab === 'function') {
      win.switchTab('studio');
    }
  };

  const handleTeacherStartClass = (studentId: string) => {
    const res = attemptTeacherStartClass(studentId);
    if (!res.allowed) {
      showAppToast(res.errorReason || 'LOCKED — UNPAID STUDENT', 'error');
      return;
    }
    handleSelectActiveStudent(studentId);
    const earlyCheck = detectTeacherVideoRoomEarlyJoinAndNotifyStudent({
      studentId,
      joinedAtMs: Date.now(),
      minEarlyMinutesThreshold: 5,
    });
    if (earlyCheck.detectedEarlyJoin) {
      showAppToast(earlyCheck.message, 'success');
    } else {
      showAppToast(
        `Verified One-Time Room Token (${res.token?.roomToken}) created for ${res.subscription.studentName}.`,
        'success'
      );
    }
    const win = window as unknown as { switchTab?: (t: string) => void };
    if (typeof win.switchTab === 'function') {
      win.switchTab('studio');
    }
  };

  const handleEndClassSession = (studentId: string) => {
    const res = endActiveClassAndInvalidateToken(studentId, 30);
    showAppToast(
      `Class ended. Token ${res.invalidatedToken.roomToken} invalidated & 30m credited to verified teacher payroll.`,
      'info'
    );
  };

  const handleCompleteInstantPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalStudentId) return;
    const res = completeInstantOnlinePayment(paymentModalStudentId, selectedGateway);
    setPaymentModalStudentId(null);
    showAppToast(
      `Payment Verified! ${res.updatedSubscription.studentName} unlocked until ${res.updatedSubscription.nextDueDate.slice(
        0,
        10
      )}. Receipt ${res.receipt.receiptId} generated.`,
      'success'
    );
  };

  const handleManualSlipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setManualSlipFileName(file.name);
  };

  const handleManualSlipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalStudentId) return;
    const ref = manualReferenceNo.trim() || `BANK-REF-${Date.now().toString(36).toUpperCase()}`;
    const fileName = manualSlipFileName || 'bank-transfer-receipt.png';
    const updated = submitStudentManualBankSlip(paymentModalStudentId, ref, fileName);
    setManualReferenceNo('');
    setManualSlipFileName('');
    setPaymentModalStudentId(null);
    showAppToast(
      `Bank Slip (${ref}) submitted for ${updated.studentName}. Status: Payment Under Review.`,
      'info'
    );
  };

  const handleAdminApproveManualSlip = (studentId: string) => {
    const res = approveStudentManualBankSlip(studentId);
    showAppToast(
      `Approved & Unlocked! ${res.updatedSubscription.studentName} extended +30 days. Receipt ${res.receipt.receiptId} & WhatsApp confirmation triggered.`,
      'success'
    );
  };

  const handleAdminQuickRecordPayment = (studentId: string) => {
    const res = completeInstantOnlinePayment(
      studentId,
      'ADMIN_RECORDED',
      `ADMIN-DIRECT-${Date.now().toString(36).toUpperCase()}`
    );
    showAppToast(
      `Payment recorded & ${res.updatedSubscription.studentName} unlocked (+30 days)! Receipt ${res.receipt.receiptId} generated.`,
      'success'
    );
  };

  const handleSendWhatsAppReminder = async (
    studentId: string,
    stage: ReminderStage,
    channel: 'WHATSAPP_API' | 'WHATSAPP_WEB'
  ) => {
    const res = await dispatchWhatsAppFeeReminder(studentId, stage, channel);
    if (res.duplicateBlocked) {
      const msg = `Duplicate-Send Protection: ${stage} reminder already sent this billing cycle.`;
      setWhatsappFeedback(msg);
      showAppToast(msg, 'info');
      return;
    }
    const msg =
      channel === 'WHATSAPP_API'
        ? `WhatsApp API Reminder (${stage}) dispatched & logged!`
        : `Bilingual WhatsApp message prepared & logged for ${studentId}.`;
    setWhatsappFeedback(msg);
    showAppToast(msg, 'success');
  };

  const filteredSubscriptions = sysState.subscriptions.filter((sub) => {
    const nowMs = Date.now();
    const dueMs = new Date(sub.nextDueDate).getTime();
    const diffDays = (dueMs - nowMs) / (1000 * 60 * 60 * 24);
    const trialEndMs = new Date(sub.trialEndDate).getTime();
    const trialHoursLeft = (trialEndMs - nowMs) / (1000 * 60 * 60);

    if (adminFeeFilter === 'PAID') return sub.status === 'ACTIVE_PAID';
    if (adminFeeFilter === 'DUE_SOON') {
      return (sub.status === 'ACTIVE_PAID' || sub.status === 'GRACE_PERIOD') && diffDays <= 3;
    }
    if (adminFeeFilter === 'TRIAL_EXPIRING') {
      return (
        sub.status === 'TRIAL_ACTIVE' &&
        (trialHoursLeft <= 48 || sub.trialClassesRemaining <= 1)
      );
    }
    if (adminFeeFilter === 'LOCKED') {
      return (
        sub.status === 'LOCKED_UNPAID' ||
        sub.status === 'TRIAL_EXPIRED' ||
        sub.status === 'PAUSED'
      );
    }
    return true;
  });

  // 1. STUDENT PORTAL HARD LOCK & SUBSCRIPTION ENGINE BAR
  const renderStudentPortalModule = () => (
    <div
      data-testid="student-subscription-module"
      className="mb-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-700 dark:text-amber-400 block">
            Strict Subscription & Trial State Machine
          </span>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Student Fee & Classroom Access Gate
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Test Sample Student States:
          </span>
          {sysState.subscriptions.map((sub) => {
            const isSelected = sub.studentId === activeSub.studentId;
            return (
              <button
                key={sub.studentId}
                type="button"
                data-testid={`switch-sample-student-${sub.studentId}`}
                onClick={() => handleSelectActiveStudent(sub.studentId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-emerald-700 text-white border-emerald-600 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
                }`}
              >
                <span>{sub.studentName}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] border ${formatBadgeColor(sub.status)}`}>
                  {sub.status}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!studentCanJoin && (
        <div
          data-testid="student-hard-lock-banner"
          className="mb-6 rounded-2xl border-2 border-rose-500 bg-rose-500/10 dark:bg-rose-950/50 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-lg">
              <i className="fa-solid fa-lock text-xl"></i>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base sm:text-lg font-extrabold text-rose-800 dark:text-rose-200">
                  Classes Locked — Fee Required
                </h4>
                <span className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold uppercase tracking-wider">
                  {activeSub.status}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300 mt-1">
                Live video classroom access and 1-on-1 teacher sessions are automatically locked for{' '}
                <strong>{activeSub.studentName}</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-xs font-bold text-rose-900 dark:text-rose-200">
                <span>
                  Exact Due Amount: ${activeSub.monthlyFee} {activeSub.currency}
                </span>
                <span>•</span>
                <span>
                  Expiry / Due Date:{' '}
                  {activeSub.status === 'TRIAL_EXPIRED'
                    ? activeSub.trialEndDate.slice(0, 10)
                    : activeSub.nextDueDate.slice(0, 10)}
                </span>
                {activeSub.pendingManualSubmission &&
                  activeSub.pendingManualSubmission.status === 'UNDER_REVIEW' && (
                    <span className="px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                      Payment Under Review (Ref: {activeSub.pendingManualSubmission.referenceNo})
                    </span>
                  )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              type="button"
              data-testid="student-pay-fee-now-btn"
              onClick={() => {
                setPaymentModalStudentId(activeSub.studentId);
                setPaymentTab('ONLINE_INSTANT');
              }}
              className="w-full md:w-auto px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs sm:text-sm shadow-lg transition flex items-center justify-center gap-2"
            >
              <i className="fa-solid fa-bolt"></i>
              <span>
                Pay Fee Now (${activeSub.monthlyFee} {activeSub.currency})
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
          <div className="text-[11px] font-bold uppercase text-slate-400">Student & Plan</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
            {activeSub.studentName}
          </div>
          <div className="text-xs text-emerald-700 dark:text-amber-400 font-semibold mt-0.5">
            {activeSub.planName}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
          <div className="text-[11px] font-bold uppercase text-slate-400">Subscription Status</div>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              data-testid="student-current-status-badge"
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${formatBadgeColor(
                activeSub.status
              )}`}
            >
              {activeSub.status}
            </span>
          </div>
          {activeSub.status === 'TRIAL_ACTIVE' && (
            <div className="text-[11px] text-amber-600 dark:text-amber-300 font-semibold mt-1.5">
              Trial Left: {activeSub.trialClassesRemaining} class(es) • Ends{' '}
              {activeSub.trialEndDate.slice(0, 10)}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
          <div className="text-[11px] font-bold uppercase text-slate-400">Monthly Fee & Next Due</div>
          <div className="text-base font-extrabold text-slate-900 dark:text-white mt-1">
            ${activeSub.monthlyFee} {activeSub.currency}{' '}
            <span className="text-xs font-normal text-slate-500">/ month</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Next Due:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {activeSub.nextDueDate.slice(0, 10)}
            </strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-2">
          <button
            type="button"
            data-testid="student-verified-join-class-btn"
            disabled={!studentCanJoin}
            onClick={() => handleStudentJoinLiveClass(activeSub.studentId)}
            className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
              studentCanJoin
                ? 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-md'
                : 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-500 cursor-not-allowed border border-slate-400/30'
            }`}
          >
            <i className={`fa-solid ${studentCanJoin ? 'fa-video' : 'fa-lock'}`}></i>
            <span>
              {studentCanJoin ? 'Join Class (Verified Token)' : 'Join Class Disabled (Locked)'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPaymentModalStudentId(activeSub.studentId);
                setPaymentTab('ONLINE_INSTANT');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold transition"
            >
              Pay / Renew Fee
            </button>
            {activeSub.paymentHistory.length > 0 && (
              <button
                type="button"
                data-testid="student-view-latest-receipt-btn"
                onClick={() => openInvoiceReceiptForRecord(activeSub.studentId)}
                className="py-1.5 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold hover:opacity-90 transition"
              >
                <i className="fa-solid fa-receipt mr-1"></i>Receipt
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // 2. TEACHER PORTAL ANTI-BYPASS & ANTI-POACHING GUARD
  const renderTeacherPortalModule = () => {
    const totalVerifiedPayout = sysState.verifiedPayrollSessions.reduce(
      (acc, s) => acc + s.verifiedPayoutUSD,
      0
    );

    return (
      <div
        data-testid="teacher-anti-bypass-module"
        className="mb-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider">
                Anti-Bypass & Anti-Poaching Security Active
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold uppercase tracking-wider">
                Contact Privacy Masking ON
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1">
              Teacher Assigned Students — Strict Fee Lock & One-Time Session Tokens
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Teachers cannot override fee status, view student phone/email contacts, or start classes for unpaid students. Only token-verified classes count toward monthly salary.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-950/90 border border-emerald-700/50 text-white flex items-center gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                Verified Token Payroll Ledger
              </div>
              <div className="text-lg font-extrabold text-amber-400">
                ${totalVerifiedPayout.toFixed(2)} USD{' '}
                <span className="text-xs font-normal text-emerald-200">
                  ({sysState.verifiedPayrollSessions.length} verified sessions)
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-3">Student & Plan</th>
                <th className="py-3 px-3">Masked Contact (Anti-Poaching)</th>
                <th className="py-3 px-3">Fee Status</th>
                <th className="py-3 px-3">Active 1-Time Room Token</th>
                <th className="py-3 px-3 text-right">Teacher Classroom Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800 text-xs sm:text-sm">
              {sysState.subscriptions.map((sub) => {
                const canStart = canTeacherStartLiveClass(sub);
                const stuToken = sysState.activeTokens[sub.studentId];
                const maskedPhone = maskPhoneNumberForTeacher(sub.guardianPhone);
                const maskedMail = maskEmailForTeacher(sub.guardianEmail);

                return (
                  <tr key={sub.studentId} data-testid={`teacher-roster-row-${sub.studentId}`}>
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">{sub.studentName}</div>
                      <div className="text-xs text-slate-500">{sub.planName}</div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div
                        data-testid={`teacher-masked-phone-${sub.studentId}`}
                        className="font-mono text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
                      >
                        <i className="fa-solid fa-user-shield text-emerald-600 dark:text-amber-400"></i>
                        <span>{maskedPhone}</span>
                      </div>
                      <div
                        data-testid={`teacher-masked-email-${sub.studentId}`}
                        className="font-mono text-[11px] text-slate-400"
                      >
                        {maskedMail}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      {canStart ? (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${formatBadgeColor(
                            sub.status
                          )}`}
                        >
                          {sub.status}
                        </span>
                      ) : (
                        <span
                          data-testid={`teacher-locked-badge-${sub.studentId}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-600 text-white shadow-sm"
                        >
                          <i className="fa-solid fa-lock"></i>
                          <span>LOCKED — UNPAID STUDENT</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3">
                      {stuToken && stuToken.status === 'ACTIVE' ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            {stuToken.roomToken}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleEndClassSession(sub.studentId)}
                            className="text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            End & Invalidate
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No active session token</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <button
                        type="button"
                        data-testid={`teacher-start-class-btn-${sub.studentId}`}
                        disabled={!canStart}
                        onClick={() => handleTeacherStartClass(sub.studentId)}
                        className={`px-4 py-2 rounded-xl font-bold text-xs transition inline-flex items-center gap-2 ${
                          canStart
                            ? 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-sm'
                            : 'bg-rose-500/15 text-rose-500 border border-rose-500/30 cursor-not-allowed opacity-75'
                        }`}
                      >
                        <i className={`fa-solid ${canStart ? 'fa-video' : 'fa-ban'}`}></i>
                        <span>{canStart ? 'Start Class' : 'Start Class (Locked)'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // 3. LIVE CLASSROOM STUDIO PRE-MOUNT SECURITY GATE & ONE-TIME SESSION TOKEN BAR
  const renderStudioPreMountGate = () => (
    <div className="mb-4">
      {studentCanJoin ? (
        <div
          data-testid="studio-verified-token-bar"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-950/90 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-xs font-extrabold">
              <i className="fa-solid fa-key mr-1.5"></i>
              1-TIME TOKEN: {activeToken ? activeToken.roomToken : 'AUTO-ISSUE-READY'}
            </span>
            <span className="text-xs text-emerald-100">
              Student: <strong>{activeSub.studentName}</strong> ({activeSub.status})
            </span>
            {activeToken && (
              <span className="text-[11px] text-emerald-300/80">
                Expires:{' '}
                {new Date(activeToken.expiresAtIso).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="studio-end-class-invalidate-token-btn"
              onClick={() => handleEndClassSession(activeSub.studentId)}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-power-off"></i>
              <span>End Class & Invalidate Token</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="studio-hard-lock-overlay"
          className="rounded-3xl border-2 border-rose-500 bg-slate-950/95 text-white p-6 sm:p-8 mb-6 shadow-2xl"
        >
          <div className="max-w-2xl mx-auto text-center">
            <div className="w-16 h-16 rounded-2xl bg-rose-600/20 border border-rose-500 text-rose-400 flex items-center justify-center mx-auto mb-4">
              <i className="fa-solid fa-shield-halved text-3xl"></i>
            </div>
            <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold uppercase tracking-wider">
              Pre-Mount Security Gate — Video Room Blocked
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-3">
              Classes Locked — Fee Required for {activeSub.studentName}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 mt-2">
              Real-time fee verification blocked WebRTC room initialization because this student&apos;s subscription status is{' '}
              <strong className="text-rose-400">{activeSub.status}</strong>. Dynamic session tokens cannot be issued until the due fee of{' '}
              <strong>
                ${activeSub.monthlyFee} {activeSub.currency}
              </strong>{' '}
              is verified.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPaymentModalStudentId(activeSub.studentId);
                  setPaymentTab('ONLINE_INSTANT');
                }}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm shadow-lg transition flex items-center gap-2"
              >
                <i className="fa-solid fa-credit-card"></i>
                <span>
                  Pay Fee Now (${activeSub.monthlyFee} {activeSub.currency}) & Auto-Unlock
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectActiveStudent('zaid')}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition"
              >
                Switch to Active Paid Student (Zaid)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // 4 & 5. COMPLETE ADMIN FEE CONTROL DASHBOARD & WHATSAPP AUTOMATION MODULE
  const renderAdminFeeDashboardModule = () => (
    <div
      data-testid="admin-fee-control-dashboard"
      className="mb-10 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-5 sm:p-7 shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider">
              Airtight EdTech Fee & Security Architecture
            </span>
            <span className="text-[11px] text-slate-400">
              Auto-Lock Engine Checked:{' '}
              {new Date(sysState.lastEvaluatedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            Admin Fee Control, Anti-Bypass Audit & WhatsApp Automation Center
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              runAutoLockEvaluationPass(new Date());
              showAppToast(
                'Auto-Lock Status Evaluator executed across all student subscriptions.',
                'info'
              );
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-rotate"></i>
            <span>Run Auto-Lock Pass</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const json = exportFeeSystemJsonBackup();
              const blob = new Blob([json], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `noorly-fee-control-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
              showAppToast('Exported Fee Control JSON backup.', 'success');
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-download"></i>
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setImportJsonModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-upload"></i>
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const ok = await syncFeeSystemToFirestore();
              showAppToast(
                ok
                  ? 'Synced Fee Control state to Firebase Firestore (/academy_state/fee_control_v1).'
                  : 'Saved locally in localStorage (Sign in to sync with Firestore).',
                ok ? 'success' : 'info'
              );
            }}
            className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-cloud-arrow-up"></i>
            <span>Sync Firestore</span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetSampleTestSubscriptions();
              showAppToast(
                'Reset sample test states (1 Active Paid, 1 Expiring Trial, 1 Locked Unpaid).',
                'info'
              );
            }}
            className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition"
          >
            Reset Sample States
          </button>
        </div>
      </div>

      {/* 5 KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <div
          data-testid="kpi-total-collected"
          className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30"
        >
          <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
            Total Collected This Month
          </div>
          <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 mt-1">
            ${kpis.totalCollectedThisMonthUSD} USD
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
            Verified online & approved slips
          </div>
        </div>

        <div
          data-testid="kpi-pending-fees"
          className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30"
        >
          <div className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300">
            Pending Fees
          </div>
          <div className="text-2xl font-extrabold text-amber-800 dark:text-amber-200 mt-1">
            ${kpis.pendingFeesUSD} USD
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
            Awaiting payment or review
          </div>
        </div>

        <div
          data-testid="kpi-expiring-trials"
          className="p-4 rounded-2xl bg-sky-500/10 border border-sky-500/30"
        >
          <div className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300">
            Expiring Trials (Next 48h)
          </div>
          <div className="text-2xl font-extrabold text-sky-800 dark:text-sky-200 mt-1">
            {kpis.expiringTrialsNext48hCount}
          </div>
          <div className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
            Auto-locks on expiry / 0 classes
          </div>
        </div>

        <div
          data-testid="kpi-locked-students"
          className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30"
        >
          <div className="text-[11px] font-bold uppercase text-rose-700 dark:text-rose-300">
            Locked Students Count
          </div>
          <div className="text-2xl font-extrabold text-rose-800 dark:text-rose-200 mt-1">
            {kpis.lockedStudentsCount}
          </div>
          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
            Hard-locked in Student & Teacher portals
          </div>
        </div>

        <div
          data-testid="kpi-unauthorized-alerts"
          className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30"
        >
          <div className="text-[11px] font-bold uppercase text-purple-700 dark:text-purple-300">
            Unauthorized Access Alerts
          </div>
          <div className="text-2xl font-extrabold text-purple-800 dark:text-purple-200 mt-1">
            {kpis.unauthorizedAccessAlertsCount}
          </div>
          <div className="text-[11px] text-purple-600 dark:text-purple-400 mt-0.5">
            Blocked unpaid start/join attempts
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-6 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          data-testid="admin-tab-student-table"
          onClick={() => setAdminSubTab('STUDENT_TABLE')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminSubTab === 'STUDENT_TABLE'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-table-list mr-1.5"></i>
          Student Fee Control Table ({sysState.subscriptions.length})
        </button>

        <button
          type="button"
          data-testid="admin-tab-whatsapp-automation"
          onClick={() => setAdminSubTab('WHATSAPP_AUTOMATION')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminSubTab === 'WHATSAPP_AUTOMATION'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-brands fa-whatsapp mr-1.5"></i>
          WhatsApp Automation & Reminder Queue ({reminderQueue.length})
        </button>

        <button
          type="button"
          data-testid="admin-tab-verified-payroll"
          onClick={() => setAdminSubTab('VERIFIED_PAYROLL')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminSubTab === 'VERIFIED_PAYROLL'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-file-invoice-dollar mr-1.5"></i>
          Teacher Verified Sessions Report ({sysState.verifiedPayrollSessions.length})
        </button>

        <button
          type="button"
          data-testid="admin-tab-security-audit"
          onClick={() => setAdminSubTab('SECURITY_AUDIT')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminSubTab === 'SECURITY_AUDIT'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-shield-halved mr-1.5"></i>
          Security & Class Audit Log ({sysState.securityAuditLogs.length})
        </button>
      </div>

      {/* SUB-TAB 1: FILTERABLE STUDENT FEE TABLE */}
      {adminSubTab === 'STUDENT_TABLE' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'PAID', 'DUE_SOON', 'TRIAL_EXPIRING', 'LOCKED'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  data-testid={`admin-fee-filter-${filterKey}`}
                  onClick={() => setAdminFeeFilter(filterKey)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    adminFeeFilter === filterKey
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {filterKey.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500">
              Showing <strong>{filteredSubscriptions.length}</strong> of {sysState.subscriptions.length} students
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-3 px-3">Student & Teacher</th>
                  <th className="py-3 px-3">Plan & Fee</th>
                  <th className="py-3 px-3">Status & Trial Info</th>
                  <th className="py-3 px-3">Next Due & Grace</th>
                  <th className="py-3 px-3 text-right">Quick Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                {filteredSubscriptions.map((sub) => {
                  const hasSlipUnderReview =
                    sub.pendingManualSubmission &&
                    sub.pendingManualSubmission.status === 'UNDER_REVIEW';

                  return (
                    <tr key={sub.studentId} data-testid={`admin-fee-row-${sub.studentId}`}>
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">{sub.studentName}</div>
                        <div className="text-xs text-slate-500">
                          Teacher: {sub.assignedTeacherName} • WA: {sub.guardianPhone}
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          ${sub.monthlyFee} {sub.currency}/mo
                        </div>
                        <div className="text-xs text-slate-500">{sub.planName}</div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${formatBadgeColor(
                              sub.status
                            )}`}
                          >
                            {sub.status}
                          </span>
                          {hasSlipUnderReview && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                              Payment Under Review ({sub.pendingManualSubmission?.referenceNo})
                            </span>
                          )}
                        </div>
                        {sub.status === 'TRIAL_ACTIVE' && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                            {sub.trialClassesRemaining} trial class left • Ends{' '}
                            {sub.trialEndDate.slice(0, 10)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Due: {sub.nextDueDate.slice(0, 10)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Grace Period: {sub.gracePeriodDays} day(s)
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {hasSlipUnderReview && (
                            <button
                              type="button"
                              data-testid={`admin-approve-slip-btn-${sub.studentId}`}
                              onClick={() => handleAdminApproveManualSlip(sub.studentId)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shadow transition"
                            >
                              <i className="fa-solid fa-check-double mr-1"></i>
                              Approve & Unlock
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid={`admin-record-payment-btn-${sub.studentId}`}
                            onClick={() => handleAdminQuickRecordPayment(sub.studentId)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] transition"
                          >
                            Record Payment & Unlock
                          </button>

                          <button
                            type="button"
                            data-testid={`admin-send-reminder-btn-${sub.studentId}`}
                            onClick={() =>
                              handleSendWhatsAppReminder(sub.studentId, 'DUE_IN_3_DAYS', 'WHATSAPP_API')
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold text-[11px] transition"
                          >
                            <i className="fa-brands fa-whatsapp mr-1"></i>
                            Send Reminder
                          </button>

                          <button
                            type="button"
                            data-testid={`admin-extend-grace-btn-${sub.studentId}`}
                            onClick={() => {
                              const up = adminExtendStudentGracePeriod(sub.studentId, 3);
                              showAppToast(
                                `Extended grace period for ${up.studentName} to ${up.gracePeriodDays} days.`,
                                'info'
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-bold text-[11px] transition"
                          >
                            +3d Grace
                          </button>

                          <button
                            type="button"
                            data-testid={`admin-pause-sub-btn-${sub.studentId}`}
                            onClick={() => {
                              const up = adminTogglePauseStudentSubscription(sub.studentId);
                              showAppToast(
                                `${up.studentName} subscription status set to ${up.status}.`,
                                'info'
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold text-[11px] transition"
                          >
                            {sub.status === 'PAUSED' ? 'Resume' : 'Pause'}
                          </button>

                          {sub.status !== 'LOCKED_UNPAID' && (
                            <button
                              type="button"
                              data-testid={`admin-force-lock-btn-${sub.studentId}`}
                              onClick={() => {
                                adminForceStudentSubscriptionStatus(sub.studentId, 'LOCKED_UNPAID');
                                showAppToast(
                                  `Forced ${sub.studentName} to LOCKED_UNPAID for testing.`,
                                  'error'
                                );
                              }}
                              className="px-2 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 border border-rose-500/30 font-bold text-[11px] transition"
                            >
                              Lock
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: AUTOMATED MONTHLY WHATSAPP FEE REMINDERS (MODE A & MODE B) */}
      {adminSubTab === 'WHATSAPP_AUTOMATION' && (
        <div className="space-y-6">
          {whatsappFeedback && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between">
              <span>{whatsappFeedback}</span>
              <button
                type="button"
                onClick={() => setWhatsappFeedback(null)}
                className="text-xs underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Mode A: Full Auto API Mode Settings */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-amber-400">
                  Mode A — Full Auto API Mode (Webhook / WhatsApp Business Cloud API / UltraMsg)
                </span>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Automated WhatsApp Cloud Gateway & Scheduled Triggers
                </h4>
                <p className="text-xs text-slate-500">
                  Automatically dispatches reminders 3 days before due date, on due date, 1 day overdue, and upon payment confirmation.
                </p>
              </div>

              <button
                type="button"
                data-testid="open-cloud-function-cron-btn"
                onClick={() => setShowCronModal(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-extrabold transition flex items-center gap-1.5"
              >
                <i className="fa-solid fa-code"></i>
                <span>Export Cloud Function / Node Cron</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  WhatsApp API / Webhook URL
                </label>
                <input
                  type="text"
                  value={sysState.whatsappConfig.whatsappApiUrl}
                  onChange={(e) =>
                    updateWhatsAppAutomationConfig({ whatsappApiUrl: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                  placeholder="https://api.ultramsg.com/instance.../messages/chat"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">API Token</label>
                <input
                  type="password"
                  value={sysState.whatsappConfig.apiToken}
                  onChange={(e) => updateWhatsAppAutomationConfig({ apiToken: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                  placeholder="Enter UltraMsg / Meta Cloud Token"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Sender WhatsApp Number
                </label>
                <input
                  type="text"
                  value={sysState.whatsappConfig.senderNumber}
                  onChange={(e) =>
                    updateWhatsAppAutomationConfig({ senderNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                  placeholder="+15550199482"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2.5 cursor-pointer p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 w-full">
                  <input
                    type="checkbox"
                    checked={sysState.whatsappConfig.autoRemindersEnabled}
                    onChange={(e) =>
                      updateWhatsAppAutomationConfig({ autoRemindersEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Auto-Reminders Enabled
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Mode B: Instant Admin Reminder Queue */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-amber-400">
                  Mode B — Instant Admin Reminder Queue (Duplicate-Send Protected)
                </span>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Students Due Within 3 Days or Overdue ({reminderQueue.length})
                </h4>
              </div>
            </div>

            <div className="space-y-3">
              {reminderQueue.map((item) => (
                <div
                  key={`${item.studentId}-${item.stage}`}
                  data-testid={`whatsapp-queue-item-${item.studentId}`}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {item.studentName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                        Stage: {item.stageLabel}
                      </span>
                      <span className="text-xs text-slate-500">
                        Due: {item.nextDueDate.slice(0, 10)} • ${item.monthlyFee} {item.currency}
                      </span>
                      {item.alreadySentInStage && (
                        <span
                          data-testid={`whatsapp-dup-badge-${item.studentId}`}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"
                        >
                          ✓ Sent in Cycle ({item.billingCycleKey})
                        </span>
                      )}
                    </div>
                    <pre className="text-[11px] whitespace-pre-wrap font-sans text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 max-h-28 overflow-y-auto">
                      {item.bilingualMessage}
                    </pre>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`whatsapp-send-api-btn-${item.studentId}`}
                      disabled={item.alreadySentInStage}
                      onClick={() =>
                        handleSendWhatsAppReminder(item.studentId, item.stage, 'WHATSAPP_API')
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
                        item.alreadySentInStage
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                          : 'bg-emerald-700 hover:bg-emerald-600 text-white shadow'
                      }`}
                    >
                      <i className="fa-solid fa-paper-plane"></i>
                      <span>
                        {item.alreadySentInStage ? 'Already Sent (Protected)' : 'Send via API'}
                      </span>
                    </button>

                    <a
                      href={item.whatsappWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`whatsapp-open-wa-link-${item.studentId}`}
                      onClick={() => {
                        void handleSendWhatsAppReminder(item.studentId, item.stage, 'WHATSAPP_WEB');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-extrabold transition flex items-center gap-1.5"
                    >
                      <i className="fa-brands fa-whatsapp"></i>
                      <span>Open WhatsApp</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: TEACHER VERIFIED SESSIONS REPORT (PAYROLL LINK) */}
      {adminSubTab === 'VERIFIED_PAYROLL' && (
        <div>
          <div className="mb-4 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                Anti-Bypass Payroll Protection Active
              </h4>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Only classes initiated with a valid one-time session token for a verified TRIAL_ACTIVE or ACTIVE_PAID student appear in this report and count toward Teacher monthly salary.
              </p>
            </div>
            <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-200">
              Total Verified Salary Credit: $
              {sysState.verifiedPayrollSessions
                .reduce((sum, s) => sum + s.verifiedPayoutUSD, 0)
                .toFixed(2)}{' '}
              USD
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-3 px-3">Session ID & One-Time Token</th>
                  <th className="py-3 px-3">Teacher</th>
                  <th className="py-3 px-3">Student & Verified Status</th>
                  <th className="py-3 px-3">Duration</th>
                  <th className="py-3 px-3 text-right">Verified Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
                {sysState.verifiedPayrollSessions.map((sess) => (
                  <tr key={sess.sessionId}>
                    <td className="py-3 px-3 font-mono text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">{sess.sessionId}</div>
                      <div className="text-emerald-600 dark:text-amber-400">{sess.roomToken}</div>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                      {sess.teacherName}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {sess.studentName}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${formatBadgeColor(
                          sess.subscriptionStatusVerified
                        )}`}
                      >
                        {sess.subscriptionStatusVerified}
                      </span>
                    </td>
                    <td className="py-3 px-3">{sess.durationMinutes} mins</td>
                    <td className="py-3 px-3 text-right font-extrabold text-emerald-700 dark:text-emerald-300">
                      ${sess.verifiedPayoutUSD.toFixed(2)} USD
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: SECURITY & CLASS AUDIT LOG */}
      {adminSubTab === 'SECURITY_AUDIT' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Security Event</th>
                <th className="py-3 px-3">Student & Teacher</th>
                <th className="py-3 px-3">Token & Payroll Link</th>
                <th className="py-3 px-3">Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {sysState.securityAuditLogs.map((log) => {
                const isBlocked =
                  log.eventType.startsWith('BLOCKED_') ||
                  log.eventType === 'AUTO_LOCK_TRANSITION';
                return (
                  <tr key={log.id}>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                      {new Date(log.timestampIso).toLocaleString()}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          isBlocked
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {log.eventType}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">{log.studentName}</div>
                      <div className="text-slate-500">{log.teacherName}</div>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {log.roomToken ? (
                        <span className="text-emerald-600 dark:text-amber-400 font-bold">
                          {log.roomToken}
                        </span>
                      ) : (
                        <span className="text-rose-500 font-bold">NO TOKEN (BLOCKED)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{log.details}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const paymentStudent: StudentSubscriptionRecord | null = paymentModalStudentId
    ? getStudentSubscription(paymentModalStudentId)
    : null;

  return (
    <>
      {studentPortalHost && createPortal(renderStudentPortalModule(), studentPortalHost)}
      {teacherPortalHost && createPortal(renderTeacherPortalModule(), teacherPortalHost)}
      {adminPortalHost && createPortal(renderAdminFeeDashboardModule(), adminPortalHost)}
      {studioPortalHost && createPortal(renderStudioPreMountGate(), studioPortalHost)}

      {/* FEE PAYMENT & AUTO-UNLOCK MODAL */}
      {paymentStudent && (
        <div
          data-testid="student-fee-payment-modal"
          className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Automatic Fee Payment & Instant Auto-Unlock
                </span>
                <h3 className="text-lg font-extrabold mt-0.5">
                  Unlock Classes for {paymentStudent.studentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalStudentId(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-5 sm:p-6">
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/70 mb-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500">{paymentStudent.planName}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Current Status:{' '}
                    <span className="text-rose-600 dark:text-rose-400">{paymentStudent.status}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Amount Due</div>
                  <div className="text-xl font-extrabold text-emerald-700 dark:text-amber-400">
                    ${paymentStudent.monthlyFee} {paymentStudent.currency}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-5">
                <button
                  type="button"
                  data-testid="payment-tab-online-instant"
                  onClick={() => setPaymentTab('ONLINE_INSTANT')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition ${
                    paymentTab === 'ONLINE_INSTANT'
                      ? 'bg-emerald-700 text-white border-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  A) Online Instant Payment
                </button>
                <button
                  type="button"
                  data-testid="payment-tab-manual-slip"
                  onClick={() => setPaymentTab('MANUAL_SLIP')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition ${
                    paymentTab === 'MANUAL_SLIP'
                      ? 'bg-emerald-700 text-white border-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  B) Manual Transfer / Bank Slip
                </button>
              </div>

              {paymentTab === 'ONLINE_INSTANT' ? (
                <form onSubmit={handleCompleteInstantPayment} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
                      Select Instant Payment Gateway (Webhook-Ready)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'STRIPE_CARD', label: 'STRIPE' },
                          { id: 'PAYPAL', label: 'PAYPAL' },
                          { id: 'JAZZCASH', label: 'JAZZCASH' },
                          { id: 'EASYPAISA', label: 'EASYPAISA' },
                        ] as { id: PaymentMethodType; label: string }[]
                      ).map((gw) => (
                        <button
                          key={gw.id}
                          type="button"
                          onClick={() => setSelectedGateway(gw.id)}
                          className={`p-3 rounded-xl border text-xs font-extrabold flex items-center justify-between transition ${
                            selectedGateway === gw.id
                              ? 'border-emerald-600 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>{gw.label}</span>
                          {selectedGateway === gw.id && (
                            <i className="fa-solid fa-circle-check text-emerald-600"></i>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                    <div className="font-bold">On Instant Verification:</div>
                    <div>1. Status updates immediately to ACTIVE_PAID & extends due date +30 days.</div>
                    <div>
                      2. Unlocks Student (&ldquo;Join Class&rdquo;) & Teacher (&ldquo;Start Class&rdquo;) in real time.
                    </div>
                    <div>
                      3. Generates Official Invoice Receipt & dispatches WhatsApp confirmation.
                    </div>
                  </div>

                  <button
                    type="submit"
                    data-testid="confirm-instant-payment-btn"
                    className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-sm shadow-lg transition flex items-center justify-center gap-2"
                  >
                    <i className="fa-solid fa-lock-open"></i>
                    <span>
                      Verify ${paymentStudent.monthlyFee} {paymentStudent.currency} & Instant Auto-Unlock
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleManualSlipSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Bank Transfer / Receipt Reference Number
                    </label>
                    <input
                      type="text"
                      required
                      data-testid="manual-slip-ref-input"
                      value={manualReferenceNo}
                      onChange={(e) => setManualReferenceNo(e.target.value)}
                      placeholder="e.g. HBL-TXN-9948271"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Upload Payment Screenshot / Bank Slip (Optional in Demo)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleManualSlipFileChange}
                      className="w-full text-xs text-slate-500"
                    />
                  </div>

                  <button
                    type="submit"
                    data-testid="submit-manual-slip-btn"
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow transition"
                  >
                    Submit Bank Slip for Admin Review (&ldquo;Payment Under Review&rdquo;)
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DOWNLOADABLE / PRINTABLE OFFICIAL INVOICE RECEIPT MODAL */}
      {sysState.latestGeneratedInvoice && sysState.latestInvoiceStudent && (
        <div
          data-testid="generated-invoice-receipt-modal"
          className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-emerald-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Official Verified Fee Receipt
                </span>
                <h4 className="text-lg font-extrabold">
                  Receipt #{sysState.latestGeneratedInvoice.receiptId}
                </h4>
              </div>
              <button
                type="button"
                data-testid="close-invoice-receipt-modal-btn"
                onClick={() => closeInvoiceModal()}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-6 space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Student Name</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {sysState.latestGeneratedInvoice.studentName}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Subscription Plan</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {sysState.latestGeneratedInvoice.planName}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-extrabold text-emerald-700 dark:text-amber-400">
                  ${sysState.latestGeneratedInvoice.amount}{' '}
                  {sysState.latestGeneratedInvoice.currency}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Payment Gateway / Reference</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {sysState.latestGeneratedInvoice.method} (
                  {sysState.latestGeneratedInvoice.referenceNo})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Unlocked Valid Until (+30 Days)</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {sysState.latestGeneratedInvoice.billingPeriodEnd.slice(0, 10)}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-200">
                <i className="fa-brands fa-whatsapp mr-1.5"></i>
                Automatic WhatsApp confirmation (&ldquo;Fee Received &amp; Classes Unlocked&rdquo;) has been logged for{' '}
                {sysState.latestInvoiceStudent.guardianPhone}.
              </div>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-xs transition"
                >
                  <i className="fa-solid fa-print mr-1.5"></i>
                  Print / Save PDF Receipt
                </button>
                <button
                  type="button"
                  onClick={() => closeInvoiceModal()}
                  className="py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CLOUD FUNCTION / NODE CRON MODAL */}
      {showCronModal && (
        <div className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Production Firebase Cloud Function / Cron Job
                </span>
                <h4 className="text-base font-extrabold">
                  Automated Daily WhatsApp Reminders & Auto-Lock Scheduler
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowCronModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="p-5">
              <pre className="p-4 rounded-2xl bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto max-h-96">
                {CLOUD_FUNCTION_CRON_SNIPPET}
              </pre>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(CLOUD_FUNCTION_CRON_SNIPPET);
                    showAppToast('Copied Firebase Cloud Function code to clipboard!', 'success');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                >
                  Copy Snippet
                </button>
                <button
                  type="button"
                  onClick={() => setShowCronModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT JSON BACKUP MODAL */}
      {importJsonModalOpen && (
        <div className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6">
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white mb-2">
              Import Fee System JSON Backup
            </h4>
            <textarea
              rows={7}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder="Paste exported JSON backup here..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs mb-3"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = importFeeSystemJsonBackup(importJsonText);
                  showAppToast(res.message, res.ok ? 'success' : 'error');
                  if (res.ok) {
                    setImportJsonModalOpen(false);
                    setImportJsonText('');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
              >
                Import & Restore
              </button>
              <button
                type="button"
                onClick={() => setImportJsonModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export function mountSubscriptionFeeControlCenter(): void {
  if (typeof document === 'undefined') return;
  let rootEl = document.getElementById('subscription-fee-control-master-root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'subscription-fee-control-master-root';
    document.body.appendChild(rootEl);
  }

  const win = window as unknown as Record<string, unknown>;
  if (!win.__feeAutoLockHooksInstalled) {
    win.__feeAutoLockHooksInstalled = true;

    const origSwitchPortalRole = win.switchPortalRole as ((role: string) => void) | undefined;
    win.switchPortalRole = (role: string) => {
      runAutoLockEvaluationPass(new Date());
      if (win.appState && typeof win.appState === 'object') {
        (win.appState as { portalRole?: string }).portalRole = role;
      }
      if (typeof origSwitchPortalRole === 'function') {
        origSwitchPortalRole(role);
      }
      ['student', 'teacher', 'admin'].forEach((r) => {
        document.getElementById(`portal-view-${r}`)?.classList.toggle('hidden', r !== role);
      });
      document.querySelectorAll('.portal-role-tab').forEach((btn) => {
        const isMatch = btn.getAttribute('data-prole') === role;
        btn.className = isMatch
          ? 'portal-role-tab px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm transition'
          : 'portal-role-tab px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 transition';
      });
      if (role === 'admin') {
        document.getElementById('admin-auth-gate')?.classList.add('hidden');
        document.getElementById('admin-unlocked-workspace')?.classList.remove('hidden');
      }
    };

    const origSwitchTab = win.switchTab as ((tabId: string) => void) | undefined;
    win.switchTab = (tabId: string) => {
      runAutoLockEvaluationPass(new Date());
      if (tabId === 'studio') {
        verifyPreMountVideoRoom();
      }
      if (typeof origSwitchTab === 'function') {
        origSwitchTab(tabId);
      } else {
        ['home', 'worship', 'studio', 'portal'].forEach((t) => {
          document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== tabId);
        });
      }
    };
  }

  createRoot(rootEl).render(
    <React.StrictMode>
      <SubscriptionFeeControlCenter />
    </React.StrictMode>
  );
}
