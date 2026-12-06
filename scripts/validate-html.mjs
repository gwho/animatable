#!/usr/bin/env node
/**
 * Validates hand-authored static HTML (tutorials, the course map and course
 * lessons) with html-validate. Directories that don't exist yet are skipped,
 * so the CI step is already in place before the first lesson lands.
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const CONTENT_DIRS = ['tutorials', 'lessons', 'course'];
const present = CONTENT_DIRS.filter((dir) => existsSync(dir));

if (present.length === 0) {
  console.log(`html-validate: no static content yet (looked in ${CONTENT_DIRS.join(', ')}); skipping.`);
  process.exit(0);
}

const result = spawnSync('npx', ['--no-install', 'html-validate', '--ext', 'html', ...present], { stdio: 'inherit' });
process.exit(result.status ?? 1);
