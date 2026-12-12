# Lab 07: CI/CD Pipelines, Lockfile Determinism & PR Review Gates

> **Pinned commit:** [`4aaf1b4`](https://github.com/gwho/animatable/tree/4aaf1b499f79e31b18cad6850510aa10fcc83fcd). Line numbers below refer to it.
>
> **Before you start:** read the [tutorial](../tutorials/07-ci-cd-review-gates.md), then run `npm ci && npm test` and see every test pass. Exercise 2 needs network access to the npm registry.
>
> **Start clean:** `git status --short` must print nothing. If it lists anything, commit or stash it first, or do the lab in a disposable worktree (`git worktree add --detach ../lab07 HEAD`, then `npm ci` inside it). The cleanup below discards *every* uncommitted change in the files it names, not just the lab's.
>
> **Rule for every exercise:** nothing you change here gets committed. When you are done, run `git checkout -- course package.json package-lock.json && npm ci && git clean -n scripts`. Check the `-n` dry-run list, then delete the scratch files it shows.

## Exercise 1: Trace prediction

**The setup.** A pull request adds one line to the end of an existing lab: a `####` heading straight after a `##` section. That is markdownlint rule `MD001/heading-increment`. Nothing else changes. CI runs [`ci.yml`](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml) on it.

**Predict first.** Write all of these down before you read any further.

- (a) The conclusion of each job: `static-checks`, `physics-unit-tests`, `production-build`. Each is one of *success*, *failure* or *skipped*.
- (b) Inside `static-checks`, the result of each of its four checks: `typecheck`, `lint`, `lint:docs`, `lint:html`.
- (c) Does `physics-unit-tests` run its `Write coverage summary` step?
- (d) Can the PR be merged if branch protection requires all three gates? If it requires only `production-build`?

You need only the three job definitions ([L21–59](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L21-L59), [L61–87](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L61-L87), [L89–113](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L89-L113)) and two rules of GitHub Actions: a step with no `if:` runs only if every earlier step in its job succeeded, and a job whose `needs:` failed is skipped.

**Then confirm.** GitHub Actions does not run on your machine, so this script plays the same rules over the same npm scripts. It stops a job at its first failing check, as Actions does, and skips the build if either earlier gate failed.

1. Plant the heading:

   ```sh
   printf '\n#### Skipped a level\n' >> course/labs/04-60fps-state-boundary-lab.md
   ```

2. Save this as `lab07-gates.sh` in the repository root and run `sh lab07-gates.sh`:

   ```sh
   run() {
     if [ "$failed" = 1 ]; then echo "  skipped  $1"
     elif npm run -s "$1" >/dev/null 2>&1; then echo "  success  $1"
     else echo "  failure  $1"; failed=1; fi
   }
   failed=0; echo "static-checks"
   for s in typecheck lint lint:docs lint:html; do run "$s"; done; static=$failed
   failed=0; echo "physics-unit-tests"
   run test:coverage; tests=$failed
   [ -f coverage/coverage-summary.json ] && echo "  runs     coverage summary"
   echo "production-build"
   if [ "$static$tests" = 00 ]; then failed=0; run build; else echo "  skipped  (a job in needs: failed)"; fi
   ```

3. To see the real message, run `npm run lint:docs` on its own.

<details>
<summary>Answer key</summary>

The script prints:

```text
static-checks
  success  typecheck
  success  lint
  failure  lint:docs
  skipped  lint:html
physics-unit-tests
  success  test:coverage
  runs     coverage summary
production-build
  skipped  (a job in needs: failed)
```

and `npm run lint:docs` exits 1 with:

```text
course/labs/04-60fps-state-boundary-lab.md:345 error MD001/heading-increment Heading levels should only increment by one level at a time [Expected: h3; Actual: h4]
```

- (a) **`static-checks` failure, `physics-unit-tests` success, `production-build` skipped.** The two first gates have no `needs:`, so they run in parallel and the unit tests never see the Markdown. The build `needs:` both ([L92](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L92)).
- (b) **success, success, failure, skipped.** `lint:html` ([L58–59](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L58-L59)) has no `if:`, so the failure before it skips it. A broken lesson in the same PR would not be reported until the Markdown is fixed.
- (c) **Yes.** Its condition is `!cancelled() && hashFiles('coverage/coverage-summary.json') != ''` ([L86](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L86)). Nothing was cancelled and the tests wrote the file. It would run even after failing tests, because `vitest.config.ts` sets `reportOnFailure: true`.
- (d) **All three required: blocked**, by the failed `static-checks`. **Only `production-build` required: not blocked.** A job skipped because its `needs:` failed does not report a failure, and GitHub's [required-checks troubleshooting page](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) warns that such a PR "may not be blocked". The script cannot show this part: branch protection lives in the repository settings.

Clean up with `git checkout -- course && rm lab07-gates.sh`.

</details>

## Exercise 2: Sabotage bug hunt

**The diff.** Apply it by hand, then run the checks below. Do **not** run `npm install`.

```diff
--- a/package.json
+++ b/package.json
@@ -27,7 +27,7 @@
     "@types/react-dom": "^19.3.0",
     "@vitejs/plugin-react": "^6.3.0",
     "@vitest/coverage-v8": "^5.1.2",
-    "html-validate": "^11.25.0",
+    "html-validate": "^11.26.0",
     "markdownlint-cli2": "^0.24.2",
     "oxlint": "^1.96.0",
     "tailwindcss": "^4.3.5",
```

**The symptom.** The author ran `npm test` and `npm run lint:html` before pushing. Both passed. On the PR, both `static-checks` and `physics-unit-tests` are red within seconds, and `production-build` is skipped. No test name appears anywhere in the logs.

**Your job.**

1. Run `npm test` and `npm run lint:html`, and note the exit codes.
2. Run what CI runs first in every job: `npm ci`. Note the exit code and the line starting `Invalid:`.
3. Check whether step 2 changed your `node_modules`: `node -p "require('html-validate/package.json').version"`.
4. Explain why the local checks and CI disagree, and name the two ways to fix the PR.

<details>
<summary>Answer key</summary>

Reproduced on the pinned commit with Node 22.23 and npm 10.9, on 10 December 2026:

| Command | Exit | Output |
| --- | --- | --- |
| `npm test` | 0 | `Tests  74 passed (74)` |
| `npm run lint:html` | 0 | no errors |
| `npm ci` | 1 | `npm error code EUSAGE`, then "`npm ci` can only install packages when your package.json and package-lock.json or npm-shrinkwrap.json are in sync", then `Invalid: lock file's html-validate@11.25.0 does not satisfy html-validate@11.28.0` |
| `node -p "require('html-validate/package.json').version"` | 0 | `11.25.0`: `npm ci` failed before touching `node_modules` |

The version after "does not satisfy" is the newest 11.x on the registry when you run it, so it can be higher than 11.28.0.

**No test fails.** The tests and the HTML check run against the packages already in `node_modules`, which still match the lockfile. Nothing in them reads the range in `package.json`. CI starts from an empty runner, so its first real step is `npm ci` ([`ci.yml` L39–41](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/.github/workflows/ci.yml#L39-L41)), and `npm ci` compares the root entry of `package-lock.json` ([L7–29](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package-lock.json#L7-L29)) and the locked versions with `package.json`. The locked html-validate 11.25.0 ([L2124–2127](https://github.com/gwho/animatable/blob/4aaf1b499f79e31b18cad6850510aa10fcc83fcd/package-lock.json#L2124-L2127)) is below the new floor, so it refuses. Both independent gates fail at "Install dependencies", which is why no test name appears, and the build is skipped by its `needs:`. This is Lockfile Drift.

**The fix** is to make the two files agree, in one commit:

- keep the bump: run `npm install`, which re-resolves the range, installs (11.28.0 here) and rewrites the html-validate lines of `package-lock.json`, then commit both files; or
- drop the bump: `git checkout -- package.json`.

**The regression guard** is to run `npm ci` locally before pushing any `package.json` change. It is the same command every CI job runs.

Revert with `git checkout -- package.json package-lock.json && npm ci`.

</details>

## Exercise 3: Test-first edit, `findBrokenRelativeLinks`

**Why.** Tutorial §5 ends with a gap: nothing in CI checks that a relative `href` or `src` in a course page points at a file that exists. html-validate does not resolve link targets, and markdownlint checks only same-document `#fragments`. A lesson linking `../assets/cours.css` passes every gate and renders unstyled on Pages. Build the pure core of a link check, test first. It is pure on purpose: no file system access, so it is a Seam a later script can feed with real files.

**Where.** The helper lives beside the other CI scripts, as `scripts/find-broken-relative-links.mjs`. Vitest only collects `src/**/__tests__/**/*.test.ts` (`vitest.config.ts`), so test it with Node's built-in runner instead: `node --test`. Nothing to install.

**Acceptance criteria.** `findBrokenRelativeLinks(html, existingPaths)` returns an array of the raw `href` and `src` values in `html` that are broken, in document order.

- `existingPaths` is a `Set` of POSIX paths relative to the HTML file's own directory, such as `../assets/course.css` or `../index.html`.
- Before the lookup, a link drops any `?query` or `#fragment` and is normalised, so `./a.html` and `x/../a.html` both match `a.html`.
- Skipped, never reported: an empty value, a pure `#fragment`, a protocol-relative `//host/…` URL, and anything with a scheme (`https:`, `mailto:`, `data:`).
- A root-relative link such as `/assets/app.js` is **always reported**: it breaks under the Pages base `/animatable/`.
- Both quote styles are read, and a `data-href` attribute is not a link.

**Step 1: red.** Create `scripts/__tests__/find-broken-relative-links.test.mjs` with only the first test:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBrokenRelativeLinks } from '../find-broken-relative-links.mjs';

test('reports a relative link to a file that does not exist', () => {
  const html = '<link rel="stylesheet" href="../assets/cours.css"><a href="../index.html">Map</a>';
  const existing = new Set(['../assets/course.css', '../index.html']);
  assert.deepEqual(findBrokenRelativeLinks(html, existing), ['../assets/cours.css']);
});
```

Run `node --test scripts/__tests__/find-broken-relative-links.test.mjs`. It must fail before you write any code: the import of `../find-broken-relative-links.mjs` has nothing to load, so Node reports `ERR_MODULE_NOT_FOUND` and exits 1. That is the red.

**Step 2: green.** Write `scripts/find-broken-relative-links.mjs` with the smallest code that passes, then add one test per remaining criterion and make each pass in turn:

```js
test('ignores external URLs, fragments and empty values', () => {
  const html = '<a href="https://example.com">x</a><a href="mailto:a@b.c">m</a><a href="#top">t</a><img src="//cdn.example/x.png" alt=""><a href="">e</a>';
  assert.deepEqual(findBrokenRelativeLinks(html, new Set()), []);
});

test('strips query and fragment, and normalises the path', () => {
  const html = '<a href="./a.html#sec">a</a><a href="x/../a.html?v=1">b</a>';
  assert.deepEqual(findBrokenRelativeLinks(html, new Set(['a.html'])), []);
});

test('always reports root-relative links', () => {
  const html = '<script src="/assets/app.js"></script>';
  assert.deepEqual(findBrokenRelativeLinks(html, new Set(['/assets/app.js'])), ['/assets/app.js']);
});

test("reads single quotes and skips data-href", () => {
  const html = "<a href='gone.html'>g</a><div data-href=\"also-gone.html\"></div>";
  assert.deepEqual(findBrokenRelativeLinks(html, new Set()), ['gone.html']);
});
```

All five tests pass with 10–25 lines of code.

<details>
<summary>One passing implementation (15 lines)</summary>

```js
import { posix } from 'node:path';

const LINK_ATTR = /\s(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
const NOT_A_FILE = /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i;

export function findBrokenRelativeLinks(html, existingPaths) {
  const broken = [];
  for (const [, , raw] of html.matchAll(LINK_ATTR)) {
    const url = raw.trim();
    if (url === '' || NOT_A_FILE.test(url)) continue;
    const path = posix.normalize(url.split(/[?#]/)[0]);
    if (url.startsWith('/') || !existingPaths.has(path)) broken.push(url);
  }
  return broken;
}
```

The `\s` before `href|src` is what skips `data-href`: the character before `href` there is `-`, not whitespace. Reproduced on the pinned commit with Node 22.23: the first test alone fails with `ERR_MODULE_NOT_FOUND`, and with this file all five pass (`# pass 5`, `# fail 0`).

**Going further, not part of the lab.** A real check would walk `course/`, read each `.html` file, build `existingPaths` from the files beside it, and exit 1 on any result. Run from `static-checks`, it would turn tutorial §5's gap into a red X. That would be a CI change, so it belongs in its own PR, with its own Merge Danger.

</details>

Clean up with `rm -r scripts/__tests__ scripts/find-broken-relative-links.mjs`, then check `git status --short` prints nothing.
