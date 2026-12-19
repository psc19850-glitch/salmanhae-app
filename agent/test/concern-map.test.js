'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mapConcerns, FUNCTIONAL } = require('../src/concern-map');

test('아토피·피부가 얇음 → 피부장벽의 기능회복', () => {
  const r = mapConcerns('저는 아토피가 있고 피부가 얇아요');
  assert.deepEqual(r.functionalTypes, [FUNCTIONAL.BARRIER]);
  assert.match(r.concerns[0].note, /아토피/);
});

test('미백 + 자외선 두 가지를 같이 찾는다', () => {
  const r = mapConcerns('미백도 되고 자외선 차단되는 거');
  assert.deepEqual(r.functionalTypes, [FUNCTIONAL.WHITENING, FUNCTIONAL.UV]);
});

test('민감 피부는 기능성 없이 메모만', () => {
  const r = mapConcerns('피부가 예민해요');
  assert.deepEqual(r.functionalTypes, []);
  assert.equal(r.concerns[0].id, 'sensitive');
});

test('모르는 고민은 빈 결과 (추측하지 않음)', () => {
  assert.deepEqual(mapConcerns('향이 좋은 거').concerns, []);
});
