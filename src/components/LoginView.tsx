import React, { useState } from 'react';
import { ArrowRight, ExternalLink, KeyRound, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import {
  DEMO_BUDI_EMAIL,
  DEMO_DEFAULT_PASSWORD,
  DEMO_MANAGER_EMAIL,
  DEMO_SITI_EMAIL,
  FIREBASE_AUTH_PROVIDERS_URL,
} from '../lib/firebase';
import type { AppWorkspaceView } from '../types/hrm';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onDemoLogin: (email: string, password: string, preferredView: AppWorkspaceView) => Promise<void>;
  loading: boolean;
  errorMsg: string | null;
  providerDisabledError: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onDemoLogin,
  loading,
  errorMsg,
  providerDisabledError,
}) => {
  const [selectedDemoRole, setSelectedDemoRole] = useState<'manager' | 'employee'>('employee');
  const [emailInput, setEmailInput] = useState(DEMO_BUDI_EMAIL);
  const [passwordInput, setPasswordInput] = useState(DEMO_DEFAULT_PASSWORD);

  const handleSelectDemoPreset = (role: 'manager' | 'employee', customEmail?: string) => {
    setSelectedDemoRole(role);
    if (customEmail) {
      setEmailInput(customEmail);
    } else if (role === 'manager') {
      setEmailInput(DEMO_MANAGER_EMAIL);
    } else {
      setEmailInput(DEMO_BUDI_EMAIL);
    }
    setPasswordInput(DEMO_DEFAULT_PASSWORD);
  };

  const handleDemoFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isManagerEmail = emailInput.trim().toLowerCase() === DEMO_MANAGER_EMAIL;
    const preferredView: AppWorkspaceView =
      isManagerEmail || selectedDemoRole === 'manager' ? 'backoffice' : 'pwa';
    await onDemoLogin(emailInput, passwordInput, preferredView);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Smartphone-proportioned container (430px centered on desktop, full screen on mobile) */}
      <div className="w-full max-w-[430px] min-h-screen bg-white sm:border-x sm:border-slate-200 flex flex-col">
        {/* Mobile App Top Bar */}
        <header className="h-14 px-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Ikon KaryaSync HR"
              className="w-8 h-8 rounded-xl shrink-0"
            />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              KaryaSync HR
            </span>
          </div>
          <PWAInstallButton compact />
        </header>

        {/* Compact 1-Column Mobile Login Body */}
        <main className="flex-1 px-5 py-6 flex flex-col justify-center space-y-5">
          <div>
            <p className="text-xs font-medium text-teal-700">
              Mobile PWA Karyawan &amp; Manajemen HR
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 leading-tight [text-wrap:balance]">
              Masuk Akun Demo
            </h1>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Pilih peran demo di bawah untuk langsung masuk ke aplikasi karyawan atau panel manajer tanpa akun Google.
            </p>
          </div>

          {/* Demo Role Preset Switcher */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Pilih Akun Demo (1-Klik Isi Otomatis)
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => handleSelectDemoPreset('employee')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 px-2 text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap ${
                  selectedDemoRole === 'employee'
                    ? 'bg-white text-teal-800 shadow-xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>Demo Karyawan</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectDemoPreset('manager')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 px-2 text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap ${
                  selectedDemoRole === 'manager'
                    ? 'bg-white text-teal-800 shadow-xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Demo Manajer</span>
              </button>
            </div>
          </div>

          {/* Compact Credential Box with quick-click rows */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] space-y-2">
            <button
              type="button"
              onClick={() => handleSelectDemoPreset('employee', DEMO_BUDI_EMAIL)}
              className="w-full flex items-center justify-between gap-2 text-left text-slate-700 hover:text-teal-800"
            >
              <span className="font-medium shrink-0">Karyawan 1:</span>
              <span className="font-mono text-slate-900 truncate">
                {DEMO_BUDI_EMAIL} / {DEMO_DEFAULT_PASSWORD}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectDemoPreset('employee', DEMO_SITI_EMAIL)}
              className="w-full flex items-center justify-between gap-2 text-left text-slate-700 hover:text-teal-800"
            >
              <span className="font-medium shrink-0">Karyawan 2:</span>
              <span className="font-mono text-slate-900 truncate">
                {DEMO_SITI_EMAIL} / {DEMO_DEFAULT_PASSWORD}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectDemoPreset('manager', DEMO_MANAGER_EMAIL)}
              className="w-full flex items-center justify-between gap-2 text-left text-slate-700 hover:text-teal-800 pt-1 border-t border-slate-200"
            >
              <span className="font-medium shrink-0">Manajer HR:</span>
              <span className="font-mono text-slate-900 truncate">
                {DEMO_MANAGER_EMAIL} / {DEMO_DEFAULT_PASSWORD}
              </span>
            </button>
          </div>

          {/* Login Form */}
          <form onSubmit={handleDemoFormSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="demo-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Demo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="demo-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 min-h-[46px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="demo-password" className="block text-xs font-medium text-slate-700 mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="demo-password"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  minLength={6}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 min-h-[46px]"
                />
              </div>
            </div>

            {providerDisabledError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
                <p className="font-semibold">
                  Aktifkan Login Email/Password di Firebase Console (1 Kali)
                </p>
                <p className="leading-relaxed text-[11px] text-amber-800">
                  1. Buka Pengaturan Provider Autentikasi Firebase.
                  <br />
                  2. Klik <strong>Add new provider</strong> lalu pilih <strong>Email/Password</strong>.
                  <br />
                  3. Aktifkan sakelar <strong>Enable</strong> dan klik <strong>Save</strong>, lalu coba masuk kembali.
                </p>
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-teal-800 underline"
                >
                  <span>Buka Firebase Console Providers</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {errorMsg && !providerDisabledError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[48px]"
            >
              <span>
                {loading
                  ? 'Memproses Masuk...'
                  : selectedDemoRole === 'manager'
                    ? 'Masuk sebagai Demo Manajer'
                    : 'Masuk sebagai Demo Karyawan'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </form>

          <div className="flex items-start gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              Akun demo tersambung langsung ke Cloud Firestore agar presensi foto selfie, cuti, dan payroll konsisten di semua perangkat.
            </span>
          </div>
        </main>
      </div>
    </div>
  );
};
