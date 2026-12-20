// Deploy gate for GitHub Pages (Wave 4, W4-2; roadmap decision D4-2: `workflow_run`).
//
// deploy.yml runs this first. It decides which commit may be published and whether
// to publish it. The policy is the pure function decideDeploy(); main() only gathers
// the facts from the event payload and the GitHub REST API and writes the outputs.
//
// Rules (owner's approval, 2026-12-19):
//  - Production deploys only a commit whose CI run on the default branch, from a
//    push to this repository, concluded `success`. Failed, cancelled, skipped,
//    timed-out or neutral runs never publish; nor do pull-request runs or forks.
//  - The commit must still be the tip of the default branch, so a CI run that
//    finishes late (or is re-run) for an older commit cannot overwrite a newer
//    deployment. The newer commit deploys after its own CI.
//  - A manual run (workflow_dispatch) from the default branch publishes its tip
//    only if CI already succeeded for that exact commit on a push run of this
//    repository's default branch (repository, branch, event and SHA all checked).
//  - A manual dry run builds but never publishes. It may target another branch,
//    and then accepts a successful CI run of any event for that commit (branches
//    other than the default only get pull_request CI), so the gate can be
//    exercised before it reaches master.
// The deploy job checks out and builds the returned `sha`, never a moving ref.
import { fileURLToPath } from 'node:url';

/**
 * @param {object} f facts
 * @param {'workflow_run'|'workflow_dispatch'|string} f.eventName
 * @param {string} f.repository        owner/name of this repository
 * @param {string} f.defaultBranch
 * @param {string|null} f.tipSha       current head of the branch being deployed (default branch, or the dry-run branch)
 * @param {object} [f.run]             workflow_run: { conclusion, event, headBranch, headSha, headRepository }
 * @param {object} [f.dispatch]        workflow_dispatch: { ref, sha, dryRun, ciRuns: [{ headSha, event, conclusion, headBranch, headRepository }] }
 * @returns {{ build: boolean, publish: boolean, sha: string, reason: string }}
 */
export function decideDeploy(f) {
  const no = (reason, sha = '') => ({ build: false, publish: false, sha, reason });
  if (f.eventName === 'workflow_run') {
    const r = f.run ?? {};
    if (r.conclusion !== 'success') return no(`CI concluded "${r.conclusion ?? 'unknown'}", not "success": nothing is published`);
    if (r.event !== 'push') return no(`CI ran for a "${r.event}" event; only pushes to ${f.defaultBranch} deploy`);
    if (r.headRepository !== f.repository) return no(`CI ran for ${r.headRepository}, not ${f.repository}`);
    if (r.headBranch !== f.defaultBranch) return no(`CI ran on "${r.headBranch}", not the default branch "${f.defaultBranch}"`);
    if (!isSha(r.headSha)) return no('the CI run has no commit SHA');
    if (r.headSha !== f.tipSha) return no(`stale: CI passed for ${short(r.headSha)} but ${f.defaultBranch} is now at ${short(f.tipSha)}, which deploys after its own CI`, r.headSha);
    return { build: true, publish: true, sha: r.headSha, reason: `CI passed for ${short(r.headSha)}, the tip of ${f.defaultBranch}` };
  }
  if (f.eventName === 'workflow_dispatch') {
    const d = f.dispatch ?? {};
    const onDefault = d.ref === `refs/heads/${f.defaultBranch}`;
    if (!isSha(d.sha)) return no('the manual run has no commit SHA');
    if (!onDefault && !d.dryRun) return no(`a manual deploy must run from ${f.defaultBranch}, not ${d.ref}; use dry_run to test another branch`);
    if (d.sha !== f.tipSha) return no(`stale: the run is for ${short(d.sha)} but ${d.ref} is now at ${short(f.tipSha)}`, d.sha);
    // Production needs exactly what an automatic deploy needs: a successful push run
    // of CI for this SHA, in this repository, on the default branch. A dry run of
    // another branch accepts any successful run of this repository for the SHA.
    const passed = (d.ciRuns ?? []).filter((c) => c.headSha === d.sha && c.conclusion === 'success' && c.headRepository === f.repository
      && (d.dryRun || (c.event === 'push' && c.headBranch === f.defaultBranch)));
    if (passed.length === 0) return no(`no successful CI ${d.dryRun ? '' : `push run on ${f.defaultBranch} of ${f.repository} `}for ${short(d.sha)}: a manual run keeps the same requirement as an automatic one`, d.sha);
    if (d.dryRun) return { build: true, publish: false, sha: d.sha, reason: `dry run: CI passed for ${short(d.sha)}; building it, publishing nothing` };
    return { build: true, publish: true, sha: d.sha, reason: `manual redeploy: CI passed for ${short(d.sha)}, the tip of ${f.defaultBranch}` };
  }
  return no(`event "${f.eventName}" never deploys`);
}

const isSha = (s) => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);
const short = (s) => (typeof s === 'string' ? s.slice(0, 7) : String(s));

async function api(path) {
  const res = await fetch(`${process.env.GITHUB_API_URL ?? 'https://api.github.com'}${path}`, {
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
  });
  if (!res.ok) throw new Error(`GET ${path}: HTTP ${res.status}`);
  return res.json();
}

export async function main() {
  const { readFileSync, appendFileSync } = await import('node:fs');
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const repository = process.env.GITHUB_REPOSITORY;
  const defaultBranch = event.repository?.default_branch;
  const eventName = process.env.GITHUB_EVENT_NAME;
  const facts = { eventName, repository, defaultBranch, tipSha: null };
  if (eventName === 'workflow_run') {
    const w = event.workflow_run;
    facts.run = { conclusion: w.conclusion, event: w.event, headBranch: w.head_branch, headSha: w.head_sha, headRepository: w.head_repository?.full_name };
    facts.tipSha = (await api(`/repos/${repository}/branches/${encodeURIComponent(defaultBranch)}`)).commit.sha;
  } else if (eventName === 'workflow_dispatch') {
    const ref = process.env.GITHUB_REF;
    const branch = ref.replace(/^refs\/heads\//, '');
    const dryRun = String(event.inputs?.dry_run) === 'true';
    const sha = process.env.GITHUB_SHA;
    const runs = await api(`/repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`);
    facts.dispatch = { ref, sha, dryRun, ciRuns: runs.workflow_runs.map((r) => ({ headSha: r.head_sha, event: r.event, conclusion: r.conclusion, headBranch: r.head_branch, headRepository: r.head_repository?.full_name })) };
    facts.tipSha = (await api(`/repos/${repository}/branches/${encodeURIComponent(branch)}`)).commit.sha;
  }
  const d = decideDeploy(facts);
  const out = `build=${d.build}\npublish=${d.publish}\nsha=${d.sha}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out);
  const md = `### Deploy gate\n\n- Event: \`${eventName}\`\n- Commit: \`${d.sha || 'none'}\`\n- Build: **${d.build}**, publish: **${d.publish}**\n- Reason: ${d.reason}\n`;
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
