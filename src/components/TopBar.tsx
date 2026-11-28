import { Download, MonitorUp } from 'lucide-react';

export type ActiveView = 'studio' | 'library';

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onOpenShortcuts: () => void;
  recordingsCount: number;
  hasLastRecording: boolean;
  onExportLast: () => void;
  onRequestScreenShare: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  onOpenShortcuts,
  recordingsCount,
  hasLastRecording,
  onExportLast,
  onRequestScreenShare,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0D1017] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single text element brand wordmark */}
      <button
        type="button"
        onClick={() => onChangeView('studio')}
        className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
      >
        KromaStudio
      </button>

      {/* Zone 2: Concise single-line navigation links */}
      <nav aria-label="Navegación principal" className="flex items-center gap-7">
        <button
          type="button"
          onClick={() => onChangeView('studio')}
          className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            activeView === 'studio'
              ? 'text-slate-50 border-sky-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-white/20'
          }`}
        >
          Estudio
        </button>

        <button
          type="button"
          onClick={() => onChangeView('library')}
          className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            activeView === 'library'
              ? 'text-slate-50 border-sky-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-white/20'
          }`}
        >
          Biblioteca{recordingsCount > 0 ? ` (${recordingsCount})` : ''}
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="text-sm font-medium py-1 border-b-2 border-transparent text-slate-400 hover:text-slate-200 hover:border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          Atajos
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        {hasLastRecording ? (
          <button
            type="button"
            onClick={onExportLast}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar último
          </button>
        ) : (
          <button
            type="button"
            onClick={onRequestScreenShare}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-white text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <MonitorUp className="w-3.5 h-3.5" />
            Seleccionar pantalla
          </button>
        )}
      </div>
    </header>
  );
}
