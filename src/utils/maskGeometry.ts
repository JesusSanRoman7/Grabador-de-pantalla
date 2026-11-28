import type { CameraMaskConfig, Point2D } from '../types/studio';

export interface PolygonPreset {
  id: string;
  label: string;
  vertices: Point2D[];
}

export const CUSTOM_POLYGON_PRESETS: PolygonPreset[] = [
  {
    id: 'pentagon',
    label: 'Pentágono',
    vertices: createRegularPolygonVertices(5, -90),
  },
  {
    id: 'shield',
    label: 'Escudo',
    vertices: [
      { x: 0.14, y: 0.12 },
      { x: 0.5, y: 0.05 },
      { x: 0.86, y: 0.12 },
      { x: 0.84, y: 0.55 },
      { x: 0.5, y: 0.96 },
      { x: 0.16, y: 0.55 },
    ],
  },
  {
    id: 'crown',
    label: 'Corona',
    vertices: [
      { x: 0.08, y: 0.25 },
      { x: 0.3, y: 0.48 },
      { x: 0.5, y: 0.12 },
      { x: 0.7, y: 0.48 },
      { x: 0.92, y: 0.25 },
      { x: 0.84, y: 0.86 },
      { x: 0.16, y: 0.86 },
    ],
  },
  {
    id: 'chevron',
    label: 'Emblema',
    vertices: [
      { x: 0.5, y: 0.04 },
      { x: 0.94, y: 0.32 },
      { x: 0.78, y: 0.92 },
      { x: 0.5, y: 0.76 },
      { x: 0.22, y: 0.92 },
      { x: 0.06, y: 0.32 },
    ],
  },
  {
    id: 'spark',
    label: 'Destello',
    vertices: [
      { x: 0.5, y: 0.02 },
      { x: 0.64, y: 0.36 },
      { x: 0.98, y: 0.5 },
      { x: 0.64, y: 0.64 },
      { x: 0.5, y: 0.98 },
      { x: 0.36, y: 0.64 },
      { x: 0.02, y: 0.5 },
      { x: 0.36, y: 0.36 },
    ],
  },
  {
    id: 'ticket',
    label: 'Octo-corte',
    vertices: [
      { x: 0.22, y: 0.06 },
      { x: 0.78, y: 0.06 },
      { x: 0.94, y: 0.22 },
      { x: 0.94, y: 0.78 },
      { x: 0.78, y: 0.94 },
      { x: 0.22, y: 0.94 },
      { x: 0.06, y: 0.78 },
      { x: 0.06, y: 0.22 },
    ],
  },
];

export function createRegularPolygonVertices(sides: number, rotationDeg = -90): Point2D[] {
  const safeSides = Math.max(3, Math.min(12, Math.round(sides)));
  const radOffset = (rotationDeg * Math.PI) / 180;
  const pts: Point2D[] = [];
  for (let i = 0; i < safeSides; i++) {
    const angle = radOffset + (i * 2 * Math.PI) / safeSides;
    pts.push({
      x: 0.5 + 0.48 * Math.cos(angle),
      y: 0.5 + 0.48 * Math.sin(angle),
    });
  }
  return pts;
}

export function getCameraAspectRatioValue(aspect: CameraMaskConfig['aspect']): number {
  switch (aspect) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
    default:
      return 1;
  }
}

export function computeMaskPoints(
  config: CameraMaskConfig,
  x: number,
  y: number,
  w: number,
  h: number,
): Point2D[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const rotRad = ((config.rotation - 90) * Math.PI) / 180;

  if (config.shape === 'star') {
    const points = Math.max(4, Math.min(10, Math.round(config.starPoints)));
    const inner = Math.max(0.2, Math.min(0.8, config.starInnerRatio));
    const verts: Point2D[] = [];
    for (let i = 0; i < points * 2; i++) {
      const rScale = i % 2 === 0 ? 1 : inner;
      const angle = rotRad + (i * Math.PI) / points;
      verts.push({
        x: cx + rx * rScale * Math.cos(angle),
        y: cy + ry * rScale * Math.sin(angle),
      });
    }
    return verts;
  }

  if (
    config.shape === 'triangle' ||
    config.shape === 'diamond' ||
    config.shape === 'hexagon' ||
    config.shape === 'octagon'
  ) {
    const sidesMap = {
      triangle: 3,
      diamond: 4,
      hexagon: 6,
      octagon: 8,
    };
    const sides = sidesMap[config.shape];
    const baseOffset = config.shape === 'octagon' ? 22.5 : 0;
    const rad = ((config.rotation - 90 + baseOffset) * Math.PI) / 180;
    const verts: Point2D[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = rad + (i * 2 * Math.PI) / sides;
      verts.push({
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    }
    return verts;
  }

  if (config.shape === 'custom-polygon') {
    const src =
      config.customVertices.length >= 3
        ? config.customVertices
        : CUSTOM_POLYGON_PRESETS[0].vertices;
    return src.map((p) => ({
      x: x + p.x * w,
      y: y + p.y * h,
    }));
  }

  return [];
}

export function buildMaskPath2D(
  config: CameraMaskConfig,
  x: number,
  y: number,
  w: number,
  h: number,
): Path2D {
  const path = new Path2D();

  if (config.shape === 'circle') {
    path.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    return path;
  }

  if (config.shape === 'rounded-rect') {
    const maxR = Math.min(w, h) / 2;
    const r = (Math.max(0, Math.min(100, config.borderRadius)) / 100) * maxR;
    if (typeof path.roundRect === 'function') {
      path.roundRect(x, y, w, h, r);
    } else {
      path.moveTo(x + r, y);
      path.lineTo(x + w - r, y);
      path.quadraticCurveTo(x + w, y, x + w, y + r);
      path.lineTo(x + w, y + h - r);
      path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      path.lineTo(x + r, y + h);
      path.quadraticCurveTo(x, y + h, x, y + h - r);
      path.lineTo(x, y + r);
      path.quadraticCurveTo(x, y, x + r, y);
      path.closePath();
    }
    return path;
  }

  const pts = computeMaskPoints(config, x, y, w, h);
  if (pts.length > 0) {
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      path.lineTo(pts[i].x, pts[i].y);
    }
    path.closePath();
  }
  return path;
}

export function buildMaskSvgPath(config: CameraMaskConfig, size = 100): string {
  if (config.shape === 'circle') {
    const r = size * 0.46;
    const cx = size / 2;
    const cy = size / 2;
    return `M ${cx - r},${cy} A ${r},${r} 0 1,0 ${cx + r},${cy} A ${r},${r} 0 1,0 ${cx - r},${cy} Z`;
  }

  if (config.shape === 'rounded-rect') {
    const pad = size * 0.06;
    const w = size - pad * 2;
    const h = size - pad * 2;
    const r = ((Math.max(0, Math.min(100, config.borderRadius)) / 100) * Math.min(w, h)) / 2;
    return [
      `M ${pad + r},${pad}`,
      `L ${pad + w - r},${pad}`,
      `Q ${pad + w},${pad} ${pad + w},${pad + r}`,
      `L ${pad + w},${pad + h - r}`,
      `Q ${pad + w},${pad + h} ${pad + w - r},${pad + h}`,
      `L ${pad + r},${pad + h}`,
      `Q ${pad},${pad + h} ${pad},${pad + h - r}`,
      `L ${pad},${pad + r}`,
      `Q ${pad},${pad} ${pad + r},${pad}`,
      'Z',
    ].join(' ');
  }

  const pad = size * 0.04;
  const pts = computeMaskPoints(config, pad, pad, size - pad * 2, size - pad * 2);
  if (pts.length === 0) return '';
  return (
    pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ') + ' Z'
  );
}
