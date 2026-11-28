import type { CameraMaskConfig, CaptureMode, CropRegion } from '../types/studio';
import { buildMaskPath2D, getCameraAspectRatioValue } from './maskGeometry';

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  captureMode: CaptureMode;
  screenVideo: HTMLVideoElement | null;
  hasScreenStream: boolean;
  cameraVideo: HTMLVideoElement | null;
  hasCameraStream: boolean;
  cameraMask: CameraMaskConfig;
  cropRegion: CropRegion;
  applyCropToBackground: boolean;
}

export function getCameraBoxPixels(
  cameraMask: CameraMaskConfig,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number; w: number; h: number } {
  const aspectRatio = getCameraAspectRatioValue(cameraMask.aspect);
  const w = Math.max(48, cameraMask.widthRatio * canvasWidth);
  const h = Math.max(48, w / aspectRatio);
  const maxX = Math.max(0, canvasWidth - w);
  const maxY = Math.max(0, canvasHeight - h);
  const x = Math.min(Math.max(0, cameraMask.x * canvasWidth), maxX);
  const y = Math.min(Math.max(0, cameraMask.y * canvasHeight), maxY);
  return { x, y, w, h };
}

function drawCoverVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror = false,
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;

  const videoRatio = vw / vh;
  const destRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > destRatio) {
    sw = vh * destRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / destRatio;
    sy = (vh - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawContainVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  canvasWidth: number,
  canvasHeight: number,
) {
  if (!sw || !sh) return;
  const srcRatio = sw / sh;
  const dstRatio = canvasWidth / canvasHeight;

  let dw = canvasWidth;
  let dh = canvasHeight;
  let dx = 0;
  let dy = 0;

  if (srcRatio > dstRatio) {
    dh = canvasWidth / srcRatio;
    dy = (canvasHeight - dh) / 2;
  } else {
    dw = canvasHeight * srcRatio;
    dx = (canvasWidth - dw) / 2;
  }

  ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0B0F17');
  grad.addColorStop(0.5, '#0F1522');
  grad.addColorStop(1, '#0A0E16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle calibration grid
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const step = Math.round(w / 24);
  for (let gx = step; gx < w; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = step; gy < h; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderStudioFrame(params: RenderFrameParams) {
  const {
    ctx,
    canvasWidth,
    canvasHeight,
    captureMode,
    screenVideo,
    hasScreenStream,
    cameraVideo,
    hasCameraStream,
    cameraMask,
    cropRegion,
    applyCropToBackground,
  } = params;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = '#07090D';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // 1. Background layer (Screen / Window / Region / Studio Backdrop)
  if (
    captureMode !== 'camera' &&
    hasScreenStream &&
    screenVideo &&
    screenVideo.readyState >= 2 &&
    screenVideo.videoWidth > 0
  ) {
    const vw = screenVideo.videoWidth;
    const vh = screenVideo.videoHeight;

    if (captureMode === 'region' && applyCropToBackground) {
      const sx = Math.max(0, cropRegion.x * vw);
      const sy = Math.max(0, cropRegion.y * vh);
      const sw = Math.max(16, Math.min(vw - sx, cropRegion.w * vw));
      const sh = Math.max(16, Math.min(vh - sy, cropRegion.h * vh));
      drawContainVideo(ctx, screenVideo, sx, sy, sw, sh, canvasWidth, canvasHeight);
    } else {
      drawContainVideo(ctx, screenVideo, 0, 0, vw, vh, canvasWidth, canvasHeight);
    }
  } else {
    drawStudioBackdrop(ctx, canvasWidth, canvasHeight);
  }

  // 2. Camera overlay layer (or full-frame camera if camera-only mode with mask or full)
  const shouldDrawCamera =
    cameraMask.enabled && hasCameraStream && cameraVideo && cameraVideo.readyState >= 2;

  if (!shouldDrawCamera) return;

  const { x, y, w, h } = getCameraBoxPixels(cameraMask, canvasWidth, canvasHeight);
  const path = buildMaskPath2D(cameraMask, x, y, w, h);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, cameraMask.opacity));

  if (cameraMask.softShadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(12, canvasWidth * 0.016);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(4, canvasHeight * 0.008);
    ctx.fillStyle = '#000000';
    ctx.fill(path);
    ctx.restore();
  }

  ctx.save();
  ctx.clip(path);
  drawCoverVideo(ctx, cameraVideo, x, y, w, h, cameraMask.mirror);
  ctx.restore();

  if (cameraMask.borderWidth > 0) {
    const scaleFactor = canvasWidth / 1280;
    ctx.lineWidth = Math.max(1, cameraMask.borderWidth * scaleFactor);
    ctx.strokeStyle = cameraMask.borderColor || '#ffffff';
    ctx.stroke(path);
  }

  ctx.restore();
}
