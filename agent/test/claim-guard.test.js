'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkClaims } = require('../src/claim-guard');

test('질병 치료 표현을 잡는다', () => {
  assert.ok(checkClaims('아토피를 치료해 주는 크림이에요').length > 0);
  assert.ok(checkClaims('바르면 습진이 싹 사라져요').length > 0);
  assert.ok(checkClaims('부작용이 전혀 없어요').length > 0);
});

test('기능성 보고 사실을 그대로 말하는 문장은 통과', () => {
  assert.deepEqual(checkClaims('식약처에 "피부장벽의 기능회복" 기능성으로 보고된 보습제예요.'), []);
  assert.deepEqual(checkClaims('여드름 완화 기능성 세정제예요.'), []);
  assert.deepEqual(checkClaims('100ml당 4,792원으로 가장 싸요.'), []);
});
