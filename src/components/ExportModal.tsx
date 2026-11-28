import { CheckCircle2, Download, Film, Loader2, Music, X } from 'lucide-react';
import { useState } from 'react';
import type { ExportFormat, ExportQuality, RecordingItem } from '../types/studio';
import { transcodeInBrowser } from '../utils/clientTranscoder';

interface ExportModalProps {
  recording: RecordingItem;
  onClose: () => void;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  label: string;
  desc: string;
  kind: 'video' | 'audio';
}> = [
  { id: 'mp4', label: 'MP4', desc: 'H.264 + AAC · Universal', kind: 'video' },
  { id: 'webm', label: 'WebM', desc: 'VP9 + Opus · Web ligero', kind: 'video' },
  { id: 'mov', label: 'MOV', desc: 'QuickTime · Edición Pro', kind: 'video' },
  { id: 'mkv', label: 'MKV', desc: 'Matroska · Alta fidelidad', kind: 'video' },
  { id: 'gif', label: 'GIF', desc: 'Animación · Clips rápidos', kind: 'video' },
  { id: 'mp3', label: 'MP3', desc: 'Solo audio · 192 kbps', kind: 'audio' },
  { id: 'wav', label: 'WAV', desc: 'Audio PCM sin pérdida', kind: 'audio' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ExportModal({ recording, onClose }: ExportModalProps) {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [isExporting, setIsExporting] = useState(false);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successFormat, setSuccessFormat] = useState<string | null>(null);

  const safeTitle = recording.title
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/^-|-$/g, '');

  const triggerDownload = (blobUrl: string, ext: string, revokeLater = false) => {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${safeTitle || 'grabacion'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revokeLater) {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    }
  };

  const handleDownload = async () => {
    setErrorMsg(null);
    setSuccessFormat(null);
    setProgressPct(null);

    // Instant client-side download when format matches native recording and quality is original
    if (selectedFormat === recording.nativeExt && quality === 'original') {
      triggerDownload(recording.url, selectedFormat, false);
      setSuccessFormat(selectedFormat.toUpperCase());
      return;
    }

    setIsExporting(true);
    try {
      // Check if server transcoder API is running (Node/Express host vs static GitHub Pages)
      let hasBackendTranscoder = false;
      try {
        const health = await fetch('./api/health');
        if (health.ok) {
          const data = (await health.json()) as { ok?: boolean };
          hasBackendTranscoder = Boolean(data?.ok);
        }
      } catch {
        hasBackendTranscoder = false;
      }

      if (hasBackendTranscoder) {
        const url = `./api/transcode?format=${encodeURIComponent(selectedFormat)}&quality=${encodeURIComponent(quality)}&sourceExt=${encodeURIComponent(recording.nativeExt)}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: recording.blob,
        });

        if (!response.ok) {
          let message = 'Error al convertir el video.';
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson.error) message = errJson.error;
          } catch {
            // ignore JSON parse failure
          }
          throw new Error(message);
        }

        const exportedBlob = await response.blob();
        const blobUrl = URL.createObjectURL(exportedBlob);
        triggerDownload(blobUrl, selectedFormat, true);
        setSuccessFormat(selectedFormat.toUpperCase());
      } else {
        // Static GitHub Pages mode: transcode 100% client-side in browser WASM
        setProgressPct(0);
        const exportedBlob = await transcodeInBrowser(
          recording.blob,
          recording.nativeExt,
          selectedFormat,
          quality,
          (pct) => setProgressPct(pct),
        );
        const blobUrl = URL.createObjectURL(exportedBlob);
        triggerDownload(blobUrl, selectedFormat, true);
        setSuccessFormat(selectedFormat.toUpperCase());
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo exportar el archivo.');
    } finally {
      setIsExporting(false);
      setProgressPct(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exportar grabación"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl rounded-xl border border-white/[0.1] bg-[#10141D] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-50 truncate">
              {recording.title}
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              {formatTime(recording.durationMs)} · {recording.width}×{recording.height} ·{' '}
              {formatBytes(recording.sizeBytes)} · {recording.nativeExt.toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de exportación"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Video Preview */}
          <div className="lg:col-span-7 space-y-3">
            <div className="aspect-video w-full rounded-lg overflow-hidden border border-white/[0.08] bg-black">
              <video
                src={recording.url}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
            <p className="text-xs text-slate-400">
              Revisa tu grabación antes de exportarla directamente al formato que necesites.
            </p>
          </div>

          {/* Export Format & Quality */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-200">
                Formato de exportación
              </span>
              <div className="grid grid-cols-2 gap-2">
                {FORMAT_OPTIONS.map((fmt) => {
                  const isActive = selectedFormat === fmt.id;
                  const disabled = fmt.kind === 'audio' && !recording.hasAudio;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={disabled || isExporting}
                      onClick={() => setSelectedFormat(fmt.id)}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-[#172131] border-sky-400/60 text-slate-50'
                          : 'bg-[#151A24] border-white/[0.07] text-slate-300 hover:bg-[#1B2230]'
                      }`}
                    >
                      {fmt.kind === 'video' ? (
                        <Film
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isActive ? 'text-sky-400' : 'text-slate-400'
                          }`}
                        />
                      ) : (
                        <Music
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isActive ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{fmt.label}</div>
                        <div className="text-[11px] text-slate-400 truncate">{fmt.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedFormat !== 'mp3' && selectedFormat !== 'wav' && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-200">
                  Calidad y compresión
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'original', label: 'Máxima' },
                      { id: 'high', label: 'Alta' },
                      { id: 'medium', label: 'Compacta' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setQuality(q.id)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium cursor-pointer ${
                        quality === q.id
                          ? 'bg-[#172131] border-sky-400/50 text-sky-200'
                          : 'bg-[#151A24] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {successFormat && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Archivo {successFormat} exportado y descargado correctamente.</span>
              </div>
            )}

            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleDownload()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    Convirtiendo a {selectedFormat.toUpperCase()}
                    {progressPct !== null ? ` (${progressPct}%)` : '…'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Descargar {selectedFormat.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
