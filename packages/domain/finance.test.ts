import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allocate, assertBalanced, captureJournal, fromDecimal, percentage, refundJournal, sumMoney, toDecimal } from './finance.ts'

test('AED decimal boundary is exact and rejects floating-point inputs and overflow', () => {
  assert.equal(fromDecimal('0.29'), 29)
  assert.equal(fromDecimal('88'), 8800)
  assert.equal(toDecimal(1), '0.01')
  for (const invalid of ['1.001', '-1', '1e2', 'NaN', '9007199254740992']) assert.throws(() => fromDecimal(invalid))
  assert.throws(() => sumMoney([Number.MAX_SAFE_INTEGER, 1]))
  assert.throws(() => percentage(1.1, 100))
})
test('largest-remainder fees always sum exactly and ties do not depend on cart order', () => {
  assert.deepEqual(allocate(1, [{ id: 'b', amount: 1 }, { id: 'a', amount: 1 }]), { a: 1, b: 0 })
  for (let total = 0; total < 1000; total++) assert.equal(sumMoney(Object.values(allocate(total, [{ id: 'a', amount: 4200 }, { id: 'b', amount: 1800 }, { id: 'c', amount: 2800 }]))), total)
  assert.throws(() => allocate(1, [{ id: 'a', amount: 0 }]))
})
test('three-kitchen capture and dessert-only refund reconcile every fil', () => {
  const capture = captureJournal([{ id: 'a', gross: 4200, commissionBps: 1000 }, { id: 'b', gross: 1800, commissionBps: 1000 }, { id: 'c', gross: 2800, commissionBps: 1500 }], 200)
  assert.equal(capture.total, 9000)
  assert.deepEqual(capture.vendors.map(v => v.net), [3780, 1620, 2380])
  const refund = refundJournal(capture.vendors[2], 2800)
  assertBalanced([...capture.lines, ...refund])
  assert.equal(refund[2].debit, 420)
  assert.equal(capture.total - refund[0].credit, 6200)
  assert.ok(Object.isFrozen(capture.lines[0]))
  assert.throws(() => refundJournal(capture.vendors[2], 2801))
})
test('many partial refunds reverse the original commission exactly without rounding drift', () => {
  const { vendors: [snapshot] } = captureJournal([{ id: 'tiny', gross: 103, commissionBps: 1234 }])
  let reversedCommission = 0
  let reversedNet = 0
  for (let i = 0; i < snapshot.gross; i++) {
    const lines = refundJournal(snapshot, 1, i)
    reversedCommission += lines[2].debit
    reversedNet += lines[1].debit
  }
  assert.equal(reversedCommission, snapshot.commission)
  assert.equal(reversedNet, snapshot.net)
  assert.throws(() => refundJournal(snapshot, 1, 103))
  assert.throws(() => assertBalanced([{ account: 'bad', debit: 1, credit: 0 }]))
})
