import assert from 'node:assert/strict'
import { stock, stockFor } from '../src/lab/tuning.js'
import { BOMB_COUNT, CORE_HP } from '../src/lib/zhulong/rules.js'
import { runBattles } from './boss-series.mjs'

function check(r) {
  assert.ok(r.dragonHp >= 0 && r.dragonHp <= CORE_HP)
  assert.equal(r.cause === 'victory', r.dragonHp === 0)
  assert.ok(r.nodes >= 0 && r.nodes <= 6)
  assert.equal(r.droneShots, 0)
  assert.ok(r.samShots >= r.salvos)
  assert.ok(r.beamEvades + r.beamHits <= r.beams)
  assert.ok(r.beamEvades >= 0 && r.beamHits >= 0)
  assert.equal(r.bombs % BOMB_COUNT, 0)
  assert.ok(r.bombHits <= r.bombs)
  assert.equal(r.bombHits > 0, r.bombDamage > 0)
  if (r.type === 'bomber') assert.equal(r.launched, 0)
  else assert.equal(r.bombs, 0)
}

function checkGroup(group) {
  assert.ok(group.some(r => r.beams > 0 && r.salvos > 0))
  assert.ok(group.some(r => r.type === 'bomber' ? r.bombHits > 0 : r.launched > 0))
}

const environment = process.argv[6] ?? 'rotate'
assert.ok(['rotate', 'clear'].includes(environment))
const setup = environment === 'clear' ? stock : stockFor('zhulong')
await runBattles('solo', 'zhulong', setup, check, checkGroup)
