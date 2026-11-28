import {
  Camera,
  CameraOff,
  Check,
  Circle,
  Crop,
  ExternalLink,
  FolderOpen,
  Layers,
  Mic,
  MicOff,
  MonitorUp,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AudioConfig,
  CameraMaskConfig,
  CaptureMode,
  CropRegion,
  RecordingState,
} from '../types/studio';
import { getCameraBoxPixels } from '../utils/canvasCompositor';

interface PreviewStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  captureMode: CaptureMode;
  hasScreenStream: boolean;
  displayCaptureBlocked: boolean;
  screenVideoSize: { width: number; height: number };
  hasCameraStream: boolean;
  cameraMask: CameraMaskConfig;
  onChangeCameraMask: (next: CameraMaskConfig) => void;
  cropRegion: CropRegion;
  onChangeCropRegion: (next: CropRegion) => void;
  isAdjustingCrop: boolean;
  onToggleAdjustCrop: (adjusting: boolean) => void;
  onRequestScreenShare: () => void;
  onLoadLocalMedia: (file: File) => void;
  onUseDemoScreen: () => void;
  recordingState: RecordingState;
  countdownValue: number;
  elapsedMs: number;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  onCancelCountdown: () => void;
  audioConfig: AudioConfig;
  onChangeAudioConfig: (next: AudioConfig) => void;
  micLevel: number;
  systemAudioLevel: number;
  hasSystemAudioTrack: boolean;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

function getContainBox(vw: number, vh: number, cw: number, ch: number) {
  if (!vw || !vh) return { x: 0, y: 0, w: 1, h: 1 };
  const srcRatio = vw / vh;
  const dstRatio = cw / ch;
  if (srcRatio > dstRatio) {
    const h = (cw / srcRatio) / ch;
    return { x: 0, y: (1 - h) / 2, w: 1, h };
  } else {
    const w = (ch * srcRatio) / cw;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
}

export function PreviewStage({
  canvasRef,
  canvasWidth,
  canvasHeight,
  captureMode,
  hasScreenStream,
  displayCaptureBlocked,
  screenVideoSize,
  hasCameraStream,
  cameraMask,
  onChangeCameraMask,
  cropRegion,
  onChangeCropRegion,
  isAdjustingCrop,
  onToggleAdjustCrop,
  onRequestScreenShare,
  onLoadLocalMedia,
  onUseDemoScreen,
  recordingState,
  countdownValue,
  elapsedMs,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
  onCancelCountdown,
  audioConfig,
  onChangeAudioConfig,
  micLevel,
  systemAudioLevel,
  hasSystemAudioTrack,
}: PreviewStageProps) {
  const outerStageRef = useRef<HTMLDivElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState<{ width: number; height: number } | null>(null);
  const [camAction, setCamAction] = useState<{
    type: 'drag' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
  } | null>(null);

  useEffect(() => {
    const el = outerStageRef.current;
    if (!el) return;

    const updateSize = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(240, el.clientWidth - padX);
      const availH = Math.max(180, el.clientHeight - padY);
      const targetRatio = canvasWidth / canvasHeight;

      let w = Math.min(availW, 1160);
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setStageBox({ width: Math.floor(w), height: Math.floor(h) });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [canvasWidth, canvasHeight]);

  const [cropAction, setCropAction] = useState<{
    type: 'drag' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
    startX: number;
    startY: number;
    orig: CropRegion;
  } | null>(null);

  const [isHoveringCam, setIsHoveringCam] = useState(false);

  // Camera normalized box on stage
  const camBoxPx = getCameraBoxPixels(cameraMask, canvasWidth, canvasHeight);
  const camNorm = {
    leftPct: (camBoxPx.x / canvasWidth) * 100,
    topPct: (camBoxPx.y / canvasHeight) * 100,
    widthPct: (camBoxPx.w / canvasWidth) * 100,
    heightPct: (camBoxPx.h / canvasHeight) * 100,
  };

  // Screen contain box inside 16:9 canvas when adjusting custom region
  const contain = getContainBox(
    screenVideoSize.width,
    screenVideoSize.height,
    canvasWidth,
    canvasHeight,
  );

  // Drag & resize listeners for camera overlay
  useEffect(() => {
    if (!camAction) return;

    const handleMove = (e: PointerEvent) => {
      const el = stageWrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - camAction.startX) / rect.width;
      const dy = (e.clientY - camAction.startY) / rect.height;

      const aspect =
        cameraMask.aspect === '16:9' ? 16 / 9 : cameraMask.aspect === '4:3' ? 4 / 3 : 1;
      const canvasRatio = canvasWidth / canvasHeight;

      if (camAction.type === 'drag') {
        const w = camAction.origW;
        const h = (w * canvasRatio) / aspect;
        let nx = Math.max(0, Math.min(1 - w, camAction.origX + dx));
        let ny = Math.max(0, Math.min(1 - h, camAction.origY + dy));

        // Gentle center snap within 1.5%
        const centerX = (1 - w) / 2;
        const centerY = (1 - h) / 2;
        if (Math.abs(nx - centerX) < 0.015) nx = centerX;
        if (Math.abs(ny - centerY) < 0.015) ny = centerY;

        onChangeCameraMask({ ...cameraMask, x: nx, y: ny });
      } else {
        let nextW = camAction.origW;
        let nextX = camAction.origX;
        let nextY = camAction.origY;

        if (camAction.type === 'se' || camAction.type === 'ne') {
          nextW = Math.max(0.1, Math.min(0.65, camAction.origW + dx));
        } else {
          const deltaW = -dx;
          nextW = Math.max(0.1, Math.min(0.65, camAction.origW + deltaW));
          nextX = camAction.origX + (camAction.origW - nextW);
        }

        const origH = (camAction.origW * canvasRatio) / aspect;
        const nextH = (nextW * canvasRatio) / aspect;

        if (camAction.type === 'nw' || camAction.type === 'ne') {
          nextY = camAction.origY + (origH - nextH);
        }

        nextX = Math.max(0, Math.min(1 - nextW, nextX));
        nextY = Math.max(0, Math.min(1 - nextH, nextY));

        onChangeCameraMask({
          ...cameraMask,
          widthRatio: nextW,
          x: nextX,
          y: nextY,
        });
      }
    };

    const handleUp = () => setCamAction(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [camAction, cameraMask, canvasWidth, canvasHeight, onChangeCameraMask]);

  // Drag & resize listeners for custom crop region
  useEffect(() => {
    if (!cropAction) return;

    const handleMove = (e: PointerEvent) => {
      const el = stageWrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const containW = rect.width * contain.w;
      const containH = rect.height * contain.h;
      const dx = (e.clientX - cropAction.startX) / containW;
      const dy = (e.clientY - cropAction.startY) / containH;

      const o = cropAction.orig;
      const minSize = 0.08;
      let { x, y, w, h } = o;

      if (cropAction.type === 'drag') {
        x = Math.max(0, Math.min(1 - w, o.x + dx));
        y = Math.max(0, Math.min(1 - h, o.y + dy));
      } else {
        if (cropAction.type.includes('e')) {
          w = Math.max(minSize, Math.min(1 - o.x, o.w + dx));
        }
        if (cropAction.type.includes('s')) {
          h = Math.max(minSize, Math.min(1 - o.y, o.h + dy));
        }
        if (cropAction.type.includes('w')) {
          const maxLeft = o.x + o.w - minSize;
          const nextX = Math.max(0, Math.min(maxLeft, o.x + dx));
          w = o.w + (o.x - nextX);
          x = nextX;
        }
        if (cropAction.type.includes('n')) {
          const maxTop = o.y + o.h - minSize;
          const nextY = Math.max(0, Math.min(maxTop, o.y + dy));
          h = o.h + (o.y - nextY);
          y = nextY;
        }
      }

      onChangeCropRegion({ x, y, w, h });
    };

    const handleUp = () => setCropAction(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [cropAction, contain.w, contain.h, onChangeCropRegion]);

  const applyCropAspect = (ratio: number | null) => {
    if (!ratio) {
      onChangeCropRegion({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
      return;
    }
    const vw = screenVideoSize.width || 1920;
    const vh = screenVideoSize.height || 1080;
    const screenAspect = vw / vh;
    // w_norm / h_norm * screenAspect = ratio  => h_norm = w_norm * screenAspect / ratio
    let w = 0.72;
    let h = (w * screenAspect) / ratio;
    if (h > 0.85) {
      h = 0.85;
      w = (h * ratio) / screenAspect;
    }
    onChangeCropRegion({
      x: Math.max(0, (1 - w) / 2),
      y: Math.max(0, (1 - h) / 2),
      w,
      h,
    });
  };

  const showCropOverlay =
    captureMode === 'region' && hasScreenStream && isAdjustingCrop && recordingState === 'idle';

  const cropLeftPct = (contain.x + cropRegion.x * contain.w) * 100;
  const cropTopPct = (contain.y + cropRegion.y * contain.h) * 100;
  const cropWidthPct = cropRegion.w * contain.w * 100;
  const cropHeightPct = cropRegion.h * contain.h * 100;

  const cropPixelW = Math.round(cropRegion.w * (screenVideoSize.width || canvasWidth));
  const cropPixelH = Math.round(cropRegion.h * (screenVideoSize.height || canvasHeight));

  const showScreenPrompt = captureMode !== 'camera' && !hasScreenStream;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#090B0F]">
      {/* Stage Canvas Area */}
      <div
        ref={outerStageRef}
        className="flex-1 min-h-0 p-4 lg:p-6 flex items-center justify-center overflow-hidden"
      >
        <div
          ref={stageWrapperRef}
          style={
            stageBox
              ? { width: `${stageBox.width}px`, height: `${stageBox.height}px` }
              : { aspectRatio: `${canvasWidth} / ${canvasHeight}` }
          }
          className="relative rounded-xl overflow-hidden border border-white/[0.1] bg-[#07090D] shadow-[0_20px_50px_rgba(0,0,0,0.6)] select-none"
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            className="w-full h-full block"
          />

          {/* Empty Screen Prompt when screen/window/region not yet shared */}
          {showScreenPrompt && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
              <div className="pointer-events-auto max-w-lg rounded-xl border border-white/[0.12] bg-[#0E131D]/92 backdrop-blur-md px-6 py-5 shadow-2xl">
                <div className="mx-auto mb-3 w-11 h-11 rounded-lg border border-sky-400/50 bg-sky-500/15 shadow-[0_0_16px_rgba(56,189,248,0.28)] flex items-center justify-center">
                  <MonitorUp className="w-5 h-5 text-sky-400" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {displayCaptureBlocked
                    ? 'Captura de pantalla bloqueada en vista embebida'
                    : captureMode === 'window'
                      ? 'Selecciona la ventana a grabar'
                      : captureMode === 'region'
                        ? 'Comparte tu pantalla para definir el área'
                        : 'Comparte la pantalla a grabar'}
                </h2>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  {displayCaptureBlocked
                    ? 'Este visor está dentro de un marco embebido (iframe) donde el navegador restringe el selector nativo de pantalla/ventana. Ábrelo en una pestaña completa para capturar tu escritorio o ventanas.'
                    : hasCameraStream
                      ? 'Elige una pantalla, ventana o pestaña del sistema. Tu cámara ya está activa y puedes arrastrarla mientras seleccionas.'
                      : 'Elige una pantalla, ventana o pestaña del sistema. Activa "Compartir audio" si deseas capturar el sonido del equipo.'}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  {displayCaptureBlocked ? (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Abrir en pestaña nueva
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={onRequestScreenShare}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <MonitorUp className="w-4 h-4" />
                      Elegir pantalla / ventana
                    </button>
                  )}

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.12] bg-[#161C28] hover:bg-[#1E2636] text-xs font-medium text-slate-200 transition-colors cursor-pointer">
                    <FolderOpen className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Video o imagen local</span>
                    <input
                      type="file"
                      accept="video/*,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onLoadLocalMedia(file);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={onUseDemoScreen}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.12] bg-[#161C28] hover:bg-[#1E2636] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    Lienzo de prueba
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Custom Region Crop Overlay */}
          {showCropOverlay && (
            <div className="absolute inset-0 z-10">
              {/* Scrim outside crop using massive box-shadow */}
              <div
                style={{
                  left: `${cropLeftPct}%`,
                  top: `${cropTopPct}%`,
                  width: `${cropWidthPct}%`,
                  height: `${cropHeightPct}%`,
                  boxShadow: '0 0 0 9999px rgba(4, 6, 10, 0.72)',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setCropAction({
                    type: 'drag',
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: { ...cropRegion },
                  });
                }}
                className="absolute border-2 border-amber-400 cursor-move"
              >
                {/* Rule of thirds grid */}
                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-amber-300/20" />
                  <div className="border-r border-b border-amber-300/20" />
                  <div className="border-b border-amber-300/20" />
                  <div className="border-r border-b border-amber-300/20" />
                  <div className="border-r border-b border-amber-300/20" />
                  <div className="border-b border-amber-300/20" />
                  <div className="border-r border-amber-300/20" />
                  <div className="border-r border-amber-300/20" />
                  <div />
                </div>

                {/* 8 Crop Resize Handles */}
                {(['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'] as const).map((dir) => {
                  const posMap = {
                    nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                    ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                    sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                    se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                    n: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                    s: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                    w: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize',
                    e: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize',
                  };
                  return (
                    <div
                      key={dir}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setCropAction({
                          type: dir,
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: { ...cropRegion },
                        });
                      }}
                      className={`absolute w-3 h-3 rounded-sm bg-amber-400 border border-slate-950 ${posMap[dir]}`}
                    />
                  );
                })}
              </div>

              {/* Floating Crop Toolbar */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-400/40 bg-[#10141D]/95 backdrop-blur-md shadow-xl text-xs">
                <span className="font-mono tabular-nums text-amber-300 pr-2 border-r border-white/10">
                  {cropPixelW} × {cropPixelH} px
                </span>
                {[
                  { label: 'Libre', val: null },
                  { label: '16:9', val: 16 / 9 },
                  { label: '9:16', val: 9 / 16 },
                  { label: '4:3', val: 4 / 3 },
                  { label: '1:1', val: 1 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyCropAspect(preset.val)}
                    className="px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onToggleAdjustCrop(false)}
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Aplicar área
                </button>
              </div>
            </div>
          )}

          {/* Button to re-open crop editor when region mode is applied */}
          {captureMode === 'region' &&
            hasScreenStream &&
            !isAdjustingCrop &&
            recordingState === 'idle' && (
              <button
                type="button"
                onClick={() => onToggleAdjustCrop(true)}
                className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/50 bg-[#10141D]/90 text-xs font-medium text-amber-300 hover:bg-[#19202E] shadow-lg cursor-pointer"
              >
                <Crop className="w-3.5 h-3.5" />
                Editar área ({cropPixelW}×{cropPixelH})
              </button>
            )}

          {/* Interactive Draggable & Resizable Camera Handle Overlay */}
          {cameraMask.enabled && hasCameraStream && !showCropOverlay && (
            <div
              style={{
                left: `${camNorm.leftPct}%`,
                top: `${camNorm.topPct}%`,
                width: `${camNorm.widthPct}%`,
                height: `${camNorm.heightPct}%`,
              }}
              onPointerEnter={() => setIsHoveringCam(true)}
              onPointerLeave={() => setIsHoveringCam(false)}
              onPointerDown={(e) => {
                e.stopPropagation();
                setCamAction({
                  type: 'drag',
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: cameraMask.x,
                  origY: cameraMask.y,
                  origW: cameraMask.widthRatio,
                });
              }}
              className={`absolute z-20 cursor-grab active:cursor-grabbing transition-[border-color] ${
                isHoveringCam || camAction
                  ? 'border border-sky-400/80 bg-sky-400/[0.04]'
                  : 'border border-transparent'
              }`}
            >
              {(isHoveringCam || camAction) && (
                <>
                  {/* 4 Corner Resize Handles */}
                  {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                    const cornerPos = {
                      nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                      ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                      sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                      se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                    };
                    return (
                      <div
                        key={corner}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setCamAction({
                            type: corner,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: cameraMask.x,
                            origY: cameraMask.y,
                            origW: cameraMask.widthRatio,
                          });
                        }}
                        className={`absolute w-3 h-3 rounded-full bg-white border-2 border-sky-500 shadow ${cornerPos[corner]}`}
                      />
                    );
                  })}
                  <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono tabular-nums text-slate-200 whitespace-nowrap pointer-events-none">
                    {Math.round(cameraMask.widthRatio * 100)}% · {Math.round(cameraMask.opacity * 100)}% opacidad
                  </div>
                </>
              )}
            </div>
          )}

          {/* Countdown Overlay */}
          {recordingState === 'countdown' && (
            <div className="absolute inset-0 z-30 bg-slate-950/65 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
              <div className="font-display text-7xl font-bold tabular-nums text-white drop-shadow-lg">
                {countdownValue}
              </div>
              <button
                type="button"
                onClick={onCancelCountdown}
                className="px-4 py-1.5 rounded-lg border border-white/20 bg-slate-900/90 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Transport Control Dock */}
      <div className="shrink-0 border-t border-white/[0.08] bg-[#0E121A] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Timer & Recording State */}
        <div className="flex items-center gap-4 min-w-[180px]">
          <div className="font-mono text-xl font-semibold tabular-nums text-slate-50 tracking-tight">
            {formatDuration(elapsedMs)}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {recordingState === 'recording' && (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span className="text-rose-400">Grabando</span>
              </>
            )}
            {recordingState === 'paused' && (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300">Pausado</span>
              </>
            )}
            {recordingState === 'countdown' && (
              <span className="text-sky-300">Preparando…</span>
            )}
            {recordingState === 'idle' && <span className="text-slate-400">Listo para grabar</span>}
          </div>
        </div>

        {/* Center: Primary Recording Controls (Record, Pause/Resume, Stop) */}
        <div className="flex items-center gap-2.5">
          {recordingState === 'idle' && (
            <button
              type="button"
              onClick={onStartRecording}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Circle className="w-3.5 h-3.5 fill-current" />
              Iniciar grabación
            </button>
          )}

          {recordingState === 'recording' && (
            <>
              <button
                type="button"
                onClick={onPauseRecording}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Pause className="w-4 h-4" />
                Pausar
              </button>
              <button
                type="button"
                onClick={onStopRecording}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Detener
              </button>
            </>
          )}

          {recordingState === 'paused' && (
            <>
              <button
                type="button"
                onClick={onResumeRecording}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Play className="w-4 h-4 fill-current" />
                Reanudar
              </button>
              <button
                type="button"
                onClick={onStopRecording}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Detener
              </button>
            </>
          )}
        </div>

        {/* Right: Quick Live Audio & Camera Toggles */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeAudioConfig({ ...audioConfig, micEnabled: !audioConfig.micEnabled })
            }
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              audioConfig.micEnabled
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-white/[0.08] bg-[#151A24] text-slate-400'
            }`}
            title="Activar o silenciar micrófono"
          >
            {audioConfig.micEnabled ? (
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
            <span>Mic</span>
            <span className="w-8 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
              <span
                className="block h-full bg-emerald-400 transition-[width] duration-75"
                style={{
                  width: `${audioConfig.micEnabled ? Math.min(100, Math.round(micLevel * 100)) : 0}%`,
                }}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeAudioConfig({
                ...audioConfig,
                systemAudioEnabled: !audioConfig.systemAudioEnabled,
              })
            }
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              audioConfig.systemAudioEnabled
                ? 'border-sky-400/35 bg-sky-500/10 text-sky-200'
                : 'border-white/[0.08] bg-[#151A24] text-slate-400'
            }`}
            title="Activar o silenciar audio del equipo"
          >
            {audioConfig.systemAudioEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>Equipo</span>
            <span className="w-8 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
              <span
                className="block h-full bg-sky-400 transition-[width] duration-75"
                style={{
                  width: `${
                    audioConfig.systemAudioEnabled && hasSystemAudioTrack
                      ? Math.min(100, Math.round(systemAudioLevel * 100))
                      : 0
                  }%`,
                }}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeCameraMask({ ...cameraMask, enabled: !cameraMask.enabled })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              cameraMask.enabled
                ? 'border-purple-400/35 bg-purple-500/10 text-purple-200'
                : 'border-white/[0.08] bg-[#151A24] text-slate-400'
            }`}
            title="Mostrar u ocultar cámara"
          >
            {cameraMask.enabled ? (
              <Camera className="w-3.5 h-3.5 text-purple-400" />
            ) : (
              <CameraOff className="w-3.5 h-3.5" />
            )}
            <span>Cámara</span>
          </button>
        </div>
      </div>
    </div>
  );
}
