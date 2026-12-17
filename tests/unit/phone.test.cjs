// ============================================================
// Unit test shared phone normalization helper (D14)
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');
const { normalizePhone } = loadBackend('common/phone.js');

test('Chuẩn hóa số điện thoại hợp lệ: khoảng trắng, dấu chấm, gạch ngang và +84', () => {
  assert.equal(normalizePhone('0901234567'), '0901234567');
  assert.equal(normalizePhone('0901 234 567'), '0901234567');
  assert.equal(normalizePhone(' 0901.234-567 '), '0901234567');
  assert.equal(normalizePhone('+84 901 234 567'), '0901234567');
  assert.equal(normalizePhone('+84901234567'), '0901234567');
  assert.equal(normalizePhone('0381234567'), '0381234567');
  assert.equal(normalizePhone('0581234567'), '0581234567');
  assert.equal(normalizePhone('0781234567'), '0781234567');
  assert.equal(normalizePhone('0881234567'), '0881234567');
});

test('Từ chối số điện thoại không hợp lệ, không tự suy đoán/sửa sai', () => {
  const invalidValues = [
    '',
    '   ',
    null,
    undefined,
    901234567,
    '901234567',
    '84901234567',
    '+84 901 234', // thiếu số
    '+84 901 234 5678', // thừa số
    '090123456', // thiếu số
    '09012345678', // thừa số
    '0123456789', // đầu số không hợp lệ
    '0201234567', // số cố định không hỗ trợ
    '0901abc567',
    '0901+234567',
    '++84901234567',
    '0901_234_567',
  ];
  for (const value of invalidValues) {
    assert.throws(
      () => normalizePhone(value),
      (error) => statusOf(error) === 400,
      `phải từ chối: ${String(value)}`
    );
  }
});
