import {
  AppWindow,
  Camera,
  Crop,
  FlipHorizontal2,
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  RefreshCw,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AudioConfig,
  CameraAspect,
  CameraMaskConfig,
  CaptureMode,
  CaptureQualityConfig,
  MaskShape,
} from '../types/studio';
import { buildMaskSvgPath } from '../utils/maskGeometry';
import { PolygonEditor } from './PolygonEditor';

interface InspectorSidebarProps {
  captureMode: CaptureMode;
  onSelectMode: (mode: CaptureMode) => void;
  screenSurfaceLabel: string;
  onRequestScreenShare: (mode?: CaptureMode) => void;
  onOpenCropEditor: () => void;
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  selectedCameraId: string;
  onSelectCameraId: (id: string) => void;
  onRefreshDevices: () => void;
  cameraMask: CameraMaskConfig;
  onChangeCameraMask: (next: CameraMaskConfig) => void;
  audioConfig: AudioConfig;
  onChangeAudioConfig: (next: AudioConfig) => void;
  micLevel: number; // 0..1
  systemAudioLevel: number; // 0..1
  hasSystemAudioTrack: boolean;
  hasScreenStream: boolean;
  quality: CaptureQualityConfig;
  onChangeQuality: (next: CaptureQualityConfig) => void;
  isRecordingLocked: boolean;
}

const MASK_OPTIONS: Array<{ id: MaskShape; label: string }> = [
  { id: 'circle', label: 'Circular' },
  { id: 'rounded-rect', label: 'Cuadrada' },
  { id: 'star', label: 'Estrella' },
  { id: 'triangle', label: 'Triángulo' },
  { id: 'diamond', label: 'Rombo' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'octagon', label: 'Octágono' },
  { id: 'custom-polygon', label: 'Personalizada' },
];

const BORDER_COLORS = [
  { label: 'Blanco', value: '#F8FAFC' },
  { label: 'Cian', value: '#38BDF8' },
  { label: 'Esmeralda', value: '#34D399' },
  { label: 'Ámbar', value: '#FBBF24' },
  { label: 'Violeta', value: '#C084FC' },
  { label: 'Negro', value: '#0F172A' },
];

function MaskPreviewIcon({ shape, active }: { shape: MaskShape; active: boolean }) {
  const sampleConfig: CameraMaskConfig = {
    enabled: true,
    shape,
    aspect: '1:1',
    x: 0,
    y: 0,
    widthRatio: 0.25,
    opacity: 1,
    borderRadius: 28,
    starPoints: 5,
    starInnerRatio: 0.45,
    rotation: 0,
    polygonSides: 5,
    customVertices: [
      { x: 0.14, y: 0.14 },
      { x: 0.5, y: 0.05 },
      { x: 0.86, y: 0.14 },
      { x: 0.84, y: 0.56 },
      { x: 0.5, y: 0.95 },
      { x: 0.16, y: 0.56 },
    ],
    mirror: true,
    borderWidth: 0,
    borderColor: '#ffffff',
    softShadow: false,
  };
  const d = buildMaskSvgPath(sampleConfig, 40);
  return (
    <svg viewBox="0 0 40 40" className="w-7 h-7">
      <path
        d={d}
        fill={active ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255, 255, 255, 0.08)'}
        stroke={active ? '#38BDF8' : '#94A3B8'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InspectorSidebar({
  captureMode,
  onSelectMode,
  screenSurfaceLabel,
  onRequestScreenShare,
  onOpenCropEditor,
  videoDevices,
  audioDevices,
  selectedCameraId,
  onSelectCameraId,
  onRefreshDevices,
  cameraMask,
  onChangeCameraMask,
  audioConfig,
  onChangeAudioConfig,
  micLevel,
  systemAudioLevel,
  hasSystemAudioTrack,
  hasScreenStream,
  quality,
  onChangeQuality,
  isRecordingLocked,
}: InspectorSidebarProps) {
  const [activeTab, setActiveTab] = useState<'sources' | 'mask'>('mask');

  const placeCameraPreset = (preset: 'tl' | 'tr' | 'bl' | 'br' | 'center') => {
    const margin = 0.03;
    const w = cameraMask.widthRatio;
    // Approximate height ratio assuming 16:9 stage
    const aspectRatio = cameraMask.aspect === '16:9' ? 16 / 9 : cameraMask.aspect === '4:3' ? 4 / 3 : 1;
    const h = (w * (16 / 9)) / aspectRatio;

    const map = {
      tl: { x: margin, y: margin * (16 / 9) },
      tr: { x: Math.max(0, 1 - w - margin), y: margin * (16 / 9) },
      bl: { x: margin, y: Math.max(0, 1 - h - margin * (16 / 9)) },
      br: { x: Math.max(0, 1 - w - margin), y: Math.max(0, 1 - h - margin * (16 / 9)) },
      center: { x: Math.max(0, (1 - w) / 2), y: Math.max(0, (1 - h) / 2) },
    };
    const target = map[preset];
    onChangeCameraMask({ ...cameraMask, x: target.x, y: target.y });
  };

  return (
    <aside className="w-full lg:w-[348px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0E121A] flex flex-col min-h-0">
      {/* Segmented Inspector Tabs */}
      <div className="p-3 border-b border-white/[0.08]">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#151A24] border border-white/[0.06]">
          <button
            type="button"
            onClick={() => setActiveTab('mask')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'mask'
                ? 'bg-[#222A3A] text-slate-50 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Máscara y Cámara
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sources'
                ? 'bg-[#222A3A] text-slate-50 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            Fuentes y Audio
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {activeTab === 'mask' ? (
          <>
            {/* Camera Enable + Mirror */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100">Cámara en escena</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraMask({ ...cameraMask, mirror: !cameraMask.mirror })
                    }
                    title="Voltear horizontalmente (espejo)"
                    className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
                      cameraMask.mirror
                        ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                        : 'border-white/[0.08] bg-[#151A24] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraMask({ ...cameraMask, enabled: !cameraMask.enabled })
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      cameraMask.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-[#151A24] text-slate-400 border border-white/[0.08]'
                    }`}
                  >
                    {cameraMask.enabled ? 'Activa' : 'Oculta'}
                  </button>
                </div>
              </div>

              {videoDevices.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Seleccionar cámara"
                    value={selectedCameraId}
                    onChange={(e) => onSelectCameraId(e.target.value)}
                    className="flex-1 min-w-0 bg-[#151A24] border border-white/[0.08] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
                  >
                    {videoDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Cámara ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos"
                    className="p-2 rounded-lg border border-white/[0.08] bg-[#151A24] hover:bg-[#1D2432] text-slate-300 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* Mask Shape Picker */}
            <div className="space-y-3">
              <span className="block text-sm font-semibold text-slate-100">Forma de máscara</span>
              <div className="grid grid-cols-4 gap-2">
                {MASK_OPTIONS.map((opt) => {
                  const isActive = cameraMask.shape === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeCameraMask({ ...cameraMask, shape: opt.id })}
                      className={`flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#172131] border-sky-400/60 text-slate-100'
                          : 'bg-[#141923] border-white/[0.06] text-slate-400 hover:bg-[#1A202D] hover:text-slate-200'
                      }`}
                    >
                      <MaskPreviewIcon shape={opt.id} active={isActive} />
                      <span className="text-[11px] font-medium truncate w-full text-center">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Shape-specific parameters */}
              {cameraMask.shape === 'rounded-rect' && (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Redondez de esquinas</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {cameraMask.borderRadius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cameraMask.borderRadius}
                      onChange={(e) =>
                        onChangeCameraMask({
                          ...cameraMask,
                          borderRadius: Number(e.target.value),
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Proporción</span>
                    <div className="flex items-center gap-1 bg-[#151A24] p-0.5 rounded-md border border-white/[0.08]">
                      {(['1:1', '4:3', '16:9'] as CameraAspect[]).map((asp) => (
                        <button
                          key={asp}
                          type="button"
                          onClick={() => onChangeCameraMask({ ...cameraMask, aspect: asp })}
                          className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                            cameraMask.aspect === asp
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {asp}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {cameraMask.shape === 'star' && (
                <div className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Puntas de estrella</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {cameraMask.starPoints}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={10}
                      step={1}
                      value={cameraMask.starPoints}
                      onChange={(e) =>
                        onChangeCameraMask({
                          ...cameraMask,
                          starPoints: Number(e.target.value),
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Profundidad interior</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {Math.round(cameraMask.starInnerRatio * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={75}
                      value={Math.round(cameraMask.starInnerRatio * 100)}
                      onChange={(e) =>
                        onChangeCameraMask({
                          ...cameraMask,
                          starInnerRatio: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              )}

              {(cameraMask.shape === 'star' ||
                cameraMask.shape === 'triangle' ||
                cameraMask.shape === 'diamond' ||
                cameraMask.shape === 'hexagon' ||
                cameraMask.shape === 'octagon') && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Rotación</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {cameraMask.rotation}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={cameraMask.rotation}
                    onChange={(e) =>
                      onChangeCameraMask({
                        ...cameraMask,
                        rotation: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}

              {cameraMask.shape === 'custom-polygon' && (
                <PolygonEditor
                  vertices={cameraMask.customVertices}
                  polygonSides={cameraMask.polygonSides}
                  onChangeVertices={(customVertices) =>
                    onChangeCameraMask({ ...cameraMask, customVertices })
                  }
                  onChangePolygonSides={(polygonSides) =>
                    onChangeCameraMask({ ...cameraMask, polygonSides })
                  }
                />
              )}
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* Size, Opacity, Border, Quick Position */}
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">Tamaño</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(cameraMask.widthRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={65}
                  value={Math.round(cameraMask.widthRatio * 100)}
                  onChange={(e) =>
                    onChangeCameraMask({
                      ...cameraMask,
                      widthRatio: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">Opacidad</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(cameraMask.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(cameraMask.opacity * 100)}
                  onChange={(e) =>
                    onChangeCameraMask({
                      ...cameraMask,
                      opacity: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">Borde de máscara</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {cameraMask.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={cameraMask.borderWidth}
                  onChange={(e) =>
                    onChangeCameraMask({
                      ...cameraMask,
                      borderWidth: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    {BORDER_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() =>
                          onChangeCameraMask({ ...cameraMask, borderColor: c.value })
                        }
                        className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                          cameraMask.borderColor === c.value
                            ? 'scale-115 ring-2 ring-sky-400 border-white'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraMask({ ...cameraMask, softShadow: !cameraMask.softShadow })
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      cameraMask.softShadow
                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                        : 'border-white/[0.08] bg-[#151A24] text-slate-400'
                    }`}
                  >
                    Sombra
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">Ubicación rápida</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: 'tl', label: 'Sup. Izq' },
                    { id: 'tr', label: 'Sup. Der' },
                    { id: 'center', label: 'Centro' },
                    { id: 'bl', label: 'Inf. Izq' },
                    { id: 'br', label: 'Inf. Der' },
                  ].map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() =>
                        placeCameraPreset(pos.id as 'tl' | 'tr' | 'bl' | 'br' | 'center')
                      }
                      className="py-1.5 px-1 rounded border border-white/[0.08] bg-[#151A24] hover:bg-[#1E2534] text-[11px] text-slate-300 cursor-pointer truncate"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Screen / Window / Custom Region source selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-sky-400" />
                  Pantalla, ventana o área
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'screen' as const, label: 'Pantalla', Icon: Monitor, color: 'text-sky-400' },
                  { id: 'window' as const, label: 'Ventana', Icon: AppWindow, color: 'text-emerald-400' },
                  { id: 'region' as const, label: 'Área', Icon: Crop, color: 'text-amber-400' },
                  { id: 'camera' as const, label: 'Solo cámara', Icon: Camera, color: 'text-purple-400' },
                ].map(({ id, label, Icon, color }) => (
                  <button
                    key={id}
                    type="button"
                    disabled={isRecordingLocked}
                    onClick={() => onSelectMode(id)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      captureMode === id
                        ? 'bg-[#172131] border-sky-400/50 text-slate-50'
                        : 'bg-[#151A24] border-white/[0.08] text-slate-300 hover:bg-[#1C2332]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${color}`} />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              {captureMode !== 'camera' && (
                <div className="space-y-2">
                  <div className="rounded-lg border border-white/[0.08] bg-[#151A24] px-3 py-2 text-xs text-slate-300 flex items-center justify-between gap-2">
                    <span className="truncate">
                      {hasScreenStream
                        ? screenSurfaceLabel || 'Fuente conectada'
                        : 'Sin fuente seleccionada'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRecordingLocked}
                      onClick={() => onRequestScreenShare(captureMode)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <MonitorUp className="w-3.5 h-3.5" />
                      {hasScreenStream ? 'Cambiar fuente' : 'Elegir pantalla / ventana'}
                    </button>
                    {captureMode === 'region' && hasScreenStream && (
                      <button
                        type="button"
                        disabled={isRecordingLocked}
                        onClick={onOpenCropEditor}
                        className="px-3 py-2 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Recortar
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* Camera device section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-purple-400" />
                  Cámara del equipo
                </span>
                <button
                  type="button"
                  onClick={onRefreshDevices}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Actualizar
                </button>
              </div>
              <select
                aria-label="Fuente de cámara"
                value={selectedCameraId}
                onChange={(e) => onSelectCameraId(e.target.value)}
                className="w-full bg-[#151A24] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
              >
                {videoDevices.length === 0 ? (
                  <option value="">Sin cámaras detectadas</option>
                ) : (
                  videoDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `Cámara ${idx + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* Microphone source & gain */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  {audioConfig.micEnabled ? (
                    <Mic className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <MicOff className="w-4 h-4 text-slate-500" />
                  )}
                  Micrófono
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAudioConfig({
                      ...audioConfig,
                      micEnabled: !audioConfig.micEnabled,
                    })
                  }
                  className={`px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                    audioConfig.micEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-[#151A24] text-slate-400 border-white/[0.08]'
                  }`}
                >
                  {audioConfig.micEnabled ? 'Activo' : 'Silenciado'}
                </button>
              </div>

              <select
                aria-label="Fuente de micrófono"
                disabled={isRecordingLocked}
                value={audioConfig.micDeviceId}
                onChange={(e) =>
                  onChangeAudioConfig({ ...audioConfig, micDeviceId: e.target.value })
                }
                className="w-full bg-[#151A24] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400 disabled:opacity-50"
              >
                {audioDevices.length === 0 ? (
                  <option value="">Sin micrófonos detectados</option>
                ) : (
                  audioDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `Micrófono ${idx + 1}`}
                    </option>
                  ))
                )}
              </select>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Ganancia de micrófono</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(audioConfig.micVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={Math.round(audioConfig.micVolume * 100)}
                  onChange={(e) =>
                    onChangeAudioConfig({
                      ...audioConfig,
                      micVolume: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full studio-slider"
                />
                {/* Live mic level bar */}
                <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-[width] duration-75"
                    style={{
                      width: `${audioConfig.micEnabled ? Math.min(100, Math.round(micLevel * 100)) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* System audio source */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  {audioConfig.systemAudioEnabled ? (
                    <Volume2 className="w-4 h-4 text-sky-400" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-500" />
                  )}
                  Audio del equipo
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAudioConfig({
                      ...audioConfig,
                      systemAudioEnabled: !audioConfig.systemAudioEnabled,
                    })
                  }
                  className={`px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                    audioConfig.systemAudioEnabled
                      ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                      : 'bg-[#151A24] text-slate-400 border-white/[0.08]'
                  }`}
                >
                  {audioConfig.systemAudioEnabled ? 'Activo' : 'Silenciado'}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Volumen del sistema</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(audioConfig.systemVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={Math.round(audioConfig.systemVolume * 100)}
                  onChange={(e) =>
                    onChangeAudioConfig({
                      ...audioConfig,
                      systemVolume: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full studio-slider"
                />
                <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-[width] duration-75"
                    style={{
                      width: `${
                        audioConfig.systemAudioEnabled && hasSystemAudioTrack
                          ? Math.min(100, Math.round(systemAudioLevel * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                {hasScreenStream
                  ? hasSystemAudioTrack
                    ? 'Audio del equipo conectado y listo para mezclar.'
                    : 'La fuente compartida no incluyó audio. Activa "Compartir audio" al elegir pantalla o pestaña.'
                  : 'Al elegir pantalla o pestaña, marca la casilla de compartir audio del sistema.'}
              </p>
            </div>

            <div className="h-px bg-white/[0.07]" />

            {/* Countdown & capture preferences */}
            <div className="space-y-3">
              <span className="block text-sm font-semibold text-slate-100">
                Cuenta regresiva al grabar
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([0, 3, 5] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isRecordingLocked}
                    onClick={() => onChangeQuality({ ...quality, countdownSeconds: sec })}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-50 ${
                      quality.countdownSeconds === sec
                        ? 'bg-[#172131] border-sky-400/50 text-sky-200'
                        : 'bg-[#151A24] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sec === 0 ? 'Inmediata' : `${sec} seg`}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
