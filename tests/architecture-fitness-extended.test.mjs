import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

test('Lot 8: extended architecture-fitness passes on workspace and WORKFLOWS_INDEX covers all 65 workflows', async () => {
  const out = execFileSync(process.execPath, ['scripts/architecture-fitness.mjs'], { encoding: 'utf8' });
  assert.match(out, /Architecture fitness OK/);

  const lock = await readFile('governance/ECO_LOCK_001_COMPLEMENT_INTEGRITE_EVOLUTION_2026-10-19.md', 'utf8');
  assert.ok(lock.length > 100);

  const index = await readFile('docs/operations/WORKFLOWS_INDEX.md', 'utf8');
  const mentioned = [...index.matchAll(/([a-z0-9_.-]+\.yml)/g)].map(m => m[1]);
  assert.equal(new Set(mentioned).size, 65, 'All 65 workflows must be indexed without modifying any .yml');
});
