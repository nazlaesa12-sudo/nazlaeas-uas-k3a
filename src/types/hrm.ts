import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'manager' | 'employee';
export type EmployeeStatus = 'active' | 'inactive';
export type AttendanceStatus = 'tepat_waktu' | 'terlambat';
export type LeaveType = 'cuti_tahunan' | 'izin' | 'sakit';
export type LeaveStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type PayrollStatus = 'belum_dibayar' | 'sudah_dibayar';

export interface Position {
  id: string;
  title: string;
  department: string;
  defaultDailyRate: number;
  description?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Employee {
  id: string;
  nip: string;
  name: string;
  email: string;
  phone?: string;
  positionId: string;
  positionTitle: string;
  department: string;
  role: UserRole;
  dailyRate: number;
  joinDate: string; // YYYY-MM-DD
  annualLeaveQuota: number;
  status: EmployeeStatus;
  authUid: string;
  avatarUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkSetting {
  workDays: number[]; // 1=Senin .. 7=Minggu
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm
  lateToleranceMinutes: number;
  updatedAt?: Timestamp;
}

export interface Attendance {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNip: string;
  authUid: string;
  dateKey: string; // YYYY-MM-DD
  checkInAt?: Timestamp;
  checkInTimeStr: string; // HH:mm:ss
  checkInPhoto: string;
  checkInLocation?: string;
  checkOutAt?: Timestamp;
  checkOutTimeStr?: string; // HH:mm:ss
  checkOutPhoto?: string;
  checkOutLocation?: string;
  status: AttendanceStatus;
  dailyRateSnapshot: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNip: string;
  authUid: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  reviewerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNip: string;
  authUid: string;
  period: string; // YYYY-MM
  daysPresent: number;
  dailyRate: number;
  totalAmount: number;
  status: PayrollStatus;
  paidDate?: string; // YYYY-MM-DD
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppWorkspaceView = 'pwa' | 'backoffice';
