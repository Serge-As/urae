import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import worker, { withProgressiveHsts } from '../.build/workers/api/src/index.js';

test('startup-guard.js and nomodule-fallback.js compile cleanly as strict ES5 syntax', async () => {
  const indexHtml = await readFile('apps/web/index.html', 'utf8');
  assert.match(indexHtml, /<script src="\/src\/startup-guard\.js\?v=15245" defer><\/script>/);
  assert.match(indexHtml, /<script nomodule src="\/src\/nomodule-fallback\.js\?v=15245" defer><\/script>/);

  for (const file of ['.build/src/startup-guard.js', '.build/src/nomodule-fallback.js']) {
    const code = await readFile(file, 'utf8');
    // Verify parsing strictly under ES5 ScriptTarget with zero ES6+ constructs.
    const sourceFile = ts.createSourceFile(file, code, ts.ScriptTarget.ES5, true, ts.ScriptKind.JS);
    assert.equal(sourceFile.parseDiagnostics.length, 0, `Parse diagnostics in ${file}`);

    const es6Violations = [];
    const visit = node => {
      if (
        ts.isArrowFunction(node) ||
        ts.isTemplateExpression(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isClassDeclaration(node) ||
        ts.isClassExpression(node) ||
        ts.isForOfStatement(node) ||
        ts.isSpreadElement(node) ||
        ts.isOptionalChain(node) ||
        (ts.isVariableDeclarationList(node) && (node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0)
      ) {
        es6Violations.push(ts.SyntaxKind[node.kind]);
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    assert.deepEqual(es6Violations, [], `ES6+ constructs forbidden in ${file}`);
  }
});

test('progressive HSTS applies max-age=86400 only on HTTPS non-101 responses and leaves Fiscalibre untouched', async () => {
  const httpsRes = withProgressiveHsts(new Request('https://eco.example/health'), new Response('ok', { status: 200 }));
  assert.equal(httpsRes.headers.get('strict-transport-security'), 'max-age=86400');

  const httpRes = withProgressiveHsts(new Request('http://127.0.0.1:4173/health'), new Response('ok', { status: 200 }));
  assert.equal(httpRes.headers.get('strict-transport-security'), null);

  const wsLike = withProgressiveHsts(new Request('https://eco.example/api/v1/groups/g/live/connect'), new Response(null, { status: 200 }));
  Object.defineProperty(wsLike, 'status', { value: 101 });
  const wsOut = withProgressiveHsts(new Request('https://eco.example/api/v1/groups/g/live/connect'), { status: 101, headers: new Headers() });
  assert.equal(wsOut.headers.get('strict-transport-security'), null);

  const healthHttps = await worker.fetch(new Request('https://eco.example/health'));
  assert.equal(healthHttps.headers.get('strict-transport-security'), 'max-age=86400');

  const fiscalibreHttps = await worker.fetch(new Request('https://eco.example/fiscalibre/'));
  assert.notEqual(fiscalibreHttps.headers.get('strict-transport-security'), 'max-age=86400');
});
