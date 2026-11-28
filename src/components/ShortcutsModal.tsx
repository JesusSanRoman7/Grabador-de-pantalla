import { X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'R', action: 'Iniciar o detener grabación' },
  { keys: 'P', action: 'Pausar o reanudar grabación' },
  { keys: 'M', action: 'Silenciar o activar micrófono' },
  { keys: 'C', action: 'Mostrar u ocultar cámara' },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Atajos de teclado"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-white/[0.1] bg-[#10141D] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Atajos de teclado
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar atajos"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 divide-y divide-white/[0.06]">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between">
              <span className="text-sm text-slate-300">{item.action}</span>
              <kbd className="px-2.5 py-1 rounded border border-white/[0.14] bg-[#181E2A] font-mono text-xs font-semibold text-slate-100">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
