import { Download, Trash2, Video } from 'lucide-react';
import type { RecordingItem } from '../types/studio';

interface LibraryViewProps {
  recordings: RecordingItem[];
  onExportRecording: (item: RecordingItem) => void;
  onDeleteRecording: (id: string) => void;
  onGoToStudio: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LibraryView({
  recordings,
  onExportRecording,
  onDeleteRecording,
  onGoToStudio,
}: LibraryViewProps) {
  return (
    <div className="flex-1 overflow-y-auto studio-scroll p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-xl font-semibold text-slate-50">
              Grabaciones de la sesión
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Previsualiza tus capturas y expórtalas a MP4, WebM, MOV, MKV, GIF o audio.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToStudio}
            className="px-4 py-2 rounded-lg border border-white/[0.1] bg-[#151A24] hover:bg-[#1D2433] text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            Volver al estudio
          </button>
        </div>

        {recordings.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#0E121A] p-12 text-center">
            <div className="mx-auto mb-3 w-11 h-11 rounded-lg border border-white/[0.1] bg-[#151A24] flex items-center justify-center">
              <Video className="w-5 h-5 text-slate-400" />
            </div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Aún no hay grabaciones
            </h2>
            <p className="mt-1.5 text-xs text-slate-400 max-w-sm mx-auto">
              Inicia una captura desde el estudio. Al detenerla aparecerá aquí lista para reproducir y exportar en múltiples formatos.
            </p>
            <button
              type="button"
              onClick={onGoToStudio}
              className="mt-5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Ir a grabar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {recordings.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-white/[0.08] bg-[#0F131C] overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-black relative">
                  <video src={rec.url} controls playsInline className="w-full h-full object-contain" />
                </div>
                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-100 truncate">{rec.title}</h3>
                    <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5 flex items-center gap-2">
                      <span>{formatDuration(rec.durationMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {rec.width}×{rec.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(rec.sizeBytes)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExportRecording(rec)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecording(rec.id)}
                      aria-label={`Eliminar ${rec.title}`}
                      className="p-2 rounded-lg border border-white/[0.08] bg-[#151A24] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
