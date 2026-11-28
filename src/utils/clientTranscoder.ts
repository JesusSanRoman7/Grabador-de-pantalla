import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import type { ExportFormat, ExportQuality } from '../types/studio';

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

async function getLoadedFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded) return ffmpegInstance;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const coreJsUrl = new URL('ffmpeg/ffmpeg-core.js', window.location.href).href;
    const coreWasmUrl = new URL('ffmpeg/ffmpeg-core.wasm', window.location.href).href;

    await ffmpeg.load({
      coreURL: await toBlobURL(coreJsUrl, 'text/javascript'),
      wasmURL: await toBlobURL(coreWasmUrl, 'application/wasm'),
    });

    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await loadPromise;
  } catch (err) {
    loadPromise = null;
    throw err;
  }
}

function buildClientArgs(
  inputName: string,
  outputName: string,
  format: ExportFormat,
  quality: ExportQuality,
): string[] {
  const crfH264 = quality === 'original' ? '18' : quality === 'high' ? '23' : '28';
  const scaleFilter =
    quality === 'medium'
      ? 'scale=w=min(1280\\,iw):h=-2:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2'
      : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

  switch (format) {
    case 'mp4':
      return [
        '-i',
        inputName,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        outputName,
      ];
    case 'mov':
      return [
        '-i',
        inputName,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-f',
        'mov',
        outputName,
      ];
    case 'mkv':
      return [
        '-i',
        inputName,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-f',
        'matroska',
        outputName,
      ];
    case 'webm':
      return [
        '-i',
        inputName,
        '-vf',
        scaleFilter,
        '-c:v',
        'libvpx',
        '-crf',
        quality === 'original' ? '12' : quality === 'high' ? '20' : '28',
        '-b:v',
        '2M',
        '-deadline',
        'realtime',
        '-cpu-used',
        '8',
        '-c:a',
        'libopus',
        outputName,
      ];
    case 'gif': {
      const gifWidth = quality === 'medium' ? '480' : quality === 'high' ? '640' : '800';
      return [
        '-i',
        inputName,
        '-vf',
        `fps=12,scale=min(${gifWidth}\\,iw):-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`,
        '-loop',
        '0',
        outputName,
      ];
    }
    case 'mp3':
      return ['-i', inputName, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', outputName];
    case 'wav':
      return ['-i', inputName, '-vn', '-c:a', 'pcm_s16le', outputName];
  }
}

export async function transcodeInBrowser(
  blob: Blob,
  sourceExt: 'webm' | 'mp4',
  targetFormat: ExportFormat,
  quality: ExportQuality,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const ffmpeg = await getLoadedFFmpeg();

  const inputName = `input.${sourceExt}`;
  const outputName = `output.${targetFormat}`;
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const handleProgress = ({ progress }: { progress: number }) => {
    if (onProgress && Number.isFinite(progress)) {
      onProgress(Math.max(0, Math.min(100, Math.round(progress * 100))));
    }
  };

  ffmpeg.on('progress', handleProgress);
  try {
    await ffmpeg.writeFile(inputName, bytes);
    const args = buildClientArgs(inputName, outputName, targetFormat, quality);
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error('No se pudo convertir el archivo en el navegador.');
    }
    const outData = await ffmpeg.readFile(outputName);
    if (typeof outData === 'string') {
      throw new Error('Formato de salida inesperado.');
    }
    const copy = new Uint8Array(outData.byteLength);
    copy.set(outData);
    return new Blob([copy.buffer], { type: MIME_BY_FORMAT[targetFormat] });
  } finally {
    ffmpeg.off('progress', handleProgress);
    await ffmpeg.deleteFile(inputName).catch(() => undefined);
    await ffmpeg.deleteFile(outputName).catch(() => undefined);
  }
}
