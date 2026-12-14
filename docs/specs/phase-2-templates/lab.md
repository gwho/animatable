# Lab NN: Title

> **Pinned commit:** [`abcdef0`](https://github.com/gwho/animatable/tree/abcdef0). Line numbers below refer to it. Builds on: feature PR merge SHA, if any.
>
> **Purpose:** build and verify. **Runner:** Vitest for `src/**/__tests__/**/*.test.ts`, otherwise `node --test`.
>
> **Start clean:** `git status --short src` must print nothing. **Rule:** nothing you change here gets committed. When done: `git checkout -- src && git clean -n src`, then delete the scratch files it lists.

## Stage 1: Prediction

TODO: fading stage from the slice plan (worked / partially completed / independent). Give the input, ask for the written prediction first, then the confirming command.

<details>
<summary>Answer</summary>

Exact expected values, and the script or test that reproduces them.

</details>

## Stage 2: Diagnose (sabotage)

```diff
TODO: a 1–3 line diff against the pinned SHA
```

**Symptom:** … **Failing test:** name, or "no test fails" (reproduced).

<details>
<summary>Answer</summary>

Root cause and the line it lives on.

</details>

## Stage 3: Reconstruct (TDD, red first)

- **Problem:** …
- **Starting interface:** a typed stub.
- **Expected inputs and outputs:** a table.
- **First failing test:** exact name, and why it fails now.

<details>
<summary>Hint 1</summary>

…

</details>

<details>
<summary>Reference solution</summary>

…

</details>

**Compare with the merged implementation:** permalink at its merge SHA; what differs and why.

## Stage 4: Transfer

TODO: a new problem, not a re-skin. Different parameters or a different domain (inventory, ERP, finance, data processing).

<details>
<summary>Answer</summary>

Expected values, reproduced by a named script or test.

</details>
