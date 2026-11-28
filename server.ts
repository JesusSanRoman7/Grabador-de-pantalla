import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_FORMATS = new Set(['mp4', 'webm', 'mov', 'mkv', 'gif', 'mp3', 'wav']);
const ALLOWED_QUALITIES = new Set(['original', 'high', 'medium']);

const MIME_BY_FORMAT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  format: string,
  quality: string,
): string[] {
  const crfH264 = quality === 'original' ? '16' : quality === 'high' ? '21' : '26';
  const crfVp9 = quality === 'original' ? '22' : quality === 'high' ? '30' : '36';
  const scaleFilter =
    quality === 'medium'
      ? 'scale=w=min(1280\\,iw):h=-2:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2'
      : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

  switch (format) {
    case 'mp4':
      return [
        '-y',
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outputPath,
      ];
    case 'mov':
      return [
        '-y',
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-f',
        'mov',
        outputPath,
      ];
    case 'mkv':
      return [
        '-y',
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        crfH264,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-f',
        'matroska',
        outputPath,
      ];
    case 'webm':
      return [
        '-y',
        '-i',
        inputPath,
        '-vf',
        scaleFilter,
        '-c:v',
        'libvpx-vp9',
        '-b:v',
        '0',
        '-crf',
        crfVp9,
        '-deadline',
        'realtime',
        '-cpu-used',
        '5',
        '-c:a',
        'libopus',
        '-b:a',
        '128k',
        outputPath,
      ];
    case 'gif': {
      const gifWidth = quality === 'medium' ? '640' : quality === 'high' ? '800' : '960';
      return [
        '-y',
        '-i',
        inputPath,
        '-vf',
        `fps=15,scale=min(${gifWidth}\\,iw):-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`,
        '-loop',
        '0',
        outputPath,
      ];
    }
    case 'mp3':
      return ['-y', '-i', inputPath, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', outputPath];
    case 'wav':
      return ['-y', '-i', inputPath, '-vn', '-c:a', 'pcm_s16le', outputPath];
    default:
      return ['-y', '-i', inputPath, outputPath];
  }
}

async function cleanupFiles(paths: string[]) {
  await Promise.all(
    paths.map(async (filePath) => {
      try {
        await fs.promises.unlink(filePath);
      } catch {
        // Ignore missing temp files
      }
    }),
  );
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/transcode', async (req, res) => {
    const rawFormat = String(req.query.format || 'mp4').toLowerCase();
    const rawQuality = String(req.query.quality || 'high').toLowerCase();
    const rawSourceExt = String(req.query.sourceExt || 'webm').toLowerCase();

    if (!ALLOWED_FORMATS.has(rawFormat)) {
      res.status(400).json({ error: 'Formato de exportación no soportado.' });
      return;
    }

    if (!ALLOWED_QUALITIES.has(rawQuality)) {
      res.status(400).json({ error: 'Calidad de exportación no válida.' });
      return;
    }

    const safeSourceExt = rawSourceExt === 'mp4' ? 'mp4' : 'webm';
    const jobId = crypto.randomUUID();
    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `kromastudio-in-${jobId}.${safeSourceExt}`);
    const outputPath = path.join(tmpDir, `kromastudio-out-${jobId}.${rawFormat}`);

    try {
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(inputPath);
        let totalBytes = 0;
        const MAX_BYTES = 750 * 1024 * 1024; // 750 MB safety limit

        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BYTES) {
            writeStream.destroy();
            reject(new Error('El archivo excede el límite permitido de 750 MB.'));
          }
        });

        req.pipe(writeStream);
        writeStream.on('finish', () => resolve());
        writeStream.on('error', (err) => reject(err));
        req.on('error', (err) => reject(err));
      });

      const stats = await fs.promises.stat(inputPath);
      if (stats.size === 0) {
        await cleanupFiles([inputPath]);
        res.status(400).json({ error: 'No se recibieron datos de video para convertir.' });
        return;
      }

      const args = buildFfmpegArgs(inputPath, outputPath, rawFormat, rawQuality);

      await new Promise<void>((resolve, reject) => {
        const ffmpegProc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderrText = '';

        ffmpegProc.stderr.on('data', (chunk: Buffer) => {
          stderrText += chunk.toString('utf8');
          if (stderrText.length > 8000) {
            stderrText = stderrText.slice(-8000);
          }
        });

        ffmpegProc.on('error', (err) => {
          reject(err);
        });

        ffmpegProc.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            const noAudio =
              (rawFormat === 'mp3' || rawFormat === 'wav') &&
              /Output file does not contain any stream|matches no streams/i.test(stderrText);
            if (noAudio) {
              reject(new Error('NO_AUDIO_STREAM'));
            } else {
              reject(new Error(`FFmpeg error (${code}): ${stderrText.slice(-400)}`));
            }
          }
        });
      });

      const outStat = await fs.promises.stat(outputPath);
      res.setHeader('Content-Type', MIME_BY_FORMAT[rawFormat] || 'application/octet-stream');
      res.setHeader('Content-Length', String(outStat.size));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kromastudio-${jobId.slice(0, 8)}.${rawFormat}"`,
      );

      const readStream = fs.createReadStream(outputPath);
      readStream.on('close', () => {
        void cleanupFiles([inputPath, outputPath]);
      });
      readStream.on('error', () => {
        void cleanupFiles([inputPath, outputPath]);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Error al leer el archivo exportado.' });
        }
      });
      readStream.pipe(res);
    } catch (err) {
      await cleanupFiles([inputPath, outputPath]);
      const message = err instanceof Error ? err.message : 'Error de conversión';
      if (message === 'NO_AUDIO_STREAM') {
        res.status(422).json({
          error: 'La grabación no contiene ninguna pista de audio para extraer.',
        });
        return;
      }
      res.status(500).json({
        error: 'No se pudo exportar el video en el formato solicitado.',
        detail: message,
      });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KromaStudio server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
