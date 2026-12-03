import { useRef, useState, type KeyboardEvent } from 'react';
import type { ModuleId, ViewId } from '../physics';
import { DragStripExplorer } from '../components/modules/DragStripExplorer';
import { DrivetrainSimulator } from '../components/modules/DrivetrainSimulator';
import { MagneticFieldExplorer } from '../components/modules/MagneticFieldExplorer';
import { ReverseComparison } from '../components/modules/ReverseComparison';
import { ModuleFrame } from '../components/shared/moduleActivity';
import { TakeawaysDrawer } from '../components/shared/TakeawaysDrawer';
import { useUiSnapshot } from '../hooks/useUiSnapshot';
import { SCENARIOS, createScenarioRunner, type ScenarioInfo } from './scenarios';
import { simulationStore as store } from './simulation';
import { uiPrefs } from './uiPrefs';

const MODULES: { id: ModuleId; label: string; Component: () => React.JSX.Element }[] = [
  { id: 'drag-strip', label: '1. Drag Strip & Torque Curves', Component: DragStripExplorer },
  { id: 'drivetrain', label: '2. Drivetrain Cutaway & Stall', Component: DrivetrainSimulator },
  { id: 'magnetic-field', label: '3. Magnetic Field & Field Weakening', Component: MagneticFieldExplorer },
  { id: 'reverse', label: '4. Mechanical vs. Electronic Reverse', Component: ReverseComparison },
];

const VIEWS: { id: ViewId; label: string }[] = [
  ...MODULES.map(({ id, label }) => ({ id, label })),
  { id: 'overview', label: 'All-in-One Overview' },
];

const PANEL_ID = 'module-panel';
const tabId = (id: ViewId): string => `view-tab-${id}`;

const scenarioRunner = createScenarioRunner(store, uiPrefs, {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (h) => window.clearTimeout(h as number),
});

/** WAI-ARIA tabs keyboard model (automatic activation): Arrow keys, Home, End. */
function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>): void {
  const current = VIEWS.findIndex((v) => v.id === store.getUiSnapshot().activeModule);
  const keyMap: Record<string, number> = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    Home: 0,
    End: VIEWS.length - 1,
  };
  const target = keyMap[e.key];
  if (target === undefined) return;
  e.preventDefault();
  const next = VIEWS[(target + VIEWS.length) % VIEWS.length];
  if (!next) return;
  store.setActiveModule(next.id);
  document.getElementById(tabId(next.id))?.focus();
}

export function App() {
  const ui = useUiSnapshot();
  const view = ui.activeModule;
  const [announcement, setAnnouncement] = useState('');
  const runCount = useRef(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const startScenario = (s: ScenarioInfo): void => {
    scenarioRunner.run(s.id);
    const target = MODULES.find((m) => m.id === s.module);
    // A per-start sequence number keeps the text changing, so repeat starts are announced too.
    runCount.current += 1;
    setAnnouncement(`Scenario ${s.id} started (run ${runCount.current}): ${s.title}. Showing ${target?.label ?? 'module'}.`);
    panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-4 font-mono text-sm">
      <header className="flex flex-col gap-3 border-b border-slate-800 pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-base font-semibold tracking-wide">
            <span className="text-ice">ICE</span> vs <span className="text-ev">EV</span> Torque &amp; Transmission Workbench
          </h1>
          <span className="text-[11px] text-slate-400">Interactive engineering lab · 4 modules · shared physics engine</span>
        </div>

        <div role="toolbar" aria-label="Guided scenarios" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => startScenario(s)}
              aria-describedby={`scenario-${s.id}-detail`}
              className="rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-left transition-colors hover:border-sky-500 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <span className="block text-[12px] font-semibold text-white">
                <span className="text-sky-300">Scenario {s.id}:</span> {s.title}
              </span>
              <span id={`scenario-${s.id}-detail`} className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                {s.detail}
              </span>
            </button>
          ))}
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>

        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Workbench views">
          {VIEWS.map((v) => {
            const selected = view === v.id;
            return (
              <button
                key={v.id}
                id={tabId(v.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={selected ? PANEL_ID : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => store.setActiveModule(v.id)}
                onKeyDown={onTabKeyDown}
                className={`rounded px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                  v.id === 'overview' ? 'sm:ml-auto ' : ''
                }${selected ? 'bg-slate-700 text-white' : 'bg-slate-900 text-slate-400 hover:bg-slate-800'}`}
              >
                {v.id === 'overview' ? '▤ ' : ''}
                {v.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex min-w-0 flex-col gap-4">
      <TakeawaysDrawer ui={ui} />

      <div ref={panelRef} id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(view)} className="min-w-0 scroll-mt-4">
        {view === 'overview' ? (
          <div className="flex flex-col gap-10">
            {MODULES.map(({ id, label, Component }) => (
              <section key={id} aria-labelledby={`overview-${id}`} className="flex flex-col gap-3">
                <h2 id={`overview-${id}`} className="border-l-4 border-sky-500 pl-3 text-sm font-semibold text-white">
                  {label}
                </h2>
                <ModuleFrame view={view} module={id}>
                  <Component />
                </ModuleFrame>
              </section>
            ))}
          </div>
        ) : (
          MODULES.filter((m) => m.id === view).map(({ id, label, Component }) => (
            <ModuleFrame key={id} view={view} module={id}>
              <h2 className="sr-only">{label}</h2>
              <Component />
            </ModuleFrame>
          ))
        )}
      </div>
      </main>
    </div>
  );
}
