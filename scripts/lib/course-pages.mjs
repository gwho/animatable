// Which course pages are Phase 2 lessons (Wave 4, W4-3). Shared by
// validate-mathml.mjs (every Phase 2 lesson must contain native MathML, contract
// R17.2) and lesson-smoke.mjs (every Phase 2 lesson is exercised in a browser).

/** Phase 2 lessons start at 0008 (Slice 08, "Stepping time forward"). */
export const FIRST_PHASE2_LESSON = 8;

/**
 * The lesson number of a Phase 2 lesson page (`lessons/NNNN-slug.html`, NNNN ≥ 0008; a slice split
 * under contract R3.4 adds one lower-case letter, `lessons/0013a-slug.html`),
 * or null for any other page. Accepts POSIX or Windows separators, relative or absolute.
 */
export function phase2LessonNumber(path) {
  const m = /(?:^|[\\/])lessons[\\/](\d{4})[a-z]?-[^\\/]+\.html$/.exec(String(path));
  if (!m) return null;
  const n = Number(m[1]);
  return n >= FIRST_PHASE2_LESSON ? n : null;
}
