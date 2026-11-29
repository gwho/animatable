import type { KeyboardEvent } from 'react';
import type { ModuleId } from '../physics';
import { DragStripExplorer } from '../components/modules/DragStripExplorer';
import { DrivetrainSimulator } from '../components/modules/DrivetrainSimulator';
import { MagneticFieldExplorer } from '../components/modules/MagneticFieldExplorer';
import { useUiSnapshot } from '../hooks/useUiSnapshot';
import { simulationStore as store } from './simulation';

const MODULES: { id: ModuleId; label: string }[] = [
  { id: 'drag-strip', label: '1 · Drag Strip & Torque Curves' },
  { id: 'drivetrain', label: '2 · Drivetrain & Launch Stall' },
  { id: 'magnetic-field', label: '3 · Stator Field & Field Weakening' },
  { id: 'reverse', label: '4 · Reverse: Idler vs Phase Swap' },
];

const PANEL_ID = 'module-panel';
const tabId = (id: ModuleId): string => `module-tab-${id}`;

/** WAI-ARIA tabs keyboard model (automatic activation): Arrow keys, Home, End. */
function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>): void {
  const current = MODULES.findIndex((m) => m.id === store.getUiSnapshot().activeModule);
  const keyMap: Record<string, number> = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    Home: 0,
    End: MODULES.length - 1,
  };
  const target = keyMap[e.key];
  if (target === undefined) return;
  e.preventDefault();
  const next = MODULES[(target + MODULES.length) % MODULES.length];
  if (!next) return;
  store.setActiveModule(next.id);
  document.getElementById(tabId(next.id))?.focus();
}

export function App() {
  const ui = useUiSnapshot();

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-4 font-mono text-sm">
      <header className="flex flex-col gap-3 border-b border-slate-800 pb-3">
        <h1 className="text-base font-semibold tracking-wide">
          <span className="text-ice">ICE</span> vs <span className="text-ev">EV</span> Torque &amp; Transmission Workbench
        </h1>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Learning modules">
          {MODULES.map((m) => {
            const selected = ui.activeModule === m.id;
            return (
              <button
                key={m.id}
                id={tabId(m.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={selected ? PANEL_ID : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => store.setActiveModule(m.id)}
                onKeyDown={onTabKeyDown}
                className={`rounded px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                  selected ? 'bg-slate-700 text-white' : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </header>

      <main id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(ui.activeModule)} className="min-w-0">
        {ui.activeModule === 'drag-strip' ? (
          <DragStripExplorer />
        ) : ui.activeModule === 'drivetrain' ? (
          <DrivetrainSimulator />
        ) : ui.activeModule === 'magnetic-field' ? (
          <MagneticFieldExplorer />
        ) : (
          <div className="rounded-lg border border-dashed border-slate-700 p-10 text-center text-slate-500">
            This module is not built yet. The simulation keeps running in the background.
          </div>
        )}
      </main>
    </div>
  );
}
