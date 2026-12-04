import './index.css';
import firebaseAppletConfig from '../firebase-applet-config.json';
import {
  ensureFirebaseInitialized,
  validateAndDiagnoseFirebaseAppletConfig,
} from './firebase';
import { initExecutiveAdminControl } from './adminControl';
import { mountZeroTrustAuthModal } from './components/ZeroTrustAuthModal';
import { mountPortalSecurityGate } from './components/PortalSecurityGate';
import { mountStudentDailyStreak } from './components/StudentDailyStreak';
import { mountStudentQrAttendanceScanner } from './components/StudentQrAttendanceScanner';
import { mountStudentProgressDashboard } from './components/StudentProgressDashboard';
import { mountStudentAnalyticsDashboard } from './components/StudentAnalyticsDashboard';
import { mountStudentMilestonesSection } from './components/StudentMilestonesSection';
import { mountWorshipPrayerNotificationSystem } from './components/WorshipPrayerNotificationCenter.tsx';
import { mountWorshipDailyHadithAyahSection } from './components/WorshipDailyHadithAyahSection';
import { mountLiveClassroomRealtimeController } from './components/LiveClassroomRealtimeController';
import { installLiveClassroomDomBridge } from './services/liveClassroomService';
import { initializeSubscriptionFeeEngine } from './services/subscriptionFeeService';
import { mountSubscriptionFeeControlCenter } from './components/SubscriptionFeeControlCenter';
import { mountTeacherAttendancePayrollCenter } from './components/TeacherAttendancePayrollCenter';
import { initializeRbacSecuritySystem } from './services/rbacAuthService';
import { mountStudentTeacherHelpCenter } from './components/StudentTeacherHelpCenter';

const configDiagnostics = validateAndDiagnoseFirebaseAppletConfig(firebaseAppletConfig);

function bootEnhancements() {
  ensureFirebaseInitialized(configDiagnostics.normalizedConfig);
  installLiveClassroomDomBridge();
  mountLiveClassroomRealtimeController();
  initializeSubscriptionFeeEngine();
  initExecutiveAdminControl();
  initializeRbacSecuritySystem();
  mountZeroTrustAuthModal();
  mountPortalSecurityGate();
  mountSubscriptionFeeControlCenter();
  mountTeacherAttendancePayrollCenter();
  mountStudentTeacherHelpCenter();
  mountStudentDailyStreak();
  mountStudentQrAttendanceScanner();
  mountStudentAnalyticsDashboard();
  mountStudentMilestonesSection();
  mountStudentProgressDashboard();
  mountWorshipPrayerNotificationSystem();
  mountWorshipDailyHadithAyahSection();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootEnhancements);
} else {
  bootEnhancements();
}

