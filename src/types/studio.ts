export type CaptureMode = 'screen' | 'window' | 'region' | 'camera';

export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused';

export type MaskShape =
  | 'circle'
  | 'rounded-rect'
  | 'star'
  | 'triangle'
  | 'diamond'
  | 'hexagon'
  | 'octagon'
  | 'custom-polygon';

export type CameraAspect = '1:1' | '4:3' | '16:9';

export interface Point2D {
  x: number; // Normalized 0..1 inside camera bounding box
  y: number; // Normalized 0..1 inside camera bounding box
}

export interface CameraMaskConfig {
  enabled: boolean;
  shape: MaskShape;
  aspect: CameraAspect;
  // Normalized coordinates relative to output canvas (0..1)
  x: number;
  y: number;
  widthRatio: number; // Width as fraction of canvas width (0.10 .. 0.65)
  opacity: number; // 0.1 .. 1.0
  borderRadius: number; // 0 .. 100 (used for rounded-rect)
  starPoints: number; // 4 .. 10
  starInnerRatio: number; // 0.2 .. 0.75
  rotation: number; // 0 .. 360 degrees
  polygonSides: number; // 3 .. 12 (used when generating regular custom polygons)
  customVertices: Point2D[];
  mirror: boolean;
  borderWidth: number; // 0 .. 10 px
  borderColor: string;
  softShadow: boolean;
}

export interface CropRegion {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.08..1
  h: number; // 0.08..1
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micVolume: number; // 0 .. 1.5
  systemAudioEnabled: boolean;
  systemVolume: number; // 0 .. 1.5
}

export interface CaptureQualityConfig {
  resolution: '720p' | '1080p' | '4k';
  fps: 30 | 60;
  countdownSeconds: 0 | 3 | 5;
}

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif' | 'mp3' | 'wav';

export type ExportQuality = 'original' | 'high' | 'medium';

export interface RecordingItem {
  id: string;
  title: string;
  createdAt: number;
  durationMs: number;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  nativeExt: 'webm' | 'mp4';
  captureMode: CaptureMode;
  blob: Blob;
  url: string;
  hasAudio: boolean;
}
