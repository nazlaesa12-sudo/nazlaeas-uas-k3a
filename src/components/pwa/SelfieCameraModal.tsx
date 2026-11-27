import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, MapPin, RefreshCw, Upload, X } from 'lucide-react';
import {
  compressImageFile,
  compressSelfieSource,
  formatDateDDMMMYYYY,
  getLocalDateKey,
  getLocalTimeStr,
} from '../../utils/format';

interface SelfieCameraModalProps {
  mode: 'check-in' | 'check-out';
  employeeName: string;
  onClose: () => void;
  onSubmit: (photoDataUrl: string, locationText?: string) => Promise<void>;
}

export const SelfieCameraModal: React.FC<SelfieCameraModalProps> = ({
  mode,
  employeeName,
  onClose,
  onSubmit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [nowClock, setNowClock] = useState(() => getLocalTimeStr());
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ok' | 'skipped'>('loading');
  const [locationText, setLocationText] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayFormatted = formatDateDDMMMYYYY(getLocalDateKey());

  // Tick live clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(getLocalTimeStr());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Optional GPS lookup (never blocks attendance)
  const fetchOptionalGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('skipped');
      setLocationText('');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        setLocationText(`${lat}, ${lng} (±${Math.round(pos.coords.accuracy)}m)`);
        setGpsStatus('ok');
      },
      () => {
        setGpsStatus('skipped');
        setLocationText('');
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  };

  useEffect(() => {
    fetchOptionalGps();
  }, []);

  // Start camera stream
  const startCamera = async () => {
    setCameraError(null);
    setCameraReady(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Perangkat tidak mendukung kamera langsung. Silakan unggah foto selfie dari perangkat.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        'Akses kamera tidak diizinkan atau tidak tersedia. Anda tetap dapat mengunggah foto selfie lewat tombol Ambil / Pilih Foto.'
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!capturedPhoto) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [capturedPhoto]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    try {
      const dataUrl = compressSelfieSource(video, video.videoWidth, video.videoHeight, 360);
      setCapturedPhoto(dataUrl);
      stopCamera();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengambil foto selfie.');
    }
  };

  const handleFileFallback = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setCapturedPhoto(compressed);
      stopCamera();
      setCameraError(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleConfirmSubmit = async () => {
    if (!capturedPhoto) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(capturedPhoto, locationText || undefined);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan presensi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {mode === 'check-in' ? 'Check-in Foto Selfie' : 'Check-out Foto Selfie'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {employeeName} · <span className="font-mono tabular-nums">{todayFormatted}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Tutup kamera"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Camera Frame or Captured Image */}
          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
            {capturedPhoto ? (
              <img
                src={capturedPhoto}
                alt="Pratinjau foto selfie presensi"
                className="w-full h-full object-cover"
              />
            ) : cameraError ? (
              <div className="p-6 text-center text-slate-200 space-y-3">
                <Camera className="w-10 h-10 mx-auto text-slate-400" />
                <p className="text-xs leading-relaxed text-slate-300">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-500 transition-colors min-h-[44px]"
                >
                  <Upload className="w-4 h-4" />
                  <span>Ambil / Pilih Foto</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 text-xs text-slate-200">
                    Menyiapkan kamera depan...
                  </div>
                )}
              </>
            )}

            {/* Timestamp overlay */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 rounded-xl bg-slate-950/75 px-3 py-2 text-white backdrop-blur-xs">
              <span className="font-mono text-xs font-semibold tabular-nums">{nowClock} WIB</span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">{todayFormatted}</span>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileFallback}
            className="hidden"
          />

          {/* Optional GPS Status */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className={`w-4 h-4 shrink-0 ${gpsStatus === 'ok' ? 'text-teal-700' : 'text-slate-400'}`} />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-700">Lokasi GPS (Opsional)</p>
                <p className="text-[11px] font-mono text-slate-500 truncate tabular-nums">
                  {gpsStatus === 'loading' && 'Mengambil koordinat perangkat...'}
                  {gpsStatus === 'ok' && locationText}
                  {gpsStatus === 'skipped' && 'Koordinat tidak aktif — tetap dapat presensi'}
                </p>
              </div>
            </div>
            {gpsStatus === 'skipped' && (
              <button
                type="button"
                onClick={fetchOptionalGps}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 px-2 py-1"
              >
                Coba Lagi
              </button>
            )}
          </div>

          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {submitError}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex items-center gap-3">
          {!capturedPhoto ? (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors min-h-[46px] whitespace-nowrap"
              >
                Unggah Foto
              </button>
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleCaptureFrame}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                <Camera className="w-4 h-4" />
                <span>Ambil Foto Selfie</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCapturedPhoto(null)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors min-h-[46px]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Ulangi</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : mode === 'check-in'
                      ? 'Konfirmasi Check-in'
                      : 'Konfirmasi Check-out'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
