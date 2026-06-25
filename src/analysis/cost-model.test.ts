import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  methodForEdge,
  edgeCostIdr,
  classifyAndCost,
  emptyBreakdown,
  addMethodMeters,
} from './cost-model'
import { NO_CONSTRAINT, type EdgeConstraint } from './constraints'
import { ACCESS_RATE_PER_M } from '../config/rates'
import type { RoadEdge } from '../types/domain'

const edge = (highway: string, lengthM = 100): RoadEdge => ({
  a: 0,
  b: 1,
  lengthM,
  highway,
  geom: [
    [0, 0],
    [0, 0],
  ],
})

test('methodForEdge: jalan kecil bertiang -> aerial', () => {
  assert.equal(methodForEdge(edge('residential'), NO_CONSTRAINT), 'aerial')
  assert.equal(methodForEdge(edge('living_street'), NO_CONSTRAINT), 'aerial')
})

test('methodForEdge: arteri/tol -> underground', () => {
  assert.equal(methodForEdge(edge('trunk'), NO_CONSTRAINT), 'underground')
  assert.equal(methodForEdge(edge('motorway'), NO_CONSTRAINT), 'underground')
  assert.equal(methodForEdge(edge('primary'), NO_CONSTRAINT), 'underground')
})

test('methodForEdge: methodForce constraint meng-override highway', () => {
  const boringForce: EdgeConstraint = {
    blocked: false,
    methodForce: 'boring',
    costMultiplier: 1,
    categories: ['river'],
  }
  // residential biasanya aerial, tetapi penyeberangan sungai memaksa boring
  assert.equal(methodForEdge(edge('residential'), boringForce), 'boring')
})

test('edgeCostIdr: panjang * tarif metode * pengali', () => {
  const cost = edgeCostIdr(100, 'aerial', 1, ACCESS_RATE_PER_M)
  assert.equal(cost, 100 * ACCESS_RATE_PER_M.aerial)
  // pengali soft menaikkan biaya
  const costMult = edgeCostIdr(100, 'aerial', 1.5, ACCESS_RATE_PER_M)
  assert.equal(costMult, 150 * ACCESS_RATE_PER_M.aerial)
  // underground lebih mahal dari aerial untuk panjang sama
  assert.ok(
    edgeCostIdr(100, 'underground', 1) > edgeCostIdr(100, 'aerial', 1),
    'underground harus lebih mahal dari aerial',
  )
})

test('classifyAndCost: edge hard-block -> biaya Infinity dan blocked', () => {
  const blockedEc: EdgeConstraint = {
    blocked: true,
    methodForce: null,
    costMultiplier: 1,
    categories: ['restricted'],
  }
  const r = classifyAndCost(edge('residential'), blockedEc)
  assert.equal(r.blocked, true)
  assert.equal(r.costIdr, Infinity)
})

test('addMethodMeters mengakumulasi per metode', () => {
  const b = emptyBreakdown()
  addMethodMeters(b, 'aerial', 50)
  addMethodMeters(b, 'aerial', 30)
  addMethodMeters(b, 'boring', 20)
  assert.equal(b.aerialM, 80)
  assert.equal(b.boringM, 20)
  assert.equal(b.undergroundM, 0)
})
