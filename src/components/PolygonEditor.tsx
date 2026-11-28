import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Point2D } from '../types/studio';
import { CUSTOM_POLYGON_PRESETS, createRegularPolygonVertices } from '../utils/maskGeometry';

interface PolygonEditorProps {
  vertices: Point2D[];
  polygonSides: number;
  onChangeVertices: (next: Point2D[]) => void;
  onChangePolygonSides: (sides: number) => void;
}

export function PolygonEditor({
  vertices,
  polygonSides,
  onChangeVertices,
  onChangePolygonSides,
}: PolygonEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  const safeVerts = vertices.length >= 3 ? vertices : CUSTOM_POLYGON_PRESETS[0].vertices;

  const updateVertexFromPointer = (clientX: number, clientY: number, index: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = Math.max(0.03, Math.min(0.97, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.03, Math.min(0.97, (clientY - rect.top) / rect.height));

    const updated = safeVerts.map((v, i) => (i === index ? { x: nx, y: ny } : v));
    onChangeVertices(updated);
  };

  const handleAddVertex = () => {
    if (safeVerts.length >= 16) return;
    const idx = Math.min(selectedIdx, safeVerts.length - 1);
    const nextIdx = (idx + 1) % safeVerts.length;
    const mid: Point2D = {
      x: (safeVerts[idx].x + safeVerts[nextIdx].x) / 2,
      y: (safeVerts[idx].y + safeVerts[nextIdx].y) / 2,
    };
    const next = [...safeVerts];
    next.splice(idx + 1, 0, mid);
    onChangeVertices(next);
    setSelectedIdx(idx + 1);
  };

  const handleRemoveSelected = () => {
    if (safeVerts.length <= 3) return;
    const idx = Math.min(selectedIdx, safeVerts.length - 1);
    const next = safeVerts.filter((_, i) => i !== idx);
    onChangeVertices(next);
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const pointsAttr = safeVerts.map((v) => `${(v.x * 100).toFixed(1)},${(v.y * 100).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Editor de polígono ({safeVerts.length} vértices)</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleAddVertex}
            disabled={safeVerts.length >= 16}
            title="Añadir vértice"
            className="p-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRemoveSelected}
            disabled={safeVerts.length <= 3}
            title="Eliminar vértice seleccionado"
            className="p-1.5 rounded bg-white/[0.06] hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeVertices(createRegularPolygonVertices(polygonSides, -90))}
            title="Restablecer polígono regular"
            className="p-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive SVG vertex canvas */}
      <div className="relative rounded-lg border border-white/[0.1] bg-[#0B0E14] p-2">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className="w-full aspect-square touch-none select-none overflow-visible"
          onPointerMove={(e) => {
            if (draggingIdx !== null) {
              updateVertexFromPointer(e.clientX, e.clientY, draggingIdx);
            }
          }}
          onPointerUp={() => setDraggingIdx(null)}
          onPointerLeave={() => setDraggingIdx(null)}
        >
          {/* Reference grid */}
          <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" />
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="2 2"
            strokeWidth="0.6"
          />

          <polygon
            points={pointsAttr}
            fill="rgba(56, 189, 248, 0.18)"
            stroke="#38BDF8"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {safeVerts.map((v, idx) => {
            const cx = v.x * 100;
            const cy = v.y * 100;
            const isSelected = idx === selectedIdx;
            return (
              <g
                key={idx}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element).setPointerCapture(e.pointerId);
                  setDraggingIdx(idx);
                  setSelectedIdx(idx);
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <circle cx={cx} cy={cy} r={6} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 3.4 : 2.7}
                  fill={isSelected ? '#FBBF24' : '#F8FAFC'}
                  stroke="#090B0F"
                  strokeWidth="1"
                />
              </g>
            );
          })}
        </svg>
        <p className="text-[11px] text-slate-500 mt-1 text-center">
          Arrastra los puntos para moldear la máscara
        </p>
      </div>

      {/* Regular polygon generator */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Generar lados regulares</span>
          <span className="font-mono tabular-nums text-slate-200">{polygonSides} lados</span>
        </div>
        <input
          type="range"
          min={3}
          max={12}
          step={1}
          value={polygonSides}
          onChange={(e) => {
            const sides = Number(e.target.value);
            onChangePolygonSides(sides);
            onChangeVertices(createRegularPolygonVertices(sides, -90));
          }}
          className="w-full studio-slider"
        />
      </div>

      {/* Quick custom presets */}
      <div className="grid grid-cols-3 gap-1.5">
        {CUSTOM_POLYGON_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChangeVertices(preset.vertices.map((p) => ({ ...p })))}
            className="px-2 py-1.5 rounded-md border border-white/[0.08] bg-[#161B25] hover:bg-[#1E2534] text-[11px] font-medium text-slate-300 hover:text-slate-100 transition-colors truncate cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}
