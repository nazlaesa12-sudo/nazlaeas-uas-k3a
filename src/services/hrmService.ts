import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  DEMO_BUDI_EMAIL,
  DEMO_MANAGER_EMAIL,
  DEMO_SITI_EMAIL,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  Attendance,
  AttendanceStatus,
  Employee,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  Position,
  WorkSetting,
} from '../types/hrm';
import {
  calculateDaysBetween,
  getLocalDateKey,
  getLocalTimeStr,
  isCheckInLate,
} from '../utils/format';

export const DEMO_MANAGER_AVATAR = '/src/assets/images/avatar_manager_demo_1795742981288.jpg';
export const DEMO_EMPLOYEE_AVATAR = '/src/assets/images/avatar_employee_demo_1795742982376.jpg';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

export function getDemoEmployeeIdForEmail(email?: string | null): string | null {
  const clean = (email || '').trim().toLowerCase();
  if (clean === DEMO_BUDI_EMAIL) return 'emp-demo-budi';
  if (clean === DEMO_SITI_EMAIL) return 'emp-demo-siti';
  return null;
}

function generateSampleSelfieDataUrl(initials: string, bgColor: string): string {
  if (typeof document === 'undefined') {
    return 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
  }
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 240, 240);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(120, 92, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(120, 210, 72, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, 120, 96);
  ctx.font = '600 14px sans-serif';
  ctx.fillText('VERIFIKASI SELFIE', 120, 212);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export async function checkIsAdmin(uid: string, email?: string | null): Promise<boolean> {
  const clean = (email || '').trim().toLowerCase();
  if (clean === BOOTSTRAPPED_ADMIN_EMAIL || clean === DEMO_MANAGER_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function ensureCatalogSeeded(): Promise<void> {
  // 1. Ensure work_settings/default
  try {
    const wsRef = doc(db, 'work_settings', 'default');
    const wsSnap = await getDoc(wsRef);
    if (!wsSnap.exists()) {
      await setDoc(wsRef, {
        workDays: [1, 2, 3, 4, 5],
        checkInTime: '08:00',
        checkOutTime: '17:00',
        lateToleranceMinutes: 15,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'work_settings/default');
  }

  // 2. Ensure positions
  const seedPositions: Omit<Position, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'pos-hr',
      title: 'Manajer HR & Operasional',
      department: 'Sumber Daya Manusia',
      defaultDailyRate: 100000,
      description: 'Mengelola kehadiran, jadwal kerja, persetujuan cuti, dan payroll harian.',
    },
    {
      id: 'pos-ops',
      title: 'Staf Operasional',
      department: 'Operasional',
      defaultDailyRate: 100000,
      description: 'Pelaksana operasional harian lapangan dan kantor.',
    },
    {
      id: 'pos-adm',
      title: 'Staf Administrasi',
      department: 'Keuangan & Admin',
      defaultDailyRate: 100000,
      description: 'Administrasi dokumen, inventaris, dan pelaporan harian.',
    },
    {
      id: 'pos-tech',
      title: 'Analis Sistem',
      department: 'Teknologi Informasi',
      defaultDailyRate: 100000,
      description: 'Dukungan sistem internal dan pemeliharaan perangkat kerja.',
    },
  ];

  try {
    const posSnap = await getDocs(collection(db, 'positions'));
    if (posSnap.empty) {
      for (const pos of seedPositions) {
        await setDoc(doc(db, 'positions', pos.id), {
          ...pos,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'positions');
  }
}

export async function seedAndEnsureProfile(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<{ isAdmin: boolean }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const isBootstrapped =
    cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL || cleanEmail === DEMO_MANAGER_EMAIL;
  let adminStatus = isBootstrapped;

  if (!adminStatus) {
    adminStatus = await checkIsAdmin(params.uid, cleanEmail);
  }

  // Always ensure base positions & work settings exist even if employee logs in first
  await ensureCatalogSeeded();

  if (isBootstrapped) {
    const adminRef = doc(db, 'admins', params.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          email: cleanEmail.slice(0, 120),
          name: (params.displayName || 'Rina Kartika (Manajer HR)').slice(0, 100),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${params.uid}`);
    }
  }

  if (adminStatus) {
    try {
      const empSnap = await getDocs(collection(db, 'employees'));
      if (empSnap.empty) {
        const demoEmployees: Omit<Employee, 'createdAt' | 'updatedAt'>[] = [
          {
            id: 'emp-demo-manager',
            nip: 'KRS-2026-001',
            name: 'Rina Kartika',
            email: DEMO_MANAGER_EMAIL,
            phone: '0812-8890-1122',
            positionId: 'pos-hr',
            positionTitle: 'Manajer HR & Operasional',
            department: 'Sumber Daya Manusia',
            role: 'manager',
            dailyRate: 100000,
            joinDate: '2025-01-15',
            annualLeaveQuota: 12,
            status: 'active',
            authUid: params.uid,
            avatarUrl: DEMO_MANAGER_AVATAR,
          },
          {
            id: 'emp-demo-budi',
            nip: 'KRS-2026-002',
            name: 'Budi Santoso',
            email: DEMO_BUDI_EMAIL,
            phone: '0813-4455-7788',
            positionId: 'pos-ops',
            positionTitle: 'Staf Operasional',
            department: 'Operasional',
            role: 'employee',
            dailyRate: 100000,
            joinDate: '2025-06-01',
            annualLeaveQuota: 12,
            status: 'active',
            authUid: params.uid,
            avatarUrl: DEMO_EMPLOYEE_AVATAR,
          },
          {
            id: 'emp-demo-siti',
            nip: 'KRS-2026-003',
            name: 'Siti Aminah',
            email: DEMO_SITI_EMAIL,
            phone: '0815-6677-8899',
            positionId: 'pos-adm',
            positionTitle: 'Staf Administrasi',
            department: 'Keuangan & Admin',
            role: 'employee',
            dailyRate: 100000,
            joinDate: '2026-02-10',
            annualLeaveQuota: 12,
            status: 'active',
            authUid: params.uid,
            avatarUrl: DEMO_EMPLOYEE_AVATAR,
          },
        ];

        for (const emp of demoEmployees) {
          await setDoc(doc(db, 'employees', emp.id), {
            ...emp,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Seed 2 historical attendance records for current month
        const now = new Date();
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        const twoDaysAgo = new Date(now);
        twoDaysAgo.setDate(now.getDate() - 2);
        const yKey = getLocalDateKey(yesterday);
        const d2Key = getLocalDateKey(twoDaysAgo);

        const samplePhotoBudi = generateSampleSelfieDataUrl('BS', '#0F766E');
        const samplePhotoSiti = generateSampleSelfieDataUrl('SA', '#1E293B');

        const att1Id = `emp-demo-budi_${d2Key}`;
        await setDoc(doc(db, 'attendances', att1Id), {
          id: att1Id,
          employeeId: 'emp-demo-budi',
          employeeName: 'Budi Santoso',
          employeeNip: 'KRS-2026-002',
          authUid: params.uid,
          dateKey: d2Key,
          checkInAt: serverTimestamp(),
          checkInTimeStr: '07:52:14',
          checkInPhoto: samplePhotoBudi,
          checkInLocation: '-6.2088, 106.8456 (Jakarta)',
          checkOutAt: serverTimestamp(),
          checkOutTimeStr: '17:05:40',
          checkOutPhoto: samplePhotoBudi,
          checkOutLocation: '-6.2088, 106.8456 (Jakarta)',
          status: 'tepat_waktu',
          dailyRateSnapshot: 100000,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const att2Id = `emp-demo-budi_${yKey}`;
        await setDoc(doc(db, 'attendances', att2Id), {
          id: att2Id,
          employeeId: 'emp-demo-budi',
          employeeName: 'Budi Santoso',
          employeeNip: 'KRS-2026-002',
          authUid: params.uid,
          dateKey: yKey,
          checkInAt: serverTimestamp(),
          checkInTimeStr: '08:21:05',
          checkInPhoto: samplePhotoBudi,
          checkInLocation: '-6.2088, 106.8456 (Jakarta)',
          checkOutAt: serverTimestamp(),
          checkOutTimeStr: '17:12:18',
          checkOutPhoto: samplePhotoBudi,
          checkOutLocation: '-6.2088, 106.8456 (Jakarta)',
          status: 'terlambat',
          dailyRateSnapshot: 100000,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const att3Id = `emp-demo-siti_${yKey}`;
        await setDoc(doc(db, 'attendances', att3Id), {
          id: att3Id,
          employeeId: 'emp-demo-siti',
          employeeName: 'Siti Aminah',
          employeeNip: 'KRS-2026-003',
          authUid: params.uid,
          dateKey: yKey,
          checkInAt: serverTimestamp(),
          checkInTimeStr: '07:48:33',
          checkInPhoto: samplePhotoSiti,
          checkInLocation: '-6.2146, 106.8451 (Jakarta)',
          checkOutAt: serverTimestamp(),
          checkOutTimeStr: '17:01:09',
          checkOutPhoto: samplePhotoSiti,
          checkOutLocation: '-6.2146, 106.8451 (Jakarta)',
          status: 'tepat_waktu',
          dailyRateSnapshot: 100000,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const nextWeek = new Date(now);
        nextWeek.setDate(now.getDate() + 3);
        const nextWeekStr = getLocalDateKey(nextWeek);
        const leaveId = 'leave-demo-001';
        await setDoc(doc(db, 'leave_requests', leaveId), {
          id: leaveId,
          employeeId: 'emp-demo-siti',
          employeeName: 'Siti Aminah',
          employeeNip: 'KRS-2026-003',
          authUid: params.uid,
          leaveType: 'cuti_tahunan',
          startDate: nextWeekStr,
          endDate: nextWeekStr,
          totalDays: 1,
          reason: 'Keperluan keluarga mendesak di luar kota.',
          status: 'menunggu',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'employees');
    }
  } else {
    const demoEmpId = getDemoEmployeeIdForEmail(cleanEmail);
    try {
      if (demoEmpId) {
        const empRef = doc(db, 'employees', demoEmpId);
        const empSnap = await getDoc(empRef);
        if (!empSnap.exists()) {
          const isBudi = demoEmpId === 'emp-demo-budi';
          await setDoc(empRef, {
            id: demoEmpId,
            nip: isBudi ? 'KRS-2026-002' : 'KRS-2026-003',
            name: isBudi ? 'Budi Santoso' : 'Siti Aminah',
            email: cleanEmail,
            phone: isBudi ? '0813-4455-7788' : '0815-6677-8899',
            positionId: isBudi ? 'pos-ops' : 'pos-adm',
            positionTitle: isBudi ? 'Staf Operasional' : 'Staf Administrasi',
            department: isBudi ? 'Operasional' : 'Keuangan & Admin',
            role: 'employee',
            dailyRate: 100000,
            joinDate: isBudi ? '2025-06-01' : '2026-02-10',
            annualLeaveQuota: 12,
            status: 'active',
            authUid: params.uid,
            avatarUrl: DEMO_EMPLOYEE_AVATAR,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const q = query(collection(db, 'employees'), where('authUid', '==', params.uid));
        const snap = await getDocs(q);
        if (snap.empty) {
          const empId = sanitizeId(`emp-${params.uid}`);
          await setDoc(doc(db, 'employees', empId), {
            id: empId,
            nip: `KRS-${params.uid.slice(0, 6).toUpperCase()}`,
            name: (params.displayName || cleanEmail.split('@')[0] || 'Karyawan').slice(0, 100),
            email: cleanEmail.slice(0, 120),
            phone: '',
            positionId: 'pos-ops',
            positionTitle: 'Staf Operasional',
            department: 'Operasional',
            role: 'employee',
            dailyRate: 100000,
            joinDate: getLocalDateKey(),
            annualLeaveQuota: 12,
            status: 'active',
            authUid: params.uid,
            avatarUrl: DEMO_EMPLOYEE_AVATAR,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'employees');
    }
  }

  return { isAdmin: adminStatus };
}

export async function performCheckIn(params: {
  employee: Employee;
  photoDataUrl: string;
  locationText?: string;
  workSetting: WorkSetting;
}): Promise<void> {
  const now = new Date();
  const dateKey = getLocalDateKey(now);
  const timeStr = getLocalTimeStr(now);
  const docId = sanitizeId(`${params.employee.id}_${dateKey}`);
  const status: AttendanceStatus = isCheckInLate(
    timeStr,
    params.workSetting.checkInTime,
    params.workSetting.lateToleranceMinutes
  )
    ? 'terlambat'
    : 'tepat_waktu';

  const currentAuthUid = auth.currentUser?.uid || params.employee.authUid;

  const payload: Record<string, unknown> = {
    id: docId,
    employeeId: params.employee.id,
    employeeName: params.employee.name.slice(0, 100),
    employeeNip: params.employee.nip.slice(0, 32),
    authUid: currentAuthUid,
    dateKey,
    checkInAt: serverTimestamp(),
    checkInTimeStr: timeStr,
    checkInPhoto: params.photoDataUrl.slice(0, 120000),
    status,
    dailyRateSnapshot: Math.max(0, Number(params.employee.dailyRate) || 100000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.locationText && params.locationText.trim()) {
    payload.checkInLocation = params.locationText.trim().slice(0, 200);
  }

  try {
    await setDoc(doc(db, 'attendances', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attendances/${docId}`);
  }
}

export async function performCheckOut(params: {
  attendance: Attendance;
  photoDataUrl: string;
  locationText?: string;
}): Promise<void> {
  const now = new Date();
  const timeStr = getLocalTimeStr(now);
  const docId = params.attendance.id;

  const payload: Record<string, unknown> = {
    checkOutAt: serverTimestamp(),
    checkOutTimeStr: timeStr,
    checkOutPhoto: params.photoDataUrl.slice(0, 120000),
    updatedAt: serverTimestamp(),
  };

  if (params.locationText && params.locationText.trim()) {
    payload.checkOutLocation = params.locationText.trim().slice(0, 200);
  }

  try {
    await updateDoc(doc(db, 'attendances', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `attendances/${docId}`);
  }
}

export async function submitLeaveRequest(params: {
  employee: Employee;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}): Promise<void> {
  const leaveId = sanitizeId(`leave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const totalDays = calculateDaysBetween(params.startDate, params.endDate);
  const currentAuthUid = auth.currentUser?.uid || params.employee.authUid;

  try {
    await setDoc(doc(db, 'leave_requests', leaveId), {
      id: leaveId,
      employeeId: params.employee.id,
      employeeName: params.employee.name.slice(0, 100),
      employeeNip: params.employee.nip.slice(0, 32),
      authUid: currentAuthUid,
      leaveType: params.leaveType,
      startDate: params.startDate.slice(0, 10),
      endDate: params.endDate.slice(0, 10),
      totalDays,
      reason: params.reason.trim().slice(0, 500),
      status: 'menunggu',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leave_requests/${leaveId}`);
  }
}

export async function reviewLeaveRequest(params: {
  leaveId: string;
  status: Exclude<LeaveStatus, 'menunggu'>;
  reviewerNote?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.reviewerNote !== undefined) {
    payload.reviewerNote = params.reviewerNote.trim().slice(0, 300);
  }
  try {
    await updateDoc(doc(db, 'leave_requests', params.leaveId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${params.leaveId}`);
  }
}

export async function updateOwnPhone(employeeId: string, phone: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'employees', employeeId), {
      phone: phone.trim().slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `employees/${employeeId}`);
  }
}

export async function upsertPosition(params: {
  id?: string;
  title: string;
  department: string;
  defaultDailyRate: number;
  description?: string;
}): Promise<void> {
  const isNew = !params.id;
  const posId = params.id ? sanitizeId(params.id) : sanitizeId(`pos-${Date.now()}`);
  try {
    if (isNew) {
      await setDoc(doc(db, 'positions', posId), {
        id: posId,
        title: params.title.trim().slice(0, 100),
        department: params.department.trim().slice(0, 80),
        defaultDailyRate: Math.max(0, Number(params.defaultDailyRate) || 100000),
        description: (params.description || '').trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'positions', posId), {
        title: params.title.trim().slice(0, 100),
        department: params.department.trim().slice(0, 80),
        defaultDailyRate: Math.max(0, Number(params.defaultDailyRate) || 100000),
        description: (params.description || '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `positions/${posId}`);
  }
}

export async function deletePosition(positionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'positions', positionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `positions/${positionId}`);
  }
}

export async function upsertEmployee(params: {
  id?: string;
  nip: string;
  name: string;
  email: string;
  phone?: string;
  positionId: string;
  positionTitle: string;
  department: string;
  role: 'manager' | 'employee';
  dailyRate: number;
  joinDate: string;
  annualLeaveQuota: number;
  status: 'active' | 'inactive';
  authUid: string;
  avatarUrl?: string;
}): Promise<void> {
  const isNew = !params.id;
  const empId = params.id ? sanitizeId(params.id) : sanitizeId(`emp-${Date.now()}`);

  try {
    if (isNew) {
      await setDoc(doc(db, 'employees', empId), {
        id: empId,
        nip: params.nip.trim().slice(0, 32),
        name: params.name.trim().slice(0, 100),
        email: params.email.trim().slice(0, 120),
        phone: (params.phone || '').trim().slice(0, 30),
        positionId: params.positionId,
        positionTitle: params.positionTitle.trim().slice(0, 100),
        department: params.department.trim().slice(0, 80),
        role: params.role,
        dailyRate: Math.max(0, Number(params.dailyRate) || 100000),
        joinDate: params.joinDate.slice(0, 10),
        annualLeaveQuota: Math.max(0, Math.min(60, Number(params.annualLeaveQuota) || 12)),
        status: params.status,
        authUid: sanitizeId(params.authUid),
        avatarUrl: (params.avatarUrl || (params.role === 'manager' ? DEMO_MANAGER_AVATAR : DEMO_EMPLOYEE_AVATAR)).slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'employees', empId), {
        nip: params.nip.trim().slice(0, 32),
        name: params.name.trim().slice(0, 100),
        email: params.email.trim().slice(0, 120),
        phone: (params.phone || '').trim().slice(0, 30),
        positionId: params.positionId,
        positionTitle: params.positionTitle.trim().slice(0, 100),
        department: params.department.trim().slice(0, 80),
        role: params.role,
        dailyRate: Math.max(0, Number(params.dailyRate) || 100000),
        joinDate: params.joinDate.slice(0, 10),
        annualLeaveQuota: Math.max(0, Math.min(60, Number(params.annualLeaveQuota) || 12)),
        status: params.status,
        authUid: sanitizeId(params.authUid),
        avatarUrl: (params.avatarUrl || DEMO_EMPLOYEE_AVATAR).slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `employees/${empId}`);
  }
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', employeeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employees/${employeeId}`);
  }
}

export async function saveWorkSettings(setting: Omit<WorkSetting, 'updatedAt'>): Promise<void> {
  const workDays = [...new Set(setting.workDays)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  if (workDays.length === 0) {
    throw new Error('Pilih minimal 1 hari kerja aktif.');
  }
  try {
    await setDoc(doc(db, 'work_settings', 'default'), {
      workDays,
      checkInTime: setting.checkInTime.slice(0, 5),
      checkOutTime: setting.checkOutTime.slice(0, 5),
      lateToleranceMinutes: Math.max(0, Math.min(180, Number(setting.lateToleranceMinutes) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'work_settings/default');
  }
}

export async function markPayrollStatus(params: {
  employee: Employee;
  period: string;
  daysPresent: number;
  dailyRate: number;
  totalAmount: number;
  status: 'belum_dibayar' | 'sudah_dibayar';
}): Promise<void> {
  const docId = sanitizeId(`${params.employee.id}_${params.period}`);
  const ref = doc(db, 'payroll_records', docId);
  try {
    const snap = await getDoc(ref);
    const paidDate = params.status === 'sudah_dibayar' ? getLocalDateKey() : '';
    if (!snap.exists()) {
      await setDoc(ref, {
        id: docId,
        employeeId: params.employee.id,
        employeeName: params.employee.name.slice(0, 100),
        employeeNip: params.employee.nip.slice(0, 32),
        authUid: params.employee.authUid,
        period: params.period.slice(0, 7),
        daysPresent: Math.max(0, Math.min(31, params.daysPresent)),
        dailyRate: Math.max(0, params.dailyRate),
        totalAmount: Math.max(0, params.totalAmount),
        status: params.status,
        paidDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        daysPresent: Math.max(0, Math.min(31, params.daysPresent)),
        dailyRate: Math.max(0, params.dailyRate),
        totalAmount: Math.max(0, params.totalAmount),
        status: params.status,
        paidDate,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payroll_records/${docId}`);
  }
}
