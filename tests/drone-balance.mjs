import assert from 'node:assert/strict'
import { stock } from '../src/lab/tuning.js'
import { runBattles } from './boss-series.mjs'

function check({ pair, nodes, droneShots, cause, deployed, carrierHp }) {
  assert.ok(deployed <= 80 && droneShots <= deployed)
  if (pair.variant === 'cannons') assert.equal(droneShots, 0)
  if (cause === 'victory') {
    assert.equal(nodes, 5)
    assert.equal(carrierHp, 0)
  } else assert.ok(carrierHp > 0)
}

function checkGroup(group) {
  assert.ok(group.some(r => r.droneRounds > 0))
  assert.ok(group.some(r => r.samShots > 0))
  assert.equal(group.some(r => r.droneShots > 0), group[0].pair.variant === 'missiles')
}

await runBattles('drones', 'carrier', stock, check, checkGroup)
