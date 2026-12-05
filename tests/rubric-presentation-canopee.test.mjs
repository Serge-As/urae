import test from 'node:test';
import assert from 'node:assert/strict';
import {rubricMark, addFamilyJump, connectSheetNavigation} from '../apps/web/src/smart-grid-view.js';

test('sheet bands distinguish loan disbursement, repayment, levy and mixed assistance', () => {
  const mark = (kind, direction, nature, fundingMode) => rubricMark({
    name: 'Rubrique du groupe',
    activityPlan: {kind, policyDraft: {assistance: {fundingMode}}},
    facets: {direction}
  }, nature);
  assert.deepEqual(mark('LOAN', 'OUTFLOW', 'LOAN'), {family:'loan', flow:'out'});
  assert.deepEqual(mark('REPAYMENT', 'INFLOW', 'REPAYMENT'), {family:'repayment', flow:'in'});
  assert.deepEqual(mark('LEVY', 'INFLOW', 'CONTRIBUTION'), {family:'levy', flow:'in'});
  assert.deepEqual(mark('ASSISTANCE', 'OUTFLOW', 'OUTFLOW', 'MIXED'), {family:'assistance', flow:''});
  assert.deepEqual(mark('SAVINGS', 'OUTFLOW', 'OUTFLOW'), {family:'savings', flow:'out'});
});

test('historic keys, unclassified rubrics and non-cash contributions have safe visual marks', () => {
  assert.deepEqual(rubricMark({name:'Prêt apparent', facets:{custom:{systemKey:'SAVINGS'},direction:'INFLOW'}},'CONTRIBUTION'), {family:'savings',flow:'in'});
  assert.deepEqual(rubricMark({name:'Tontine 2000',facets:{direction:'INFLOW'}},'CONTRIBUTION'), {family:'tontine',flow:'in'});
  assert.deepEqual(rubricMark({name:'Dons',facets:{medium:'IN_KIND',direction:'INFLOW'}},'CONTRIBUTION'), {family:'other',flow:''});
  assert.deepEqual(rubricMark({name:'Transport personnalisé'},'CONTRIBUTION'), {family:'other',flow:''});
});

test('addFamilyJump falls back to wrap left when first rubric header has no previousElementSibling and resets between jumps', () => {
  const prevDoc = globalThis.document;
  const prevOption = globalThis.Option;
  try {
    class MockSelect {
      constructor() { this.options = []; this.attributes = {}; this.value = ''; }
      setAttribute(k, v) { this.attributes[k] = v; }
      add(opt) { this.options.push(opt); }
    }
    globalThis.Option = function (text, value) { return { text, value }; };
    globalThis.document = { createElement: () => new MockSelect() };

    const headers = [
      { dataset: { rubricFamily: 'ordinary' }, previousElementSibling: null, getBoundingClientRect: () => ({ left: 100 }) },
      { dataset: { rubricFamily: 'savings' }, previousElementSibling: null, getBoundingClientRect: () => ({ left: 320 }) },
      { dataset: { rubricFamily: 'loan' }, previousElementSibling: null, getBoundingClientRect: () => ({ left: 560 }) }
    ];
    const wrap = { scrollLeft: 10, getBoundingClientRect: () => ({ left: 40 }) };
    const table = { querySelectorAll: () => headers };
    const appended = [];
    const toolbar = { append: el => appended.push(el) };
    addFamilyJump(wrap, table, toolbar, fr => fr);
    assert.equal(appended.length, 1);
    const select = appended[0];
    select.value = 'savings';
    select.onchange();
    assert.equal(wrap.scrollLeft, 10 + (320 - 40));
    assert.equal(select.value, '');

    select.value = 'loan';
    select.onchange();
    assert.equal(wrap.scrollLeft, 290 + (560 - 40));
    assert.equal(select.value, '');
    assert.equal(typeof connectSheetNavigation, 'function');
  } finally {
    globalThis.document = prevDoc;
    globalThis.Option = prevOption;
  }
});
