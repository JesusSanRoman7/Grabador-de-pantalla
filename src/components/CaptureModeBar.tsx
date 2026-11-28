import { AppWindow, Camera, Crop, Monitor, MonitorUp, RefreshCw } from 'lucide-react';
import type { CaptureMode, CaptureQualityConfig, RecordingState } from '../types/studio';

interface CaptureModeBarProps {
  captureMode: CaptureMode;
  onSelectMode: (mode: CaptureMode) => void;
  hasScreenStream: boolean;
  screenSurfaceLabel: string;
  onRequestScreenShare: () => void;
  quality: CaptureQualityConfig;
  onChangeQuality: (next: CaptureQualityConfig) => void;
  recordingState: RecordingState;
}

interface ModeDef {
  id: CaptureMode;
  label: string;
  Icon: typeof Monitor;
  iconColorClass: string;
  glowBoxClass: string;
  activeCardClass: string;
}

const CAPTURE_MODES: ModeDef[] = [
  {
    id: 'screen',
    label: 'Pantalla completa',
    Icon: Monitor,
    iconColorClass: 'text-sky-400',
    glowBoxClass:
      'border-sky-400/65 bg-sky-500/12 shadow-[0_0_14px_rgba(56,189,248,0.34),inset_0_0_8px_rgba(56,189,248,0.16)]',
    activeCardClass: 'bg-[#172030] border-sky-400/50 text-slate-50',
  },
  {
    id: 'window',
    label: 'Ventana',
    Icon: AppWindow,
    iconColorClass: 'text-emerald-400',
    glowBoxClass:
      'border-emerald-400/65 bg-emerald-500/12 shadow-[0_0_14px_rgba(52,211,153,0.34),inset_0_0_8px_rgba(52,211,153,0.16)]',
    activeCardClass: 'bg-[#142421] border-emerald-400/50 text-slate-50',
  },
  {
    id: 'region',
    label: 'Área personalizada',
    Icon: Crop,
    iconColorClass: 'text-amber-400',
    glowBoxClass:
      'border-amber-400/65 bg-amber-500/12 shadow-[0_0_14px_rgba(251,191,36,0.34),inset_0_0_8px_rgba(251,191,36,0.16)]',
    activeCardClass: 'bg-[#251E12] border-amber-400/50 text-slate-50',
  },
  {
    id: 'camera',
    label: 'Solo cámara',
    Icon: Camera,
    iconColorClass: 'text-purple-400',
    glowBoxClass:
      'border-purple-400/65 bg-purple-500/12 shadow-[0_0_14px_rgba(192,132,252,0.34),inset_0_0_8px_rgba(192,132,252,0.16)]',
    activeCardClass: 'bg-[#20182C] border-purple-400/50 text-slate-50',
  },
];

export function CaptureModeBar({
  captureMode,
  onSelectMode,
  hasScreenStream,
  screenSurfaceLabel,
  onRequestScreenShare,
  quality,
  onChangeQuality,
  recordingState,
}: CaptureModeBarProps) {
  const isLocked = recordingState !== 'idle';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08] bg-[#10141D]">
      {/* Distinct colored capture mode icons with subtle luminous glow borders */}
      <div className="flex items-center gap-2 overflow-x-auto">
        {CAPTURE_MODES.map(({ id, label, Icon, iconColorClass, glowBoxClass, activeCardClass }) => {
          const isActive = captureMode === id;
          return (
            <button
              key={id}
              type="button"
              disabled={isLocked}
              onClick={() => onSelectMode(id)}
              className={`group flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isActive
                  ? activeCardClass
                  : 'bg-[#151A24] border-white/[0.08] text-slate-300 hover:bg-[#1B2230] hover:text-slate-100'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-md border flex items-center justify-center transition-all shrink-0 ${glowBoxClass}`}
              >
                <Icon className={`w-3.5 h-3.5 ${iconColorClass}`} />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Screen share source trigger & resolution/fps */}
      <div className="flex items-center gap-2.5 shrink-0">
        {captureMode !== 'camera' && (
          <button
            type="button"
            disabled={isLocked}
            onClick={onRequestScreenShare}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/[0.12] bg-[#161C27] hover:bg-[#1E2635] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {hasScreenStream ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                <span className="max-w-[160px] truncate">{screenSurfaceLabel || 'Cambiar fuente'}</span>
              </>
            ) : (
              <>
                <MonitorUp className="w-3.5 h-3.5 text-sky-400" />
                <span>Elegir fuente de pantalla</span>
              </>
            )}
          </button>
        )}

        <div className="flex items-center gap-1.5 bg-[#161C27] border border-white/[0.08] rounded-lg px-2 py-1">
          <select
            aria-label="Resolución de salida"
            disabled={isLocked}
            value={quality.resolution}
            onChange={(e) =>
              onChangeQuality({
                ...quality,
                resolution: e.target.value as CaptureQualityConfig['resolution'],
              })
            }
            className="bg-transparent text-xs font-mono text-slate-200 focus:outline-none cursor-pointer disabled:opacity-50"
          >
            <option value="720p" className="bg-[#12161F]">
              720p
            </option>
            <option value="1080p" className="bg-[#12161F]">
              1080p
            </option>
            <option value="4k" className="bg-[#12161F]">
              4K UHD
            </option>
          </select>
          <span className="text-slate-600 text-xs">/</span>
          <select
            aria-label="Cuadros por segundo"
            disabled={isLocked}
            value={quality.fps}
            onChange={(e) =>
              onChangeQuality({
                ...quality,
                fps: Number(e.target.value) as CaptureQualityConfig['fps'],
              })
            }
            className="bg-transparent text-xs font-mono text-slate-200 focus:outline-none cursor-pointer disabled:opacity-50"
          >
            <option value={30} className="bg-[#12161F]">
              30 fps
            </option>
            <option value={60} className="bg-[#12161F]">
              60 fps
            </option>
          </select>
        </div>
      </div>
    </div>
  );
}
