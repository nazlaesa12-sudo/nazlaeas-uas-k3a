import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarCheck2,
  Camera,
  Check,
  Clock,
  Edit3,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Printer,
  Search,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Attendance,
  Employee,
  LeaveRequest,
  PayrollRecord,
  Position,
  WorkSetting,
} from '../../types/hrm';
import {
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
  formatPeriodLabel,
  getCurrentPeriodKey,
  getLeaveStatusLabel,
  getLeaveTypeLabel,
  getLocalDateKey,
  WORKDAY_LABELS,
} from '../../utils/format';
import {
  deleteEmployee,
  deletePosition,
  markPayrollStatus,
  reviewLeaveRequest,
  saveWorkSettings,
  upsertEmployee,
  upsertPosition,
} from '../../services/hrmService';
import { PWAInstallButton } from '../PWAInstallButton';

type AdminSection = 'ringkasan' | 'karyawan' | 'jam-kerja' | 'kehadiran' | 'payroll';

interface BackofficePanelProps {
  currentAuthUid: string;
  employees: Employee[];
  positions: Position[];
  workSetting: WorkSetting;
  attendances: Attendance[];
  leaveRequests: LeaveRequest[];
  payrollRecords: PayrollRecord[];
  onSwitchToPWA: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

export const BackofficePanel: React.FC<BackofficePanelProps> = ({
  currentAuthUid,
  employees,
  positions,
  workSetting,
  attendances,
  leaveRequests,
  payrollRecords,
  onSwitchToPWA,
  onLogout,
  onNotify,
}) => {
  const [section, setSection] = useState<AdminSection>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sub-tabs
  const [empSubTab, setEmpSubTab] = useState<'karyawan' | 'jabatan'>('karyawan');
  const [attSubTab, setAttSubTab] = useState<'kehadiran' | 'cuti'>('kehadiran');

  // Filters
  const todayKey = getLocalDateKey();
  const currentPeriod = getCurrentPeriodKey();
  const [empSearch, setEmpSearch] = useState('');
  const [attDateFilter, setAttDateFilter] = useState('');
  const [attSearch, setAttSearch] = useState('');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<'all' | 'menunggu' | 'disetujui' | 'ditolak'>('all');
  const [payrollPeriod, setPayrollPeriod] = useState(currentPeriod);

  // Modals
  const [selfieModalAtt, setSelfieModalAtt] = useState<Attendance | null>(null);
  const [reviewModalLeave, setReviewModalLeave] = useState<{
    leave: LeaveRequest;
    decision: 'disetujui' | 'ditolak';
  } | null>(null);
  const [reviewNoteDraft, setReviewNoteDraft] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  // Employee Form Modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empForm, setEmpForm] = useState({
    nip: '',
    name: '',
    email: '',
    phone: '',
    positionId: positions[0]?.id || 'pos-ops',
    role: 'employee' as 'manager' | 'employee',
    dailyRate: 100000,
    joinDate: todayKey,
    annualLeaveQuota: 12,
    status: 'active' as 'active' | 'inactive',
  });
  const [savingEmp, setSavingEmp] = useState(false);

  // Position Form Modal
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [posForm, setPosForm] = useState({
    title: '',
    department: '',
    defaultDailyRate: 100000,
    description: '',
  });
  const [savingPos, setSavingPos] = useState(false);

  // Work Setting Form
  const [wsWorkDays, setWsWorkDays] = useState<number[]>(workSetting.workDays);
  const [wsCheckIn, setWsCheckIn] = useState(workSetting.checkInTime);
  const [wsCheckOut, setWsCheckOut] = useState(workSetting.checkOutTime);
  const [wsTolerance, setWsTolerance] = useState(workSetting.lateToleranceMinutes);
  const [savingWs, setSavingWs] = useState(false);

  // Slip modal
  const [slipTarget, setSlipTarget] = useState<{
    employee: Employee;
    daysPresent: number;
    dailyRate: number;
    totalAmount: number;
    status: string;
    paidDate?: string;
  } | null>(null);

  // Sync work settings draft when section opened
  const openWorkSettingsSection = () => {
    setWsWorkDays(workSetting.workDays);
    setWsCheckIn(workSetting.checkInTime);
    setWsCheckOut(workSetting.checkOutTime);
    setWsTolerance(workSetting.lateToleranceMinutes);
    setSection('jam-kerja');
    setMobileMenuOpen(false);
  };

  // Derived metrics
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === 'active'),
    [employees]
  );

  const todayAttendances = useMemo(
    () => attendances.filter((a) => a.dateKey === todayKey),
    [attendances, todayKey]
  );

  const pendingLeaves = useMemo(
    () => leaveRequests.filter((l) => l.status === 'menunggu'),
    [leaveRequests]
  );

  const periodOptions = useMemo(() => {
    const s = new Set<string>([currentPeriod]);
    attendances.forEach((a) => s.add(a.dateKey.slice(0, 7)));
    payrollRecords.forEach((p) => s.add(p.period));
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [currentPeriod, attendances, payrollRecords]);

  const payrollRows = useMemo(() => {
    return employees.map((emp) => {
      const empAtts = attendances.filter(
        (a) => a.employeeId === emp.id && a.dateKey.startsWith(payrollPeriod)
      );
      const daysPresent = empAtts.length;
      const dailyRate = emp.dailyRate || 100000;
      const totalAmount = empAtts.reduce(
        (sum, a) => sum + (a.dailyRateSnapshot || dailyRate),
        0
      );
      const record = payrollRecords.find(
        (p) => p.employeeId === emp.id && p.period === payrollPeriod
      );
      return {
        employee: emp,
        daysPresent,
        dailyRate,
        totalAmount,
        status: record?.status || 'belum_dibayar',
        paidDate: record?.paidDate,
      };
    });
  }, [employees, attendances, payrollRecords, payrollPeriod]);

  const totalPayrollAmount = useMemo(
    () => payrollRows.reduce((sum, r) => sum + r.totalAmount, 0),
    [payrollRows]
  );

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
        e.positionTitle.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [employees, empSearch]);

  const filteredAttendances = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return [...attendances]
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .filter((a) => {
        if (attDateFilter && a.dateKey !== attDateFilter) return false;
        if (q && !a.employeeName.toLowerCase().includes(q) && !a.employeeNip.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
  }, [attendances, attDateFilter, attSearch]);

  const filteredLeaves = useMemo(() => {
    return [...leaveRequests]
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .filter((l) => (leaveStatusFilter === 'all' ? true : l.status === leaveStatusFilter));
  }, [leaveRequests, leaveStatusFilter]);

  // Handlers
  const openAddEmployee = () => {
    const defaultPos = positions[0];
    setEditingEmp(null);
    setEmpForm({
      nip: `KRS-2026-${String(employees.length + 1).padStart(3, '0')}`,
      name: '',
      email: '',
      phone: '',
      positionId: defaultPos?.id || 'pos-ops',
      role: 'employee',
      dailyRate: defaultPos?.defaultDailyRate ?? 100000,
      joinDate: todayKey,
      annualLeaveQuota: 12,
      status: 'active',
    });
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    setEditingEmp(emp);
    setEmpForm({
      nip: emp.nip,
      name: emp.name,
      email: emp.email,
      phone: emp.phone || '',
      positionId: emp.positionId,
      role: emp.role,
      dailyRate: emp.dailyRate,
      joinDate: emp.joinDate,
      annualLeaveQuota: emp.annualLeaveQuota,
      status: emp.status,
    });
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const pos = positions.find((p) => p.id === empForm.positionId) || positions[0];
    if (!pos) {
      onNotify('Buat minimal 1 jabatan terlebih dahulu.');
      return;
    }
    setSavingEmp(true);
    try {
      await upsertEmployee({
        id: editingEmp?.id,
        nip: empForm.nip,
        name: empForm.name,
        email: empForm.email,
        phone: empForm.phone,
        positionId: pos.id,
        positionTitle: pos.title,
        department: pos.department,
        role: empForm.role,
        dailyRate: Number(empForm.dailyRate) || 100000,
        joinDate: empForm.joinDate,
        annualLeaveQuota: Number(empForm.annualLeaveQuota) || 12,
        status: empForm.status,
        authUid: editingEmp?.authUid || currentAuthUid,
        avatarUrl: editingEmp?.avatarUrl,
      });
      setEmpModalOpen(false);
      onNotify(editingEmp ? 'Data karyawan diperbarui.' : 'Karyawan baru ditambahkan.');
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    await deleteEmployee(emp.id);
    onNotify(`Karyawan ${emp.name} dihapus.`);
  };

  const openAddPosition = () => {
    setEditingPos(null);
    setPosForm({
      title: '',
      department: '',
      defaultDailyRate: 100000,
      description: '',
    });
    setPosModalOpen(true);
  };

  const openEditPosition = (pos: Position) => {
    setEditingPos(pos);
    setPosForm({
      title: pos.title,
      department: pos.department,
      defaultDailyRate: pos.defaultDailyRate,
      description: pos.description || '',
    });
    setPosModalOpen(true);
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPos(true);
    try {
      await upsertPosition({
        id: editingPos?.id,
        title: posForm.title,
        department: posForm.department,
        defaultDailyRate: Number(posForm.defaultDailyRate) || 100000,
        description: posForm.description,
      });
      setPosModalOpen(false);
      onNotify(editingPos ? 'Data jabatan diperbarui.' : 'Jabatan baru ditambahkan.');
    } finally {
      setSavingPos(false);
    }
  };

  const handleDeletePosition = async (pos: Position) => {
    await deletePosition(pos.id);
    onNotify(`Jabatan ${pos.title} dihapus.`);
  };

  const handleSaveWorkSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWs(true);
    try {
      await saveWorkSettings({
        workDays: wsWorkDays,
        checkInTime: wsCheckIn,
        checkOutTime: wsCheckOut,
        lateToleranceMinutes: Number(wsTolerance) || 0,
      });
      onNotify('Pengaturan hari dan jam kerja tersimpan.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingWs(false);
    }
  };

  const handleConfirmLeaveReview = async () => {
    if (!reviewModalLeave) return;
    setReviewSaving(true);
    try {
      await reviewLeaveRequest({
        leaveId: reviewModalLeave.leave.id,
        status: reviewModalLeave.decision,
        reviewerNote: reviewNoteDraft,
      });
      onNotify(
        reviewModalLeave.decision === 'disetujui'
          ? 'Pengajuan cuti disetujui.'
          : 'Pengajuan cuti ditolak.'
      );
      setReviewModalLeave(null);
      setReviewNoteDraft('');
    } finally {
      setReviewSaving(false);
    }
  };

  const handleTogglePayrollPaid = async (row: (typeof payrollRows)[number]) => {
    const nextStatus = row.status === 'sudah_dibayar' ? 'belum_dibayar' : 'sudah_dibayar';
    await markPayrollStatus({
      employee: row.employee,
      period: payrollPeriod,
      daysPresent: row.daysPresent,
      dailyRate: row.dailyRate,
      totalAmount: row.totalAmount,
      status: nextStatus,
    });
    onNotify(
      nextStatus === 'sudah_dibayar'
        ? `Payroll ${row.employee.name} ditandai sudah dibayar.`
        : `Status payroll ${row.employee.name} dikembalikan ke belum dibayar.`
    );
  };

  const sectionTitle: Record<AdminSection, string> = {
    ringkasan: 'Ringkasan Manajemen',
    karyawan: 'Data Karyawan & Jabatan',
    'jam-kerja': 'Hari & Jam Kerja',
    kehadiran: 'Kehadiran & Pengajuan Cuti',
    payroll: 'Payroll Harian',
  };

  const sidebarItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'karyawan', label: 'Karyawan & Jabatan', icon: Users },
    { id: 'jam-kerja', label: 'Hari & Jam Kerja', icon: Clock },
    { id: 'kehadiran', label: 'Kehadiran & Cuti', icon: CalendarCheck2 },
    { id: 'payroll', label: 'Payroll Harian', icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex w-[248px] shrink-0 flex-col bg-white border-r border-slate-200 no-print">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            KaryaSync HR
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'jam-kerja') {
                    openWorkSettingsSection();
                  } else {
                    setSection(item.id);
                  }
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] ${
                  active
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={onSwitchToPWA}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[42px]"
          >
            <Smartphone className="w-4 h-4 text-teal-700" />
            <span>Buka PWA Karyawan</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors min-h-[40px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">KaryaSync HR</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'jam-kerja') {
                        openWorkSettingsSection();
                      } else {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium min-h-[44px] ${
                      active ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={onSwitchToPWA}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-800 min-h-[44px]"
              >
                <Smartphone className="w-4 h-4 text-teal-700" />
                <span>Buka PWA Karyawan</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 3-Zone Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>Backoffice</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{sectionTitle[section]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onSwitchToPWA}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[40px]"
            >
              <Smartphone className="w-4 h-4" />
              <span>PWA Karyawan</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* SECTION 1: RINGKASAN */}
          {section === 'ringkasan' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <span className="text-xs text-slate-500 block">Karyawan Aktif</span>
                  <span className="mt-1 block font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {activeEmployees.length}
                  </span>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <span className="text-xs text-slate-500 block">Hadir Hari Ini ({formatDateDDMMMYYYY(todayKey)})</span>
                  <span className="mt-1 block font-mono text-2xl font-bold text-teal-700 tabular-nums">
                    {todayAttendances.length}
                  </span>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <span className="text-xs text-slate-500 block">Cuti Menunggu Persetujuan</span>
                  <span className="mt-1 block font-mono text-2xl font-bold text-amber-700 tabular-nums">
                    {pendingLeaves.length}
                  </span>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <span className="text-xs text-slate-500 block">Payroll ({formatPeriodLabel(currentPeriod)})</span>
                  <span className="mt-1 block font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {formatCurrencyIDR(totalPayrollAmount)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Today's Selfie Attendance */}
                <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">
                      Presensi Hari Ini · {formatDateDDMMMYYYY(todayKey)}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('kehadiran')}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                    >
                      Lihat Semua
                    </button>
                  </div>
                  {todayAttendances.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada karyawan yang melakukan Check-in selfie hari ini.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {todayAttendances.map((att) => (
                        <div
                          key={att.id}
                          className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={att.checkInPhoto}
                              alt={att.employeeName}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {att.employeeName}
                              </p>
                              <p className="text-xs font-mono text-slate-500 tabular-nums">
                                Masuk {att.checkInTimeStr} · Pulang {att.checkOutTimeStr || '-'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelfieModalAtt(att)}
                            className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
                          >
                            Selfie
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Pending Leave Queue */}
                <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">Antrean Persetujuan Cuti</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setAttSubTab('cuti');
                        setSection('kehadiran');
                      }}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                    >
                      Kelola Cuti
                    </button>
                  </div>
                  {pendingLeaves.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Tidak ada pengajuan cuti yang menunggu keputusan.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {pendingLeaves.slice(0, 5).map((lv) => (
                        <div key={lv.id} className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">{lv.employeeName}</span>
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {formatDateDDMMMYYYY(lv.startDate)} ({lv.totalDays} hr)
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2">{lv.reason}</p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewNoteDraft('');
                                setReviewModalLeave({ leave: lv, decision: 'disetujui' });
                              }}
                              className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewNoteDraft('');
                                setReviewModalLeave({ leave: lv, decision: 'ditolak' });
                              }}
                              className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                            >
                              Tolak
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* SECTION 2: KARYAWAN & JABATAN */}
          {section === 'karyawan' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 self-start">
                  <button
                    type="button"
                    onClick={() => setEmpSubTab('karyawan')}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[38px] ${
                      empSubTab === 'karyawan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Data Karyawan ({employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpSubTab('jabatan')}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[38px] ${
                      empSubTab === 'jabatan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Data Jabatan ({positions.length})
                  </button>
                </div>

                {empSubTab === 'karyawan' ? (
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        placeholder="Cari nama atau NIP..."
                        className="rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 min-h-[40px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openAddEmployee}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Karyawan</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={openAddPosition}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px] self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Jabatan</span>
                  </button>
                )}
              </div>

              {empSubTab === 'karyawan' ? (
                <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">NIP</th>
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4">Jabatan &amp; Dept</th>
                          <th className="py-3 px-4">Tgl Gabung</th>
                          <th className="py-3 px-4 text-right">Tarif/Hari</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredEmployees.map((emp) => (
                          <tr key={emp.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {emp.nip}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{emp.name}</div>
                              <div className="text-[11px] text-slate-500">{emp.email}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-slate-900">{emp.positionTitle}</div>
                              <div className="text-[11px] text-slate-500">{emp.department}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {formatDateDDMMMYYYY(emp.joinDate)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatCurrencyIDR(emp.dailyRate)}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-semibold ${
                                  emp.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                                }`}
                              >
                                {emp.status === 'active' ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditEmployee(emp)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-700 px-2 py-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEmployee(emp)}
                                className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 px-2 py-1 ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredEmployees.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              Tidak ada data karyawan yang sesuai.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Nama Jabatan</th>
                          <th className="py-3 px-4">Departemen</th>
                          <th className="py-3 px-4 text-right">Tarif Default/Hari</th>
                          <th className="py-3 px-4">Deskripsi</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {positions.map((pos) => (
                          <tr key={pos.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-semibold text-slate-900">
                              <span className="inline-flex items-center gap-2">
                                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                                {pos.title}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700">{pos.department}</td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCurrencyIDR(pos.defaultDailyRate)}
                            </td>
                            <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                              {pos.description || '-'}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditPosition(pos)}
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-700 px-2 py-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePosition(pos)}
                                className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 px-2 py-1 ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: HARI & JAM KERJA */}
          {section === 'jam-kerja' && (
            <div className="max-w-2xl rounded-xl bg-white border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900">Konfigurasi Hari &amp; Jam Kerja</h2>
              <p className="mt-1 text-xs text-slate-500">
                Pengaturan ini langsung disinkronkan ke aplikasi PWA karyawan untuk menentukan status Check-in tepat waktu atau terlambat.
              </p>

              <form onSubmit={handleSaveWorkSettings} className="mt-6 space-y-5">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Hari Kerja Aktif
                  </span>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {WORKDAY_LABELS.map((day) => {
                      const active = wsWorkDays.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() =>
                            setWsWorkDays((prev) =>
                              prev.includes(day.id)
                                ? prev.filter((d) => d !== day.id)
                                : [...prev, day.id].sort((a, b) => a - b)
                            )
                          }
                          className={`rounded-xl py-2.5 text-xs font-semibold border transition-colors min-h-[42px] ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {day.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="ws-in" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Jam Masuk
                    </label>
                    <input
                      id="ws-in"
                      type="time"
                      value={wsCheckIn}
                      onChange={(e) => setWsCheckIn(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono text-slate-900 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="ws-out" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Jam Pulang
                    </label>
                    <input
                      id="ws-out"
                      type="time"
                      value={wsCheckOut}
                      onChange={(e) => setWsCheckOut(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono text-slate-900 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="ws-tol" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Toleransi Terlambat (Menit)
                    </label>
                    <input
                      id="ws-tol"
                      type="number"
                      min={0}
                      max={180}
                      value={wsTolerance}
                      onChange={(e) => setWsTolerance(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono text-slate-900 min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingWs}
                    className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
                  >
                    {savingWs ? 'Menyimpan...' : 'Simpan Pengaturan Kerja'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECTION 4: KEHADIRAN & CUTI */}
          {section === 'kehadiran' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 self-start">
                  <button
                    type="button"
                    onClick={() => setAttSubTab('kehadiran')}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[38px] ${
                      attSubTab === 'kehadiran' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Data Kehadiran ({attendances.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttSubTab('cuti')}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[38px] ${
                      attSubTab === 'cuti' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Pengajuan Cuti ({leaveRequests.length})
                  </button>
                </div>

                {attSubTab === 'kehadiran' ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="date"
                      aria-label="Filter tanggal kehadiran"
                      value={attDateFilter}
                      onChange={(e) => setAttDateFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 min-h-[40px]"
                    />
                    {attDateFilter && (
                      <button
                        type="button"
                        onClick={() => setAttDateFilter('')}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2"
                      >
                        Reset
                      </button>
                    )}
                    <input
                      type="text"
                      value={attSearch}
                      onChange={(e) => setAttSearch(e.target.value)}
                      placeholder="Cari karyawan..."
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 min-h-[40px]"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 self-start sm:self-auto">
                    {(['all', 'menunggu', 'disetujui', 'ditolak'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setLeaveStatusFilter(st)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          leaveStatusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {st === 'all' ? 'Semua' : getLeaveStatusLabel(st)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {attSubTab === 'kehadiran' ? (
                <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Tanggal</th>
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4">Check-in</th>
                          <th className="py-3 px-4">Check-out</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Bukti Selfie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredAttendances.map((att) => (
                          <tr key={att.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatDateDDMMMYYYY(att.dateKey)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{att.employeeName}</div>
                              <div className="font-mono text-[11px] text-slate-500 tabular-nums">{att.employeeNip}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                              <div>{att.checkInTimeStr}</div>
                              {att.checkInLocation && (
                                <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[140px]">{att.checkInLocation}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                              {att.checkOutTimeStr || '-'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-semibold ${
                                  att.status === 'tepat_waktu' ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {att.status === 'tepat_waktu' ? 'Tepat Waktu' : 'Terlambat'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelfieModalAtt(att)}
                                className="inline-flex items-center gap-1.5 text-teal-700 hover:text-teal-800 font-semibold"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>Lihat Foto</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredAttendances.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              Belum ada data presensi pada filter ini.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4">Jenis</th>
                          <th className="py-3 px-4">Rentang Tanggal</th>
                          <th className="py-3 px-4">Alasan</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Keputusan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredLeaves.map((lv) => (
                          <tr key={lv.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{lv.employeeName}</div>
                              <div className="font-mono text-[11px] text-slate-500 tabular-nums">{lv.employeeNip}</div>
                            </td>
                            <td className="py-3 px-4 text-slate-700">{getLeaveTypeLabel(lv.leaveType)}</td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)} ({lv.totalDays} hr)
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs">
                              <p className="line-clamp-2">{lv.reason}</p>
                              {lv.reviewerNote && (
                                <p className="text-[11px] text-slate-400 mt-0.5">Catatan: {lv.reviewerNote}</p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-semibold ${
                                  lv.status === 'disetujui'
                                    ? 'text-emerald-700'
                                    : lv.status === 'ditolak'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {getLeaveStatusLabel(lv.status)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {lv.status === 'menunggu' ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewNoteDraft('');
                                      setReviewModalLeave({ leave: lv, decision: 'disetujui' });
                                    }}
                                    className="rounded-lg bg-teal-700 hover:bg-teal-800 px-3 py-1.5 text-xs font-semibold text-white"
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewNoteDraft('');
                                      setReviewModalLeave({ leave: lv, decision: 'ditolak' });
                                    }}
                                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                                  >
                                    Tolak
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400">Selesai</span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {filteredLeaves.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              Tidak ada data pengajuan cuti.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: PAYROLL HARIAN */}
          {section === 'payroll' && (
            <div className="space-y-5">
              <section className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Payroll Harian — {formatPeriodLabel(payrollPeriod)}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Model gaji harian otomatis (default Rp 100.000/hari): setiap hari hadir dihitung langsung dari presensi Check-in.
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500 block">Total Beban Payroll</span>
                    <span className="font-mono text-base font-bold text-teal-800 tabular-nums">
                      {formatCurrencyIDR(totalPayrollAmount)}
                    </span>
                  </div>
                  <select
                    aria-label="Pilih periode payroll"
                    value={payrollPeriod}
                    onChange={(e) => setPayrollPeriod(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 min-h-[42px]"
                  >
                    {periodOptions.map((p) => (
                      <option key={p} value={p}>
                        {formatPeriodLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Karyawan</th>
                        <th className="py-3 px-4">Jabatan</th>
                        <th className="py-3 px-4 text-right">Hari Masuk</th>
                        <th className="py-3 px-4 text-right">Tarif/Hari</th>
                        <th className="py-3 px-4 text-right">Total Gaji</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {payrollRows.map((row) => (
                        <tr key={row.employee.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{row.employee.name}</div>
                            <div className="font-mono text-[11px] text-slate-500 tabular-nums">{row.employee.nip}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{row.employee.positionTitle}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {row.daysPresent} hr
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                            {formatCurrencyIDR(row.dailyRate)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {formatCurrencyIDR(row.totalAmount)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                row.status === 'sudah_dibayar' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {row.status === 'sudah_dibayar'
                                ? `Dibayar (${formatDateDDMMMYYYY(row.paidDate)})`
                                : 'Belum Dibayar'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleTogglePayrollPaid(row)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                row.status === 'sudah_dibayar'
                                  ? 'border border-slate-200 text-slate-600 hover:bg-slate-100'
                                  : 'bg-teal-700 text-white hover:bg-teal-800'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{row.status === 'sudah_dibayar' ? 'Batalkan' : 'Tandai Dibayar'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSlipTarget(row)}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-700 px-2 py-1 ml-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Slip</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Selfie Photo Viewer Modal */}
      {selfieModalAtt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Foto Selfie Presensi · {formatDateDDMMMYYYY(selfieModalAtt.dateKey)}
                </h3>
                <p className="text-xs text-slate-500">
                  {selfieModalAtt.employeeName} ({selfieModalAtt.employeeNip})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelfieModalAtt(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Check-in ({selfieModalAtt.checkInTimeStr})
                </span>
                <img
                  src={selfieModalAtt.checkInPhoto}
                  alt="Selfie Check-in"
                  className="w-full aspect-square object-cover rounded-xl border border-slate-200"
                />
                {selfieModalAtt.checkInLocation && (
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    GPS: {selfieModalAtt.checkInLocation}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Check-out ({selfieModalAtt.checkOutTimeStr || 'Belum'})
                </span>
                {selfieModalAtt.checkOutPhoto ? (
                  <>
                    <img
                      src={selfieModalAtt.checkOutPhoto}
                      alt="Selfie Check-out"
                      className="w-full aspect-square object-cover rounded-xl border border-slate-200"
                    />
                    {selfieModalAtt.checkOutLocation && (
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        GPS: {selfieModalAtt.checkOutLocation}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="w-full aspect-square rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                    Belum Check-out
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Leave Decision Modal */}
      {reviewModalLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {reviewModalLeave.decision === 'disetujui' ? 'Setujui Pengajuan Cuti' : 'Tolak Pengajuan Cuti'}
              </h3>
              <button
                type="button"
                onClick={() => setReviewModalLeave(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                <p className="font-semibold text-slate-900">{reviewModalLeave.leave.employeeName}</p>
                <p className="font-mono text-slate-600 tabular-nums">
                  {formatDateDDMMMYYYY(reviewModalLeave.leave.startDate)} – {formatDateDDMMMYYYY(reviewModalLeave.leave.endDate)} ({reviewModalLeave.leave.totalDays} hari)
                </p>
                <p className="text-slate-600">{reviewModalLeave.leave.reason}</p>
              </div>
              <div>
                <label htmlFor="rev-note" className="block font-semibold text-slate-700 mb-1.5">
                  Catatan Manajer (Opsional)
                </label>
                <textarea
                  id="rev-note"
                  rows={3}
                  value={reviewNoteDraft}
                  onChange={(e) => setReviewNoteDraft(e.target.value)}
                  placeholder="Tambahkan catatan singkat untuk karyawan..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewModalLeave(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[40px]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={reviewSaving}
                  onClick={handleConfirmLeaveReview}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold text-white min-h-[40px] ${
                    reviewModalLeave.decision === 'disetujui'
                      ? 'bg-teal-700 hover:bg-teal-800'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {reviewSaving
                    ? 'Memproses...'
                    : reviewModalLeave.decision === 'disetujui'
                      ? 'Konfirmasi Setujui'
                      : 'Konfirmasi Tolak'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Employee Add/Edit Modal */}
      {empModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingEmp ? 'Ubah Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    required
                    value={empForm.nip}
                    onChange={(e) => setEmpForm({ ...empForm, nip: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={empForm.name}
                    onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={empForm.email}
                    onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Telepon</label>
                  <input
                    type="text"
                    value={empForm.phone}
                    onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                  <select
                    value={empForm.positionId}
                    onChange={(e) => {
                      const pos = positions.find((p) => p.id === e.target.value);
                      setEmpForm({
                        ...empForm,
                        positionId: e.target.value,
                        dailyRate: pos ? pos.defaultDailyRate : empForm.dailyRate,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  >
                    {positions.map((pos) => (
                      <option key={pos.id} value={pos.id}>
                        {pos.title} ({pos.department})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tarif Gaji Harian (Rp)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={5000}
                    value={empForm.dailyRate}
                    onChange={(e) => setEmpForm({ ...empForm, dailyRate: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Bergabung ({formatDateDDMMMYYYY(empForm.joinDate)})
                  </label>
                  <input
                    type="date"
                    required
                    value={empForm.joinDate}
                    onChange={(e) => setEmpForm({ ...empForm, joinDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Peran &amp; Status</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={empForm.role}
                      onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as 'manager' | 'employee' })}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 min-h-[42px]"
                    >
                      <option value="employee">Karyawan</option>
                      <option value="manager">Manajer</option>
                    </select>
                    <select
                      value={empForm.status}
                      onChange={(e) => setEmpForm({ ...empForm, status: e.target.value as 'active' | 'inactive' })}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 min-h-[42px]"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[42px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEmp}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white min-h-[42px]"
                >
                  {savingEmp ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Position Add/Edit Modal */}
      {posModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingPos ? 'Ubah Data Jabatan' : 'Tambah Jabatan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setPosModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePosition} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Jabatan</label>
                <input
                  type="text"
                  required
                  value={posForm.title}
                  onChange={(e) => setPosForm({ ...posForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Departemen</label>
                <input
                  type="text"
                  required
                  value={posForm.department}
                  onChange={(e) => setPosForm({ ...posForm, department: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tarif Harian Default (Rp)</label>
                <input
                  type="number"
                  required
                  min={0}
                  step={5000}
                  value={posForm.defaultDailyRate}
                  onChange={(e) => setPosForm({ ...posForm, defaultDailyRate: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={posForm.description}
                  onChange={(e) => setPosForm({ ...posForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPosModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[42px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPos}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white min-h-[42px]"
                >
                  {savingPos ? 'Menyimpan...' : 'Simpan Jabatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Slip Gaji Modal */}
      {slipTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <h3 className="text-sm font-bold text-slate-900">Slip Gaji Karyawan</h3>
              <button
                type="button"
                onClick={() => setSlipTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="border-b border-slate-200 pb-3">
                <p className="font-display font-bold text-base text-slate-900">KaryaSync HR</p>
                <p className="text-xs text-slate-500">
                  Slip Gaji Harian · Periode {formatPeriodLabel(payrollPeriod)}
                </p>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nama Karyawan</span>
                  <span className="font-semibold text-slate-900">{slipTarget.employee.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">NIP</span>
                  <span className="font-mono text-slate-900 tabular-nums">{slipTarget.employee.nip}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jabatan</span>
                  <span className="text-slate-900">{slipTarget.employee.positionTitle}</span>
                </div>
              </div>
              <div className="border-t border-b border-slate-200 py-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Tarif Harian</span>
                  <span className="font-mono text-slate-900 tabular-nums">{formatCurrencyIDR(slipTarget.dailyRate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Hari Masuk</span>
                  <span className="font-mono text-slate-900 tabular-nums">{slipTarget.daysPresent} hari</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-sm">
                  <span className="text-slate-900">Total Gaji Bersih</span>
                  <span className="font-mono text-teal-800 tabular-nums">
                    {formatCurrencyIDR(slipTarget.totalAmount)}
                  </span>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Status Pembayaran</span>
                <span className="font-semibold text-slate-900">
                  {slipTarget.status === 'sudah_dibayar'
                    ? `Sudah Dibayar (${formatDateDDMMMYYYY(slipTarget.paidDate)})`
                    : 'Belum Dibayar'}
                </span>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-semibold text-white min-h-[42px]"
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
