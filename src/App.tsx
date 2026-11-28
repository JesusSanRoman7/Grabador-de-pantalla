import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CaptureModeBar } from './components/CaptureModeBar';
import { ExportModal } from './components/ExportModal';
import { InspectorSidebar } from './components/InspectorSidebar';
import { LibraryView } from './components/LibraryView';
import { PreviewStage } from './components/PreviewStage';
import { ShortcutsModal } from './components/ShortcutsModal';
import { type ActiveView, TopBar } from './components/TopBar';
import type {
  AudioConfig,
  CameraMaskConfig,
  CaptureMode,
  CaptureQualityConfig,
  CropRegion,
  RecordingItem,
  RecordingState,
} from './types/studio';
import { renderStudioFrame } from './utils/canvasCompositor';
import { CUSTOM_POLYGON_PRESETS } from './utils/maskGeometry';

const INITIAL_CAMERA_MASK: CameraMaskConfig = {
  enabled: true,
  shape: 'circle',
  aspect: '1:1',
  x: 0.74,
  y: 0.61,
  widthRatio: 0.22,
  opacity: 1,
  borderRadius: 24,
  starPoints: 5,
  starInnerRatio: 0.46,
  rotation: 0,
  polygonSides: 5,
  customVertices: CUSTOM_POLYGON_PRESETS[1].vertices, // Escudo default for custom polygon
  mirror: true,
  borderWidth: 3,
  borderColor: '#F8FAFC',
  softShadow: true,
};

const INITIAL_AUDIO_CONFIG: AudioConfig = {
  micEnabled: true,
  micDeviceId: '',
  micVolume: 1,
  systemAudioEnabled: true,
  systemVolume: 1,
};

const INITIAL_QUALITY: CaptureQualityConfig = {
  resolution: '1080p',
  fps: 30,
  countdownSeconds: 3,
};

function getBaseDimensions(res: CaptureQualityConfig['resolution']): { w: number; h: number } {
  if (res === '4k') return { w: 3840, h: 2160 };
  if (res === '720p') return { w: 1280, h: 720 };
  return { w: 1920, h: 1080 };
}

function pickSupportedMimeType(): { mimeType: string; nativeExt: 'webm' | 'mp4' } {
  const candidates: Array<{ mime: string; ext: 'webm' | 'mp4' }> = [
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, nativeExt: c.ext };
    }
  }
  return { mimeType: 'video/webm', nativeExt: 'webm' };
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('studio');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [quality, setQuality] = useState<CaptureQualityConfig>(INITIAL_QUALITY);
  const [cameraMask, setCameraMask] = useState<CameraMaskConfig>(INITIAL_CAMERA_MASK);
  const [audioConfig, setAudioConfig] = useState<AudioConfig>(INITIAL_AUDIO_CONFIG);

  const [cropRegion, setCropRegion] = useState<CropRegion>({
    x: 0.12,
    y: 0.1,
    w: 0.76,
    h: 0.78,
  });
  const [isAdjustingCrop, setIsAdjustingCrop] = useState<boolean>(true);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const [hasScreenStream, setHasScreenStream] = useState(false);
  const [displayCaptureBlocked, setDisplayCaptureBlocked] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
      featurePolicy?: { allowsFeature?: (f: string) => boolean };
    };
    const pp = doc.permissionsPolicy?.allowsFeature?.('display-capture');
    const fp = doc.featurePolicy?.allowsFeature?.('display-capture');
    return pp === false || fp === false;
  });
  const [screenSurfaceLabel, setScreenSurfaceLabel] = useState('');
  const [screenVideoSize, setScreenVideoSize] = useState({ width: 1920, height: 1080 });
  const [hasSystemAudioTrack, setHasSystemAudioTrack] = useState(false);
  const [hasCameraStream, setHasCameraStream] = useState(false);

  const [micLevel, setMicLevel] = useState(0);
  const [systemAudioLevel, setSystemAudioLevel] = useState(0);

  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [countdownValue, setCountdownValue] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [exportModalItem, setExportModalItem] = useState<RecordingItem | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // DOM & WebRTC refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const localMediaUrlRef = useRef<string | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  // AudioContext graph refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);
  const recordDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<number | null>(null);
  const recordingStartTimestampRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const stopAfterEndRef = useRef<boolean>(false);

  // Compute target canvas dimensions
  const { canvasWidth, canvasHeight } = useMemo(() => {
    const base = getBaseDimensions(quality.resolution);
    if (
      captureMode === 'region' &&
      hasScreenStream &&
      (!isAdjustingCrop || recordingState !== 'idle')
    ) {
      const srcW = Math.max(16, cropRegion.w * (screenVideoSize.width || base.w));
      const srcH = Math.max(16, cropRegion.h * (screenVideoSize.height || base.h));
      const scale = Math.min(base.w / srcW, base.h / srcH);
      const outW = Math.max(64, Math.round((srcW * scale) / 2) * 2);
      const outH = Math.max(64, Math.round((srcH * scale) / 2) * 2);
      return { canvasWidth: outW, canvasHeight: outH };
    }
    return { canvasWidth: base.w, canvasHeight: base.h };
  }, [
    quality.resolution,
    captureMode,
    hasScreenStream,
    isAdjustingCrop,
    recordingState,
    cropRegion.w,
    cropRegion.h,
    screenVideoSize.width,
    screenVideoSize.height,
  ]);

  // Keep latest render parameters in a ref for smooth loop without teardown
  const renderParamsRef = useRef({
    canvasWidth,
    canvasHeight,
    captureMode,
    hasScreenStream,
    hasCameraStream,
    cameraMask,
    cropRegion,
    applyCropToBackground:
      captureMode === 'region' && (!isAdjustingCrop || recordingState !== 'idle'),
  });

  renderParamsRef.current = {
    canvasWidth,
    canvasHeight,
    captureMode,
    hasScreenStream,
    hasCameraStream,
    cameraMask,
    cropRegion,
    applyCropToBackground:
      captureMode === 'region' && (!isAdjustingCrop || recordingState !== 'idle'),
  };

  // Refresh available hardware devices
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === 'videoinput');
      const mics = list.filter((d) => d.kind === 'audioinput');
      setVideoDevices(cams);
      setAudioDevices(mics);
      setSelectedCameraId((prev) => prev || cams[0]?.deviceId || '');
      setAudioConfig((prev) => ({
        ...prev,
        micDeviceId: prev.micDeviceId || mics[0]?.deviceId || '',
      }));
    } catch {
      // Ignore enumerate failure
    }
  }, []);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      recordDestRef.current = ctx.createMediaStreamDestination();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  // Connect camera stream
  const startCameraStream = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        cameraStreamRef.current = stream;

        if (!cameraVideoRef.current) {
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.autoplay = true;
          cameraVideoRef.current = v;
        }
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => undefined);
        setHasCameraStream(true);
        void refreshDevices();
      } catch {
        setHasCameraStream(false);
      }
    },
    [refreshDevices],
  );

  // Connect microphone stream & analyser
  const startMicStream = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
          video: false,
        });
        micStreamRef.current = stream;

        const ctx = ensureAudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const gain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        gain.gain.value = audioConfig.micEnabled ? audioConfig.micVolume : 0;
        src.connect(gain);
        gain.connect(analyser);
        if (recordDestRef.current) {
          gain.connect(recordDestRef.current);
        }

        micGainRef.current = gain;
        micAnalyserRef.current = analyser;
        void refreshDevices();
      } catch {
        micGainRef.current = null;
        micAnalyserRef.current = null;
      }
    },
    [audioConfig.micEnabled, audioConfig.micVolume, ensureAudioContext, refreshDevices],
  );

  // Initial device setup
  useEffect(() => {
    void refreshDevices();
    void startCameraStream();
    void startMicStream();

    const handleDeviceChange = () => void refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
      if (localMediaUrlRef.current) URL.revokeObjectURL(localMediaUrlRef.current);
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-open camera when selectedCameraId changes explicitly
  const prevCamIdRef = useRef<string>('');
  useEffect(() => {
    if (selectedCameraId && prevCamIdRef.current && selectedCameraId !== prevCamIdRef.current) {
      void startCameraStream(selectedCameraId);
    }
    prevCamIdRef.current = selectedCameraId;
  }, [selectedCameraId, startCameraStream]);

  // Re-open mic when micDeviceId changes explicitly
  const prevMicIdRef = useRef<string>('');
  useEffect(() => {
    if (
      audioConfig.micDeviceId &&
      prevMicIdRef.current &&
      audioConfig.micDeviceId !== prevMicIdRef.current
    ) {
      void startMicStream(audioConfig.micDeviceId);
    }
    prevMicIdRef.current = audioConfig.micDeviceId;
  }, [audioConfig.micDeviceId, startMicStream]);

  // Live update audio gain values (works even mid-recording!)
  useEffect(() => {
    if (micGainRef.current && audioCtxRef.current) {
      micGainRef.current.gain.setTargetAtTime(
        audioConfig.micEnabled ? audioConfig.micVolume : 0,
        audioCtxRef.current.currentTime,
        0.02,
      );
    }
    if (sysGainRef.current && audioCtxRef.current) {
      sysGainRef.current.gain.setTargetAtTime(
        audioConfig.systemAudioEnabled ? audioConfig.systemVolume : 0,
        audioCtxRef.current.currentTime,
        0.02,
      );
    }
  }, [
    audioConfig.micEnabled,
    audioConfig.micVolume,
    audioConfig.systemAudioEnabled,
    audioConfig.systemVolume,
  ]);

  const stopPreviousScreenSource = useCallback(() => {
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (localMediaUrlRef.current) {
      URL.revokeObjectURL(localMediaUrlRef.current);
      localMediaUrlRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
      screenVideoRef.current.removeAttribute('src');
      screenVideoRef.current.loop = false;
    }
  }, []);

  // Request screen / window share with constraint fallbacks & explicit error diagnostics
  const requestScreenShare = useCallback(
    async (modeOverride?: CaptureMode): Promise<boolean> => {
      setBannerError(null);
      const targetMode = modeOverride ?? captureMode;
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setBannerError(
          'Tu navegador o entorno no expone getDisplayMedia(). Abre la aplicación en una pestaña independiente.',
        );
        return false;
      }

      const tryGetDisplay = async (): Promise<MediaStream> => {
        const primaryOptions: DisplayMediaStreamOptions & {
          systemAudio?: 'include' | 'exclude';
        } = {
          video: {
            frameRate: { ideal: quality.fps },
            ...(targetMode === 'window'
              ? { displaySurface: 'window' }
              : targetMode === 'screen'
                ? { displaySurface: 'monitor' }
                : {}),
          },
          audio: audioConfig.systemAudioEnabled
            ? {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              }
            : false,
          systemAudio: audioConfig.systemAudioEnabled ? 'include' : 'exclude',
        };

        try {
          return await navigator.mediaDevices.getDisplayMedia(primaryOptions);
        } catch (err) {
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'OverconstrainedError' || name === 'TypeError') {
            try {
              return await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: audioConfig.systemAudioEnabled,
              });
            } catch (err2) {
              const name2 = err2 instanceof DOMException ? err2.name : '';
              if (name2 === 'OverconstrainedError' || name2 === 'TypeError') {
                return await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
              }
              throw err2;
            }
          }
          throw err;
        }
      };

      try {
        const stream = await tryGetDisplay();
        setDisplayCaptureBlocked(false);

        stopPreviousScreenSource();
        screenStreamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (!screenVideoRef.current) {
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.autoplay = true;
          screenVideoRef.current = v;
        }
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => undefined);

        const settings = videoTrack.getSettings();
        setScreenVideoSize({
          width: settings.width || screenVideoRef.current.videoWidth || 1920,
          height: settings.height || screenVideoRef.current.videoHeight || 1080,
        });
        setScreenSurfaceLabel(videoTrack.label || 'Pantalla compartida');
        setHasScreenStream(true);

        if (targetMode === 'region') {
          setIsAdjustingCrop(true);
        }

        // System audio routing
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length > 0) {
          const ctx = ensureAudioContext();
          const sysMedia = new MediaStream(audioTracks);
          const src = ctx.createMediaStreamSource(sysMedia);
          const gain = ctx.createGain();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;

          gain.gain.value = audioConfig.systemAudioEnabled ? audioConfig.systemVolume : 0;
          src.connect(gain);
          gain.connect(analyser);
          if (recordDestRef.current) {
            gain.connect(recordDestRef.current);
          }

          sysGainRef.current = gain;
          sysAnalyserRef.current = analyser;
          setHasSystemAudioTrack(true);
        } else {
          sysGainRef.current = null;
          sysAnalyserRef.current = null;
          setHasSystemAudioTrack(false);
        }

        // Handle user clicking browser's native "Stop sharing" button
        videoTrack.onended = () => {
          setHasScreenStream(false);
          setHasSystemAudioTrack(false);
          setScreenSurfaceLabel('');
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            stopAfterEndRef.current = true;
            mediaRecorderRef.current.stop();
          }
        };

        return true;
      } catch (err) {
        const errName = err instanceof DOMException ? err.name : '';
        const errMsg = err instanceof Error ? err.message : '';
        const inIframe = typeof window !== 'undefined' && window.self !== window.top;
        const policyBlocked =
          /permissions policy|disallowed|display-capture/i.test(errMsg) ||
          (inIframe && errName === 'NotAllowedError');

        if (policyBlocked) {
          setDisplayCaptureBlocked(true);
          setBannerError(
            'El marco embebido bloquea el selector de pantalla/ventana del navegador. Ábrelo en una pestaña nueva o usa un video/imagen local o el lienzo de prueba.',
          );
          return false;
        }

        if (errName === 'NotAllowedError' || errName === 'AbortError') {
          setBannerError(
            'Selección de pantalla cancelada. Pulsa «Elegir fuente de pantalla» cuando desees elegir una pantalla o ventana.',
          );
          return false;
        }

        setBannerError(
          `No se pudo iniciar la captura de pantalla (${errName || 'Error'}). Verifica los permisos del navegador.`,
        );
        return false;
      }
    },
    [
      captureMode,
      quality.fps,
      ensureAudioContext,
      audioConfig.systemAudioEnabled,
      audioConfig.systemVolume,
      stopPreviousScreenSource,
    ],
  );

  // Load local image or video file as screen/region background source
  const handleLoadLocalMedia = useCallback(
    async (file: File) => {
      setBannerError(null);
      stopPreviousScreenSource();

      if (!screenVideoRef.current) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.autoplay = true;
        screenVideoRef.current = v;
      }

      const fileUrl = URL.createObjectURL(file);
      localMediaUrlRef.current = fileUrl;

      if (file.type.startsWith('image/')) {
        const img = new Image();
        img.onload = () => {
          const w = Math.max(640, Math.min(1920, img.naturalWidth || 1920));
          const h = Math.max(360, Math.round((w * (img.naturalHeight || 1080)) / (img.naturalWidth || 1920)));
          const off = document.createElement('canvas');
          off.width = w;
          off.height = h;
          const octx = off.getContext('2d');
          const draw = () => {
            if (octx) octx.drawImage(img, 0, 0, w, h);
          };
          draw();
          const stream = off.captureStream(15);
          demoTimerRef.current = window.setInterval(draw, 500);
          screenStreamRef.current = stream;
          if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = stream;
            void screenVideoRef.current.play().catch(() => undefined);
          }
          setScreenVideoSize({ width: w, height: h });
          setScreenSurfaceLabel(file.name);
          setHasScreenStream(true);
          setHasSystemAudioTrack(false);
          if (captureMode === 'region') setIsAdjustingCrop(true);
        };
        img.src = fileUrl;
        return;
      }

      // Local video file
      const v = screenVideoRef.current;
      v.loop = true;
      v.src = fileUrl;
      v.onloadedmetadata = () => {
        setScreenVideoSize({
          width: v.videoWidth || 1920,
          height: v.videoHeight || 1080,
        });
        setScreenSurfaceLabel(file.name);
        setHasScreenStream(true);
        setHasSystemAudioTrack(false);
        if (captureMode === 'region') setIsAdjustingCrop(true);
      };
      await v.play().catch(() => undefined);
    },
    [captureMode, stopPreviousScreenSource],
  );

  // Simulated desktop workspace stream for testing inside restricted iframes
  const handleUseDemoScreen = useCallback(() => {
    setBannerError(null);
    stopPreviousScreenSource();

    const w = 1920;
    const h = 1080;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');

    const drawDemo = () => {
      if (!ctx) return;
      const now = new Date();
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Left simulated browser/editor window
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(90, 90, 1120, 820, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1E293B';
      ctx.fillRect(92, 92, 1116, 56);
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(130, 120, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(158, 120, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(186, 120, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 32px sans-serif';
      ctx.fillText('Presentación de Producto · Vista de Escritorio', 150, 230);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 22px sans-serif';
      ctx.fillText(
        'Usa esta vista para probar el recorte de área personalizada y las máscaras de cámara.',
        150,
        280,
      );

      // Animated bars
      const t = Date.now() / 500;
      for (let i = 0; i < 8; i++) {
        const barH = 140 + Math.sin(t + i * 0.7) * 90;
        ctx.fillStyle = i % 2 === 0 ? '#38BDF8' : '#34D399';
        ctx.fillRect(160 + i * 115, 760 - barH, 76, barH);
      }

      // Right simulated window
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(1260, 160, 560, 560, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 44px monospace';
      ctx.fillText(now.toLocaleTimeString('es-ES'), 1340, 320);
      ctx.fillStyle = '#FBBF24';
      ctx.font = '500 24px sans-serif';
      ctx.fillText('Ventana secundaria activa', 1340, 380);
    };

    drawDemo();
    const stream = off.captureStream(24);
    demoTimerRef.current = window.setInterval(drawDemo, 80);
    screenStreamRef.current = stream;

    if (!screenVideoRef.current) {
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.autoplay = true;
      screenVideoRef.current = v;
    }
    screenVideoRef.current.srcObject = stream;
    void screenVideoRef.current.play().catch(() => undefined);

    setScreenVideoSize({ width: w, height: h });
    setScreenSurfaceLabel('Lienzo de demostración');
    setHasScreenStream(true);
    setHasSystemAudioTrack(false);
    if (captureMode === 'region') {
      setIsAdjustingCrop(true);
    }
  }, [captureMode, stopPreviousScreenSource]);

  // Stop recording cleanly
  const stopRecording = useCallback(() => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    } else {
      setRecordingState('idle');
    }
  }, []);

  // Begin actual MediaRecorder capture
  const beginMediaRecording = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    ensureAudioContext();

    // Ensure mic audio is connected if enabled & available
    if (audioConfig.micEnabled && !micStreamRef.current) {
      void startMicStream(audioConfig.micDeviceId);
    }

    const canvasStream = canvas.captureStream(quality.fps);
    const mixedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    const hasMicAudio = Boolean(micStreamRef.current && micStreamRef.current.getAudioTracks().length > 0);
    const hasSysAudio = Boolean(
      screenStreamRef.current && screenStreamRef.current.getAudioTracks().length > 0,
    );

    if ((hasMicAudio || hasSysAudio) && recordDestRef.current) {
      mixedTracks.push(...recordDestRef.current.stream.getAudioTracks());
    }

    const combinedStream = new MediaStream(mixedTracks);
    const { mimeType, nativeExt } = pickSupportedMimeType();

    const bitrateMap = {
      '720p': 4_500_000,
      '1080p': 8_500_000,
      '4k': 18_000_000,
    };

    recordedChunksRef.current = [];
    const mr = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: bitrateMap[quality.resolution],
    });

    const startedWidth = canvas.width;
    const startedHeight = canvas.height;
    const modeAtStart = captureMode;
    const hasAudioAtStart = hasMicAudio || hasSysAudio;

    mr.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    mr.onstop = () => {
      const finalDuration =
        accumulatedMsRef.current +
        (recordingStartTimestampRef.current > 0
          ? Date.now() - recordingStartTimestampRef.current
          : 0);

      const blob = new Blob(recordedChunksRef.current, { type: mimeType });
      recordedChunksRef.current = [];
      recordingStartTimestampRef.current = 0;
      accumulatedMsRef.current = 0;
      setElapsedMs(0);
      setRecordingState('idle');

      if (blob.size > 0) {
        const url = URL.createObjectURL(blob);
        const now = new Date();
        const timeTag = now.toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const modeLabel =
          modeAtStart === 'screen'
            ? 'Pantalla'
            : modeAtStart === 'window'
              ? 'Ventana'
              : modeAtStart === 'region'
                ? 'Área'
                : 'Cámara';

        const newItem: RecordingItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: `Grabación ${modeLabel} · ${timeTag}`,
          createdAt: Date.now(),
          durationMs: finalDuration,
          width: startedWidth,
          height: startedHeight,
          sizeBytes: blob.size,
          mimeType,
          nativeExt,
          captureMode: modeAtStart,
          blob,
          url,
          hasAudio: hasAudioAtStart,
        };

        setRecordings((prev) => [newItem, ...prev]);
        setExportModalItem(newItem);
      }
    };

    mediaRecorderRef.current = mr;
    accumulatedMsRef.current = 0;
    recordingStartTimestampRef.current = Date.now();
    setElapsedMs(0);
    setRecordingState('recording');
    mr.start(250);
  }, [
    ensureAudioContext,
    audioConfig.micEnabled,
    audioConfig.micDeviceId,
    startMicStream,
    quality.fps,
    quality.resolution,
    captureMode,
  ]);

  const startRecordingFlow = useCallback(async () => {
    setBannerError(null);
    if (recordingState !== 'idle') return;

    ensureAudioContext();

    if (captureMode !== 'camera' && !hasScreenStream) {
      const ok = await requestScreenShare();
      if (!ok) return;
    }

    if (captureMode === 'camera' && !hasCameraStream) {
      await startCameraStream(selectedCameraId);
    }

    if (captureMode === 'region' && isAdjustingCrop) {
      setIsAdjustingCrop(false);
    }

    if (quality.countdownSeconds === 0) {
      // Allow 1 animation frame if canvas dimensions just updated for crop
      window.requestAnimationFrame(() => beginMediaRecording());
      return;
    }

    let remaining = quality.countdownSeconds;
    setCountdownValue(remaining);
    setRecordingState('countdown');

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownValue(0);
        beginMediaRecording();
      } else {
        setCountdownValue(remaining);
      }
    }, 1000);
  }, [
    recordingState,
    ensureAudioContext,
    captureMode,
    hasScreenStream,
    requestScreenShare,
    hasCameraStream,
    startCameraStream,
    selectedCameraId,
    isAdjustingCrop,
    quality.countdownSeconds,
    beginMediaRecording,
  ]);

  const pauseRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === 'recording') {
      mr.pause();
      accumulatedMsRef.current += Date.now() - recordingStartTimestampRef.current;
      recordingStartTimestampRef.current = 0;
      setRecordingState('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === 'paused') {
      mr.resume();
      recordingStartTimestampRef.current = Date.now();
      setRecordingState('recording');
    }
  }, []);

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(0);
    setRecordingState('idle');
  }, []);

  // Elapsed timer interval
  useEffect(() => {
    if (recordingState !== 'recording') return;
    const id = window.setInterval(() => {
      if (recordingStartTimestampRef.current > 0) {
        setElapsedMs(accumulatedMsRef.current + (Date.now() - recordingStartTimestampRef.current));
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [recordingState]);

  // Continuous Canvas Render Loop + Background Web Worker fallback for recording when tab isn't focused
  useEffect(() => {
    let rafId = 0;
    let active = true;

    const drawOnce = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const p = renderParamsRef.current;
      if (canvas.width !== p.canvasWidth || canvas.height !== p.canvasHeight) {
        canvas.width = p.canvasWidth;
        canvas.height = p.canvasHeight;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Sync actual video size metadata if it loaded asynchronously
      const sv = screenVideoRef.current;
      if (sv && sv.videoWidth > 0 && sv.videoWidth !== screenVideoSize.width) {
        setScreenVideoSize({ width: sv.videoWidth, height: sv.videoHeight });
      }

      renderStudioFrame({
        ctx,
        canvasWidth: p.canvasWidth,
        canvasHeight: p.canvasHeight,
        captureMode: p.captureMode,
        screenVideo: screenVideoRef.current,
        hasScreenStream: p.hasScreenStream,
        cameraVideo: cameraVideoRef.current,
        hasCameraStream: p.hasCameraStream,
        cameraMask: p.cameraMask,
        cropRegion: p.cropRegion,
        applyCropToBackground: p.applyCropToBackground,
      });
    };

    const rafLoop = () => {
      if (!active) return;
      drawOnce();
      rafId = window.requestAnimationFrame(rafLoop);
    };
    rafId = window.requestAnimationFrame(rafLoop);

    // Inline Web Worker ensures frame ticks keep firing at steady FPS even when recording another tab/window!
    const workerCode = `
      let timer = null;
      self.onmessage = (e) => {
        if (e.data.cmd === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(() => self.postMessage('tick'), e.data.interval);
        } else if (e.data.cmd === 'stop') {
          if (timer) clearInterval(timer);
          timer = null;
        }
      };
    `;
    const workerBlob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(workerBlob);
    const worker = new Worker(workerUrl);

    worker.onmessage = () => {
      if (document.hidden) {
        drawOnce();
      }
    };
    worker.postMessage({ cmd: 'start', interval: Math.round(1000 / quality.fps) });

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      worker.postMessage({ cmd: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    };
  }, [quality.fps, screenVideoSize.width]);

  // Audio peak level metering loop
  useEffect(() => {
    const buf = new Uint8Array(128);
    const computePeak = (analyser: AnalyserNode | null): number => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let maxDev = 0;
      for (let i = 0; i < buf.length; i++) {
        const dev = Math.abs(buf[i] - 128) / 128;
        if (dev > maxDev) maxDev = dev;
      }
      return Math.min(1, maxDev * 2.4);
    };

    const id = window.setInterval(() => {
      setMicLevel(computePeak(micAnalyserRef.current));
      setSystemAudioLevel(computePeak(sysAnalyserRef.current));
    }, 70);

    return () => window.clearInterval(id);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'r') {
        e.preventDefault();
        if (recordingState === 'idle') void startRecordingFlow();
        else if (recordingState === 'recording' || recordingState === 'paused') stopRecording();
      } else if (k === 'p') {
        if (recordingState === 'recording') pauseRecording();
        else if (recordingState === 'paused') resumeRecording();
      } else if (k === 'm') {
        setAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }));
      } else if (k === 'c') {
        setCameraMask((prev) => ({ ...prev, enabled: !prev.enabled }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recordingState, startRecordingFlow, stopRecording, pauseRecording, resumeRecording]);

  const handleSelectMode = async (mode: CaptureMode) => {
    const prevMode = captureMode;
    setCaptureMode(mode);

    if (mode === 'camera') {
      if (!cameraMask.enabled) {
        setCameraMask((prev) => ({ ...prev, enabled: true }));
      }
      return;
    }

    if (mode === 'region') {
      if (hasScreenStream) {
        setIsAdjustingCrop(true);
      } else {
        await requestScreenShare('region');
      }
      return;
    }

    // Switching to 'screen' or 'window': prompt picker if no stream or switching between screen/window
    if (!hasScreenStream || (prevMode !== mode && prevMode !== 'region')) {
      await requestScreenShare(mode);
    }
  };

  const handleDeleteRecording = (id: string) => {
    setRecordings((prev) => {
      const found = prev.find((r) => r.id === id);
      if (found) URL.revokeObjectURL(found.url);
      return prev.filter((r) => r.id !== id);
    });
    if (exportModalItem?.id === id) {
      setExportModalItem(null);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#090B0F] text-slate-100 flex flex-col">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenShortcuts={() => setShowShortcuts(true)}
        recordingsCount={recordings.length}
        hasLastRecording={recordings.length > 0}
        onExportLast={() => {
          if (recordings[0]) setExportModalItem(recordings[0]);
        }}
        onRequestScreenShare={() => void requestScreenShare()}
      />

      {bannerError && (
        <div className="bg-rose-500/15 border-b border-rose-500/30 px-6 py-2 flex items-center justify-between gap-4 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeView === 'studio' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <CaptureModeBar
            captureMode={captureMode}
            onSelectMode={(m) => void handleSelectMode(m)}
            hasScreenStream={hasScreenStream}
            screenSurfaceLabel={screenSurfaceLabel}
            onRequestScreenShare={() => void requestScreenShare()}
            quality={quality}
            onChangeQuality={setQuality}
            recordingState={recordingState}
          />

          <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
            <PreviewStage
              canvasRef={canvasRef}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              captureMode={captureMode}
              hasScreenStream={hasScreenStream}
              displayCaptureBlocked={displayCaptureBlocked}
              screenVideoSize={screenVideoSize}
              hasCameraStream={hasCameraStream}
              cameraMask={cameraMask}
              onChangeCameraMask={setCameraMask}
              cropRegion={cropRegion}
              onChangeCropRegion={setCropRegion}
              isAdjustingCrop={isAdjustingCrop}
              onToggleAdjustCrop={setIsAdjustingCrop}
              onRequestScreenShare={() => void requestScreenShare()}
              onLoadLocalMedia={(f) => void handleLoadLocalMedia(f)}
              onUseDemoScreen={handleUseDemoScreen}
              recordingState={recordingState}
              countdownValue={countdownValue}
              elapsedMs={elapsedMs}
              onStartRecording={() => void startRecordingFlow()}
              onPauseRecording={pauseRecording}
              onResumeRecording={resumeRecording}
              onStopRecording={stopRecording}
              onCancelCountdown={cancelCountdown}
              audioConfig={audioConfig}
              onChangeAudioConfig={setAudioConfig}
              micLevel={micLevel}
              systemAudioLevel={systemAudioLevel}
              hasSystemAudioTrack={hasSystemAudioTrack}
            />

            <InspectorSidebar
              captureMode={captureMode}
              onSelectMode={(m) => void handleSelectMode(m)}
              screenSurfaceLabel={screenSurfaceLabel}
              onRequestScreenShare={(m) => void requestScreenShare(m)}
              onOpenCropEditor={() => setIsAdjustingCrop(true)}
              videoDevices={videoDevices}
              audioDevices={audioDevices}
              selectedCameraId={selectedCameraId}
              onSelectCameraId={setSelectedCameraId}
              onRefreshDevices={() => void refreshDevices()}
              cameraMask={cameraMask}
              onChangeCameraMask={setCameraMask}
              audioConfig={audioConfig}
              onChangeAudioConfig={setAudioConfig}
              micLevel={micLevel}
              systemAudioLevel={systemAudioLevel}
              hasSystemAudioTrack={hasSystemAudioTrack}
              hasScreenStream={hasScreenStream}
              quality={quality}
              onChangeQuality={setQuality}
              isRecordingLocked={recordingState !== 'idle'}
            />
          </div>
        </div>
      ) : (
        <LibraryView
          recordings={recordings}
          onExportRecording={setExportModalItem}
          onDeleteRecording={handleDeleteRecording}
          onGoToStudio={() => setActiveView('studio')}
        />
      )}

      {exportModalItem && (
        <ExportModal recording={exportModalItem} onClose={() => setExportModalItem(null)} />
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}
