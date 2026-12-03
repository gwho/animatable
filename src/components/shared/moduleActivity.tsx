/**
 * Decides whether a module's animation loops may run, so off-screen modules
 * never burn CPU:
 *  - single-module view: only the selected module is mounted (others unmount,
 *    which cancels their rAF loops), and it animates;
 *  - overview: every module is mounted, but each animates only while its
 *    section intersects the viewport (IntersectionObserver).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ModuleId, ViewId } from '../../physics';

export function isModuleAnimating(view: ViewId, module: ModuleId, inViewport: boolean): boolean {
  if (view === 'overview') return inViewport;
  return view === module;
}

const ModuleActiveContext = createContext<boolean>(true);

/** True while this module should run its requestAnimationFrame loops. */
export function useModuleActive(): boolean {
  return useContext(ModuleActiveContext);
}

/** Wraps one module; tracks viewport visibility in overview mode. */
export function ModuleFrame({ view, module, children }: { view: ViewId; module: ModuleId; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inViewport, setInViewport] = useState(false);

  useEffect(() => {
    if (view !== 'overview') return undefined;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => setInViewport(Boolean(entry?.isIntersecting)), {
      // Start a little before the section scrolls in so it is already drawn.
      rootMargin: '120px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, [view]);

  return (
    <ModuleActiveContext.Provider value={isModuleAnimating(view, module, inViewport)}>
      <div ref={ref} data-module={module} data-animating={isModuleAnimating(view, module, inViewport)}>
        {children}
      </div>
    </ModuleActiveContext.Provider>
  );
}
