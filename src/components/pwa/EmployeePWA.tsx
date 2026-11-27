import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileBarChart2,
  Home,
  LogOut,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Attendance,
  Employee,
  LeaveRequest,
  LeaveType,
  PayrollRecord,
  WorkSetting,
} from '../../types/hrm';
import {
  calculateDaysBetween,
  computeDurationHours,
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
  formatDayAndDate,
  formatPeriodLabel,
  getCurrentPeriodKey,
  getLeaveStatusLabel,
  getLeaveTypeLabel,
  getLocalDateKey,
  WORKDAY_LABELS,
} from '../../utils/format';
import {
  DEMO_EMPLOYEE_AVATAR,
  performCheckIn,
  performCheckOut,
  submitLeaveRequest,
  updateOwnPhone,
} from '../../services/hrmService';
import { PWAInstallButton } from '../PWAInstallButton';
import { SelfieCameraModal } from './SelfieCameraModal';

type PwaTab = 'beranda' | 'presensi' | 'cuti' | 'laporan' | 'profil';

interface EmployeePWAProps {
  employee: Employee;
  allEmployeesForDemoSwitch: Employee[];
  isAdminUser: boolean;
  workSetting: WorkSetting;
  attendances: Attendance[];
  leaveRequests: LeaveRequest[];
  payrollRecords: PayrollRecord[];
  onSwitchEmployee: (empId: string) => void;
  onSwitchToBackoffice: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

export const EmployeePWA: React.FC<EmployeePWAProps> = ({
  employee,
  allEmployeesForDemoSwitch,
  isAdminUser,
  workSetting,
  attendances,
  leaveRequests,
  payrollRecords,
  onSwitchEmployee,
  onSwitchToBackoffice,
  onLogout,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<PwaTab>('beranda');
  const [cameraMode, setCameraMode] = useState<'check-in' | 'check-out' | null>(null);
  const [photoPreview, setPhotoPreview] = useState<Attendance | null>(null);

  // Leave form state
  const todayKey = getLocalDateKey();
  const [leaveType, setLeaveType] = useState<LeaveType>('cuti_tahunan');
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [reason, setReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Report & Salary period filter
  const currentPeriod = getCurrentPeriodKey();
  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriod);

  // Profile sub-tab & phone edit
  const [profileSubTab, setProfileSubTab] = useState<'biodata' | 'gaji'>('biodata');
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(employee.phone || '');
  const [savingPhone, setSavingPhone] = useState(false);
  const [showSlipModal, setShowSlipModal] = useState(false);

  const myAttendances = useMemo(
    () =>
      attendances
        .filter((a) => a.employeeId === employee.id)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [attendances, employee.id]
  );

  const todayAttendance = useMemo(
    () => myAttendances.find((a) => a.dateKey === todayKey) || null,
    [myAttendances, todayKey]
  );

  const myLeaves = useMemo(
    () =>
      leaveRequests
        .filter((l) => l.employeeId === employee.id)
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [leaveRequests, employee.id]
  );

  const usedApprovedLeaveDays = useMemo(
    () =>
      myLeaves
        .filter((l) => l.leaveType === 'cuti_tahunan' && l.status === 'disetujui')
        .reduce((sum, item) => sum + item.totalDays, 0),
    [myLeaves]
  );
  const remainingLeaveQuota = Math.max(0, employee.annualLeaveQuota - usedApprovedLeaveDays);

  const periodOptions = useMemo(() => {
    const set = new Set<string>([currentPeriod]);
    myAttendances.forEach((a) => set.add(a.dateKey.slice(0, 7)));
    payrollRecords
      .filter((p) => p.employeeId === employee.id)
      .forEach((p) => set.add(p.period));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentPeriod, myAttendances, payrollRecords, employee.id]);

  const periodAttendances = useMemo(
    () => myAttendances.filter((a) => a.dateKey.startsWith(selectedPeriod)),
    [myAttendances, selectedPeriod]
  );

  const periodStats = useMemo(() => {
    const totalPresent = periodAttendances.length;
    const onTime = periodAttendances.filter((a) => a.status === 'tepat_waktu').length;
    const late = periodAttendances.filter((a) => a.status === 'terlambat').length;
    const estimatedPay = periodAttendances.reduce(
      (sum, a) => sum + (a.dailyRateSnapshot || employee.dailyRate || 100000),
      0
    );
    return { totalPresent, onTime, late, estimatedPay };
  }, [periodAttendances, employee.dailyRate]);

  const activePayrollRecord = useMemo(
    () =>
      payrollRecords.find(
        (p) => p.employeeId === employee.id && p.period === selectedPeriod
      ) || null,
    [payrollRecords, employee.id, selectedPeriod]
  );

  const activeWorkDaysText = useMemo(
    () =>
      workSetting.workDays
        .map((id) => WORKDAY_LABELS.find((d) => d.id === id)?.short)
        .filter(Boolean)
        .join(', '),
    [workSetting.workDays]
  );

  const handleSelfieSubmit = async (photoDataUrl: string, locationText?: string) => {
    if (cameraMode === 'check-in') {
      await performCheckIn({
        employee,
        photoDataUrl,
        locationText,
        workSetting,
      });
      onNotify(`Check-in selfie berhasil dicatat (${formatDateDDMMMYYYY(todayKey)}).`);
    } else if (cameraMode === 'check-out' && todayAttendance) {
      await performCheckOut({
        attendance: todayAttendance,
        photoDataUrl,
        locationText,
      });
      onNotify(`Check-out selfie berhasil dicatat (${formatDateDDMMMYYYY(todayKey)}).`);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      onNotify('Alasan pengajuan minimal 3 karakter.');
      return;
    }
    const safeEnd = endDate < startDate ? startDate : endDate;
    setSubmittingLeave(true);
    try {
      await submitLeaveRequest({
        employee,
        leaveType,
        startDate,
        endDate: safeEnd,
        reason,
      });
      setReason('');
      setStartDate(todayKey);
      setEndDate(todayKey);
      onNotify('Pengajuan cuti berhasil dikirim ke manajer.');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSavePhone = async () => {
    setSavingPhone(true);
    try {
      await updateOwnPhone(employee.id, phoneDraft);
      setEditingPhone(false);
      onNotify('Nomor telepon berhasil diperbarui.');
    } finally {
      setSavingPhone(false);
    }
  };

  const navItems: { id: PwaTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'presensi', label: 'Presensi', icon: Camera },
    { id: 'cuti', label: 'Cuti', icon: CalendarDays },
    { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Smartphone-proportioned mobile app shell (430px centered on desktop, full screen on mobile) */}
      <div className="w-full max-w-[430px] min-h-screen bg-slate-50 sm:border-x sm:border-slate-200 flex flex-col pb-20 relative">
        {/* Compact Mobile Top App Bar (<= 56px) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/icon.svg"
              alt="KaryaSync"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-sm font-bold text-slate-900 whitespace-nowrap shrink-0">
              KaryaSync
            </span>
            {isAdminUser && allEmployeesForDemoSwitch.length > 1 && (
              <select
                aria-label="Pilih profil karyawan demo"
                value={employee.id}
                onChange={(e) => onSwitchEmployee(e.target.value)}
                className="text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 max-w-[115px] truncate min-h-[34px]"
              >
                {allEmployeesForDemoSwitch.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            {isAdminUser && (
              <button
                type="button"
                onClick={onSwitchToBackoffice}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-700/25 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap min-h-[36px]"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar akun"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 transition-colors min-h-[36px] min-w-[36px]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable 1-Column Mobile Feed */}
        <main className="flex-1 px-4 py-4 space-y-4">
          {/* TAB 1: BERANDA */}
          {activeTab === 'beranda' && (
            <div className="space-y-4">
              {/* Greeting & Primary Check-in/Check-out Selfie Card */}
              <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">
                      {formatDayAndDate(todayKey)}
                    </p>
                    <h1 className="mt-0.5 text-lg font-bold text-slate-900 truncate">
                      Halo, {employee.name}
                    </h1>
                    <p className="text-[11px] text-slate-500 truncate">
                      {employee.positionTitle} · <span className="font-mono tabular-nums">{employee.nip}</span>
                    </p>
                  </div>
                  <img
                    src={employee.avatarUrl || DEMO_EMPLOYEE_AVATAR}
                    alt={employee.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                </div>

                {/* Attendance Action Box */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Check-in</span>
                      <span className="mt-0.5 block font-mono text-base font-bold text-slate-900 tabular-nums">
                        {todayAttendance ? todayAttendance.checkInTimeStr : '--:--:--'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Check-out</span>
                      <span className="mt-0.5 block font-mono text-base font-bold text-slate-900 tabular-nums">
                        {todayAttendance?.checkOutTimeStr || '--:--:--'}
                      </span>
                    </div>
                  </div>

                  {!todayAttendance ? (
                    <button
                      type="button"
                      onClick={() => setCameraMode('check-in')}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white font-semibold text-sm py-3 px-4 transition-all min-h-[48px]"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Check-in Foto Selfie</span>
                    </button>
                  ) : !todayAttendance.checkOutTimeStr ? (
                    <button
                      type="button"
                      onClick={() => setCameraMode('check-out')}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-semibold text-sm py-3 px-4 transition-all min-h-[48px]"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Check-out Foto Selfie</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-medium text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        Presensi hari ini lengkap
                      </span>
                      <button
                        type="button"
                        onClick={() => setPhotoPreview(todayAttendance)}
                        className="font-semibold underline whitespace-nowrap"
                      >
                        Lihat Foto
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Compact 3-Column Mobile Metrics */}
              <section className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <span className="text-[11px] text-slate-500 block">Hadir</span>
                  <span className="mt-1 block font-mono text-base font-bold text-slate-900 tabular-nums">
                    {periodStats.totalPresent} hr
                  </span>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <span className="text-[11px] text-slate-500 block">Sisa Cuti</span>
                  <span className="mt-1 block font-mono text-base font-bold text-slate-900 tabular-nums">
                    {remainingLeaveQuota} hr
                  </span>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <span className="text-[11px] text-slate-500 block">Tarif/Hari</span>
                  <span className="mt-1 block font-mono text-xs font-bold text-teal-700 tabular-nums leading-6">
                    {formatCurrencyIDR(employee.dailyRate)}
                  </span>
                </div>
              </section>

              {/* Work Schedule Summary */}
              <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <h2 className="text-xs font-bold text-slate-900">Jadwal Kerja Aktif</h2>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Hari Kerja</span>
                    <span className="font-medium text-slate-900">{activeWorkDaysText}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Jam Masuk – Pulang</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {workSetting.checkInTime} – {workSetting.checkOutTime} WIB
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Toleransi Terlambat</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {workSetting.lateToleranceMinutes} menit
                    </span>
                  </div>
                </div>
              </section>

              {/* Recent Activity */}
              <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-xs font-bold text-slate-900">Riwayat Presensi Terakhir</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('presensi')}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-0.5"
                  >
                    <span>Semua</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {myAttendances.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500">
                    Belum ada catatan presensi. Ketuk Check-in Foto Selfie untuk memulai.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myAttendances.slice(0, 4).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setPhotoPreview(att)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors min-h-[60px]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={att.checkInPhoto}
                            alt={`Selfie ${att.dateKey}`}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 font-mono tabular-nums">
                              {formatDateDDMMMYYYY(att.dateKey)}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                              In {att.checkInTimeStr} · Out {att.checkOutTimeStr || '-'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            att.status === 'tepat_waktu' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {att.status === 'tepat_waktu' ? 'Tepat Waktu' : 'Terlambat'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: PRESENSI (CHECK-IN & CHECK-OUT SELFIE) */}
          {activeTab === 'presensi' && (
            <div className="space-y-4">
              <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <div>
                  <h1 className="text-base font-bold text-slate-900">Presensi Foto Selfie</h1>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Hari ini: <span className="font-mono font-semibold text-slate-800 tabular-nums">{formatDateDDMMMYYYY(todayKey)}</span> · Masuk <span className="font-mono tabular-nums">{workSetting.checkInTime}</span>
                  </p>
                </div>

                {!todayAttendance ? (
                  <button
                    type="button"
                    onClick={() => setCameraMode('check-in')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[48px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Check-in Selfie</span>
                  </button>
                ) : !todayAttendance.checkOutTimeStr ? (
                  <button
                    type="button"
                    onClick={() => setCameraMode('check-out')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[48px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Check-out Selfie</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Check-in &amp; Check-out Hari Ini Selesai</span>
                  </div>
                )}
              </section>

              <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100">
                  <h2 className="text-xs font-bold text-slate-900">
                    Catatan Kehadiran ({myAttendances.length})
                  </h2>
                </div>
                {myAttendances.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Belum ada riwayat presensi yang tercatat.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myAttendances.map((att) => (
                      <div key={att.id} className="p-4 space-y-2.5">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => setPhotoPreview(att)}
                            className="shrink-0 rounded-xl overflow-hidden border border-slate-200"
                          >
                            <img
                              src={att.checkInPhoto}
                              alt={`Selfie ${att.dateKey}`}
                              className="w-14 h-14 object-cover"
                            />
                          </button>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                                {formatDateDDMMMYYYY(att.dateKey)}
                              </span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  att.status === 'tepat_waktu' ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {att.status === 'tepat_waktu' ? 'Tepat Waktu' : 'Terlambat'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                              In: {att.checkInTimeStr} · Out: {att.checkOutTimeStr || 'Belum'}
                            </p>
                            {att.checkInLocation && (
                              <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="font-mono tabular-nums truncate">{att.checkInLocation}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                            +{formatCurrencyIDR(att.dailyRateSnapshot || employee.dailyRate)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPhotoPreview(att)}
                            className="text-xs font-semibold text-slate-700 hover:text-teal-700 border border-slate-200 rounded-lg px-3 py-1.5 min-h-[38px]"
                          >
                            Lihat Foto
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: CUTI */}
          {activeTab === 'cuti' && (
            <div className="space-y-4">
              <section className="rounded-2xl bg-white border border-slate-200 p-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h1 className="text-base font-bold text-slate-900">Ajukan Cuti / Izin</h1>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ditinjau langsung oleh manajer HR.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">Sisa Kuota</span>
                    <span className="font-mono text-sm font-bold text-teal-700 tabular-nums">
                      {remainingLeaveQuota} / {employee.annualLeaveQuota} hr
                    </span>
                  </div>
                </div>

                <form onSubmit={handleLeaveSubmit} className="mt-3.5 space-y-3.5">
                  <div>
                    <label htmlFor="leave-type" className="block text-xs font-medium text-slate-700 mb-1">
                      Jenis Pengajuan
                    </label>
                    <select
                      id="leave-type"
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
                    >
                      <option value="cuti_tahunan">Cuti Tahunan</option>
                      <option value="izin">Izin Keperluan</option>
                      <option value="sakit">Izin Sakit</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="leave-start" className="block text-xs font-medium text-slate-700 mb-1">
                        Tanggal Mulai
                      </label>
                      <input
                        id="leave-start"
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          if (endDate < e.target.value) setEndDate(e.target.value);
                        }}
                        required
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 min-h-[44px]"
                      />
                      <span className="mt-1 block text-[11px] font-mono text-slate-500 tabular-nums">
                        {formatDateDDMMMYYYY(startDate)}
                      </span>
                    </div>
                    <div>
                      <label htmlFor="leave-end" className="block text-xs font-medium text-slate-700 mb-1">
                        Tanggal Selesai
                      </label>
                      <input
                        id="leave-end"
                        type="date"
                        min={startDate}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 min-h-[44px]"
                      />
                      <span className="mt-1 block text-[11px] font-mono text-slate-500 tabular-nums">
                        {formatDateDDMMMYYYY(endDate)} ({calculateDaysBetween(startDate, endDate)} hr)
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="leave-reason" className="block text-xs font-medium text-slate-700 mb-1">
                      Alasan Cuti / Keterangan
                    </label>
                    <textarea
                      id="leave-reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Tuliskan keterangan singkat pengajuan cuti..."
                      required
                      minLength={3}
                      maxLength={500}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingLeave}
                    className="w-full rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
                  >
                    {submittingLeave ? 'Mengirim...' : 'Kirim Pengajuan Cuti'}
                  </button>
                </form>
              </section>

              <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100">
                  <h2 className="text-xs font-bold text-slate-900">Riwayat Pengajuan Cuti</h2>
                </div>
                {myLeaves.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Belum ada pengajuan cuti atau izin.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myLeaves.map((lv) => (
                      <div key={lv.id} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {getLeaveTypeLabel(lv.leaveType)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              lv.status === 'disetujui'
                                ? 'text-emerald-700'
                                : lv.status === 'ditolak'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {getLeaveStatusLabel(lv.status)}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)} · {lv.totalDays} hari
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{lv.reason}</p>
                        {lv.reviewerNote && (
                          <p className="text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                            Catatan Manajer: {lv.reviewerNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: LAPORAN */}
          {activeTab === 'laporan' && (
            <div className="space-y-4">
              <section className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-base font-bold text-slate-900">Laporan Bulanan</h1>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Tarif {formatCurrencyIDR(employee.dailyRate)}/hari hadir
                  </p>
                </div>
                <select
                  aria-label="Pilih periode laporan"
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 min-h-[42px] shrink-0"
                >
                  {periodOptions.map((p) => (
                    <option key={p} value={p}>
                      {formatPeriodLabel(p)}
                    </option>
                  ))}
                </select>
              </section>

              {/* 2x2 Mobile Summary Grid */}
              <section className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500 block">Total Hari Masuk</span>
                  <span className="mt-1 block font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {periodStats.totalPresent} hr
                  </span>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500 block">Akumulasi Upah</span>
                  <span className="mt-1 block font-mono text-base font-bold text-teal-700 tabular-nums leading-7">
                    {formatCurrencyIDR(periodStats.estimatedPay)}
                  </span>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500 block">Tepat Waktu</span>
                  <span className="mt-1 block font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {periodStats.onTime}
                  </span>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500 block">Terlambat</span>
                  <span className="mt-1 block font-mono text-lg font-bold text-amber-700 tabular-nums">
                    {periodStats.late}
                  </span>
                </div>
              </section>

              {/* Vertical Daily Cards (No horizontal table overflow) */}
              <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100">
                  <h2 className="text-xs font-bold text-slate-900">
                    Rincian Harian — {formatPeriodLabel(selectedPeriod)}
                  </h2>
                </div>
                {periodAttendances.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Tidak ada catatan masuk pada periode {formatPeriodLabel(selectedPeriod)}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {periodAttendances.map((att) => (
                      <div key={att.id} className="px-4 py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {formatDateDDMMMYYYY(att.dateKey)}
                          </span>
                          <span className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                            {formatCurrencyIDR(att.dailyRateSnapshot || employee.dailyRate)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-slate-600 tabular-nums">
                            {att.checkInTimeStr} – {att.checkOutTimeStr || '-'} · {computeDurationHours(att.checkInTimeStr, att.checkOutTimeStr)}
                          </span>
                          <span
                            className={`font-semibold ${
                              att.status === 'tepat_waktu' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {att.status === 'tepat_waktu' ? 'Tepat Waktu' : 'Terlambat'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 5: PROFIL (BIODATA & GAJI) */}
          {activeTab === 'profil' && (
            <div className="space-y-4">
              {/* Profile Header Card */}
              <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={employee.avatarUrl || DEMO_EMPLOYEE_AVATAR}
                    alt={employee.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <h1 className="text-base font-bold text-slate-900 truncate">{employee.name}</h1>
                    <p className="text-xs text-slate-600 truncate">
                      {employee.positionTitle} · {employee.department}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      NIP {employee.nip} · {formatDateDDMMMYYYY(employee.joinDate)}
                    </p>
                  </div>
                </div>

                {/* Segmented Toggle */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('biodata')}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors min-h-[40px] ${
                      profileSubTab === 'biodata'
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Biodata
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileSubTab('gaji')}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors min-h-[40px] ${
                      profileSubTab === 'gaji'
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rincian Gaji
                  </button>
                </div>
              </section>

              {profileSubTab === 'biodata' ? (
                <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
                  <h2 className="text-xs font-bold text-slate-900">Informasi Biodata</h2>
                  <div className="space-y-3">
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[11px] text-slate-500 block">Nomor Induk Pegawai (NIP)</span>
                      <span className="mt-0.5 block font-mono font-semibold text-slate-900 tabular-nums">
                        {employee.nip}
                      </span>
                    </div>
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[11px] text-slate-500 block">Jabatan &amp; Departemen</span>
                      <span className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-900">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {employee.positionTitle} ({employee.department})
                      </span>
                    </div>
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[11px] text-slate-500 block">Email Terdaftar</span>
                      <span className="mt-0.5 block font-medium text-slate-900">{employee.email}</span>
                    </div>
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[11px] text-slate-500 block">Tanggal Bergabung</span>
                      <span className="mt-0.5 block font-mono font-medium text-slate-900 tabular-nums">
                        {formatDateDDMMMYYYY(employee.joinDate)}
                      </span>
                    </div>
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[11px] text-slate-500 block">Status Kepegawaian</span>
                      <span className="mt-0.5 block font-semibold text-emerald-700">
                        {employee.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-500">Nomor Telepon</span>
                        {!editingPhone && (
                          <button
                            type="button"
                            onClick={() => {
                              setPhoneDraft(employee.phone || '');
                              setEditingPhone(true);
                            }}
                            className="text-xs font-semibold text-teal-700"
                          >
                            Ubah
                          </button>
                        )}
                      </div>
                      {editingPhone ? (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <input
                            type="tel"
                            value={phoneDraft}
                            onChange={(e) => setPhoneDraft(e.target.value)}
                            placeholder="0812-xxxx-xxxx"
                            className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-900 min-h-[40px]"
                          />
                          <button
                            type="button"
                            disabled={savingPhone}
                            onClick={handleSavePhone}
                            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white min-h-[40px]"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPhone(false)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 min-h-[40px]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-slate-900 tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {employee.phone || '-'}
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <section className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-teal-700" />
                        <span>Gaji Harian · {formatPeriodLabel(selectedPeriod)}</span>
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatCurrencyIDR(employee.dailyRate)} / hari masuk
                      </p>
                    </div>
                    <select
                      aria-label="Pilih periode gaji"
                      value={selectedPeriod}
                      onChange={(e) => setSelectedPeriod(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 min-h-[38px]"
                    >
                      {periodOptions.map((p) => (
                        <option key={p} value={p}>
                          {formatPeriodLabel(p)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-teal-50 border border-teal-200 p-3.5 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-teal-800 block">Total Diterima</span>
                        <span className="mt-0.5 block font-mono text-xl font-bold text-teal-900 tabular-nums">
                          {formatCurrencyIDR(periodStats.estimatedPay)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSlipModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 px-3 py-2 text-xs font-semibold text-white min-h-[40px]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Slip</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <span className="text-[11px] text-slate-500 block">Tarif Harian</span>
                        <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrencyIDR(employee.dailyRate)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <span className="text-[11px] text-slate-500 block">Hari Masuk</span>
                        <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {periodStats.totalPresent} hari
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-600">Status Pembayaran:</span>
                    <span
                      className={`font-semibold ${
                        activePayrollRecord?.status === 'sudah_dibayar'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {activePayrollRecord?.status === 'sudah_dibayar'
                        ? `Dibayar (${formatDateDDMMMYYYY(activePayrollRecord.paidDate)})`
                        : 'Belum Dibayar'}
                    </span>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>

        {/* Fixed Bottom 5-Tab Navigation aligned cleanly to 430px phone shell */}
        <nav
          aria-label="Navigasi utama karyawan"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 sm:border-x pb-safe no-print"
        >
          <div className="grid grid-cols-5 h-16">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors min-h-[44px] ${
                    isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Selfie Camera Modal */}
      {cameraMode && (
        <SelfieCameraModal
          mode={cameraMode}
          employeeName={employee.name}
          onClose={() => setCameraMode(null)}
          onSubmit={handleSelfieSubmit}
        />
      )}

      {/* Attendance Selfie Photo Viewer Modal (constrained to 430px phone width) */}
      {photoPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[400px] rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Bukti Selfie · {formatDateDDMMMYYYY(photoPreview.dateKey)}
                </h3>
                <p className="text-xs text-slate-500">{photoPreview.employeeName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoPreview(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 block font-mono">
                  In ({photoPreview.checkInTimeStr})
                </span>
                <img
                  src={photoPreview.checkInPhoto}
                  alt="Selfie Check-in"
                  className="w-full aspect-square object-cover rounded-xl border border-slate-200"
                />
                {photoPreview.checkInLocation && (
                  <p className="text-[10px] font-mono text-slate-500 tabular-nums break-words">
                    GPS: {photoPreview.checkInLocation}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 block font-mono">
                  Out ({photoPreview.checkOutTimeStr || 'Belum'})
                </span>
                {photoPreview.checkOutPhoto ? (
                  <>
                    <img
                      src={photoPreview.checkOutPhoto}
                      alt="Selfie Check-out"
                      className="w-full aspect-square object-cover rounded-xl border border-slate-200"
                    />
                    {photoPreview.checkOutLocation && (
                      <p className="text-[10px] font-mono text-slate-500 tabular-nums break-words">
                        GPS: {photoPreview.checkOutLocation}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="w-full aspect-square rounded-xl border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-[11px] text-slate-400 text-center px-2">
                    <Clock className="w-5 h-5 mb-1" />
                    Belum Check-out
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Slip Gaji Modal (constrained to 430px phone width) */}
      {showSlipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[400px] rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between no-print">
              <h3 className="text-sm font-bold text-slate-900">Slip Gaji Karyawan</h3>
              <button
                type="button"
                onClick={() => setShowSlipModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="border-b border-slate-200 pb-3">
                <p className="font-display font-bold text-base text-slate-900">KaryaSync HR</p>
                <p className="text-xs text-slate-500">
                  Slip Gaji Harian · {formatPeriodLabel(selectedPeriod)}
                </p>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nama Karyawan</span>
                  <span className="font-semibold text-slate-900">{employee.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">NIP</span>
                  <span className="font-mono text-slate-900 tabular-nums">{employee.nip}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jabatan</span>
                  <span className="text-slate-900">{employee.positionTitle}</span>
                </div>
              </div>
              <div className="border-t border-b border-slate-200 py-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Tarif Gaji Harian</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {formatCurrencyIDR(employee.dailyRate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Hari Masuk</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {periodStats.totalPresent} hari
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-sm">
                  <span className="text-slate-900">Total Gaji Bersih</span>
                  <span className="font-mono text-teal-800 tabular-nums">
                    {formatCurrencyIDR(periodStats.estimatedPay)}
                  </span>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Status Pembayaran</span>
                <span className="font-semibold text-slate-900">
                  {activePayrollRecord?.status === 'sudah_dibayar'
                    ? `Dibayar (${formatDateDDMMMYYYY(activePayrollRecord.paidDate)})`
                    : 'Belum Dibayar'}
                </span>
              </div>
            </div>
            <div className="px-4 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white min-h-[42px]"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
