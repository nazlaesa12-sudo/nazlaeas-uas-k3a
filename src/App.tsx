import { useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { CheckCircle2 } from 'lucide-react';
import {
  auth,
  db,
  DEMO_BUDI_EMAIL,
  DEMO_DEFAULT_PASSWORD,
  DEMO_MANAGER_EMAIL,
  DEMO_SITI_EMAIL,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { getDemoEmployeeIdForEmail, seedAndEnsureProfile } from './services/hrmService';
import type {
  AppWorkspaceView,
  Attendance,
  Employee,
  LeaveRequest,
  PayrollRecord,
  Position,
  WorkSetting,
} from './types/hrm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { EmployeePWA } from './components/pwa/EmployeePWA';
import { BackofficePanel } from './components/admin/BackofficePanel';

const DEFAULT_WORK_SETTING: WorkSetting = {
  workDays: [1, 2, 3, 4, 5],
  checkInTime: '08:00',
  checkOutTime: '17:00',
  lateToleranceMinutes: 15,
};

const DEMO_DISPLAY_NAMES: Record<string, string> = {
  [DEMO_MANAGER_EMAIL]: 'Rina Kartika',
  [DEMO_BUDI_EMAIL]: 'Budi Santoso',
  [DEMO_SITI_EMAIL]: 'Siti Aminah',
};

function HRMAppContent() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [providerDisabledError, setProviderDisabledError] = useState(false);

  // Default experience: Mobile PWA Employee First ("Fitur PWA Mobile Aplikasi karyawan pertama")
  const [workspaceView, setWorkspaceView] = useState<AppWorkspaceView>('pwa');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('emp-demo-budi');

  // Real-time Firestore collections
  const [positions, setPositions] = useState<Position[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [workSetting, setWorkSetting] = useState<WorkSetting>(DEFAULT_WORK_SETTING);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdminUser(false);
        setProfileReady(false);
        return;
      }

      try {
        const res = await seedAndEnsureProfile({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'Pengguna KaryaSync',
        });
        setIsAdminUser(res.isAdmin);
        const demoId = getDemoEmployeeIdForEmail(user.email);
        if (demoId) {
          setSelectedEmployeeId(demoId);
        } else if (res.isAdmin) {
          setSelectedEmployeeId('emp-demo-budi');
        }
        setProfileReady(true);
      } catch (err) {
        setLoginError(err instanceof Error ? err.message : 'Gagal menyiapkan profil basis data.');
        setProfileReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore onSnapshot listeners ONLY when authUser & profileReady
  useEffect(() => {
    if (!authUser || !profileReady) return;

    const demoEmpId = getDemoEmployeeIdForEmail(authUser.email);

    const unsubPositions = onSnapshot(
      collection(db, 'positions'),
      (snap) => {
        setPositions(snap.docs.map((d) => d.data() as Position));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'positions')
    );

    const unsubWorkSetting = onSnapshot(
      doc(db, 'work_settings', 'default'),
      (snap) => {
        if (snap.exists()) {
          setWorkSetting(snap.data() as WorkSetting);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'work_settings/default')
    );

    const empQuery = isAdminUser
      ? collection(db, 'employees')
      : demoEmpId
        ? query(collection(db, 'employees'), where('id', '==', demoEmpId))
        : query(collection(db, 'employees'), where('authUid', '==', authUser.uid));

    const unsubEmployees = onSnapshot(
      empQuery,
      (snap) => {
        setEmployees(snap.docs.map((d) => d.data() as Employee));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'employees')
    );

    const attQuery = isAdminUser
      ? collection(db, 'attendances')
      : demoEmpId
        ? query(collection(db, 'attendances'), where('employeeId', '==', demoEmpId))
        : query(collection(db, 'attendances'), where('authUid', '==', authUser.uid));

    const unsubAttendances = onSnapshot(
      attQuery,
      (snap) => {
        setAttendances(snap.docs.map((d) => d.data() as Attendance));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendances')
    );

    const leaveQuery = isAdminUser
      ? collection(db, 'leave_requests')
      : demoEmpId
        ? query(collection(db, 'leave_requests'), where('employeeId', '==', demoEmpId))
        : query(collection(db, 'leave_requests'), where('authUid', '==', authUser.uid));

    const unsubLeaves = onSnapshot(
      leaveQuery,
      (snap) => {
        setLeaveRequests(snap.docs.map((d) => d.data() as LeaveRequest));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leave_requests')
    );

    const payrollQuery = isAdminUser
      ? collection(db, 'payroll_records')
      : demoEmpId
        ? query(collection(db, 'payroll_records'), where('employeeId', '==', demoEmpId))
        : query(collection(db, 'payroll_records'), where('authUid', '==', authUser.uid));

    const unsubPayroll = onSnapshot(
      payrollQuery,
      (snap) => {
        setPayrollRecords(snap.docs.map((d) => d.data() as PayrollRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payroll_records')
    );

    return () => {
      unsubPositions();
      unsubWorkSetting();
      unsubEmployees();
      unsubAttendances();
      unsubLeaves();
      unsubPayroll();
    };
  }, [authUser, profileReady, isAdminUser]);

  const activeEmployee = useMemo(() => {
    if (employees.length === 0) return null;
    const bySelected = employees.find((e) => e.id === selectedEmployeeId);
    if (bySelected) return bySelected;
    return employees.find((e) => e.role === 'employee') || employees[0];
  }, [employees, selectedEmployeeId]);

  const handleDemoLogin = async (
    rawEmail: string,
    password: string,
    preferredView: AppWorkspaceView
  ) => {
    const cleanEmail = rawEmail.trim().toLowerCase();
    setLoginLoading(true);
    setLoginError(null);
    setProviderDisabledError(false);

    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      setWorkspaceView(
        cleanEmail === DEMO_MANAGER_EMAIL && preferredView === 'backoffice'
          ? 'backoffice'
          : 'pwa'
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderDisabledError(true);
        return;
      }

      const isKnownDemoEmail = cleanEmail in DEMO_DISPLAY_NAMES;
      if (
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
        (!isKnownDemoEmail || password === DEMO_DEFAULT_PASSWORD)
      ) {
        try {
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
          const displayName =
            DEMO_DISPLAY_NAMES[cleanEmail] || cleanEmail.split('@')[0] || 'Pengguna Demo';
          await updateProfile(cred.user, { displayName });
          setWorkspaceView(
            cleanEmail === DEMO_MANAGER_EMAIL && preferredView === 'backoffice'
              ? 'backoffice'
              : 'pwa'
          );
          return;
        } catch (createErr: unknown) {
          const createCode = (createErr as { code?: string })?.code || '';
          if (createCode === 'auth/operation-not-allowed') {
            setProviderDisabledError(true);
          } else if (createCode === 'auth/email-already-in-use') {
            setLoginError(
              isKnownDemoEmail
                ? `Kata sandi salah. Untuk akun demo gunakan sandi: ${DEMO_DEFAULT_PASSWORD}`
                : 'Kata sandi salah untuk email tersebut.'
            );
          } else {
            setLoginError(
              createErr instanceof Error ? createErr.message : 'Gagal membuat akun demo.'
            );
          }
          return;
        }
      }

      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setLoginError(
          isKnownDemoEmail
            ? `Kata sandi salah. Untuk akun demo gunakan sandi: ${DEMO_DEFAULT_PASSWORD}`
            : 'Email atau kata sandi salah.'
        );
      } else {
        setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke akun demo.');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setWorkspaceView('pwa');
  };

  if (!authReady || (authUser && !profileReady)) {
    return (
      <div className="min-h-screen bg-slate-100 flex justify-center">
        <div className="w-full max-w-[430px] min-h-screen bg-white sm:border-x sm:border-slate-200 flex flex-col items-center justify-center p-6">
          <div className="w-10 h-10 rounded-full border-2 border-teal-700 border-t-transparent animate-spin" />
          <p className="mt-4 text-sm font-medium text-slate-600 text-center">
            Menghubungkan ke basis data KaryaSync HR...
          </p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <OfflineIndicator />
        <LoginView
          onDemoLogin={handleDemoLogin}
          loading={loginLoading}
          errorMsg={loginError}
          providerDisabledError={providerDisabledError}
        />
      </>
    );
  }

  if (!activeEmployee) {
    return (
      <div className="min-h-screen bg-slate-100 flex justify-center">
        <div className="w-full max-w-[430px] min-h-screen bg-white sm:border-x sm:border-slate-200 flex items-center justify-center p-6">
          <div className="w-full rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Menyiapkan Profil Karyawan</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sedang menyinkronkan data karyawan dan jabatan dari server cloud.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px]"
            >
              Keluar Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <OfflineIndicator />

      {workspaceView === 'backoffice' && isAdminUser ? (
        <BackofficePanel
          currentAuthUid={authUser.uid}
          employees={employees}
          positions={positions}
          workSetting={workSetting}
          attendances={attendances}
          leaveRequests={leaveRequests}
          payrollRecords={payrollRecords}
          onSwitchToPWA={() => setWorkspaceView('pwa')}
          onLogout={handleLogout}
          onNotify={notify}
        />
      ) : (
        <EmployeePWA
          employee={activeEmployee}
          allEmployeesForDemoSwitch={employees}
          isAdminUser={isAdminUser}
          workSetting={workSetting}
          attendances={attendances}
          leaveRequests={leaveRequests}
          payrollRecords={payrollRecords}
          onSwitchEmployee={(empId) => setSelectedEmployeeId(empId)}
          onSwitchToBackoffice={() => setWorkspaceView('backoffice')}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          className={`fixed top-16 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg max-w-[390px] w-[calc(100%-2rem)] no-print ${
            workspaceView === 'backoffice' && isAdminUser
              ? 'right-4 sm:w-auto'
              : 'left-1/2 -translate-x-1/2'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HRMAppContent />
    </ErrorBoundary>
  );
}
