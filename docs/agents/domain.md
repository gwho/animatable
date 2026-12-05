# Domain Context

The ICE vs. EV Torque & Transmission Workbench teaches why an internal-combustion car and a single-speed electric car feel different, by simulating both side by side across four synchronized modules.

## Where the language lives

- **[`GLOSSARY.md`](../../GLOSSARY.md)** — canonical definitions. When code, docs, issues or PRs name a concept, use the glossary term exactly.
- **[`docs/adr/`](../adr/)** — Architecture Decision Records: *why* the codebase is shaped the way it is.
- **[`CLAUDE.md`](../../CLAUDE.md)** — the operational brief: invariants, physics rules and verification commands.

## Bounded contexts

| Context | Code | Owns |
| --- | --- | --- |
| Physics engine | `src/physics/` | Torque curves, drivetrain, PMSM electromagnetics, vehicle dynamics, the fixed-timestep store. Pure TypeScript. |
| Browser binding | `src/app/simulation.ts`, `src/hooks/` | The `requestAnimationFrame` scheduler and React subscriptions. |
| Presentation | `src/components/` | SVG/Canvas renderers that read live state by ref. |
| Delivery | `.github/workflows/`, `scripts/` | CI gates and GitHub Pages deployment. |

## Rules agents must respect

1. Physics changes come with Vitest evidence; the physics boundary test must stay green.
2. Continuous values never enter React state (see ADR 0002).
3. A new term that appears in code or docs gets a glossary entry in the same PR.
4. A decision that future contributors would otherwise relitigate gets an ADR.
