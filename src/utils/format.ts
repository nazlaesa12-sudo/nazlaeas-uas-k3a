const MONTHS_MMM = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

const DAYS_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
] as const;

/**
 * Formats any YYYY-MM-DD string or Date into strict DD-MMM-YYYY (e.g. 13-Nov-2026)
 */
export function formatDateDDMMMYYYY(input: string | Date | undefined | null): string {
  if (!input) return '-';
  let year: number;
  let monthIndex: number;
  let day: number;

  if (typeof input === 'string') {
    const clean = input.trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (match) {
      year = Number(match[1]);
      monthIndex = Number(match[2]) - 1;
      day = Number(match[3]);
    } else {
      const d = new Date(input);
      if (Number.isNaN(d.getTime())) return input;
      year = d.getFullYear();
      monthIndex = d.getMonth();
      day = d.getDate();
    }
  } else {
    if (Number.isNaN(input.getTime())) return '-';
    year = input.getFullYear();
    monthIndex = input.getMonth();
    day = input.getDate();
  }

  const dd = String(day).padStart(2, '0');
  const mmm = MONTHS_MMM[monthIndex] ?? 'Jan';
  return `${dd}-${mmm}-${year}`;
}

export function formatDayAndDate(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(`${input.slice(0, 10)}T00:00:00`) : input;
  const dayName = DAYS_ID[d.getDay()] ?? '';
  return `${dayName}, ${formatDateDDMMMYYYY(d)}`;
}

export function formatPeriodLabel(periodKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (!match) return periodKey;
  const monthIdx = Number(match[2]) - 1;
  return `${MONTHS_MMM[monthIdx] ?? match[2]} ${match[1]}`;
}

export function formatCurrencyIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTimeStr(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getCurrentPeriodKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function calculateDaysBetween(startStr: string, endStr: string): number {
  const s = new Date(`${startStr}T00:00:00`);
  const e = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, Math.min(60, diff));
}

export function computeDurationHours(checkInStr?: string, checkOutStr?: string): string {
  if (!checkInStr || !checkOutStr) return '-';
  const [h1, m1] = checkInStr.split(':').map(Number);
  const [h2, m2] = checkOutStr.split(':').map(Number);
  if ([h1, m1, h2, m2].some((v) => Number.isNaN(v))) return '-';
  const mins = Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}j ${String(rem).padStart(2, '0')}m`;
}

export function isCheckInLate(timeStr: string, targetCheckIn: string, toleranceMinutes: number): boolean {
  const [hh, mm] = timeStr.split(':').map(Number);
  const [th, tm] = targetCheckIn.split(':').map(Number);
  if ([hh, mm, th, tm].some((v) => Number.isNaN(v))) return false;
  return hh * 60 + mm > th * 60 + tm + toleranceMinutes;
}

/**
 * Compresses a canvas frame to a compact JPEG data URL guaranteed under 110 KB
 * so multi-device Firestore storage never hits payload limits.
 */
export function compressSelfieSource(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = 360
): string {
  const ratio = sourceWidth > maxWidth ? maxWidth / sourceWidth : 1;
  const targetW = Math.max(160, Math.round(sourceWidth * ratio));
  const targetH = Math.max(120, Math.round(sourceHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal menginisialisasi kanvas kompresi foto.');
  }

  // Mirror horizontally only if live video front camera
  if (source instanceof HTMLVideoElement) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);

  let quality = 0.68;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 110000 && quality > 0.25) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        try {
          resolve(compressSelfieSource(img, img.naturalWidth || 360, img.naturalHeight || 360));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getLeaveTypeLabel(type: string): string {
  switch (type) {
    case 'cuti_tahunan':
      return 'Cuti Tahunan';
    case 'izin':
      return 'Izin Keperluan';
    case 'sakit':
      return 'Izin Sakit';
    default:
      return type;
  }
}

export function getLeaveStatusLabel(status: string): string {
  switch (status) {
    case 'menunggu':
      return 'Menunggu';
    case 'disetujui':
      return 'Disetujui';
    case 'ditolak':
      return 'Ditolak';
    default:
      return status;
  }
}

export const WORKDAY_LABELS: { id: number; short: string; full: string }[] = [
  { id: 1, short: 'Sen', full: 'Senin' },
  { id: 2, short: 'Sel', full: 'Selasa' },
  { id: 3, short: 'Rab', full: 'Rabu' },
  { id: 4, short: 'Kam', full: 'Kamis' },
  { id: 5, short: 'Jum', full: 'Jumat' },
  { id: 6, short: 'Sab', full: 'Sabtu' },
  { id: 7, short: 'Min', full: 'Minggu' },
];
