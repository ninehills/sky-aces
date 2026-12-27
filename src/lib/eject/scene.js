import { JET_W, JET_L } from '../jet-model.js'
import { drawSmoke, drawTrails, drawWake, traceWingtips, exhaustSmoke, SMOKE_N, SMOKE_F, WAKE_N, WAKE_F } from './flight-effects.js'
import { PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT, PILOT_SILL, PILOT_RISER, PILOT_SEAT_BASE, decodePilot } from '../pilot-model.js'
import { createVoxelPainter, shellOf } from '../voxel-sprite.js'
import { createPost } from '../post.js'
import { buildCockpit, drawCockpit } from '../cockpit.js'
import { deploy, RETURN_DISTANCE } from './ingress.js'
import { aircraft, byType, randomAircraft, newTurrets, initialRoster, lockTimes } from '../aircraft.js'
import { newPalette, paintPalette, parseColor, baseColors, pack, grade } from '../palette.js'
import { aircraftPlan } from '../airframes.js'
import { createAircraftRenderer, FLAME_F } from './aircraft-renderer.js'
import { equipPilot, flyCombatJet, flyAllies, pilotStatus, reinforce } from '../computer-pilot.js'
import { createRewards, randomReward, RAPID_RATE } from '../rewards.js'
import { exhaustGlow } from './exhaust.js'
import { standardRoll, setStaminaLimit, canRoll, spendStamina, recoverStamina, rattle, REJECTION_TIME } from './roll.js'
import { createAfterburner } from './afterburner.js'
import { createFiringGrid } from './firing-grid.js'
import { createMagazine } from './magazine.js'
import { drawRadar } from './radar.js'
import { airframeOpacity, visualContact } from './contacts.js'
import { visibility, vaporMotion } from '../weather/vapor.js'
import { createScore, START_LIVES } from './score.js'
import { drawBolt, projectFlash } from '../weather/lightning.js'
import { drawRain } from '../weather/precipitation.js'
import { createStorm, crosswind, gustAt, LIGHTNING_DAMAGE } from '../weather/storm.js'
import { sunlightAt } from '../weather/ceiling.js'
import { createClimate } from '../weather/climate.js'
import { createSoftwareSky } from '../weather/software.js'
import { createCloudLayer } from '../weather/cloud-layer.js'
import { createDaylight } from './daylight.js'
import { createRewardEffects, HEAVY_TRACER, RAPID_TRACER } from './reward-effects.js'
import {
  CANNON_SPEED as SHOT_SPEED, ENEMY_SHOT_SPEED as FOE_SHOT, SHOT_LIFE,
  MISSILE_RANGE, PARRY, playerCannonSight, fireFixed, fireForward, roundHits, stepTurrets, defensiveFire,
} from '../gunnery.js'

import { condition, damageTrail } from './condition.js'
import { createRadio } from '../ai/radio.js'
import { assignWing } from '../ai/awareness.js'
import { createCommand } from '../ai/ranks.js'
import { createDragonRenderer } from '../zhulong/renderer.js'
import { chooseBoss } from '../departure.js'
import { drawBombs, drawImpact } from '../zhulong/effects.js'
import { bombBay } from '../zhulong/bombs.js'
import { BOMB_COUNT, BOMB_POWER, BOMB_RELOAD, CORE_Z, counterDamage } from '../zhulong/rules.js'
import { createCarrierRenderer } from '../carrier/renderer.js'
import { createEncounter, stepEncounter, damageStructure, encounterReport, selectNode } from '../carrier/encounter.js'
import { cameraShot, film, skipFilm, stepArrival } from '../carrier/cinema.js'
import { hullContact, shieldZone, WITHDRAW_TIME } from '../carrier/layout.js'
import { createCareer, MAX_RANK, MAX_ENEMIES, PROTECTION } from '../career.js'
import { baseline, trainPilot, upgradedLoadout, ROLL_WARNING } from '../perks.js'
import { createCrashSites } from './crash-sites.js'
import { TAKEOFF_HEADING } from './world-grid.js'
import { createWorld, generateMap, N } from './world.js'
import { createTerrainRenderer } from './terrain-renderer.js'
import { clamp, hash8, wrapAngle } from './math.js'
import { axes, makeJet, spinOf, loopOf, LOOP_T, ROLL_T, ROLL_BUFFER } from './kinematics.js'
import { drawCannonSight, drawDamage, drawSights, drawThreat, HUD_FOE, FOE_TRACER, ALLY_TRACER } from './combat-hud.js'
import { BAYER, blend } from './pixels.js'
import { createFlightControls, FOCUS_ZOOM } from './flight-controls.js'
import { createFlightState, flyPlayer } from './flight-model.js'

const DEBRIS_N = 56 // bits of wreckage (and sparks) in the air at once
const DEBRIS_F = 8 // numbers kept per bit: x y z, speed x y z, when it was thrown, what it is
const SHOT_F = 10
const PLAYER = 0
const ENEMY = 1
const ALLY = 2
const GUN_MEET = 520 // the two streams are set to cross this far ahead, px
const RAIL_A = 13.5 // the missiles hang further out, near the wingtips
const CASE_N = 144 // spent cartridge cases in the air at once
const CASE_F = 7 // numbers kept per case: x y z, speed x y z, when it was thrown out
const CASE_LIFE = 1.5 // seconds one is followed for as it falls
const MISSILE_DROP = 0.34 // seconds a missile falls clear of the wing before its motor lights
const MISSILE_RAMP = 0.5 // … and the motor then takes to reach full thrust
const MISSILE_BURN = 5.6 // … and burns for
const MISSILE_PUSH = 430 // full thrust, px per second per second
const MISSILE_TOP = 400 // the fastest it flies, px per second faster than the jet's cruise
const MISSILE_TURN = 3.4 // how sharply one that has a target can turn after it, rad per second
const FOE_MISSILE_HIT = 4 // what one of the enemy's missiles takes off the player's hull
const SLOW_RATE = 0.13 // how fast time goes in the slow motion of a missile thrown off
const COUNTER_OPEN = 0.6 // seconds after the slow motion in which a missile fired is still a counter-attack
const VOLLEY = 3 // missiles in a counter-attack
const VOLLEY_GAP = 0.12 // seconds between them (by the clock, not by the slowed time)

const BLAST_N = 12 // their explosions

const WAKE_REACH = 24 // a jet this low over the water (px) starts to raise a wake

// the stages of an ejection
const EJ_FLY = 0 // in the jet, flying
const EJ_ROCKET = 1 // the seat's rocket is carrying the pilot up
const EJ_CHUTE = 2 // under the parachute, with a new jet on its way
const EJ_DROP = 3 // parachute cut loose: dropping into the cockpit
const EJ_SEAL = 4 // in the seat: the canopy closes
const DRIFT = 13 // how fast the parachute carries him along, px per second
const MEET = 2.8 // seconds from the parachute opening to the pilot being in the new jet
const FALL = 0.42 // … the last of which he spends falling into it
const HANDOVER = 1.3 // seconds before he lands that the camera starts to leave him for the jet
const SINK = 15 // how fast he comes down under it
const LINES = 15 // length of the parachute's lines, in jet pixels
const CHUTE = 1.15 // the size of the parachute against the jet (1 = a canopy 25 jet pixels across)
const PILOT_SIZE = 0.27 // the size of one of the pilot's voxels, in jet pixels: he fits under the canopy, and is that size out of it too


const TILT = 0.9 // how far the camera behind the jet looks up the sky in a vertical climb (and down in a dive), rad
const TILT_IN = 1.2 // the steepest the cockpit's camera can look up or down, rad
const COCKPIT_LOOK = 64 // the cockpit view is centred this far ahead of the jet, px
const COCKPIT_EYE = 3 // the pilot's eyes, px above the jet's middle

// an explosion, from its first flash to soot; and the colours of a parachute
const FIRE = [pack(255, 250, 224), pack(255, 214, 96), pack(250, 140, 40), pack(206, 66, 24), pack(52, 46, 50)]
const SILK = [pack(244, 244, 238), pack(206, 210, 220), pack(150, 156, 172)]
const SPRAY = [pack(255, 255, 255), pack(206, 232, 250)]
const DUST = pack(196, 180, 150)
const BRASS = [pack(255, 240, 170), pack(232, 184, 78), pack(150, 106, 40)] // a spent case: its glint, its side, its shade

export function createCampaign(lives = START_LIVES, careerOptions) {
  return { career: createCareer(careerOptions), command: createCommand(), score: createScore(lives), encounter: null }
}

export function createScene(initial, chooseReward = randomReward, chooseAircraft = randomAircraft, initialMap = null, place = deploy) {
  let p = { ...initial }
  const rolls = initial.rollProfile ?? standardRoll
  const campaign = initial.campaign ?? createCampaign(START_LIVES, { seed: initial.ingressSeed })
  const { career, command, score } = campaign
  let carrier = null, drawCarrier = null, drawDragon = null
  const falling = () => carrier?.stage === 'fall' || carrier?.stage === 'victory'
  career.resetWindow()
  function equip(type, training) {
    const loadout = upgradedLoadout(type, p, training ? baseline : career.mods)
    if (!training) career.equip(loadout, p)
    return loadout
  }
  let stats = equip(byType[p.playerType]?.type ?? initial.firstAircraft ?? 'fighter', false)
  let prizes = 0, century = false, assistedKill = false
  const allies = []
  const radio = createRadio()
  const bonuses = createRewards(chooseReward)
  const has = bonuses.has
  const effects = createRewardEffects(bonuses)

  // the pilot and his ejection seat: small voxel models in the jet's own colours
  const pilotGrids = decodePilot()
  const pilotSeated = shellOf(pilotGrids.seated, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const pilotHanging = shellOf(pilotGrids.hanging, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const seatModel = shellOf(pilotGrids.seat, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const painter = createVoxelPainter()
  const post = createPost() // the finish over each frame: glow, colour, corners, grain
  const look = { bloom: 0, vivid: 0, vignette: 0, grain: 0, flash: 0 }

  // ── palettes (rebuilt when colours or the time of day change)
  const inkPals = newPalette()
  const jetPal = inkPals[1]
  const allyPals = newPalette()
  const enemyPals = Object.fromEntries(aircraft.map(({ type }) => [type, newPalette()]))

  let outlineCol = 0

  const trailPal = new Uint32Array(3)
  const daylight = createDaylight(p)
  let sunlight
  const world = createWorld()
  world.install(initialMap ?? generateMap(p), null)
  const trainingSky = { weather: 'clear', seed: p.seed, clouds: 0 }
  const climate = createClimate(p, daylight.current(p), world.region(world.spawn.x, world.spawn.y))
  const { air } = climate
  const clouds = createCloudLayer(world, air)
  const software = createSoftwareSky()
  const { groundAt, groundAhead, spawn } = world
  const bombs = bombBay(groundAt, initial.bombReload ?? BOMB_RELOAD, initial.bombPower ?? BOMB_POWER)
  let { heightMap, matMap } = world
  const planes = createAircraftRenderer({ inkPals, enemyPals, allyPals, painter, pilotAboard })
  const { seats, flameOut } = planes
  const flameData = flameOut.data
  const terrain = createTerrainRenderer(world)

  function rebuildPalettes() {
    const tod = daylight.sample(p)
    const colors = [p.bodyColor, p.accentColor, p.canopyColor].map((c, i) => parseColor(c, baseColors[i]))
    paintPalette(inkPals, colors, tod)
    paintPalette(allyPals, [[43, 100, 160], [82, 227, 253], [180, 234, 255]], tod)
    for (const model of aircraft) paintPalette(enemyPals[model.type], model.colors, tod)
    outlineCol = tod.color(0x0d0f1a, 0x271b2d, 0x263969)
    sunlight = terrain.recolor(tod)
    const { sunCol, sparkB } = sunlight
    const tr = [grade([255, 255, 255], tod, 0.8), grade([214, 232, 250], tod, 0.8), grade([170, 204, 240], tod, 0.8)]
    for (let i = 0; i < 3; i++) trailPal[i] = pack(tr[i][0], tr[i][1], tr[i][2])

    // what glows: fire, the engines' nozzles and flames, the sun (or the moon and stars), glints on the sea
    const shine = [[sunCol, 0.4 - 0.22 * tod.night], [sparkB, 0.25 - 0.12 * tod.night], ...exhaustGlow]
    for (let i = 0; i < 4; i++) {
      shine.push([FIRE[i], 1 - i * 0.2])
      shine.push([jetPal[53 - i], 0.9 - i * 0.22])
    }
    post.setHot(shine)
  }

  // ── state
  let W = 0
  let H = 0
  let fb = new Uint32Array(0)
  let bytes = new Uint8ClampedArray(0)
  let time = 0
  let introT = 0
  let spreadNow = p.spread
  const { input, pointerMove, setKeys } = createFlightControls()
  const flight = createFlightState()
  let focusAmount = 0
  let burn = 0 // afterburner, eased in after the intro
  const afterburner = createAfterburner()
  let boost = 0 // 0..1: how hard the thrusters are being pushed (hold)

  let riseNow = 0 // how fast the lead jet is gaining height this moment, px per second

  let energy = 1 // the jet's speed against what its engines give it: it gathers some in a dive and loses some in a climb
  const cam = { x: 0, y: 0, yaw: 0, alt: p.altitude } // what the view is centred on (yaw: the overhead heading)
  const follow = { x: 0, y: 0, alt: p.altitude } // the same point as it trails the jet; the cockpit locks on instead
  let jets = []
  let colY = new Int32Array(0) // per screen column: the highest row the ground has reached
  let zbuf = new Float32Array(0) // per pixel: how deep into the view the world is, so it can hide a jet behind it
  // the cockpit view is drawn on a larger square sheet and then turned (the horizon rolls)
  let sheetSide = 0
  let sheet = new Uint32Array(0)
  let sheetColY = new Int32Array(0)
  let sheetZ = new Float32Array(0)
  let pivotY = 0 // the screen row the cockpit view rolls about
  let turnY = 0 // the screen row this frame is turned about: that one in the cockpit, the jet's own from behind
  let gpuLayers = false
  let cockpit = null
  let cockpitDue = 0.3 // seconds until the cockpit is (re)painted; it is done ahead of time, never mid-move
  let colLo = 0 // the columns and rows being drawn (all of them, except on the sheet)
  let colHi = 0
  let rowLo = 0
  let rowHi = 0
  let frameW = 0
  let frameH = 0 // height of the frame on screen (H is the sheet's while the world is drawn on it)

  // the view: 0 = overhead, 1 = behind the jet, 2 = in the cockpit, and anywhere between while it moves
  const viewIndex = (v) => (v === 'cockpit' ? 2 : v === 'chase' ? 1 : 0)
  let viewTarget = viewIndex(p.view)
  // How much of each view the camera is in. Each weight glides to its goal through three soft
  // stages, so a change starts and ends gently, goes straight from any view to any other, and
  // can be redirected half-way without a jolt.
  const wChase = [0, 0, 0]
  const wCock = [0, 0, 0]
  wChase.fill(viewTarget === 1 ? 1 : 0)
  wCock.fill(viewTarget === 2 ? 1 : 0)
  let vC = wChase[2] // chase
  let vK = wCock[2] // cockpit (what is left over is the overhead view)
  let jetFade = 1 // how solid the leader is drawn: it fades out as the camera moves into it
  let camSpin = 0 // 1 while the camera is going round with a roll that began in the cockpit
  let chaseYaw = 0 // heading of the chase camera (lags the jet a little in turns)
  let yawDiff = 0 // how far the chase heading is from the overhead one, kept continuous
  let vQ = 0 // 1 / camera distance: 0 is the flat sprite-stack view
  let vTan = 1 // how steeply the camera looks down
  let vS = 1 // scale at the jet
  let vCx = 0 // where the jet sits on screen
  let vCy = 0
  let vCos = 1
  let vSin = 0
  let vYaw = 0
  const smoke = new Float32Array(SMOKE_N * SMOKE_F) // x, y, z, born, size, push x, push y, strength, life
  let smokeHead = 0
  let smokeClock = 0
  let vRoll = 0 // the camera's roll (cockpit only)
  let vSteerY = 0 // the screen row that means "hold this height" when pointing to climb or dive
  let vLean = 1 // how steeply the chase camera would look down if nothing were in its way
  let camFix = 0 // how far the chase camera is moved up or down to stay clear of hills and clouds, px
  let camFloor = 0 // the lowest the chase camera may sit right now, px
  let floorS = 0 // the lowest the jet may fly right now (the ground ahead plus clearance), smoothed
  let speedNow = stats.speed

  // ── crash and ejection
  // Hold a dive into the ground and, a moment before the jet hits, the pilot is thrown clear:
  // his seat rockets him up, a parachute opens, a new jet slides in beneath him, he cuts the
  // parachute loose, drops into the cockpit, and the canopy closes over him.
  let ej = EJ_FLY
  let ejT = 0 // seconds since he left the jet
  let ejAt = 0 // ejT when the present stage began
  let ejHead = 0 // the heading the jet had
  let ejSpeed = 0 // how fast the new jet flies while it takes him aboard
  let meetT = 0 // ejT at which he lands in the new jet
  let hangZ = 0 // the height he would be hanging at, had he not let go: the jet flies up to just under it
  let riseV = 0 // how fast the new jet is climbing or sinking, kept so that it levels off gently
  let kick = 0 // 1 → 0: the push of the thrusters as the jet flies off with him
  let handed = 0 // 0..1: how far the camera has left the pilot for the jet that is coming for him
  let centred = 0 // 0..1: how far the frame has moved from the flying one (jet low) to the rescue's (middle)
  let rig = 0 // 0..1: how much room the frame is leaving above the pilot for his parachute
  let dropZ = 0 // how far above the seat he was when he cut the parachute

  let safeT = 0 // seconds after a pick-up during which the jet will not crash again
  let speedEase = 1 // the new jet gathers speed again afterwards
  let cine = 0 // 0..1: how far the camera has moved round to watch
  let wide = 0 // 0..1: how far it has drawn back, to keep the pilot and the crash in one picture
  let near = 0 // 0..1: how far it has come in on the pilot under his parachute, so he can be seen
  let shake = 0 // how hard the picture shakes (an explosion)
  let flash = 0 // 1 → 0: the light of an explosion over the whole frame
  let wreck = null // the jet he left, until it meets the ground
  let wreckVz = 0
  const pilot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, swing: 0, swingV: 0 }
  const ghost = makeJet(0, 0, 0, 0) // stands in for a jet while he has none: the camera follows it
  const seat = { x: 0, y: 0, z: 0 }
  const chute = { on: false, open: 0, free: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }
  const boom = { on: false, wet: false, t: 0, x: 0, y: 0, z: 0, puff: 0 }
  const debris = new Float32Array(DEBRIS_N * DEBRIS_F).fill(-1)
  let debrisHead = 0
  // the cannon and the missiles
  let shots = new Float64Array(128 * SHOT_F)
  const firingGrid = createFiringGrid()
  let shotCount = 0
  let shotSerial = 0
  // the spent cases the guns throw out: they fall away behind and below, turning over
  const cases = new Float32Array(CASE_N * CASE_F).fill(-1e9)
  let caseHead = 0
  let firing = false // the trigger is held
  let triggerTap = false
  const cannon = createMagazine(() => stats.ammo / stats.volleySize, () => has('rapid') || has('rounds'))
  const rails = createMagazine(() => stats.missiles, () => has('missiles'))
  const ammoOut = { rounds: 0, roundsMax: 0, gunLoad: 0, missiles: 0, missilesMax: 0, missileLoad: 0 }
  let gunDue = 0 // seconds until the next round
  let gunRate = stats.gunRate
  let lastRound = -Infinity
  // (a missile: where it is, the way it points, how fast it flies that way, how fast it is still
  // dropping from the wing, and which enemy it is after, if any)
  const missiles = []
  let missileSide = 1 // … and the missiles one wing, then the other
  let missileWait = 0 // seconds until the next may go
  const blasts = Array.from({ length: BLAST_N }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, wet: false, size: 1 }))
  // the enemy: jets that wander the sky near the player (0 flying, 1 shot down and falling, 2 gone: another is on its way)
  // (… atk: it is after the player; atkT: seconds until it changes its mind; burst, due, cool: its gun)
  const sites = createCrashSites(world, addSmoke, addDebris, blastAt, clouds.rainAt)
  const foes = []
  let pilotSerial = 0
  let hull = stats.hp // how many more hits the player's jet will take
  const impact = { time: -Infinity, bearing: 0, guard: '', heavy: false }
  let lastHit = -Infinity
  let repairElapsed = 0
  let truce = 0 // seconds the enemy holds its fire: while the pilot has no jet, and a little after
  let foeGun = 0 // 0..1: how loud the enemy's guns are from here
  let burning = false // the jet the pilot left was shot down: it falls on fire
  // the enemy's missiles (lost: thrown off, it flies on blind for a moment and goes off)
  const inbound = []
  let trainingMissileWait = 0
  let threatT = 99 // seconds until the nearest of them arrives (99: none is coming)
  let threatFrom = 0 // … and where it is coming from, measured round from dead ahead, rad
  let evades = 0 // missiles thrown off so far
  // a missile thrown off: time slows as it goes by (measured by the clock, which does not slow)
  let slowT = 0 // seconds of it left
  let slowAmt = 0 // 0..1: how far into it things are, eased in and out
  // … and a missile fired in that moment is a counter-attack: three, one after another, at whoever fired
  let counterT = 0 // seconds left in which to fire it
  let counterFoe = -1 // who fired the missile that was thrown off
  let volley = 0 // missiles of a counter-attack still to leave
  let volleyDue = 0
  let volleyAt = -1 // … and who they are for
  let counters = 0 // counter-attacks made so far
  let inCloud = false // the lead jet is in a cloud
  let vapourDue = 0
  let lockOn = -1 // the enemy in the sights: being locked on to, or locked
  let lockT = 0 // … and for how long it has been held there
  let drill = ''
  let combatType = stats.type

  // what the player has done so far and how things stand, for the tutorial to tick off
  const did = {
    bombs: 0, bombHits: 0, bombDamage: 0, enemyMissiles: 0, incomingMissiles: 0, alliedMissiles: 0, enemyRounds: 0,
    rolls: 0, autoRolls: 0, rollDenied: 0, killRepairs: 0, back: 0, fwd: 0, rounds: 0, launched: 0, downed: 0, missileKills: 0, struck: 0, evades: 0, counters: 0,
    yaw: 0, z: 0, height: 0, boost: 0, lock: 0, threat: 99, hands: false, out: false, counterOpen: false, foe: false, gunDry: false, missilesDry: false,
  }
  let maneuver = null
  let rollBuffer = 0
  let rollDenied = 0
  let blastHead = 0
  // a jet low over the sea tears a wake out of it: two lines of foam that spread and fade, and spray
  const wake = new Float32Array(WAKE_N * WAKE_F).fill(-1e9)
  let wakeHead = 0
  let wakeDue = 0 // px a jet has still to fly before its next mark
  let sprayDue = 0
  let spray = 0 // 0..1: how hard the lead jet is tearing at the water (for the sound)
  // what there is to hear: the things that have just happened, and how things stand
  const heard = []
  const sound = (name) => {
    if (heard.length === 16) {
      const ambient = heard.findIndex(cue => cue.name === 'automatic' || cue === 'swish')
      heard.splice(Math.max(0, ambient), 1)
    }
    heard.push(name)
  }
  function soundAt(name, x, y, z) {
    if (heard.length >= 16) return
    const me = jets[0]
    const dx = x - me.x
    const dy = y - me.y
    const distance = Math.hypot(dx, dy, z - me.z)
    const reach = name === 'automatic' ? 200 : 370
    const level = 1 / (1 + (distance / reach) ** 2)
    if (level < 0.038) return
    const side = dx * Math.cos(me.yaw) + dy * Math.sin(me.yaw)
    heard.push({ name, level, pan: 0.82 * side / Math.max(18, distance) })
  }
  const storm = createStorm(air, clouds, groundAt, sound, target => {
    if (target === jets[0]) hitPlayer(LIGHTNING_DAMAGE, 0, 0, 'lightning', 0)
    else if (target.friendly) hitAlly(target, LIGHTNING_DAMAGE, 0)
    else hitFoe(foes.indexOf(target), LIGHTNING_DAMAGE, 'lightning')
  })
  const audio = { rain: 0, gust: 0, boost: 0, speed: 1, cockpit: 0, jet: 1, air: 0, alarm: 0, spray: 0, gun: 0, lock: 0, cloud: 0, threat: 0, slow: 0 }

  /** where the pilot is: his jet, or the stand-in for him while he is out of one */
  const pilotAt = () => (ej !== EJ_FLY && handed < 1 ? ghost : jets[0])
  const pilotRegion = () => world.region(pilotAt().x, pilotAt().y)
  /** what the camera follows */
  const focus = pilotAt

  /**
   * How a camera goes right round with the jet in a loop. This picture can be turned to face any
   * way and rolled to any angle, but it cannot look straight up or straight down: only so far
   * (TILT). So the camera's own tilt follows the nose exactly in ordinary flying and eases up to
   * that limit as the nose comes to the vertical, never stopping on the way; and at the vertical
   * itself, where looking up one way is the same as looking up the other way upside down, it
   * changes over to that: facing back the way it came, rolled right over. From there it comes
   * down the far side just as it went up.
   * Sets `lean`: the angle to look up at, what to add to the heading and the roll, and how far
   * the tilt has been eased off the nose's own angle (0 not at all … 1 at the vertical).
   */
  const lean = { pitch: 0, yaw: 0, roll: 0, eased: 0 }
  function leanOf(nose, limit) {
    const up = Math.PI / 2
    const a = Math.abs(nose)
    const over = a > up
    const n = over ? Math.PI - a : a
    lean.eased = Math.pow(n / up, up / (up - limit))
    const tilt = n - (up - limit) * lean.eased
    lean.pitch = (nose < 0 ? -1 : 1) * tilt
    lean.yaw = over ? Math.PI : 0
    lean.roll = over ? Math.PI : 0
  }
  /** the overhead view's scale: 1 near the ground, and the higher the jet flies the more of the map there is to see */
  const highUp = () => 1 / (1 + Math.max(0, cam.alt - 170) / 1500)
  /** 0..1: how far the cockpit has slid into place round the camera */
  function cockpitIn() {
    const u = clamp((vK - 0.16) / 0.84, 0, 1)
    return u * u * u * (u * (u * 6 - 15) + 10)
  }

  function updateView() {
    const sc = jetSize()
    const magnification = 1 + (FOCUS_ZOOM - 1) * focusAmount
    const lead = focus()
    const top = 1 - vC - vK
    const jolt = shake > 0 ? shake * 3.2 * clamp(p.shake, 0, 3) : 0
    vCx = (W >> 1) + Math.round(Math.sin(time * 91) * jolt)
    cam.x = follow.x
    cam.y = follow.y
    cam.alt = follow.alt
    if ((vC === 0 && vK === 0) || !lead) {
      // the plain overhead view, exactly
      vQ = 0
      vTan = 1
      vLean = 1
      vS = highUp() * magnification
      vCy = H >> 1
      vSteerY = vCy
      vRoll = 0
      jetFade = 1
      vYaw = cam.yaw
    } else {
      // Each view is a camera pose; the frame shows a blend of the three.
      // chase: behind the jet (under boost it closes in a little, which widens the view)
      // (while the pilot is out of the jet it also draws back and lifts, to take everything in)
      const body = aircraftPlan(stats.type)
      const bombing = stats.type === 'bomber' && !p.showcase && p.weapons ? 1 - cine : 0
      const dist = clamp(p.chaseDistance, 1, 8) * Math.sqrt(JET_L * body.h) * sc * (1 - 0.16 * boost) * (1 + 0.2 * cine)
      const zoom = Math.max(1, (clamp(p.chaseSize, 0.05, 0.6) * W) / ((JET_W + body.w) * 0.5 * sc)) * (1 - 0.16 * cine - 0.36 * wide) * (1 + clamp(p.ejectZoom, 0, 2) * near)
      // cockpit: at the pilot's eyes, looking at a point ahead of the nose
      const focalIn = W * 0.6 * (1 - 0.1 * boost)
      // (the cockpit goes right round with the jet in a loop: see leanOf. The camera behind it stays
      // the right way up and watches it go round, looking up as it climbs and down as it dives.)
      const with3d = vK > 0.5 && ej === EJ_FLY ? 1 : 0
      const limit = TILT_IN
      leanOf(wrapAngle(lead.pitch), limit)
      const nose = lean.pitch
      let ahead = COCKPIT_LOOK * vK * Math.max(0.05, Math.cos(nose))
      // (diving through the vertical, the cockpit's camera is drawn back until the ground in the
      // middle of the frame is the ground right under the jet: it is then the same ground whichever
      // way round the camera is, so nothing jumps as it changes over)
      if (nose < 0) ahead -= lean.eased * vK * (Math.max(0, lead.z - groundAt(lead.x, lead.y)) / Math.tan(-nose))
      const sn = Math.sin(lead.yaw - lean.yaw * with3d)
      const cs = Math.cos(lead.yaw - lean.yaw * with3d)
      cam.x += (lead.x + sn * ahead - follow.x) * vK
      cam.y += (lead.y - cs * ahead - follow.y) * vK
      cam.alt += (lead.z + COCKPIT_EYE * sc - follow.alt) * vK
      vQ = vC / dist + vK / COCKPIT_LOOK
      vS = magnification * Math.exp(top * Math.log(highUp()) + vC * Math.log(zoom * (1 - bombing * 0.13)) + vK * Math.log(focalIn / COCKPIT_LOOK))
      // how steeply it looks down: 45° overhead, the chase angle behind, level in the cockpit.
      // The chase camera drops behind the jet as it climbs and rises over it as it dives, and
      // camFix lifts or lowers it to stay clear of the hills and out of the cloud layer.
      const angle = (45 * top + (clamp(p.chaseAngle, 2, 40) + 19 * cine + bombing * 4) * vC) * (Math.PI / 180)
      // (the chase camera drops behind and looks up the sky as the jet climbs, and over it as it dives)
      const up = TILT * Math.sin(lead.pitch) // (level again when the jet is on its back at the top of a loop)
      vLean = Math.tan(clamp(angle - up * vC * (1 - cine), -1.2, 1.2))
      const free = 1 - vK
      vTan = Math.max(vLean + camFix * vQ * free, (camFloor - cam.alt) * vQ * free, (2 - cam.alt) * vQ)
      // where the jet (or, in the cockpit, the horizon) sits in the frame; a climb drops the horizon
      const focal = vS / vQ
      // (flying, the jet sits low in the frame, to see ahead; a rescue is framed in the middle of it,
      // with the pilot low only by as much as his parachute stands above him)
      const room = Math.min(H * 0.16, rig * 0.36 * (hemAbove() + 9.5 * CHUTE * sc) * vS)
      const cyChase = (H >> 1) + H * (((p.showcase ? 0.012 : 0.14 - 0.115 * bombing) + 0.07 * cine) * (1 - centred) + 0.02 * centred - 0.03 * boost) + room
      const cyIn = pivotY + focal * Math.tan(clamp(nose, -limit, limit))
      vCy = top * (H >> 1) + vC * cyChase + vK * cyIn
      vSteerY = top * (H >> 1) + vC * cyChase + vK * H * 0.34
      // in the cockpit the view rolls and turns exactly with the jet
      // (a full roll is followed either all the way round or not at all, so it always ends level)
      vRoll = (lead.roll + rattle(rollDenied, p.shake) * 0.38) * vK + spinOf(lead) * camSpin + lean.roll * with3d
      const behind = cam.yaw + yawDiff
      vYaw = cam.yaw + yawDiff * (vC + vK) + wrapAngle(-lead.yaw - behind) * vK + lean.yaw * with3d
      // the jet fades away as the camera moves into it
      const f = clamp((vK - 0.12) / 0.4, 0, 1)
      jetFade = 1 - f * f * (3 - 2 * f)
    }
    if (jolt > 0) vCy += Math.round(Math.cos(time * 77) * jolt)
    vCos = Math.cos(vYaw)
    vSin = Math.sin(vYaw)
  }

  /** how long the afterburner flames are, in jet pixels (before the flicker) */
  function flameLength(power) {
    return (0.07 + 0.17 * p.afterburner) * JET_L * burn * clamp(1.6 - spreadNow * 0.6, 0, 1) * (1 + 1.6 * power)
  }
  /** how far the flames bend: the exhaust trails round the inside of a turn */
  function flameBend() {
    const lead = jets[0]
    return lead ? clamp(lead.yawRate / Math.max(0.1, stats.agility), -1, 1) * 0.36 : 0
  }

  const jetSize = () => clamp(p.jetScale || 1, 0.4, 2)
  const formX = () => JET_W * 1.2 * jetSize() + 2
  const formY = () => JET_L * 0.74 * jetSize()

  function configurePlayer(jet) {
    rollBuffer = rollDenied = 0
    setStaminaLimit(jet, stats.mods.staminaMax)
    jet.type = stats.type
    jet.turrets = stats.type === 'bomber' ? newTurrets() : []
    for (const turret of jet.turrets) turret.manual = !!turret.mount.forward
  }

  function resetFlight() {
    const yaw = TAKEOFF_HEADING
    storm.reset(p.seed)
    clouds.align(spawn, yaw)
    const altitude = Math.max(p.altitude, groundAt(spawn.x, spawn.y) + clamp(p.clearance, 2, 60))
    jets = [makeJet(spawn.x, spawn.y, altitude, yaw, rolls)]
    configurePlayer(jets[0])
    cam.x = follow.x = spawn.x
    cam.y = follow.y = spawn.y
    cam.yaw = -yaw * p.cameraFollow
    cam.alt = follow.alt = altitude
    camFix = 0
    camFloor = 0
    floorS = 0
    chaseYaw = -yaw
    yawDiff = wrapAngle(chaseYaw - cam.yaw)
    introT = p.intro ? 0 : 99
    burn = p.intro ? 0 : 1

    boost = 0
    afterburner.reset()
    ej = EJ_FLY
    wreck = null
    chute.on = false
    boom.on = false
    debris.fill(-1)
    cine = 0
    wide = 0
    near = 0
    flash = 0
    kick = 0
    handed = 0
    centred = 0
    rig = 0
    shake = 0
    speedEase = 1

    energy = 1

  }
  function syncWingmen() {
    const want = 1 + clamp(Math.round(p.wingmen), 0, 2)
    const lead = jets[0]
    while (jets.length < want) {
      const side = jets.length === 1 ? -1 : 1
      const j = makeJet(
        lead.x + Math.cos(lead.yaw) * side * formX() - Math.sin(lead.yaw) * formY(),
        lead.y + Math.sin(lead.yaw) * side * formX() + Math.cos(lead.yaw) * formY(),
        lead.z, lead.yaw, rolls,
      )
      jets.push(j)
    }
    if (jets.length > want) jets.length = want
    syncFoes()
  }

  rebuildPalettes()
  resetFlight()
  syncWingmen()

  const reloadTime = () => stats.reload
  /** the cannon full and every rail loaded: a new jet, or the settings changed */
  function rearm() {
    gunDue = 0
    lastRound = -Infinity
    cannon.refill()
    rails.refill()
  }
  /** the cannon's trigger is held and there is something for it to fire */
  const shooting = () => (firing || triggerTap) && armed() && !cannon.load()
  function switchAircraft(previous) {
    hull = hull * stats.hp / previous.hp
    repairElapsed *= stats.repairInterval / previous.repairInterval
    lockT = 0
    lockOn = -1
    if (!stats.hasRails) {
      counterT = 0
      volley = 0
    }
    jets[0].flashL = jets[0].flashR = -1
    jets[0].gunSide = 1
    jets[0].trailLen = 0
    configurePlayer(jets[0])
  }
  function setParams(next, prepared) {
    const prev = p
    p = { ...next }
    const previous = stats
    const type = drill ? 'fighter' : byType[p.playerType]?.type ?? previous.type
    stats = equip(type, drill)
    if (type !== previous.type) switchAircraft(previous)
    if ((prev.killRewards && !p.killRewards) || (prev.weapons && !p.weapons)) {
      const remaining = bonuses.protection
      clearRewards()
      if (remaining > 0) bonuses.protect(remaining)
    }
    if ((prev.foeFire && !p.foeFire) || (prev.weapons && !p.weapons)) clearHostileFire()
    if (prev.boostSeconds !== p.boostSeconds) afterburner.reset()
    if (prev.autoRepair !== p.autoRepair) repairElapsed = 0
    if (prev.ammo !== p.ammo || prev.missiles !== p.missiles) rearm()
    if (prev.weather !== p.weather || prev.initialWeather !== p.initialWeather || prev.seed !== p.seed || p.clouds === 0) storm.reset(p.seed)
    if (prev.seed !== p.seed || prev.terrain !== p.terrain || prev.land !== p.land) {
      world.install(prepared ?? generateMap(p), pilotAt())
      heightMap = world.heightMap
      matMap = world.matMap
      clouds.align(pilotAt(), pilotAt().yaw)
      floorS = 0
      for (const jet of [...jets, ...foes.map(f => f.j), ...allies.map(a => a.j)]) {
        if (!jet.away) jet.z = Math.max(jet.z, groundAt(jet.x, jet.y) + p.clearance)
      }
      wake.fill(-1e9)
      sites.reset()
      for (let o = 0; o < smoke.length; o += SMOKE_F) if (smoke[o + 9] === 3) smoke[o + 8] = 0
    }
    daylight.advance(0, p)
    climate.forecast(drill ? trainingSky : p, daylight.current(p), pilotRegion())
    clouds.arrange()
    if (
      prev.timeOfDay !== p.timeOfDay || prev.bodyColor !== p.bodyColor ||
      prev.accentColor !== p.accentColor || prev.canopyColor !== p.canopyColor
    ) {
      rebuildPalettes()
      cockpit = null
      cockpitDue = 0.3
    }
    if (prev.intro !== p.intro && p.intro) { introT = 0; burn = 0 }
    if (prev.view !== p.view) viewTarget = viewIndex(p.view)
    syncWingmen()
  }

  function resize(w, h) {
    W = Math.max(8, w | 0)
    H = Math.max(8, h | 0)
    const buf = new ArrayBuffer(W * H * 4)
    fb = new Uint32Array(buf)
    bytes = new Uint8ClampedArray(buf)
    colY = new Int32Array(W)
    zbuf = new Float32Array(W * H)
    gpuLayers = false
    // the square sheet reaches every corner of the frame however far the view is rolled
    pivotY = Math.round(H * 0.34)
    cockpit = null
    cockpitDue = 0.3
    sheetSide = (Math.ceil(Math.sqrt((W / 2) * (W / 2) + H * H)) + 2) * 2 // (it may be turned about any row)
    if (sheetColY.length !== sheetSide) {
      sheet = new Uint32Array(0)
      sheetColY = new Int32Array(0)
      sheetZ = new Float32Array(0)
    }
    updateView()
  }

  function pointerLeave() {
    input.pointer = null
    triggerTap = firing = false
  }

  function finishLoop(dir) {
    if (dir > 0) did.back++
    else did.fwd++
    maneuver = dir > 0 ? 'back' : 'front'
  }
  function rejectRoll() {
    rollBuffer = 0
    rollDenied = REJECTION_TIME
    did.rollDenied++
    sound('ratchet')
  }
  function requestRoll() {
    if (ej !== EJ_FLY || introT <= 1.9 || pending() || falling() || ended()) return
    if (!canRoll(jets[0], stats.type)) return rejectRoll()
    if (jets[0].stunt < 0) return startRoll(true)
    rollBuffer = ROLL_BUFFER
  }
  function startRoll(mine) {
    const lead = jets[0]
    if (lead.stunt >= 0 || ej !== EJ_FLY) return
    if (!spendStamina(lead, stats.type)) {
      if (mine) rejectRoll()
      return
    }
    rollBuffer = rollDenied = 0
    lead.pilotRoll = mine
    lead.assistedRoll = false
    if (mine) did.rolls++
    const dir = lead.yawRate >= 0 ? 1 : -1
    camSpin = vK > 0.5 ? 1 : 0
    sound('roll')
    jets.forEach((j, i) => {
      if (i && j.stunt >= 0) {
        j.nextRoll = dir
        return
      }
      j.stunt = 0
      j.stuntDir = dir
      j.stuntDelay = i * 0.16
    })
  }
  /**
   * A loop, flown for you: back over the top (1), or forward and under (-1). Forward takes it down
   * by the height of the loop before it comes up again: it needs that much air under it, and
   * flown without, it ends in the ground like any other loop. The wingmen follow one after another.
   */
  function startLoop(dir = 1, from = 0) {
    const lead = jets[0]
    if (lead.loop >= 0 || flight.flipping || ej !== EJ_FLY || introT <= 1.9) return
    const way = dir < 0 ? -1 : 1
    // (begun with the nose already down or up, it is taken up from there, not from level)
    let lo = 0
    let hi = 0.5
    const want = Math.min(Math.PI, Math.max(0, from * way))
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2
      if (Math.PI * 2 * mid - Math.sin(Math.PI * 2 * mid) < want) lo = mid
      else hi = mid
    }
    jets.forEach((j, i) => {
      j.loop = i === 0 ? lo : 0
      j.loopDir = way
      j.loopDelay = i * 0.12
    })
  }
  /** on to the next view: overhead → behind the jet → cockpit → overhead */
  function toggleView() {
    viewTarget = (viewTarget + 1) % 3
    sound('swish')
  }
  function replayIntro() {
    introT = 0
    burn = 0
  }

  // ── crash and ejection: what happens

  /** where the seat is in the world, for a jet */
  function seatOf(j) {
    const ax = axes(j)
    const sc = jetSize()
    const b = seats[j.type].forward * sc
    const h = seats[j.type].height * sc
    seat.x = j.x + b * ax.fx + h * ax.ux
    seat.y = j.y + b * ax.fy + h * ax.uy
    seat.z = j.z + b * ax.fz + h * ax.uz
  }
  function addSmoke(x, y, z, size, pushX, pushY, strength, life, kind) {
    const o = smokeHead * SMOKE_F
    smoke[o] = x
    smoke[o + 1] = y
    smoke[o + 2] = z
    smoke[o + 3] = time
    smoke[o + 4] = size
    smoke[o + 5] = pushX
    smoke[o + 6] = pushY
    smoke[o + 7] = strength
    smoke[o + 8] = life
    smoke[o + 9] = kind
    smokeHead = (smokeHead + 1) % SMOKE_N
  }
  /** kind: 0 a piece of the jet, 1 a burning piece, 2 the canopy, 3 the seat */
  function addDebris(x, y, z, vx, vy, vz, kind) {
    const o = debrisHead * DEBRIS_F
    debris[o] = x
    debris[o + 1] = y
    debris[o + 2] = z
    debris[o + 3] = vx
    debris[o + 4] = vy
    debris[o + 5] = vz
    debris[o + 6] = time
    debris[o + 7] = kind
    debrisHead = (debrisHead + 1) % DEBRIS_N
  }
  function syncGhost() {
    // (the camera leaves him for the new jet little by little, so it never changes speed in a step)
    const nj = jets[0]
    const w = nj.away ? 0 : handed
    ghost.x = pilot.x + (nj.x - pilot.x) * w
    ghost.y = pilot.y + (nj.y - pilot.y) * w
    ghost.z = pilot.z + (nj.z - pilot.z) * w
    ghost.vx = pilot.vx + (nj.vx - pilot.vx) * w
    ghost.vy = pilot.vy + (nj.vy - pilot.vy) * w
    ghost.yaw = ejHead
    ghost.pitch = nj.pitch * w
  }

  // ── the cannon and the missiles
  /** true while the lead jet can fire: it is being flown, by a pilot who is in it */
  const armed = () => p.weapons && !falling() && ej === EJ_FLY && introT > 1.9 && !jets[0].away
  /** a point on the lead jet, in the world: a across (right), b forward of its middle, h up, in jet pixels */
  const mount = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0 }
  function mountAt(j, a, b, h) {
    const ax = axes(j)
    const sc = jetSize()
    mount.x = j.x + (a * ax.rx + b * ax.fx + h * ax.ux) * sc
    mount.y = j.y + (a * ax.ry + b * ax.fy + h * ax.uy) * sc
    mount.z = j.z + (a * ax.rz + b * ax.fz + h * ax.uz) * sc
    mount.fx = ax.fx
    mount.fy = ax.fy
    mount.fz = ax.fz
    mount.rx = ax.rx
    mount.ry = ax.ry
    mount.rz = ax.rz
  }
  /**
   * A missile leaves its rail. An ordinary one (nth < 0) is let go and drops before its motor lights,
   * and goes after `target` if there is one. One of a counter-attack (nth 0, 1, 2 …) lights at once,
   * fans out from the others, and then comes round on its target however that turns.
   */
  function launchMissile(target, nth, bonus) {
    if (!armed() || !stats.hasRails) return
    const side = nth >= 0 ? [-1, 1, 0][nth % 3] : missileSide
    if (nth < 0) missileSide = -missileSide
    launchFrom(jets[0], riseNow, target, side, nth >= 0, bonus ? 'bonus' : 'missile')
    did.launched++
    if (nth < 0) sound('release')
  }

  function launchAlliedMissile(ally, target) {
    did.alliedMissiles++
    launchFrom(ally.j, ally.vz, target, ally.launched % 2 ? -1 : 1, false, 'ally')
  }

  function reserveMissile(pool) {
    for (const m of pool) if (!m.on) return m
    const m = {}
    pool.push(m)
    return m
  }

  function launchFrom(j, vz, target, side, sure, source) {
    const m = reserveMissile(missiles)
    mountAt(j, side * RAIL_A, -3, -2)
    m.on = true
    m.lit = false
    m.blind = 0
    m.sure = sure
    m.source = source
    m.t = 0
    m.puff = 0
    m.x = mount.x
    m.y = mount.y
    m.z = mount.z
    m.fx = mount.fx
    m.fy = mount.fy
    m.fz = mount.fz
    if (sure) {
      // (they leave fanned out: to either side and up, the third straight over the top)
      const ax = axes(j)
      const out = side * 0.6
      const up = side === 0 ? 0.75 : 0.4
      m.fx += ax.rx * out + ax.ux * up
      m.fy += ax.ry * out + ax.uy * up
      m.fz += ax.rz * out + ax.uz * up
      const l = Math.hypot(m.fx, m.fy, m.fz) || 1
      m.fx /= l
      m.fy /= l
      m.fz /= l
    }
    // it leaves with the jet's own speed and nothing more: it is only let go
    m.s = Math.hypot(j.vx, j.vy, vz)
    m.releaseSpeed = m.s
    m.drop = sure ? 0 : -8
    m.target = target
  }
  /**
   * The missile button. In the moment after one of the enemy's has been thrown off it is a
   * counter-attack: three, one after another, at whoever fired it (or, if he is gone, whoever is
   * locked on to, or nearest). Otherwise one missile, at whoever is locked on to.
   */
  function fireMissile() {
    if (!armed()) return
    if (stats.type === 'bomber') {
      if (bombs.drop(jets[0], riseNow, time, foes, stats.mods.reload, sound)) did.bombs += BOMB_COUNT
      return
    }
    if (!stats.hasRails) return
    if (counterT > 0 && volley === 0) {
      const attacker = foes[counterFoe]
      let at = attacker && inMissileRange(attacker) ? counterFoe : lockOn >= 0 && lockT >= stats.lockTime ? lockOn : -1
      if (at < 0) {
        let near = 1e9
        for (let i = 0; i < foes.length; i++) {
          if (!inMissileRange(foes[i])) continue
          const d = Math.hypot(foes[i].j.x - jets[0].x, foes[i].j.y - jets[0].y)
          if (d < near) { near = d; at = i }
        }
      }
      if (at >= 0) {
        counterT = 0
        counters++
        volley = VOLLEY
        volleyDue = 0
        volleyAt = at
        missileWait = 0.5
        return
      }
    }
    if (missileWait > 0) return
    missileWait = 0.38
    // (none left on the rails: nothing but a click until they are reloaded)
    if (rails.load()) { sound('empty'); return }
    launchMissile(lockOn >= 0 && lockT >= stats.lockTime ? lockOn : -1, -1, false)
    rails.fire(reloadTime())
  }
  /** something goes off: a missile's warhead, or a jet that has been hit */
  function blastAt(x, y, z, size = 1, noise = 'blast') {
    const b = blasts[blastHead]
    blastHead = (blastHead + 1) % BLAST_N
    b.on = true
    b.t = 0
    b.x = x
    b.y = y
    b.z = z
    const at = world.at(x, y)
    b.wet = matMap[at] < 4 && z - heightMap[at] < 6
    b.size = size
    const from = pilotAt()
    const dist = Math.hypot(x - from.x, y - from.y, z - from.z)
    const impulse = (0.3 * size) / (1 + (dist / 140) ** 2)
    shake = Math.max(shake, impulse)
    flash = Math.max(flash, impulse * (air.obscured ? 0.15 : 1))
    for (let i = 0; i < 10; i++) {
      const a = (hash8(i * 59 + blastHead * 7) / 255) * Math.PI * 2
      const out = 20 + (hash8(i * 31 + 9) / 255) * 70
      addDebris(x, y, z + 2, Math.sin(a) * out, -Math.cos(a) * out, 30 + (hash8(i * 43 + 21) / 255) * 90, 4)
    }
    if (b.wet) {
      // on the water: spray thrown out all round, that hangs and drifts down
      const sc = jetSize()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + hash8(i * 7 + blastHead) * 0.01
        const out = (26 + (hash8(i * 23 + 3) / 255) * 44) * size
        addSmoke(x, y, z + 1 + (hash8(i * 11) / 255) * 5 * size, (2 + (hash8(i * 5 + 1) / 255) * 2.5) * sc * size, Math.sin(a) * out, -Math.cos(a) * out, 0.7, 0.8 + (hash8(i * 3) / 255) * 0.8, 1)
      }
    }
    soundAt(noise, x, y, z)
  }

  function stepClouds(dt) {
    clouds.step(dt, p.cloudCut)
    const sc = jetSize()
    const r = 8 * sc + 4
    const was = inCloud
    inCloud = false
    air.mist = 0
    air.charge = 0
    air.rainHere = air.local = air.gustHere = 0
    for (let n = 0; n < jets.length; n++) {
      const j = jets[n]
      if (j.away) continue
      const amount = clouds.pierce(j, r, p.cloudCut)
      const hit = amount > 0.28
      if (n === 0) {
        inCloud = hit
        air.mist = amount
        if (amount && air.electric > 0) air.charge = air.electric * clouds.sample(j.x, j.y, j.z, true)
        air.local = clouds.shower(j.x, j.y, j.z)
        air.rainHere = clouds.rain.intensity(j.z, air.local)
        air.gustHere = gustAt(air, j.z, air.local)
      }
      if (!hit) continue
      // vapour torn off it: curling away from the wingtips and streaming behind
      vapourDue -= dt * 60
      while (vapourDue <= 0) {
        vapourDue += 1
        const k = smokeHead
        const side = k & 1 ? 1 : -1
        const sp = Math.hypot(j.vx, j.vy) || 1
        const fx = j.vx / sp
        const fy = j.vy / sp
        const out = (5 + (hash8(k * 13 + 3) / 255) * 7) * sc * side
        addSmoke(
          j.x - fy * out - fx * 4 * sc, j.y + fx * out - fy * 4 * sc, j.z + (hash8(k * 5) / 255 - 0.5) * 4 * sc,
          (1.8 + (hash8(k * 7 + 1) / 255) * 2.2) * sc, -fy * side * 26 - fx * sp * 0.35, fx * side * 26 - fy * sp * 0.35,
          0.55, 0.5 + (hash8(k * 11 + 9) / 255) * 0.6, 1,
        )
      }
    }
    if (p.cloudCut) {
      for (const f of allies) clouds.pierce(f.j, r, true)
      for (const f of foes) if (f.state !== 2) clouds.pierce(f.j, r, true)
      if (wreck) clouds.pierce(wreck, r, true)
    }
    if (inCloud && !was && ej === EJ_FLY && introT > 2.5) {
      // into it: the cloud bursts open round the jet in a ring of vapour
      sound('cloud')
      const j = jets[0]
      const sp = Math.hypot(j.vx, j.vy) || 1
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2
        const side = Math.cos(a) * 34
        const up = Math.sin(a) * 5 * sc
        addSmoke(j.x + (j.vx / sp) * 6 * sc, j.y + (j.vy / sp) * 6 * sc, j.z + up, (2.6 + (hash8(k * 7 + smokeHead) / 255) * 2) * sc, (-j.vy / sp) * side + j.vx * 0.25, (j.vx / sp) * side + j.vy * 0.25, 0.6, 0.7 + (hash8(k * 11) / 255) * 0.5, 1)
      }
    }
    visibility(air, dt)
  }

  // ── the enemy
  /** puts an enemy jet in the sky: somewhere ahead of the player to begin with, further off and anywhere round after */
  function positionFoe(f, first) {
    f.hitAt = -Infinity
    const me = pilotAt()
    f.passing = false
    f.lookAt = -1
    place(f, first, me, foes, p, time, drill, groundAt)
    const j = f.j
    f.opacity = drill ? 1 : airframeOpacity(me, j)
    j.yawRate = 0
    j.roll = 0
    j.pitch = 0
    j.trailLen = 0
    j.lastTrailX = j.x
    j.lastTrailY = j.y
  }

  function placeFoe(f, first) {
    positionFoe(f, first)
    f.j.flashL = f.j.flashR = -1
    f.j.gunSide = 1
    f.j.glass = true
    equipPilot(f, ++pilotSerial)
    if (!drill && f.post != null) command.equip(f)
  }
  function clearHostileFire() {
    for (const m of inbound) m.on = false
    for (let o = 0; o < shotCount * SHOT_F; o += SHOT_F) if (shots[o + 7] === ENEMY) shots[o + 6] = -1e9
    for (const f of foes) {
      f.atk = false
      f.burst = 0
    }
    threatT = 99
    foeGun = 0
  }

  function newFoe(type, slot, first) {
    const j = makeJet(0, 0, 0, 0, rolls)
    j.foe = true
    const f = { type, j, slot, wob: slot * 2.4 + 0.7 }
    placeFoe(f, first)
    return f
  }

  function syncEncounter() {
    if (foes[0] === carrier.units[0] && foes.length === carrier.units.length) return
    foes.length = 0
    foes.push(...carrier.units)
  }

  function syncFoes() {
    if (!drill && career.rank === MAX_RANK) {
      if (!campaign.encounter) {
        clearHostileFire()
        for (const m of missiles) m.on = false
        shotCount = 0
        lockOn = -1
        lockT = counterT = volley = 0
        const opponent = chooseBoss(campaign.practice ?? p.finalBoss, p.ingressSeed)
        campaign.encounter = createEncounter(foes, opponent)
        if (campaign.practice) {
          campaign.encounter.age = WITHDRAW_TIME
          introT = 99
          burn = 1
          bonuses.protect(PROTECTION)
        } else sound('withdraw')
      }
      carrier = campaign.encounter
      return syncEncounter()
    }
    carrier = null
    const initialTypes = drill === 'calm' ? [] : drill ? ['fighter'] : initialRoster(p)
    const reinforcements = drill || !initialTypes.length ? 0 : Math.min(career.rank, MAX_ENEMIES - initialTypes.length)
    const types = initialTypes.slice()
    for (let i = 0; i < reinforcements; i++) types.push(initialTypes[i % initialTypes.length])
    if (foes.length === types.length && foes.every((f, i) => f.type === types[i])) {
      if (!drill) command.assign(foes)
      return
    }
    const previous = foes.splice(0)
    const pools = new Map(aircraft.map(({ type }) => [type, []]))
    for (const f of previous) pools.get(f.type).push(f)
    for (const pool of pools.values()) pool.sort((a, b) => a.rank - b.rank || Number(a.leader) - Number(b.leader) || a.victories - b.victories || b.slot - a.slot)
    const retained = types.map(type => pools.get(type).pop())
    const occupied = new Set(retained.filter(Boolean).map(f => f.slot))
    let slot = 0
    for (const [i, type] of types.entries()) {
      while (occupied.has(slot)) slot++
      const f = retained[i] ?? newFoe(type, slot++, i < initialTypes.length)
      foes.push(f)
    }
    if (!drill) command.assign(foes)
    const remap = (i) => (i < 0 ? -1 : foes.indexOf(previous[i]))
    lockOn = remap(lockOn)
    if (lockOn < 0) lockT = 0
    for (const missile of missiles) missile.target = remap(missile.target)
    for (const missile of inbound) {
      missile.from = remap(missile.from)
      if (missile.from < 0) missile.on = false
    }
    counterFoe = remap(counterFoe)
    volleyAt = remap(volleyAt)
    if (volleyAt < 0) volley = 0
    if (!foes.length) clearHostileFire()
  }

  const enemyRound = (...args) => automaticRound(ENEMY, ...args)
  const alliedRound = (...args) => automaticRound(ALLY, ...args)
  const defensiveRound = (...args) => automaticRound(PLAYER, ...args)

  function reserveRound() {
    const offset = shotCount++ * SHOT_F
    if (offset === shots.length) {
      const larger = new Float64Array(shots.length * 2)
      larger.set(shots)
      shots = larger
    }
    return offset
  }

  function automaticRound(owner, x, y, z, vx, vy, vz, serial, dispersion) {
    const spread = owner === PLAYER && has('precision') ? 0 : dispersion
    if (owner === ENEMY) did.enemyRounds++
    if (owner === PLAYER && !drill && ej === EJ_FLY) score.shot()
    const o = reserveRound()
    const n = shotSerial++ * 11 + ((time * 60) | 0)
    shots[o] = x
    shots[o + 1] = y
    shots[o + 2] = z
    shots[o + 3] = vx * FOE_SHOT + (hash8(n * 13) - 128) * 0.16 * spread
    shots[o + 4] = vy * FOE_SHOT + (hash8(n * 29) - 128) * 0.16 * spread
    shots[o + 5] = vz * FOE_SHOT + (hash8(n * 43) - 128) * 0.11 * spread
    shots[o + 6] = time
    shots[o + 7] = owner
    shots[o + 8] = 1
    shots[o + 9] = serial
    const d = Math.hypot(x - jets[0].x, y - jets[0].y, z - jets[0].z)
    soundAt('automatic', x, y, z)
    foeGun = Math.max(foeGun, 1 / (1 + (d / 300) ** 2))
  }

  function stepInbound(dt) {
    const sc = jetSize()
    threatT = 99
    for (const m of inbound) {
      if (!m.on) continue
      if (m.wave?.settled) m.lost = true
      const lead = m.ally?.j ?? jets[0]
      const rise = m.ally?.vz ?? riseNow
      m.t += dt
      const mine = Math.hypot(lead.vx, lead.vy, rise)
      // (it is always gaining on him, thrusters or no; but not so fast that it cannot be seen coming)
      m.s = Math.min(Math.max(p.speed * 1.2, mine) + 170, m.s + 260 * dt)
      const gx = lead.x - m.x
      const gy = lead.y - m.y
      const gz = lead.z - m.z
      const far = Math.hypot(gx, gy, gz) || 1
      if (m.ally ? !allies.includes(m.ally) : ej !== EJ_FLY) m.lost = true
      const guided = m.wave && carrier?.body.visual >= 0.35 && !air.obscured
      if (guided) m.blind = 0
      if (!drill && !m.lost && !guided && clouds.loseTrack(m, lead, dt)) {
        m.lost = true
        if (!m.ally) sound('evade')
      }
      if (!m.lost) {
        const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / far, -1, 1)
        const off = Math.acos(cosA)
        const turn = m.wave && m.t > 0.55 ? m.wave.terminalTurn : 2.8
        const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
        m.fx += (gx / far - m.fx) * k
        m.fy += (gy / far - m.fy) * k
        m.fz += (gz / far - m.fz) * k
        const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
        m.fx /= fl
        m.fy /= fl
        m.fz /= fl
        // how long until it is here, at the rate it is closing
        const closing = Math.max(50, m.s - (lead.vx * gx + lead.vy * gy + rise * gz) / far)
        const tti = far / closing
        if (!m.ally && tti < threatT) {
          threatT = tti
          threatFrom = wrapAngle(Math.atan2(-gx, gy) - lead.yaw)
        }
        if (!m.ally && tti <= ROLL_WARNING && stats.mods.roll && !has('immune') && truce <= 0 &&
            lead.stunt < 0 && lead.loop < 0 && !flight.flipping && canRoll(lead, stats.type) && career.tryRoll()) {
          startRoll(false)
          lead.assistedRoll = true
          did.autoRolls++
        }
        if (far < 7 * sc + closing * dt) {
          if (m.ally && lead.stunt >= 0 && lead.stunt <= PARRY) {
            m.lost = true
            continue
          }
          if (m.ally) {
            m.on = false
            hitAlly(m.ally, FOE_MISSILE_HIT, m.serial)
            continue
          }
          // it is here. A roll begun in the last half second throws it off (so does a loop just begun):
          // it goes by, blind, and blows up behind. Otherwise it tells.
          const rolling = lead.stunt >= 0 && lead.stunt <= PARRY
          const looping = (lead.loop >= 0 && lead.loop < 0.3) || (flight.flipping && Math.abs(flight.climbCmd) < 1.9)
          if (m.wave) m.wave.settled = true
          if (rolling || looping) {
            m.lost = true
            m.lostT = 0
            sound('evade')
            // it goes by alongside, a wing's breadth off, on whichever side it was nearer …
            const pl = Math.hypot(m.fx, m.fy) || 1
            const px = -m.fy / pl
            const py = m.fx / pl
            const sideOf = (m.x - lead.x) * px + (m.y - lead.y) * py >= 0 ? 1 : -1
            m.x = lead.x - m.fx * 17 * sc + px * sideOf * 12 * sc
            m.y = lead.y - m.fy * 17 * sc + py * sideOf * 12 * sc
            m.z = lead.z + 2.5 * sc
            m.fz *= 0.3
            // … and for a moment time all but stops, to watch it go; a missile fired now is a counter-attack
            if (looping || !lead.assistedRoll) {
              evades++
              if (!drill && (looping || lead.pilotRoll)) career.evade()
              const len = clamp(p.slowMo, 0, 3)
              if (len > 0.05) {
                slowT = len
                sound('slowmo')
              }
              counterT = len + COUNTER_OPEN
              counterFoe = foes[m.from]?.serial === m.serial ? m.from : -1
            }
          } else {
            m.on = false
            blastAt(lead.x, lead.y, lead.z, 1.1)
            did.struck++
            // (in training its warhead is a dummy: a bang and a jolt, and no more)
            if (drill) sound('hit')
            else hitPlayer(m.wave?.damage ?? FOE_MISSILE_HIT, m.fx, m.fy, 'missile', m.serial)
            continue
          }
        }
      } else {
        m.lostT += dt
        if (m.lostT > 0.7) {
          m.on = false
          blastAt(m.x, m.y, m.z, 0.9)
          continue
        }
      }
      m.puff -= dt
      if (m.puff <= 0) {
        m.puff = 0.018
        addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (1.1 + (hash8(smokeHead * 7) / 255) * 0.8) * sc, 0, 0, 0.6, 1 + (hash8(smokeHead * 5) / 255) * 0.5, 1)
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += m.fz * m.s * dt
      const ground = groundAt(m.x, m.y)
      if (m.z <= ground + 1 || m.t > 12) {
        m.on = false
        blastAt(m.x, m.y, Math.max(m.z, ground + 1))
      }
    }
  }
  /** one of the enemy's rounds strikes the player's jet: enough of them and it is lost */
  function hitPlayer(damage, vx, vy, cause, serial) {
    if (ej !== EJ_FLY || truce > 0) return
    if (!has('immune')) repairElapsed = 0
    if (cause === 'cannon' && time - lastHit < 0.14) return
    lastHit = time
    const lead = jets[0]
    impact.time = cause === 'lightning' ? -Infinity : time
    impact.bearing = Math.atan2(-vx, vy)
    impact.heavy = damage > 1
    impact.guard = has('immune') ? 'immune' : has('shield') ? 'shield' : ''
    if (cause === 'lightning') {
      air.strikeGuard = impact.guard
      air.strikeLoss = 0
    }
    effects.hit(impact.bearing)
    if (has('immune')) {
      sound('deflect')
      return
    }
    const loss = bonuses.absorb(damage, cause)
    if (cause === 'lightning') air.strikeLoss = Math.ceil(hull) - Math.ceil(Math.max(0, hull - loss))
    hull -= loss
    if (loss > 0) impact.guard = ''
    shake = Math.max(shake, 0.4)
    flash = Math.max(flash, 0.12)
    sound(loss ? 'hit' : 'deflect')
    if (!loss) return
    const side = vx * Math.cos(lead.yaw) + vy * Math.sin(lead.yaw)
    condition(lead.condition, hull, stats.hp, side > 0 ? -1 : 1)
    for (let k = 0; k < 4; k++) addDebris(lead.x, lead.y, lead.z, lead.vx * 0.6 + (hash8(k * 31 + smokeHead) - 128) * 0.4, lead.vy * 0.6 + (hash8(k * 17 + 3) - 128) * 0.4, 18 + hash8(k * 7 + 1) * 0.2, 4)
    if (hull <= 0) lostJet(cause, serial)
  }
  /** the player's jet is lost: it goes off, the pilot is thrown clear, and the tally starts again */
  function lostJet(cause, serial) {
    const lead = jets[0]
    blastAt(lead.x, lead.y, lead.z, 1.4, 'kill')
    slowT = 0
    startEject(cause, serial)
    burning = true
  }
  function clearRewards() {
    bonuses.reset()
    effects.reset()
    allies.length = 0
    for (const m of missiles) if (m.source === 'ally') m.on = false
    for (let o = 0; o < shotCount * SHOT_F; o += SHOT_F) if (shots[o + 7] === ALLY) shots[o + 6] = -1e9
  }

  function heal(amount) {
    if (amount <= 0 || hull >= stats.hp) return
    const before = Math.ceil(hull)
    hull = Math.min(stats.hp, hull + amount)
    const gained = Math.ceil(hull) - before
    condition(jets[0].condition, hull, stats.hp, 1)
    if (gained > 0) effects.heal(gained)
  }

  function inMissileRange(f) {
    const me = jets[0]
    return !f.state && f.visual >= 0.35 && Math.hypot(me.x - f.j.x, me.y - f.j.y, me.z - f.j.z) <= MISSILE_RANGE
  }

  function giveReward(all) {
    const targets = foes.flatMap((f, i) => f.state === 0 ? [i] : [])
    const available = targets.filter(i => inMissileRange(foes[i]))
    const awarded = all ? bonuses.awardAll() : [bonuses.award({
      hasRails: stats.hasRails,
      damaged: Math.ceil(hull) < stats.hp,
      ammoLow: cannon.count() * stats.volleySize < stats.ammo || rails.count() < stats.missiles,
      targets: available.length,
      canWeaken: targets.some(i => foes[i].hp > 1),
      limitedBoost: p.boostSeconds > 0,
      limitedRounds: stats.ammo > 0,
      limitedMissiles: stats.missiles > 0,
      canReload: reloadTime() > 0 && (stats.ammo > 0 || stats.missiles > 0),
      foeFire: p.foeFire, electric: air.electric > 0.05,
    })]
    const includes = id => awarded.some(effect => effect.id === id)
    effects.activate(all ? 'super' : awarded[0].id)
    for (const { ally } of awarded) if (ally) reinforce(allies, ally, jets[0], groundAt, career.wingRank)
    if (includes('repair')) heal(stats.hp)
    if (includes('supply')) rearm()
    if (includes('afterburn')) afterburner.reset()
    if (!cannon.limit() && cannon.load()) cannon.refill()
    if (!rails.limit() && rails.load()) rails.refill()
    if (includes('jam')) clearHostileFire()
    if (includes('shock')) {
      for (const i of targets) {
        const f = foes[i]
        if (f.structure) continue
        hitFoe(i, Math.floor(f.hp / 2), 'bonus')
        blastAt(f.j.x, f.j.y, f.j.z, 0.65)
      }
    }
    if (includes('salvo')) {
      const me = jets[0]
      const distance = ({ j }) => Math.hypot(me.x - j.x, me.y - j.y, me.z - j.z)
      available.sort((a, b) => distance(foes[a]) - distance(foes[b]))
      available.slice(0, 3).forEach((target, n) => launchMissile(target, n, true))
    }
  }

  function hitAlly(ally, damage, serial) {
    const { j } = ally
    ally.hitAt = time
    ally.hp = Math.max(0, ally.hp - damage)
    bonuses.setAllyHealth(ally.type, ally.hp)
    if (ally.hp > 0) {
      addDebris(j.x, j.y, j.z, j.vx * 0.5, j.vy * 0.5, 24, 4)
      return
    }
    if (!drill && !carrier && score.lives) command.victory(foes, serial, false, time)
    sites.lose(ally)
    blastAt(j.x, j.y, j.z, 1.35, 'blast')
    allies.splice(allies.indexOf(ally), 1)
  }

  function releaseTarget(i) {
    if (counterFoe === i) counterFoe = -1
    if (volleyAt === i) volley = 0
    if (lockOn === i) { lockOn = -1; lockT = 0 }
    for (const m of missiles) if (m.target === i) m.target = -1
  }

  function hitFoe(i, damage, source) {
    const f = foes[i]
    if (f.state !== 0 || !score.lives || falling()) return
    const j = f.j
    const direct = source === 'cannon' || source === 'missile'
    if (source === 'cannon' && !drill && ej === EJ_FLY) {
      score.hit()
      career.hit()
    }
    if (f.structure) {
      damageStructure(carrier, f, damage, source, { time, score, sound, soundAt, blast: blastAt })
      if (f.state) releaseTarget(i)
      if (falling()) {
        clearHostileFire()
        for (const m of missiles) m.on = false
        slowT = slowAmt = counterT = volley = prizes = 0
        century = firing = false
      }
      return
    }
    f.hp -= damage
    if (damage > 0) f.hitAt = time
    if (direct && damage && f.hp > 0) soundAt('confirm', j.x, j.y, j.z)
    for (let k = 0; k < 3; k++) addDebris(j.x, j.y, j.z, j.vx * 0.5 + (hash8(k * 31 + i) - 128) * 0.5, j.vy * 0.5 + (hash8(k * 17 + 3) - 128) * 0.5, 20 + hash8(k * 7 + 1) * 0.2, 4)
    if (f.hp > 0) return
    // shot down: it goes off, and what is left of it falls burning out of the sky
    if (f.type === 'drone') {
      f.state = 2
      f.hp = 0
      carrier.active--
      if (carrier.droneLock?.drone === f) carrier.droneLock = null
    } else sites.drop(f)
    if (source !== 'collision' && source !== 'lightning') {
      did.downed++
      if (source === 'missile') did.missileKills++
      if (!drill && ej === EJ_FLY) {
        score.credit(source)
        if (direct) career.kill(stats.type)
        else assistedKill = true
        if (direct && hull < stats.hp && career.tryHeal()) {
          did.killRepairs++
          heal(1)
        }
      }
    }
    blastAt(j.x, j.y, j.z, 1.3, 'kill')
    for (let k = 0; k < 6; k++) addDebris(j.x, j.y, j.z, j.vx * 0.4 + (hash8(k * 53 + 9) - 128) * 0.6, j.vy * 0.4 + (hash8(k * 29 + 5) - 128) * 0.6, 30 + hash8(k * 13) * 0.3, k & 1)
    releaseTarget(i)
    if (direct && p.killRewards && p.weapons && !drill && ej === EJ_FLY && !score.crossedHundred) prizes++
  }
  /** how squarely an enemy is in the lead jet's sights (1 dead ahead … −1 behind), or −2 if it cannot be locked on to at all */
  function inSights(i, range) {
    const f = foes[i]
    if (f.state !== 0 || f.visual < 0.35) return -2
    const lead = jets[0]
    const dx = f.j.x - lead.x
    const dy = f.j.y - lead.y
    const dz = (f.j.z - lead.z) * 0.6
    if (dx * dx + dy * dy + (f.j.z - lead.z) ** 2 > range * range) return -2
    const d = Math.hypot(dx, dy, dz)
    if (d < 1) return -2
    const fz = mount.fz * 0.6
    return (dx * mount.fx + dy * mount.fy + dz * fz) / (d * Math.hypot(mount.fx, mount.fy, fz))
  }
  const player = { j: null, slot: -1, incomingAt: -Infinity, type: stats.type, hp: hull, vz: 0, state: 0 }
  function trailDamage(j, type, sc) {
    const d = j.condition
    if (Math.abs(d.grade) < 2 || (time < d.smokeAt && (Math.abs(d.grade) < 3 || time < d.sparkAt))) return
    damageTrail(j, type, axes(j), time, sc, addSmoke, addDebris)
  }
  function defenseMissile(source, origin, target, wave, fan) {
    if (!wave) carrier.nextLaunch = carrier.clock + 1.15
    const dx = target.j.x - origin.x, dy = target.j.y - origin.y, dz = target.j.z - origin.z
    const distance = Math.hypot(dx, dy, dz) || 1
    const spread = wave ? fan * 0.27 : 0
    const ax = dx / distance - spread * dy / distance
    const ay = dy / distance + spread * dx / distance
    const az = wave ? 0.58 + Math.abs(spread) * 0.46 : dz / distance
    const len = wave ? Math.hypot(ax, ay, az) : 1
    Object.assign(reserveMissile(inbound), {
      wave,
      on: true, from: source.slot, serial: source.serial, ally: target === player ? null : target,
      lost: false, t: 0, lostT: 0, blind: 0, puff: 0, s: 112,
      x: origin.x, y: origin.y, z: origin.z, fx: ax / len, fy: ay / len, fz: az / len,
    })
    did.enemyMissiles++
    if (target === player) did.incomingMissiles++
    if (!wave || (fan >= 0 && fan < 1)) soundAt('foeMissile', origin.x, origin.y, origin.z)
  }

  function approachDragon() {
    const lead = player.j
    // 高空缠斗结束时，慢速机可能要连续俯冲数分钟才能进入机炮射程。
    if (campaign.practice || lead.z - carrier.body.j.z <= SHOT_SPEED * SHOT_LIFE) return
    const clearance = clamp(p.clearance, 2, 60)
    const entry = Math.max(carrier.head.z, p.altitude, groundAhead(lead, speedNow) + clearance)
    for (const jet of jets) {
      jet.z = Math.max(entry, groundAt(jet.x, jet.y) + clearance)
      jet.trailLen = 0
    }
    cam.alt = follow.alt = lead.z
    player.vz = riseNow = 0
    flight.climbCmd = flight.climbNow = 0
    flight.flipping = false
    input.diveHold = 0
  }

  function stepCarrier(dt, active, targets) {
    stepEncounter(carrier, {
      dt, time, active, targets, player, groundAt, clouds, ceiling: p.ceiling, difficulty: p.enemyDifficulty, skill: p.carrierTactics,
      dragonSkill: p.dragonTactics, span: byType[stats.type].reach * jetSize(), hit: hitPlayer,
      fire: enemyRound, launch: defenseMissile, blast: blastAt, smoke: addSmoke, sound, soundAt,
    })
    syncEncounter()
    if (carrier.stage === 'withdraw') return
    if (carrier.kind === 'zhulong' && carrier.arrival === 0) approachDragon()
    const me = pilotAt()
    const body = carrier.body
    for (const f of foes) {
      if (f.state === 2) continue
      if (time >= f.lookAt || air.obscured) {
        f.visual = air.obscured ? 0 : clouds.transmission(me, f.j)
        f.lookAt = time + 1 / 24
      }
      f.opacity = f.structure ? 1 : airframeOpacity(me, f.j)
    }
    if (body.ground) {
      if (!player.state && !has('immune')) for (const unit of foes) {
        if (unit.state || unit.type === 'emitter') continue
        const large = unit === body
        if (me.z > unit.j.z + (large ? CORE_Z : 16)) continue
        if (Math.hypot(unit.j.x - me.x, unit.j.y - me.y) > (large ? 40 : 20)) continue
        hitPlayer(large ? 4 : 2, -me.vx, -me.vy, 'collision', unit.serial)
        if (ej === EJ_FLY) {
          me.z = unit.j.z + (large ? CORE_Z + 8 : 25)
          truce = 1
        }
        break
      }
      return
    }
    if (!player.state && hullContact(body.j, me, 3)) {
      if (!has('immune')) {
        hitPlayer(3, body.j.vx - me.vx, body.j.vy - me.vy, 'collision', body.serial)
        if (ej === EJ_FLY) truce = 1
      }
      if (ej === EJ_FLY) me.z = body.j.z + (me.z >= body.j.z ? 30 : -30)
    }
  }

  function stepFoes(dt) {
    const sc = jetSize()
    const me = pilotAt()
    player.j = me
    player.vz = riseNow
    player.hp = hull
    player.hpMax = stats.hp
    player.type = stats.type
    player.state = ej === EJ_FLY && truce <= 0 && !me.away ? 0 : 1
    const opponents = player.state === 0 ? [player, ...allies] : allies
    const active = (drill ? drill === 'attack' : p.foeFire && introT > 6) && p.weapons && !has('jam')
    for (const ally of allies) ally.visual = air.obscured ? 0 : clouds.transmission(me, ally.j)
    assignWing(allies, foes)
    assignWing(foes, opponents)
    if (allies.length) flyAllies(allies, foes, {
      dt, time, speed: p.speed, groundAt, clouds, sc, player, drill, fire: alliedRound,
      lockTimes: p.lockTimes ?? lockTimes, canEngage: p.weapons && !drill, level: p.allyDifficulty, skill: p.allyTactics, targets: foes, incoming: inbound, guided: missiles, locked: -1,
    }, launchAlliedMissile)
    if (carrier) stepCarrier(dt, active && opponents.length > 0, opponents)
    else stepSquadron(dt, active, opponents, me, sc)
    foeGun *= Math.exp(-dt * 9)
    collideAircraft(sc)
    if (drill && trainingMissileWait > 0 && ej === EJ_FLY && truce <= 0) trainingMissileWait -= dt
    stepInbound(dt)
    if (ej !== EJ_FLY) truce = 5
    else if (truce > 0) truce -= dt
    if (ej === EJ_FLY) {
      const lead = jets[0]
      condition(lead.condition, hull, stats.hp, 1)
      trailDamage(lead, stats.type, sc)
    }
    for (const ally of allies) if (ally.visual >= 0.35) trailDamage(ally.j, ally.type, sc)
    if (!carrier) for (const f of foes) if (f.state === 0 && visualContact(f)) trailDamage(f.j, f.type, sc)
    trackMissile(dt)
  }

  function stepSquadron(dt, active, opponents, me, sc) {
    const enemyContext = {
      dt, time, speed: p.speed, groundAt, clouds, sc, player, drill, fire: enemyRound,
      lockTimes: p.lockTimes ?? lockTimes, canEngage: active && opponents.length > 0, level: p.enemyDifficulty, skill: p.enemyTactics,
      targets: opponents, incoming: missiles, guided: inbound, locked: lockT >= stats.lockTime ? lockOn : -1,
    }
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]
      const j = f.j
      if (f.state === 2) {
        f.t -= dt
        if (f.t <= 0) placeFoe(f, false)
        continue
      }
      if (f.state === 1) {
        if (sites.descend(f, time, dt, sc)) {
          f.state = 2
          f.t = drill ? 1.2 : 3 + (hash8(i * 19 + ((time * 10) | 0)) / 255) * 2.5
        }
        continue
      }
      const dist = Math.hypot(me.x - j.x, me.y - j.y)
      if (dist > 122) f.passing = false
      if (!f.passing && dist < 72 && Math.abs(me.z - j.z) < 42 && Math.hypot(me.vx - j.vx, me.vy - j.vy) > 85) {
        f.passing = true
        soundAt('pass', j.x, j.y, j.z)
      }
      const distant = dist > RETURN_DISTANCE
      if (distant && !drill && !air.obscured && !missiles.some((m) => m.on && m.target === i)) {
        positionFoe(f, false)
        f.brain.next = time
      }
      if (time >= f.lookAt || f.visual == null || air.obscured || drill) {
        f.visual = drill ? 1 : air.obscured ? 0 : clouds.transmission(me, f.j)
        f.lookAt = time + 1 / 32
      }
      const target = flyCombatJet(f, i, foes, opponents, enemyContext)
      f.opacity = drill ? 1 : airframeOpacity(me, j)
      if (target && (!drill || (trainingMissileWait <= 0 && !inbound.some(m => m.on)))) {
        if (drill) {
          f.missiles--
          f.launched++
          trainingMissileWait = 5
        }
        const m = reserveMissile(inbound)
        m.wave = null
        const fwd = Math.hypot(j.vx, j.vy) || 1
        m.on = true
        m.from = i
        m.serial = f.serial
        m.ally = target === player ? null : target
        m.lost = false
        m.t = 0
        m.lostT = 0
        m.blind = 0
        m.puff = 0
        m.x = j.x + (j.vx / fwd) * 8 * sc
        m.y = j.y + (j.vy / fwd) * 8 * sc
        m.z = j.z - 3 * sc
        m.fx = j.vx / fwd
        m.fy = j.vy / fwd
        m.fz = 0
        m.s = fwd
        did.enemyMissiles++
        if (!m.ally) did.incomingMissiles++
        soundAt('foeMissile', j.x, j.y, j.z)
      }

    }
  }

  function collideAircraft(sc) {
    const wide = 12 * sc
    const tall = 6.5 * sc
    const lead = jets[0]
    for (let a = 0; a < foes.length; a++) {
      const fa = foes[a]
      if (fa.state !== 0 || fa.structure) continue
      for (let b = a + 1; b < foes.length; b++) {
        const fb2 = foes[b]
        if (fb2.state !== 0 || fb2.structure || Math.abs(fa.j.z - fb2.j.z) > tall || Math.hypot(fa.j.x - fb2.j.x, fa.j.y - fb2.j.y) > wide) continue
        hitFoe(a, 99, 'collision')
        hitFoe(b, 99, 'collision')
        break
      }
      if (fa.state !== 0) continue
      // the player's too (but not in the moment he is given after getting a new one)
      if (ej === EJ_FLY && truce <= 0 && introT > 3 && !lead.away && Math.abs(fa.j.z - lead.z) < tall && Math.hypot(fa.j.x - lead.x, fa.j.y - lead.y) < wide) {
        hitFoe(a, 99, 'collision')
        if (has('immune')) hitPlayer(0, fa.j.vx - lead.vx, fa.j.vy - lead.vy, 'collision', 0)
        else if (fa.type === 'drone') hitPlayer(2, fa.j.vx - lead.vx, fa.j.vy - lead.vy, 'collision', fa.serial)
        else lostJet('collision', 0)
        break
      }
    }
  }

  function trackMissile(dt) {
    // the sights: the enemy nearest dead ahead is locked on to once it has been held there a moment,
    // and stays locked for as long as it is kept roughly in front
    if (!armed() || !stats.hasRails) { lockOn = -1; lockT = 0 } else {
      mountAt(jets[0], 0, 0, 0)
      const priority = carrier?.selected
      if (priority >= 0 && lockOn !== priority && inSights(priority, MISSILE_RANGE) > Math.cos(0.4)) {
        lockOn = priority
        lockT = 0
      }
      if (lockOn >= 0 && lockT >= stats.lockTime) {
        if (inSights(lockOn, MISSILE_RANGE) < Math.cos(0.9)) { lockOn = -1; lockT = 0 }
      } else {
        let best = -1
        let bestC = Math.cos(0.4)
        for (let i = 0; i < foes.length; i++) {
          const c = inSights(i, MISSILE_RANGE)
          if (c <= Math.cos(0.4)) continue
          const weight = c + (i === carrier?.selected ? 0.11 : foes[i].structure ? 0.003 : 0)
          if (weight > bestC) { bestC = weight; best = i }
        }
        if (best !== lockOn) { lockOn = best; lockT = 0 } else if (best >= 0) lockT += dt
        if (best >= 0 && has('lock')) lockT = stats.lockTime
      }
    }
  }
  function fireRound(j, origin, axis, direction, dt, offset, sideSpeed, spread, damage) {
    if (!drill && ej === EJ_FLY) score.shot()
    const o = reserveRound()
    const n = shotSerial++ * 7 + ((time * 60) | 0)
    shots[o] = origin.x - j.vx * (dt - offset)
    shots[o + 1] = origin.y - j.vy * (dt - offset)
    shots[o + 2] = origin.z - riseNow * (dt - offset)
    shots[o + 3] = direction.fx * SHOT_SPEED + axis.rx * sideSpeed + j.vx + (hash8(n * 13) - 128) * spread
    shots[o + 4] = direction.fy * SHOT_SPEED + axis.ry * sideSpeed + j.vy + (hash8(n * 29) - 128) * spread
    shots[o + 5] = direction.fz * SHOT_SPEED + axis.rz * sideSpeed + riseNow + (hash8(n * 43) - 128) * spread
    shots[o + 6] = time - dt + offset
    shots[o + 7] = PLAYER
    shots[o + 8] = damage
    shots[o + 9] = 0
  }

  function playerBarrel(j, origin, axis, direction, dt, offset, spread, damage) {
    const n = shotSerial * 7 + ((time * 60) | 0)
    fireRound(j, origin, axis, direction, dt, offset, 0, spread, damage)
    if (has('spread')) {
      for (const side of [-1, 1]) fireRound(j, origin, axis, direction, dt, offset, side * 36, spread, damage)
    }
    const c = caseHead * CASE_F
    const out = (caseHead & 1 ? -1 : 1) * (22 + (hash8(n * 17) / 255) * 30)
    const sc = jetSize()
    cases[c] = origin.x - direction.fx * 2 * sc
    cases[c + 1] = origin.y - direction.fy * 2 * sc
    cases[c + 2] = origin.z - 0.5 * sc
    cases[c + 3] = j.vx * 0.86 + axis.rx * out
    cases[c + 4] = j.vy * 0.86 + axis.ry * out
    cases[c + 5] = riseNow * 0.8 + 10 - (hash8(n * 31) / 255) * 26
    cases[c + 6] = time
    caseHead = (caseHead + 1) % CASE_N
  }

  function stepWeapons(dt) {
    const sc = jetSize()
    const lead = jets[0]
    if (lead.turrets.length) {
      const bomber = { j: lead, turrets: lead.turrets, wob: 0, serial: 0, mods: stats.mods }
      const ax = axes(lead)
      stepTurrets(bomber, ax, armed() && carrier?.kind !== 'zhulong' ? foes : [], sc, dt, defensiveRound, defensiveFire)
    }
    const loadStep = has('reload') ? dt * 4 : dt
    if (bombs.remaining || bombs.airborne.length || bombs.result) bombs.step(dt, loadStep, foes, { did, hit: hitFoe, blast: blastAt, sound })
    const rate = has('rapid') ? RAPID_RATE : stats.gunRate
    if (gunRate !== rate) {
      gunDue *= gunRate / rate
      gunRate = rate
    }
    if (missileWait > 0) missileWait -= dt
    // reloading: the seconds go by, and then it is full again
    if (cannon.step(loadStep)) sound('reload')
    if (rails.step(loadStep)) sound('reload')
    // the cannon: rounds at a steady rate for as long as the trigger is held and there are any left
    if (shooting()) {
      const j = jets[0]
      const interval = 1 / gunRate
      const spread = has('precision') ? 0 : 0.05 * stats.mods.spread
      const damage = has('power') ? 2 : 1
      const solution = p.aimAssist > 0 && gunDue < dt ? solveCannon() : null
      const axis = axes(j)
      const direction = solution?.aim ?? axis
      const convergence = solution?.aim ? Math.max(60, solution.time * SHOT_SPEED) : GUN_MEET
      while (gunDue < dt - 1e-9 && !cannon.load()) {
        const offset = gunDue
        gunDue += interval
        const round = (x, y, z, fx, fy, fz) => {
          playerBarrel(j, { x, y, z }, axis, { fx, fy, fz }, dt, offset, spread, damage)
        }
        if (j.turrets.length) fireForward(j, j.turrets, axis, sc, direction, convergence, round)
        else fireFixed(j, stats.gun, axis, sc, direction, convergence, time - dt + offset, round)
        lastRound = time - dt + offset
        did.rounds += stats.volleySize
        cannon.fire(reloadTime())
        if (cannon.load()) sound('empty')
      }
    }
    triggerTap = false
    gunDue = Math.max(0, gunDue - dt)
    firingGrid.prepare(foes, shotCount, sc, dt)
    let start = 0, removed = 0
    for (let i = 0; i < shotCount; i++) {
      const o = i * SHOT_F
      const age = time - shots[o + 6]
      if (age >= SHOT_LIFE + dt) {
        if (removed && start < i) shots.copyWithin((start - removed) * SHOT_F, start * SHOT_F, o)
        start = i + 1
        removed++
        continue
      }
      if (age <= 0) continue
      const delta = Math.min(dt, age) - Math.max(0, age - SHOT_LIFE)
      const fromX = shots[o], fromY = shots[o + 1]
      shots[o] += shots[o + 3] * delta
      shots[o + 1] += shots[o + 4] * delta
      shots[o + 2] += shots[o + 5] * delta
      const owner = shots[o + 7]
      if (owner === ENEMY) {
        const ally = allies.find((a) => roundHits(shots, o, a.j, a.vz, delta, sc, a.type, axes))
        if (ally) {
          hitAlly(ally, 1, shots[o + 9])
          shots[o + 6] = -1e9
          continue
        }
        const lead = jets[0]
        const hitbox = stats.type === 'fighter' ? 'player' : stats.type
        if (ej === EJ_FLY && !lead.away && lead.stunt < 0 && roundHits(shots, o, lead, riseNow, delta, sc, hitbox, axes)) {
          shots[o + 6] = -1e9
          hitPlayer(1, shots[o + 3], shots[o + 4], 'cannon', shots[o + 9])
          continue
        }
      } else if (owner === PLAYER || owner === ALLY) {
        let mask = firingGrid.candidates(fromX, fromY, shots[o], shots[o + 1])
        while (mask) {
          const n = 31 - Math.clz32(mask & -mask)
          mask &= mask - 1
          const f = foes[n]
          if ((f.state && f.type !== 'carrier') || !roundHits(shots, o, f.j, f.vz, delta, sc, f.type, axes)) continue
          if (f.state === 3) {
            if (owner === PLAYER && carrier.clock - carrier.ripple > 0.18) {
              const side = (shots[o] - f.j.x) * Math.cos(f.j.yaw) + (shots[o + 1] - f.j.y) * Math.sin(f.j.yaw)
              if (!carrier.nodes[shieldZone(side)].hp) continue
              carrier.rippleX = side
              carrier.ripple = carrier.clock
              soundAt('deflect', shots[o], shots[o + 1], shots[o + 2])
            }
            continue
          }
          hitFoe(n, shots[o + 8], owner === ALLY ? 'ally' : 'cannon')
          shots[o + 6] = -1e9
          break
        }
        if (shots[o + 6] < 0) continue
      }
      const at = world.at(shots[o], shots[o + 1])
      if (shots[o + 2] <= heightMap[at]) {
        // it strikes: a spurt of water, or of dust
        addSmoke(shots[o], shots[o + 1], heightMap[at] + 1, (1.2 + (hash8(i * 7) / 255)) * sc, 0, 0, matMap[at] < 4 ? 0.7 : 0.5, 0.45, matMap[at] < 4 ? 1 : 0)
        shots[o + 6] = -1e9
      }
    }
    if (removed && start < shotCount) shots.copyWithin((start - removed) * SHOT_F, start * SHOT_F, shotCount * SHOT_F)
    shotCount -= removed
    for (let i = 0; i < CASE_N; i++) {
      const o = i * CASE_F
      const age = time - cases[o + 6]
      if (age < 0 || age > CASE_LIFE) continue
      // falling: the air slows it, and the ground or the sea ends it (with a little splash, on the sea)
      cases[o + 5] -= 120 * dt
      cases[o + 3] *= Math.exp(-dt * 0.9)
      cases[o + 4] *= Math.exp(-dt * 0.9)
      cases[o] += cases[o + 3] * dt
      cases[o + 1] += cases[o + 4] * dt
      cases[o + 2] += cases[o + 5] * dt
      const at = world.at(cases[o], cases[o + 1])
      if (cases[o + 2] <= heightMap[at]) {
        if (matMap[at] < 4) addSmoke(cases[o], cases[o + 1], heightMap[at] + 1, 0.8 * sc + 0.4, 0, 0, 0.6, 0.35, 1)
        cases[o + 6] = -1e9
      }
    }
    for (const m of missiles) {
      if (!m.on) continue
      m.t += dt
      const burn = m.t - (m.sure ? 0.04 : MISSILE_DROP)
      if (burn < 0) m.drop -= 110 * dt // let go: it falls away from the wing, still flying with the jet
      else {
        if (!m.lit) {
          // its motor lights: a flash and a burst of smoke, and it begins to pull away
          m.lit = true
          if (m.source === 'ally') soundAt('foeMissile', m.x, m.y, m.z)
          else sound('missile')
          for (let k = 0; k < 4; k++) addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (2 + k * 0.7) * sc, (hash8(k * 13 + smokeHead) - 128) * 0.1, (hash8(k * 29 + smokeHead) - 128) * 0.1, 0.7, 1 + k * 0.2, 1)
        }
        // the thrust builds over a moment, then it is gathering speed all the time the motor burns;
        // after that it coasts, and the air slows it a little
        // (one of a counter-attack is quicker off the rail, faster, and burns until it is there)
        const up = clamp(burn / (m.sure ? MISSILE_RAMP * 0.4 : MISSILE_RAMP), 0, 1)
        const top = p.speed + MISSILE_TOP + (m.sure ? 140 : 0)
        if (burn < MISSILE_BURN || m.sure) m.s = Math.min(top, m.s + MISSILE_PUSH * (m.sure ? 1.7 : 1) * up * up * (3 - 2 * up) * dt)
        else m.s *= Math.exp(-dt * 0.25)
        m.drop *= Math.exp(-dt * 4) // (and it stops dropping as it gets going)
        // one that has a target turns after it: at where it will be, by the time the missile is there
        const f = m.target >= 0 ? foes[m.target] : null
        if (f && f.state === 0 && (drill || m.sure || !clouds.loseTrack(m, f.j, dt))) {
          const gx = f.j.x - m.x
          const gy = f.j.y - m.y
          const gz = f.j.z - m.z
          const far = Math.hypot(gx, gy, gz)
          if (!m.sure && f.mods.roll) {
            const closing = m.s - (f.j.vx * gx + f.j.vy * gy + f.vz * gz) / Math.max(1, far)
            command.defend(f, far / Math.max(50, closing))
          }
          const tgo = Math.min(1.2, far / Math.max(60, m.s))
          const ax = gx + f.j.vx * tgo
          const ay = gy + f.j.vy * tgo
          const al = Math.hypot(ax, ay, gz) || 1
          const cosA = clamp((m.fx * ax + m.fy * ay + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          // (a counter-attack's holds its fan for a moment, then comes round as hard as it has to)
          const turn = m.sure ? 1.2 + 11 * clamp((burn - 0.16) / 0.45, 0, 1) : MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (ax / al - m.fx) * k
          m.fy += (ay / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl
          m.fy /= fl
          m.fz /= fl
          if (far < 9 * sc + m.s * dt) {
            if (!m.sure && f.j.stunt >= 0 && f.j.stunt <= PARRY) {
              m.target = -1
              continue
            }
            m.on = false
            // (the missiles of a counter-attack all tell, one after another: the last is the end of him)
            if (!f.structure && m.sure && missiles.some((o) => o !== m && o.on && o.sure && o.target === m.target)) {
              blastAt(f.j.x, f.j.y, f.j.z, 0.8)
              hitFoe(m.target, 0, 'bonus')
            } else if (m.sure && f.ground) {
              hitFoe(m.target, counterDamage(m.releaseSpeed, carrier.skill), 'counter')
            } else hitFoe(m.target, 99, m.source)
            continue
          }
        } else if (m.target >= 0) m.target = -1
        m.puff -= dt
        if (m.puff <= 0 && (burn < MISSILE_BURN || m.sure)) {
          m.puff = 0.016
          addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (1.1 + (hash8(smokeHead * 7) / 255) * 0.8) * sc, 0, 0, 0.6, 1.1 + (hash8(smokeHead * 5) / 255) * 0.5, 1)
        }
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += (m.fz * m.s + m.drop) * dt
      const ground = groundAt(m.x, m.y)
      if (m.z <= ground + 1 || m.t > (m.target >= 0 ? 9 : 3.4)) {
        m.on = false
        blastAt(m.x, m.y, Math.max(m.z, ground + 1))
      }
    }
    for (const b of blasts) {
      if (!b.on) continue
      b.t += dt
      // (smoke hangs where one went off over land)
      if (!b.wet && b.t < 0.9 && ((b.t * 30) | 0) % 3 === 0) addSmoke(b.x + (hash8(smokeHead * 13) - 128) * 0.04, b.y + (hash8(smokeHead * 29) - 128) * 0.04, b.z + 2, 2.4 * jetSize() + 1.5, 0, 0, 0.6, 1.6, 2)
      if (b.t > 1.5) b.on = false
    }
  }
  /** how hard a jet is tearing at the water under it: 0 unless it is low over the sea */
  function wakeOf(j) {
    if (j.away) return 0
    const at = world.at(j.x, j.y)
    if (matMap[at] >= 4) return 0
    const low = (WAKE_REACH - (j.z - heightMap[at])) / (WAKE_REACH - 7)
    return clamp(low, 0, 1) * clamp(Math.hypot(j.vx, j.vy) / 50, 0, 1) * clamp(p.wake, 0, 2)
  }
  function stepWake(dt) {
    const sc = jetSize()
    let lead = 0
    let moved = 0
    for (let n = 0; n < jets.length; n++) {
      const j = jets[n]
      const s = wakeOf(j)
      if (n === 0) { lead = s; moved = Math.hypot(j.vx, j.vy) * dt }
      if (s < 0.03) continue
      const sp = Math.hypot(j.vx, j.vy) || 1
      const fx = j.vx / sp
      const fy = j.vy / sp
      // spray, thrown up and out behind it
      sprayDue -= dt * (40 + 70 * s)
      while (sprayDue <= 0) {
        sprayDue += 1
        const k = smokeHead
        const side = k & 1 ? 1 : -1
        const out = (20 + (hash8(k * 13 + 3) / 255) * 90) * side
        const back = (4 + (hash8(k * 29 + 7) / 255) * 12) * sc
        addSmoke(
          j.x - fx * back - fy * out * 0.03, j.y - fy * back + fx * out * 0.03, groundAt(j.x - fx * back, j.y - fy * back) + 1 + (hash8(k * 3 + 11) / 255) * 3 * sc,
          (1.4 + (hash8(k * 7 + 1) / 255) * 2) * sc * (0.7 + 0.5 * s), -fy * out - fx * sp * 0.25, fx * out - fy * sp * 0.25,
          0.62 * s, 0.5 + (hash8(k * 5 + 9) / 255) * 0.6, 1,
        )
      }
    }
    // the lead jet's foam: a mark every few px it flies (the others only throw spray)
    if (lead >= 0.03) {
      wakeDue -= moved
      if (wakeDue <= 0) {
        wakeDue = 2.4
        const j = jets[0]
        const sp = Math.hypot(j.vx, j.vy) || 1
        const o = wakeHead * WAKE_F
        wake[o] = j.x - (j.vx / sp) * 6 * sc
        wake[o + 1] = j.y - (j.vy / sp) * 6 * sc
        wake[o + 2] = time
        wake[o + 3] = lead
        wake[o + 4] = -j.vy / sp
        wake[o + 5] = j.vx / sp
        wakeHead = (wakeHead + 1) % WAKE_N
      }
    }
    spray += (lead - spray) * (1 - Math.exp(-dt * 6))
    if (spray < 0.002) spray = 0
  }
  /** the pilot leaves the jet */
  function startEject(cause, serial) {
    maneuver = null
    rollBuffer = 0
    if (!drill) {
      const source = carrier && serial ? foes.find(f => f.serial === serial) : null
      const killer = carrier ? source && { type: source.type, label: source.label, serial } : command.victory(foes, serial, true, time)
      score.reset(stats.type, cause, killer)
      career.resetWindow()
      prizes = 0
      century = assistedKill = false
    }
    effects.reset()
    bonuses.resetPilot()
    const old = jets[0]
    if (score.lives) {
      const next = drill ? byType.fighter : byType[p.playerType] ?? chooseAircraft(aircraft)
      stats = equip(next.type, drill)
      hull = stats.hp
      rearm()
    } else {
      hull = 0
      firing = false
    }
    lastHit = -Infinity
    repairElapsed = 0
    counterT = 0
    volley = 0
    missileWait = 0
    lockOn = -1
    lockT = 0
    ej = EJ_ROCKET
    ejT = 0
    ejAt = 0
    ejHead = old.yaw
    sound('eject')
    seatOf(old)
    pilot.x = seat.x
    pilot.y = seat.y
    pilot.z = seat.z
    pilot.vx = old.vx * 0.5
    pilot.vy = old.vy * 0.5
    pilot.vz = 118
    pilot.swing = 0
    pilot.swingV = 0
    chute.on = false
    chute.free = false
    // the canopy goes first, tumbling away behind
    addDebris(seat.x, seat.y, seat.z + 2, old.vx * 0.3, old.vy * 0.3, 76, 2)
    old.glass = false
    old.lid = 0
    wreck = old
    wreckVz = Math.min(flight.climbV, -34)
    burning = false
    // a new jet is already on its way; it takes its place in the scene once the parachute is open
    const fresh = makeJet(old.x + N * 2, old.y, old.z, old.yaw, rolls)
    configurePlayer(fresh)
    fresh.away = true
    fresh.lid = 1
    jets[0] = fresh
    afterburner.reset()
    boost = 0
    kick = 0
    handed = 0
    flight.flipping = false
    flight.climbCmd = 0
    flight.climbNow = 0
    input.diveHold = 0
    syncGhost()
  }
  function openChute() {
    ej = EJ_CHUTE
    ejAt = ejT
    chute.on = true
    chute.free = false
    chute.open = 0
    chute.t = 0
    pilot.swingV = 2.6
    meetT = ejT + MEET
    sound('chute')
    // the seat falls away
    addDebris(pilot.x, pilot.y, pilot.z - 2, pilot.vx * 0.8, pilot.vy * 0.8, pilot.vz - 24, 3)
  }
  /** how far above the pilot the hem of his open parachute is, px in the world */
  const hemAbove = () => ((PILOT_RISER[2] - PILOT_PIVOT[2]) * PILOT_SIZE + LINES * CHUTE) * jetSize()
  function cutChute() {
    ej = EJ_DROP
    ejAt = ejT
    seatOf(jets[0])
    dropZ = pilot.z - seat.z
    chute.free = true
    chute.t = 0
    chute.x = pilot.x
    chute.y = pilot.y
    chute.z = pilot.z + hemAbove()
    chute.vx = pilot.vx
    chute.vy = pilot.vy
    chute.vz = 4
  }
  /** how fast the new jet is flying as he lands in it, px per second: it never stops for him */
  const catchSpeed = () => Math.max(DRIFT + 12, stats.speed * 0.5)
  /**
   * How far behind him the new jet's seat is, tau seconds before he lands in it. It comes in
   * fast and eases off the throttle all the way, so that it is at its slowest (and neither
   * slowing nor gathering speed) as it passes under him.
   */
  function gapBehind(tau) {
    const ease = (Math.max(stats.speed * 1.15, catchSpeed() + 20) - catchSpeed()) / (MEET * MEET)
    return (catchSpeed() - DRIFT) * tau + (ease * tau * tau * tau) / 3
  }
  /** the jet he left meets the ground */
  function explode(x, y, ground, vx, vy) {
    boom.on = true
    boom.wet = sites.mark(x, y, ground, time, stats.type === 'bomber' ? 1.3 : 1)
    sound(boom.wet ? 'splash' : 'explosion')
    boom.t = 0
    boom.x = x
    boom.y = y
    boom.z = ground
    boom.puff = 0
    shake = 1
    flash = 1
    wreck = null
    for (let i = 0; i < 14; i++) {
      const a = (hash8(i * 37 + 11) / 255) * Math.PI * 2
      const out = 16 + (hash8(i * 53 + 5) / 255) * 60
      addDebris(x, y, ground + 2, Math.sin(a) * out + vx * 0.3, -Math.cos(a) * out + vy * 0.3, 46 + (hash8(i * 71 + 3) / 255) * 110, i % 3 === 0 ? 1 : 0)
    }
    // and a shower of sparks, thrown higher and farther, that burn out in the air
    const sparks = Math.round(30 * clamp(p.flash, 0, 1))
    for (let i = 0; i < sparks; i++) {
      const a = (hash8(i * 59 + 17) / 255) * Math.PI * 2
      const out = 20 + (hash8(i * 31 + 9) / 255) * 110
      addDebris(x, y, ground + 3, Math.sin(a) * out + vx * 0.4, -Math.cos(a) * out + vy * 0.4, 70 + (hash8(i * 43 + 21) / 255) * 150, 4)
    }
  }

  /** everything left in the air by a crash, whatever the pilot is doing */
  function stepWreckage(dt) {
    if (shake > 0) {
      shake *= Math.exp(-dt * 4.5)
      if (shake < 0.02) shake = 0
    }
    if (flash > 0) {
      flash *= Math.exp(-dt * 9)
      if (flash < 0.01) flash = 0
    }
    if (wreck) {
      // pilotless, it noses over and keeps going
      wreckVz -= 70 * dt
      wreck.x += wreck.vx * dt
      wreck.y += wreck.vy * dt
      wreck.z += wreckVz * dt
      wreck.pitch += (-0.95 - wreck.pitch) * (1 - Math.exp(-dt * 2.6))
      wreck.roll += (burning ? 3 : 1.3) * dt
      if (burning && ((time * 40) | 0) % 2 === 0) {
        addSmoke(wreck.x, wreck.y, wreck.z, 2 * jetSize() + 1, 0, 0, 0.8, 1.4, 2)
        if (smokeHead % 3 === 0) addDebris(wreck.x, wreck.y, wreck.z, wreck.vx * 0.3, wreck.vy * 0.3, wreckVz + 16, 4)
      }
      const ground = groundAt(wreck.x, wreck.y)
      if (wreck.z <= ground + 1.5) explode(wreck.x, wreck.y, ground, wreck.vx, wreck.vy)
    }
    if (boom.on) {
      boom.t += dt
      // black smoke pours from the wreck for a while (steam, where it went into the sea)
      boom.puff -= dt
      if (boom.t < 5 && boom.puff <= 0) {
        boom.puff = 0.045 + boom.t * 0.022
        const n = smokeHead
        addSmoke(
          boom.x + (hash8(n * 13 + 1) - 128) * 0.05, boom.y + (hash8(n * 29 + 7) - 128) * 0.05, boom.z + 2,
          3 + (hash8(n * 7) / 255) * 3, (hash8(n * 17 + 3) - 128) * 0.03, (hash8(n * 19 + 9) - 128) * 0.03,
          boom.wet ? 0.5 : 0.82, 2.2 + (hash8(n * 5) / 255) * 1.4, boom.wet ? 1 : 2,
        )
      }
      if (boom.t > 7) boom.on = false
    }
    for (let i = 0; i < DEBRIS_N; i++) {
      const o = i * DEBRIS_F
      if (debris[o + 6] < 0) continue
      debris[o + 5] -= 150 * dt
      debris[o] += debris[o + 3] * dt
      debris[o + 1] += debris[o + 4] * dt
      debris[o + 2] += debris[o + 5] * dt
      const age = time - debris[o + 6]
      // a burning piece leaves a thread of smoke
      if (debris[o + 7] === 1 && ((age * 30) | 0) % 2 === 0) addSmoke(debris[o], debris[o + 1], debris[o + 2], 1.1, 0, 0, 0.5, 0.5, 2)
      // (a spark burns out in a second or so, each in its own time)
      const life = debris[o + 7] === 4 ? 0.7 + (hash8(i * 67 + 5) / 255) * 0.9 : 4
      const down = age > 0.15 && debris[o + 2] <= groundAt(debris[o], debris[o + 1])
      // (a piece that falls in the sea makes its own small splash)
      if (down && debris[o + 7] !== 4 && matMap[world.at(debris[o], debris[o + 1])] < 4) {
        addSmoke(debris[o], debris[o + 1], debris[o + 2] + 1, 1.6 * jetSize() + 0.8, 0, 0, 0.75, 0.55, 1)
        addSmoke(debris[o], debris[o + 1], debris[o + 2] + 4, 1.1 * jetSize() + 0.5, 0, 0, 0.6, 0.4, 1)
      }
      if (age > life || down) debris[o + 6] = -1
    }
    if (chute.on && chute.free) {
      // let go, the parachute lifts a little, tips, and drifts off down the wind, slowly folding
      chute.t += dt
      const fx = Math.sin(ejHead)
      const fy = -Math.cos(ejHead)
      const k = 1 - Math.exp(-dt * 0.9)
      chute.vx += (-fx * 8 + -fy * 15 - chute.vx) * k
      chute.vy += (-fy * 8 + fx * 15 - chute.vy) * k
      chute.vz += (10 - chute.t * 4.5 - chute.vz) * (1 - Math.exp(-dt * 1.6))
      chute.x += chute.vx * dt
      chute.y += chute.vy * dt
      chute.z += chute.vz * dt
      if (chute.t > 5.2) chute.on = false
    }
  }

  /** the pilot out of the jet: up on the seat's rocket, down under the parachute, into the new jet */
  function stepEject(dt) {
    ejT += dt
    const sc = jetSize()
    const fx = Math.sin(ejHead)
    const fy = -Math.cos(ejHead)
    const nj = jets[0]
    if (ej === EJ_ROCKET) {
      // the seat's rocket: a hard shove for a quarter of a second, then he coasts to the top
      const burning = ejT < 0.26
      pilot.vz += (burning ? 70 : -215) * dt
      const k = 1 - Math.exp(-dt * 1.5)
      pilot.vx += (fx * DRIFT - pilot.vx) * k
      pilot.vy += (fy * DRIFT - pilot.vy) * k
      pilot.x += pilot.vx * dt
      pilot.y += pilot.vy * dt
      pilot.z += pilot.vz * dt
      if (ejT < 0.46) {
        const n = smokeHead
        addSmoke(pilot.x, pilot.y, pilot.z - 4 * sc, (1.5 + (hash8(n * 7 + 1) / 255) * 1.3) * sc, (hash8(n * 11) - 128) * 0.04, (hash8(n * 23) - 128) * 0.04, 0.78, 0.8 + (hash8(n * 3) / 255) * 0.6, 1)
      }
      if (!burning && pilot.vz < 30) openChute()
    } else {
      // Under the parachute he comes down slowly, swinging, carried along a little; the new jet
      // closes from behind and below, easing off, and passes under him without stopping. He lets
      // go a moment before it is there and falls into its open cockpit as it goes by.
      const tau = meetT - ejT // seconds until he lands (negative once he has)
      if (!score.lives) {
        chute.open = Math.min(1, chute.open + dt / 0.55)
        pilot.vz *= Math.exp(-dt * 5)
        pilot.z += pilot.vz * dt
        pilot.x += pilot.vx * dt
        pilot.y += pilot.vy * dt
        return
      }
      if (tau <= 1.7 && tau + dt > 1.7) sound('flyby') // (the roar of the jet coming in swells as it arrives)
      if (tau <= 2.3 && tau + dt > 2.3) sound('radioIn') // (its pilot, on the radio)
      const hanging = ej === EJ_CHUTE
      const k = 1 - Math.exp(-dt * 2)
      if (tau > 0) {
        pilot.vx += (fx * DRIFT - pilot.vx) * k
        pilot.vy += (fy * DRIFT - pilot.vy) * k
        pilot.x += pilot.vx * dt
        pilot.y += pilot.vy * dt
      }
      if (hanging) {
        const ahead = groundAt(pilot.x + fx * 30, pilot.y + fy * 30)
        const sink = pilot.z > ahead + 44 * sc + 16 ? -SINK : 8 // (never down into a hillside)
        pilot.vz += (sink - pilot.vz) * (1 - Math.exp(-dt * 3.5))
        pilot.z += pilot.vz * dt
        hangZ = pilot.z
        chute.open = Math.min(1, chute.open + dt / 0.55)
        pilot.swingV += (-pilot.swing * 16 - pilot.swingV * 1.1) * dt
        pilot.swing += pilot.swingV * dt
      } else {
        hangZ += pilot.vz * dt // (the jet keeps to the line it was flying when he let go)
        pilot.swing *= Math.exp(-dt * 9)
      }
      const first = nj.away
      const ox = nj.x
      const oy = nj.y
      const oz = nj.z
      nj.away = false
      nj.yaw = ejHead
      nj.yawRate = 0
      nj.roll = 0
      if (tau > 0) {
        // the new jet, on its way in: a little nose up, levelling as it arrives
        const lift = clamp(tau / 1.6, 0, 1)
        nj.pitch = 0.13 * lift * lift * (3 - 2 * lift)
        seatOf(nj)
        const sx = seat.x - nj.x
        const sy = seat.y - nj.y
        const sz = seat.z - nj.z
        const behind = gapBehind(tau)
        const below = (10 + 30 * Math.pow(clamp(tau / MEET, 0, 1), 1.5)) * sc
        nj.x = pilot.x - fx * behind - sx
        nj.y = pilot.y - fy * behind - sy
        nj.z = hangZ - below - sz
        if (first) {
          nj.trailLen = 0
          nj.lastTrailX = nj.x
          nj.lastTrailY = nj.y
          nj.vx = fx * (DRIFT + (gapBehind(tau + 0.01) - behind) / 0.01)
          nj.vy = fy * (DRIFT + (gapBehind(tau + 0.01) - behind) / 0.01)
          riseV = pilot.vz
        } else if (dt > 0) {
          nj.vx = (nj.x - ox) / dt
          nj.vy = (nj.y - oy) / dt
          riseV = (nj.z - oz) / dt
        }
        ejSpeed = Math.hypot(nj.vx, nj.vy)
        if (hanging && tau <= FALL) cutChute()
        if (ej === EJ_DROP) {
          // falling, faster and faster, onto the seat as it comes under him
          seatOf(nj)
          const u = clamp(1 - tau / FALL, 0, 1)
          pilot.z = seat.z + dropZ * (1 - u * u)
        }
      } else {
        // he is in: the jet flies on with him, opening up again as gently as it eased off, and
        // levels out; the canopy comes down over him
        if (ej === EJ_DROP) {
          ej = EJ_SEAL
          ejAt = ejT
          sound('seat')
        }
        const since = ejT - ejAt
        if (since >= 0.4 && since - dt < 0.4) sound('radioOut')
        const open = clamp(since / 0.5, 0, 1)
        ejSpeed += (stats.speed - ejSpeed) * (1 - Math.exp(-dt * 1.5 * open * open * (3 - 2 * open)))
        nj.vx = fx * ejSpeed
        nj.vy = fy * ejSpeed
        nj.x += nj.vx * dt
        nj.y += nj.vy * dt
        riseV *= Math.exp(-dt * 5)
        nj.z += riseV * dt
        nj.pitch += (0 - nj.pitch) * (1 - Math.exp(-dt * 6))
        seatOf(nj)
        pilot.x = seat.x
        pilot.y = seat.y
        pilot.z = seat.z
        pilot.vx = nj.vx
        pilot.vy = nj.vy
        const u = clamp((since - 0.12) / 0.6, 0, 1)
        if (u > 0 && nj.lid === 1) sound('canopy')
        nj.lid = u > 0 ? Math.min(0.999, 1 - u * u * (3 - 2 * u)) : 1
        if (u >= 1) {
          // sealed in: the jet is his to fly again, and the thrusters push it away
          nj.lid = 0
          ej = EJ_FLY
          speedEase = ejSpeed / Math.max(1, stats.speed)
          kick = 1
          flight.climbV = 0
          flight.climbTilt = 0
          floorS = 0
          safeT = 1.4
          sound('kick')
        }
      }
      // the camera goes over to the jet as it arrives
      const h = clamp(1 - tau / HANDOVER, 0, 1)
      handed = h * h * (3 - 2 * h)
    }
    syncGhost()
  }

  // ── crash and ejection: how it is drawn. Each piece is placed in the world and drawn facing
  // the camera, at the size of the jet's own pixels, behind the same hills and clouds as a jet.

  let worldLayer = null

  /** a filled box */
  function box(x0, y0, x1, y1, col, V) {
    if (worldLayer) {
      const left = Math.max(x0, colLo), right = Math.min(x1, colHi)
      if (left >= right) return
      const bottom = Math.min(y1, rowHi)
      for (let y = Math.max(y0, rowLo); y < bottom; y++) {
        const at = y * W
        if (right - left > 6) fb.fill(col, at + left, at + right)
        else for (let i = at + left; i < at + right; i++) fb[i] = col
        worldLayer.span(left, right, y, V - 1)
      }
      return
    }
    if (x0 < 0) x0 = 0
    if (y0 < 0) y0 = 0
    if (x1 > W) x1 = W
    if (y1 > H) y1 = H
    for (let y = y0; y < y1; y++) {
      let o = y * W + x0
      for (let x = x0; x < x1; x++, o++) {
        if (zbuf[o] < V - 1) continue
        fb[o] = col
      }
    }
  }
  /** a disc; k is its strength out of 256, and ragged breaks its edge up into pixels */
  function ball(cx, cy, r, col, V, k, ragged) {
    if (r < 0.5 || k <= 0) return
    const x0 = Math.max(worldLayer ? colLo : 0, Math.ceil(cx - r))
    const x1 = Math.min((worldLayer ? colHi : W) - 1, Math.floor(cx + r))
    if (x0 > x1) return
    if (worldLayer && r >= 5 && worldLayer.burst(cx, cy, r, col, V - 1, k, ragged)) return
    const y0 = Math.max(worldLayer ? rowLo : 0, Math.ceil(cy - r))
    const y1 = Math.min((worldLayer ? rowHi : H) - 1, Math.floor(cy + r))
    const inv = 1 / (r * r)
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) * (y - cy)
      let start = 0, end = -1
      if (worldLayer && r > 8) {
        const reach = Math.sqrt(Math.max(0, (ragged ? 0.6 : 1) * r * r - dy))
        if (reach > 3) {
          start = Math.max(x0, Math.ceil(cx - reach))
          end = Math.min(x1, Math.floor(cx + reach))
          if (end >= start) {
            const row = y * W
            if (k >= 256) fb.fill(col, row + start, row + end + 1)
            else for (let i = row + start; i <= row + end; i++) fb[i] = blend(fb[i], col, k)
            worldLayer.span(start, end + 1, y, V - 1)
          }
        }
      }
      for (let x = x0; x <= x1; x++) {
        if (x === start && end >= start) {
          x = end
          continue
        }
        const d2 = ((x - cx) * (x - cx) + dy) * inv
        if (d2 > 1) continue
        const at = y * W + x
        if (zbuf[at] < V - 1) continue
        if (ragged && d2 > 0.6 && BAYER[((y & 3) << 2) | (x & 3)] < (d2 - 0.6) * 40) continue
        fb[at] = k >= 256 ? col : blend(fb[at], col, k)
        worldLayer?.pixel(x, y, V - 1)
      }
    }
  }
  /** a line one pixel wide */
  function thread(xa, ya, xb, yb, col, V, k) {
    const left = worldLayer ? colLo : 0, right = worldLayer ? colHi : W
    const top = worldLayer ? rowLo : 0, bottom = worldLayer ? rowHi : H
    if (Math.max(xa, xb) < left - 0.5 || Math.min(xa, xb) >= right - 0.5 ||
        Math.max(ya, yb) < top - 0.5 || Math.min(ya, yb) >= bottom - 0.5) return
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya))))
    for (let i = 0; i <= n; i++) {
      const x = Math.round(xa + ((xb - xa) * i) / n)
      const y = Math.round(ya + ((yb - ya) * i) / n)
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const at = y * W + x
      if (zbuf[at] < V - 1) continue
      fb[at] = k >= 256 ? col : blend(fb[at], col, k)
      worldLayer?.pixel(x, y, V - 1)
    }
  }
  // The pilot and his seat are voxel models, turned the way they face and inked by the painter.
  const pose = new Float64Array(9)
  const lightIn = [0, 0, 1]
  /**
   * Stands a model at the point last projected: g is the size of one of its voxels (world px),
   * yaw the way it faces, pitch how far it is tipped back, lean a turn in the picture's own plane.
   * Answers the size of a voxel on screen.
   */
  function stand(g, yaw, pitch, lean) {
    const sn = Math.sin(yaw)
    const cs = Math.cos(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const k = Math.max(0.32 / projected.scale, g) // (never so small that he is lost)
    const cl = Math.cos(lean)
    const sl = Math.sin(lean)
    const lx = -sunlight.sunX
    const ly = -sunlight.sunY
    const lz = 1.1
    // its axes in the world: to its right, the way it faces, up through its head
    for (let n = 0; n < 3; n++) {
      const ex = n === 0 ? cs : n === 1 ? sn * cp : -sn * sp
      const ey = n === 0 ? sn : n === 1 ? -cs * cp : cs * sp
      const ez = n === 0 ? 0 : n === 1 ? sp : cp
      const eV = -(ex * vSin + ey * vCos)
      const x = projected.scale * k * (ex * vCos - ey * vSin)
      const y = -projected.scale * k * (ez + vTan * eV)
      pose[n * 3] = x * cl - y * sl
      pose[n * 3 + 1] = x * sl + y * cl
      pose[n * 3 + 2] = k * eV
      lightIn[n] = ex * lx + ey * ly + ez * lz
    }
    return projected.scale * k
  }

  /**
   * The parachute's canopy: (cx, cy) is the middle of its hem, u the size of a jet pixel,
   * open how far it has filled (0 a streamer … 1 a dome), tilt how far it leans, k its strength.
   */
  function canopy(cx, cy, u, open, tilt, k, V) {
    const o = 1 - (1 - open) * (1 - open)
    const pop = open < 1 ? Math.sin(open * Math.PI) * 0.1 : 0 // it bulges as it snaps open
    const rw = 12.5 * (0.2 + 0.8 * o) * (1 + pop) * u
    const hh = 9.5 * (1.55 - 0.55 * o) * u
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const reach = Math.max(rw, hh) + 2 * u
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(W - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(H - 1, Math.ceil(cy + reach))
    const hem = 1.3 * u
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dy = y - cy
        const lx = c * dx + s * dy
        const ly = -s * dx + c * dy // up is negative
        if (ly < -hh || ly > hem) continue
        const w = ly < 0 ? rw * Math.sqrt(1 - (ly / hh) * (ly / hh)) : rw
        const ax = Math.abs(lx)
        if (ax > w) continue
        // eight gores across the half that shows, narrowing towards the sides as on a dome
        const g = (Math.asin(clamp(lx / (w + 0.001), -1, 1)) / Math.PI + 0.5) * 8
        const gore = Math.min(7, Math.floor(g))
        const within = g - gore
        if (ly > Math.sin(within * Math.PI) * hem - 0.3 * u) continue // the scalloped hem
        const at = y * W + x
        if (zbuf[at] < V - 1) continue
        const low = ly > -hh * 0.3 // its skirt, in its own shade
        const far = g > 5.6
        let col
        if (ax > w - 1 || ly < -hh + 1) col = jetPal[17 + 1]
        else if (within < 0.09 && gore > 0) col = gore % 2 === 0 ? jetPal[17 + 2] : SILK[2]
        else if (gore % 2 === 0) col = low || far ? jetPal[17 + 2] : ly < -hh * 0.72 ? jetPal[17 + 4] : jetPal[17 + 3]
        else col = low || far ? SILK[1] : SILK[0]
        fb[at] = k >= 256 ? col : blend(fb[at], col, k)
      }
    }
  }

  /** the explosion and the wreckage in the air */
  function drawWreckage() {
    const sc = jetSize()
    if (boom.on && project(boom.x, boom.y, boom.z)) {
      const m = projected.scale
      const px = projected.x
      const py = projected.y
      const V = projected.distance - 4 // (a touch nearer, so the slope it hit does not hide it)
      const t = boom.t
      // a ring racing out over the ground or the water
      if (t < 1.4) {
        const rx = 74 * (1 - Math.exp(-t * 2.4)) * m
        const ry = rx * clamp(Math.abs(vTan), 0.12, 1)
        const n = Math.max(24, Math.round(rx * 2.4))
        const k = Math.round(256 * (1 - t / 1.4))
        const col = boom.wet ? SPRAY[0] : DUST
        for (let i = 0; i < n; i++) {
          if (hash8(i * 7 + ((t * 20) | 0)) < 70) continue
          const a = (i / n) * Math.PI * 2
          const x = Math.round(px + Math.cos(a) * rx)
          const y = Math.round(py - Math.sin(a) * ry)
          if (x < 0 || y < 0 || x >= W - 1 || y >= H) continue
          const at = y * W + x
          if (zbuf[at] < V - 6) continue
          fb[at] = blend(fb[at], col, k)
          fb[at + 1] = blend(fb[at + 1], col, k)
          worldLayer?.pixel(x, y, V - 6)
          worldLayer?.pixel(x + 1, y, V - 6)
        }
      }
      // the sea thrown up
      if (boom.wet && t < 1.2) {
        for (let i = 0; i < 9; i++) {
          const up = Math.sin(Math.PI * Math.min(1, t / (0.8 + (hash8(i * 19 + 3) / 255) * 0.4))) * (16 + (hash8(i * 43 + 1) / 255) * 26)
          const ox = (hash8(i * 13 + 9) / 255 - 0.5) * 30
          ball(px + ox * m, py - up * m, (2.2 + (hash8(i * 5 + 2) / 255) * 2.6) * m, SPRAY[i & 1], V, 256, true)
          ball(px + ox * m, py - up * 0.5 * m, 2.4 * m, SPRAY[1], V, 200, true)
        }
      }
      // the first flash
      if (t < 0.09) ball(px, py - 5 * m, (8 + t * 90) * m, FIRE[0], V, 256, true)
      // balls of fire that swell, rise, and turn to soot
      const size = boom.wet ? 0.7 : 1
      for (let i = 0; i < 10; i++) {
        const a = (t - (hash8(i * 31 + 7) / 255) * 0.24) / (0.75 + (hash8(i * 17 + 3) / 255) * 0.55)
        if (a <= 0 || a >= 1) continue
        const ox = (hash8(i * 13 + 1) / 255 - 0.5) * 24
        const up = (hash8(i * 29 + 5) / 255) * 9 + a * 26
        const r = (5 + (hash8(i * 41 + 9) / 255) * 7) * (0.35 + 0.65 * (1 - (1 - a) * (1 - a) * (1 - a))) * size * m
        const k = a < 0.62 ? 256 : Math.round(256 * (1 - (a - 0.62) / 0.38))
        ball(px + ox * m, py - up * m, r, a < 0.12 ? FIRE[1] : a < 0.34 ? FIRE[2] : a < 0.62 ? FIRE[3] : FIRE[4], V, k, true)
        if (a < 0.42) ball(px + ox * m, py - up * m, r * 0.56, a < 0.2 ? FIRE[0] : FIRE[1], V, 256, true)
      }
    }
    for (let i = 0; i < DEBRIS_N; i++) {
      const o = i * DEBRIS_F
      if (debris[o + 6] < 0 || !project(debris[o], debris[o + 1], debris[o + 2])) continue
      const kind = debris[o + 7]
      const u = Math.max(1, projected.scale * sc)
      const turn = ((time - debris[o + 6]) * 9 + i) | 0 // it tumbles: wide, then tall
      const x = Math.round(projected.x)
      const y = Math.round(projected.y)
      if (kind === 2) {
        // the canopy: a curved piece of glass with a glint on it
        const w = Math.round((turn & 1 ? 2 : 4) * u)
        const h = Math.round((turn & 1 ? 4 : 2) * u)
        box(x - (w >> 1), y - (h >> 1), x - (w >> 1) + w, y - (h >> 1) + h, jetPal[33 + 3], projected.distance)
        box(x - (w >> 1), y - (h >> 1), x - (w >> 1) + Math.max(1, Math.round(u)), y - (h >> 1) + Math.max(1, Math.round(u)), jetPal[33 + 5], projected.distance)
      } else if (kind === 3) {
        // the seat, tumbling end over end as it falls
        const g = sc * PILOT_SIZE
        const gs = stand(g, ejHead + (time - debris[o + 6]) * 1.3, 0.5 + (time - debris[o + 6]) * 5.5, 0)
        painter.begin(projected.x, projected.y, seatModel.reach * gs)
        painter.add(seatModel, pose, projected.x, projected.y, 0, lightIn)
        painter.end(fb, zbuf, W, H, projected.distance, inkPals, outlineCol, (1.6 * gs) / projected.scale)
        if (worldLayer) {
          for (let y = Math.max(0, painter.top); y <= Math.min(H - 1, painter.bottom); y++) {
            for (let x = Math.max(0, painter.left); x <= Math.min(W - 1, painter.right); x++) {
              if (fb[y * W + x]) worldLayer.pixel(x, y, projected.distance - 1)
            }
          }
        }
      } else if (kind === 4) {
        // a spark: white hot, yellowing, then orange as it dies; a pixel or two, with a short tail
        const age = (time - debris[o + 6]) / (0.7 + (hash8(i * 67 + 5) / 255) * 0.9)
        const col = FIRE[age < 0.3 ? 0 : age < 0.7 ? 1 : 2]
        const w = Math.max(1, Math.round(0.7 * u))
        box(x - (w >> 1), y - (w >> 1), x - (w >> 1) + w, y - (w >> 1) + w, col, projected.distance)
        if (project(debris[o] - debris[o + 3] * 0.03, debris[o + 1] - debris[o + 4] * 0.03, debris[o + 2] - debris[o + 5] * 0.03)) thread(x, y, projected.x, projected.y, FIRE[2], projected.distance, 200)
      } else {
        const w = Math.max(1, Math.round((1 + (i % 3) * 0.6) * u))
        box(x - (w >> 1), y - (w >> 1), x - (w >> 1) + w, y - (w >> 1) + w, kind === 1 ? FIRE[1 + (turn & 1)] : jetPal[1 + (i % 4)], projected.distance)
      }
    }
  }

  /** the cannon's rounds, the missiles and their explosions */
  function drawWeapons() {
    const sc = jetSize()
    for (const b of blasts) {
      if (!b.on || !project(b.x, b.y, b.z)) continue
      const m = projected.scale
      const px = projected.x
      const py = projected.y
      const V = projected.distance - 3
      const t = b.t
      if (b.wet) {
        // a splash: a ring of foam racing out over the water, and the sea thrown up in columns that fall back
        if (t < 1.3) {
          const rx = 40 * b.size * (1 - Math.exp(-t * 2.6)) * m
          const ry = rx * clamp(Math.abs(vTan), 0.12, 1)
          const n = Math.max(20, Math.round(rx * 2.4))
          const k = Math.round(256 * (1 - t / 1.3))
          for (let i = 0; i < n; i++) {
            if (hash8(i * 7 + ((t * 20) | 0)) < 70) continue
            const a = (i / n) * Math.PI * 2
            const x = Math.round(px + Math.cos(a) * rx)
            const y = Math.round(py - Math.sin(a) * ry)
            if (x < 0 || y < 0 || x >= W - 1 || y >= H) continue
            const at = y * W + x
            if (zbuf[at] < V - 6) continue
            fb[at] = blend(fb[at], SPRAY[0], k)
            fb[at + 1] = blend(fb[at + 1], SPRAY[0], k)
            worldLayer?.pixel(x, y, V - 6)
            worldLayer?.pixel(x + 1, y, V - 6)
          }
        }
        for (let i = 0; i < 9; i++) {
          const life = 0.7 + (hash8(i * 19 + 3) / 255) * 0.5
          if (t >= life) continue
          const up = Math.sin(Math.PI * (t / life)) * (10 + (hash8(i * 43 + 1) / 255) * 22) * b.size
          const ox = (hash8(i * 13 + 9) / 255 - 0.5) * 22 * b.size
          ball(px + ox * m, py - up * m, (1.8 + (hash8(i * 5 + 2) / 255) * 2.2) * m * b.size, SPRAY[i & 1], V, 256, true)
          ball(px + ox * m, py - up * 0.5 * m, 2 * m * b.size, SPRAY[1], V, 200, true)
        }
      }
      if (t < 0.07) ball(px, py, (5 + t * 70) * m * b.size, FIRE[0], V, 256, true)
      for (let i = 0; i < 6; i++) {
        const a = (t - (hash8(i * 31 + 7) / 255) * 0.12) / (0.5 + (hash8(i * 17 + 3) / 255) * 0.4)
        if (a <= 0 || a >= 1) continue
        const ox = (hash8(i * 13 + 1) / 255 - 0.5) * 13 * b.size
        const up = ((hash8(i * 29 + 5) / 255 - 0.3) * 8 + a * 10) * b.size
        const r = (3 + (hash8(i * 41 + 9) / 255) * 4.5) * (0.35 + 0.65 * (1 - (1 - a) * (1 - a) * (1 - a))) * m * b.size
        const k = a < 0.6 ? 256 : Math.round(256 * (1 - (a - 0.6) / 0.4))
        const col = b.wet && a > 0.3 ? SPRAY[i & 1] : a < 0.14 ? FIRE[1] : a < 0.36 ? FIRE[2] : a < 0.6 ? FIRE[3] : FIRE[4]
        ball(px + ox * m, py - up * m, r, col, V, k, true)
        if (a < 0.4 && !(b.wet && a > 0.3)) ball(px + ox * m, py - up * m, r * 0.55, a < 0.2 ? FIRE[0] : FIRE[1], V, 256, true)
      }
    }
    for (const m of missiles) {
      if (!m.on || !project(m.x - m.fx * 3.2 * sc, m.y - m.fy * 3.2 * sc, m.z - m.fz * 3.2 * sc)) continue
      const tx = projected.x
      const ty = projected.y
      const tm = projected.scale
      if (!project(m.x + m.fx * 3.2 * sc, m.y + m.fy * 3.2 * sc, m.z + m.fz * 3.2 * sc)) continue
      // a pale body, a dark line under it so it reads over cloud, and (once it is alight) its motor's flame behind
      const w = Math.max(1, Math.round(projected.scale * sc * 0.7))
      for (let k = 0; k < w; k++) {
        thread(tx + k, ty + 1, projected.x + k, projected.y + 1, outlineCol, projected.distance, 256)
        thread(tx + k, ty, projected.x + k, projected.y, SILK[0], projected.distance, 256)
      }
      const burn = m.t - (m.sure ? 0.04 : MISSILE_DROP)
      if (m.lit && (burn < MISSILE_BURN || m.sure)) {
        const big = burn < 0.12 ? 2.4 : 1 // (it flares as it lights)
        ball(tx, ty, (1.5 + 0.5 * Math.sin(time * 70)) * tm * sc * big, FIRE[1], projected.distance, 256, true)
        ball(tx, ty, 0.8 * tm * sc * big, FIRE[0], projected.distance, 256, false)
      }
    }
    for (const m of inbound) {
      if (!m.on) continue
      // the enemy's: a long streak of flame behind it, a red body, and the glare of its motor
      if (project(m.x - m.fx * 15 * sc, m.y - m.fy * 15 * sc, m.z - m.fz * 15 * sc)) {
        const fx0 = projected.x
        const fy0 = projected.y
        if (project(m.x - m.fx * 8 * sc, m.y - m.fy * 8 * sc, m.z - m.fz * 8 * sc)) {
          const fx1 = projected.x
          const fy1 = projected.y
          if (project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) {
            thread(fx0, fy0, fx1, fy1, FIRE[3], projected.distance, 170)
            thread(fx1, fy1, projected.x, projected.y, FIRE[2], projected.distance, 256)
            thread(fx1, fy1 + 1, projected.x, projected.y + 1, FIRE[2], projected.distance, 200)
          }
        }
      }
      if (!project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) continue
      const tx = projected.x
      const ty = projected.y
      const tm = projected.scale
      if (!project(m.x + m.fx * 4 * sc, m.y + m.fy * 4 * sc, m.z + m.fz * 4 * sc)) continue
      const w = Math.max(2, Math.round(projected.scale * sc * 0.9))
      for (let k = 0; k < w; k++) {
        thread(tx + k, ty + 1, projected.x + k, projected.y + 1, outlineCol, projected.distance, 256)
        thread(tx + k, ty, projected.x + k, projected.y, HUD_FOE, projected.distance, 256)
      }
      ball(tx, ty, (1.5 + 0.5 * Math.sin(time * 70)) * tm * sc, FIRE[1], projected.distance, 256, true)
      ball(tx, ty, 0.8 * tm * sc, FIRE[0], projected.distance, 256, false)
    }
    for (let i = 0; i < shotCount; i++) {
      const o = i * SHOT_F
      const age = time - shots[o + 6]
      if (age < 0 || age > SHOT_LIFE) continue
      // a tracer: a short bright streak along the way it is going
      const tail = Math.min(age, 0.04)
      if (!project(shots[o] - shots[o + 3] * tail, shots[o + 1] - shots[o + 4] * tail, shots[o + 2] - shots[o + 5] * tail)) continue
      const tx = projected.x
      const ty = projected.y
      if (!project(shots[o], shots[o + 1], shots[o + 2])) continue
      if ((tx < colLo - 1.5 && projected.x < colLo - 1.5) || (tx >= colHi && projected.x >= colHi) ||
          (ty < rowLo - 0.5 && projected.y < rowLo - 0.5) || (ty >= rowHi && projected.y >= rowHi)) continue
      const k = age > SHOT_LIFE - 0.2 ? Math.round(256 * ((SHOT_LIFE - age) / 0.2)) : 256
      const theirs = shots[o + 7] === ENEMY
      const mine = shots[o + 8] > 1 ? HEAVY_TRACER : has('rapid') ? RAPID_TRACER : FIRE
      const tracer = theirs ? FOE_TRACER : shots[o + 7] === ALLY ? ALLY_TRACER : mine
      thread(tx, ty, projected.x, projected.y, tracer[1], projected.distance, k)
      if (projected.scale * sc > 1.6 || theirs) thread(tx + 1, ty, projected.x + 1, projected.y, tracer[1], projected.distance, k)
      const hx = Math.round(projected.x)
      const hy = Math.round(projected.y)
      if (hx >= 0 && hy >= 0 && hx < W && hy < H && zbuf[hy * W + hx] >= projected.distance - 1) {
        fb[hy * W + hx] = tracer[0]
        worldLayer?.pixel(hx, hy, projected.distance - 1)
      }
    }
    // the spent cases, tumbling: seen end on and side on by turns, catching the light now and then
    for (let i = 0; i < CASE_N; i++) {
      const o = i * CASE_F
      const age = time - cases[o + 6]
      if (age < 0 || age > CASE_LIFE || !project(cases[o], cases[o + 1], cases[o + 2])) continue
      const u = projected.scale * sc
      const turn = ((age * 22 + i * 1.7) | 0) & 3
      const long = Math.max(2, Math.round(u * 1.2))
      const thin = Math.max(1, Math.round(u * 0.55))
      const w = turn & 1 ? thin : long
      const h = turn & 1 ? long : thin
      const x = Math.round(projected.x) - (w >> 1)
      const y = Math.round(projected.y) - (h >> 1)
      if (age > CASE_LIFE - 0.25 && ((time * 30) | 0) % 2 === 0) continue // (it flickers out of sight)
      box(x, y + 1, x + w, y + h + 1, outlineCol, projected.distance) // (a dark edge under it, so it shows against anything)
      box(x, y, x + w, y + h, BRASS[turn === 0 ? 0 : turn === 3 ? 2 : 1], projected.distance)
    }
    if (armed() && vK < 0.5 && !jets[0].turrets.length) drawMuzzles(jets[0], stats.gun, sc)
    for (const f of foes) if (!carrier && !f.state && visualContact(f) && !f.turrets.length) drawMuzzles(f.j, byType[f.type].gun, sc)
    for (const f of allies) if (!f.state && f.visual > 0.35 && !f.turrets.length) drawMuzzles(f.j, byType[f.type].gun, sc)
  }

  function drawMuzzles(j, gun, sc) {
    for (let side = gun.x ? -1 : 1; side <= 1; side += 2) {
      const hot = 1 - (time - (side < 0 ? j.flashL : j.flashR)) * 14
      if (hot <= 0.3) continue
      mountAt(j, side * gun.x, gun.y, gun.z)
      if (project(mount.x, mount.y, mount.z)) ball(projected.x, projected.y, (0.8 + hot * 0.9) * projected.scale * sc, FIRE[hot > 0.7 ? 0 : 1], projected.distance - 1, 256, true)
    }
  }

  function solveCannon() {
    mountAt(jets[0], 0, stats.gun.y, stats.gun.z)
    return playerCannonSight(mount, jets[0], riseNow, foes, lockOn, GUN_MEET, p.aimAssist, carrier?.selected)
  }

  const currentSight = () => p.gunSight && armed() ? solveCannon() : null

  /** the pilot while he is out of the jet (or sitting in it under an open canopy), and his parachute */
  function drawPilot() {
    const sc = jetSize()
    // a parachute that has been cut loose, drifting off
    if (chute.on && chute.free && project(chute.x, chute.y, chute.z)) {
      const u = Math.max(1, projected.scale * sc * CHUTE)
      const t = chute.t
      const tilt = Math.sin(t * 1.9) * 0.28 + Math.min(0.5, t * 0.22)
      const k = t < 2.6 ? 256 : Math.round(256 * clamp(1 - (t - 2.6) / 2.4, 0, 1))
      const open = 1 - 0.42 * Math.min(1, t / 2.6)
      // its lines trail beneath it, swinging
      const sway = tilt + Math.sin(t * 2.6) * 0.45
      const ex = projected.x + Math.sin(sway) * 10 * u
      const ey = projected.y + Math.cos(sway) * 10 * u
      const rw = 12.5 * (0.2 + 0.8 * (1 - (1 - open) * (1 - open))) * u
      for (let i = 0; i < 5; i++) {
        const lx = rw * Math.sin((i / 4 - 0.5) * Math.PI * 0.92)
        thread(projected.x + Math.cos(tilt) * lx, projected.y + Math.sin(tilt) * lx, ex, ey, SILK[1], projected.distance, k >> 1)
      }
      canopy(projected.x, projected.y, u, open, tilt, k, projected.distance)
    }
    if (ej === EJ_FLY) return // he is in the jet, under its glass
    if (vK > 0.2) return // the camera is still at his own eyes (the cockpit view): he is not in front of it
    if (!project(pilot.x, pilot.y, pilot.z)) return
    // (he is the same size against the jet all the way through: it is the camera that comes closer)
    const g = sc * PILOT_SIZE
    const px = projected.x
    const py = projected.y
    const V = projected.distance - 2
    if (ej === EJ_ROCKET) {
      const gs = stand(g, ejHead, 0.1, 0)
      // the seat's rocket, burning under it for a moment
      if (ejT < 0.3) {
        const fx = px + (PILOT_SEAT_BASE[1] - PILOT_PIVOT[1]) * -pose[3] + (PILOT_SEAT_BASE[2] - PILOT_PIVOT[2]) * pose[6]
        const fy = py + (PILOT_SEAT_BASE[1] - PILOT_PIVOT[1]) * -pose[4] + (PILOT_SEAT_BASE[2] - PILOT_PIVOT[2]) * pose[7]
        const u = Math.max(1, gs * 1.7)
        const len = (7 + 5 * Math.sin(time * 61)) * (1 - ejT / 0.36)
        for (let i = 0; i < len; i++) {
          const w = Math.max(1, Math.round((2.4 - (i / len) * 2) * u))
          const col = i < len * 0.3 ? FIRE[0] : i < len * 0.62 ? FIRE[1] : FIRE[2]
          box(Math.round(fx) - (w >> 1), Math.round(fy + i * u), Math.round(fx) - (w >> 1) + w, Math.round(fy + (i + 1) * u) + 1, col, V)
        }
      }
      painter.begin(px, py, pilotSeated.reach * gs)
      painter.add(seatModel, pose, px, py, 0, lightIn)
      painter.add(pilotSeated, pose, px, py, 0, lightIn)
      painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / projected.scale)
      return
    }
    if (ej === EJ_CHUTE) {
      const u = Math.max(1, projected.scale * sc * CHUTE)
      const sw = pilot.swing
      const body = px - Math.sin(sw) * 2.4 * u // he swings one way, the canopy leans the other
      const tilt = sw * 0.3
      const fill = chute.open
      const up = (PILOT_RISER[2] - PILOT_PIVOT[2]) * projected.scale * g
      const cx = px + Math.sin(sw) * 1.6 * u
      const cy = py - up - LINES * (0.55 + 0.45 * fill) * u
      // he hangs in line with the canopy
      const gs = stand(g, ejHead, 0, Math.atan2(cx - body, py - cy))
      const rw = 12.5 * (0.2 + 0.8 * (1 - (1 - fill) * (1 - fill))) * u
      // he holds a riser in each fist: the lines go to whichever is on their side
      const ax = PILOT_RISER[0]
      const ab = PILOT_PIVOT[1] - PILOT_RISER[1]
      const ah = PILOT_RISER[2] - PILOT_PIVOT[2]
      const side = pose[0] >= 0 ? 1 : -1
      for (let i = 0; i < 6; i++) {
        const lx = rw * Math.sin((i / 5 - 0.5) * Math.PI * 0.92)
        const a = (i < 3 ? -ax : ax) * side
        thread(cx + Math.cos(tilt) * lx, cy + Math.sin(tilt) * lx, body + a * pose[0] + ab * pose[3] + ah * pose[6], py + a * pose[1] + ab * pose[4] + ah * pose[7], SILK[1], V, 190)
      }
      canopy(cx, cy, u, fill, tilt, 256, V)
      painter.begin(body, py, pilotHanging.reach * gs)
      painter.add(pilotHanging, pose, body, py, 0, lightIn)
      painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / projected.scale)
      return
    }
    // (seen from in front, where the glass is behind him, he is simply gone once it is nearly shut)
    if (!aboardDone && !(ej === EJ_SEAL && jets[0].lid < 0.3)) pilotAboard(null)
  }
  /**
   * The pilot falling into the seat, or sitting in it: whatever of him is below the cockpit's
   * sill is inside. Drawn from the jet's own drawing when its open canopy stands between him and
   * the camera (so that the glass goes over him), and after the jets otherwise.
   */
  let aboardDone = false
  function pilotAboard(mask) {
    if (!project(pilot.x, pilot.y, pilot.z)) return
    aboardDone = true
    const sc = jetSize()
    const g = sc * PILOT_SIZE
    const px = projected.x
    const py = projected.y
    const V = projected.distance - 2
    seatOf(jets[0])
    const over = Math.hypot(pilot.x - seat.x, pilot.y - seat.y) < 5 * sc
    const high = (pilot.z - seat.z) / g // how far he has still to fall, in his own voxels
    // (as the canopy comes down he settles: only his helmet is left above the sill)
    const tuck = ej === EJ_SEAL ? 4.5 * (1 - jets[0].lid) : 0
    const floor = ej === EJ_SEAL || over ? PILOT_SILL + 0.5 - PILOT_PIVOT[2] - high + tuck : -1e9
    const gs = stand(g, jets[0].yaw, jets[0].pitch, 0)
    // (he lets go of the risers and tucks up as he reaches it)
    const model = ej === EJ_SEAL || high < 7 ? pilotSeated : pilotHanging
    painter.begin(px, py, model.reach * gs)
    painter.add(model, pose, px, py, 0, lightIn, floor)
    painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / projected.scale, mask)
  }

  // ── simulation
  const ended = () => carrier?.stage === 'victory' || (!score.lives && ejT >= 1.65 && !falling())
  const pending = () => !drill && ej === EJ_FLY && score.lives ? career.pending : 0

  function awardKills() {
    if (century) giveReward(true)
    else for (let i = 0; i < prizes; i++) giveReward(false)
    prizes = 0
    century = false
  }

  function promote(key) {
    if (!pending() || !career.promote(key)) return false
    if (key === 'life') score.addLife()
    stats = equip(stats.type, false)
    setStaminaLimit(jets[0], stats.mods.staminaMax)
    hull = stats.hp
    condition(jets[0].condition, hull, stats.hp, 1)
    repairElapsed = 0
    rearm()
    bonuses.protect(PROTECTION)
    for (const ally of allies) trainPilot(ally, career.wingRank)
    syncFoes()
    awardKills()
    effects.promote(career.rank, p.flash)
    return true
  }

  function stepVictory(dt) {
    time += dt
    shake *= Math.exp(-8 * dt)
    flash *= Math.exp(-6 * dt)
    shotCount = 0
    stepEncounter(carrier, { dt, groundAt, blast: blastAt, sound })
    stepWreckage(dt)
    for (const b of blasts) if (b.on && (b.t += dt) > 1.5) b.on = false
  }

  function step(dtRaw) {
    if (ended() || pending()) return
    // the clock, and the time things happen in: the same, but for the moment after a missile is thrown off
    const real = clamp(dtRaw, 0, 0.05)
    if (carrier?.arrival >= 0) return stepArrival(carrier, real, sound)
    if (falling()) return stepVictory(real)
    daylight.advance(real, p)
    climate.advance(real, drill ? trainingSky : p, daylight.current(p), pilotRegion())
    score.step(real, !drill && ej === EJ_FLY && introT > 1.9, p.enemyDifficulty)
    if (!drill && ej === EJ_FLY && introT > 1.9) {
      career.advance(real)
      command.advance(real)
    }
    effects.step(real)
    heal(bonuses.tick(real))
    if (p.autoRepair && !drill && ej === EJ_FLY && hull < stats.hp) repairElapsed += real
    else repairElapsed = 0
    if (slowT > 0) slowT -= real
    const slowGoal = slowT > 0.32 ? 1 : 0 // (it eases back to speed over the last third of a second)
    slowAmt += (slowGoal - slowAmt) * (1 - Math.exp(-real * (slowGoal ? 30 : 8)))
    if (slowAmt < 0.003 && slowT <= 0) slowAmt = 0
    const dt = real * (1 - (1 - SLOW_RATE) * slowAmt)
    if (counterT > 0) counterT -= real
    if (volley > 0) {
      volleyDue -= real
      if (volleyDue <= 0) {
        if (foes[volleyAt] && inMissileRange(foes[volleyAt])) {
          launchMissile(volleyAt, VOLLEY - volley, false)
          volley--
        } else volley = 0
        volleyDue = VOLLEY_GAP
      }
    }
    time += dt
    if (ej === EJ_FLY) recoverStamina(jets[0], dt)
    if (rollDenied) rollDenied = Math.max(0, rollDenied - real)
    introT += dt
    input.idle += dt
    if (!cockpit && W > 0) {
      cockpitDue -= dt
      if (cockpitDue <= 0) cockpitArt()
    }
    const introDone = introT > 1.9
    burn += ((introDone ? 1 : 0) - burn) * (1 - Math.exp(-dt * 5))

    const demand = introDone && ej === EJ_FLY ? (input.boost ? 1 : input.thrust) : 0
    const thrust = afterburner.step(demand, real, stats.boostSeconds, !!drill || has('afterburn'))
    // (flying off with the pilot, the thrusters swell and die away again by themselves)
    if (kick > 0) kick = Math.max(0, kick - dt / 1.8)
    const surge = 0.6 * Math.sin(Math.PI * kick) ** 2
    const boostGoal = Math.max(thrust, surge)
    boost += (boostGoal - boost) * (1 - Math.exp(-dt * (boostGoal > boost ? 5 : 2.4)))
    if (boost < 0.0005 && boostGoal === 0) boost = 0
    speedEase += (1 - speedEase) * (1 - Math.exp(-dt * 1.5))
    if (safeT > 0) safeT -= dt
    // (a dive lends it a little speed; a steep climb costs it some, unless the thrusters are open)
    const slope = ej === EJ_FLY ? Math.sin(flight.climbNow) : 0
    // (and a hard turn right round costs it a good deal: the thrusters are spent on the turning)
    const bleed = flight.flipping ? 0.42 : 0
    energy += (1 - 0.2 * slope * (slope > 0 ? 1 - boost : 1) - bleed - energy) * (1 - Math.exp(-dt * (flight.flipping ? 2.6 : 1.1)))
    const lead = jets[0]
    condition(lead.condition, hull, stats.hp, 1)
    const speed = stats.speed * lead.condition.thrust * (1 + (clamp(p.boost, 1, 4) - 1) * boost) * speedEase * energy * (has('speed') ? 1.35 / stats.mods.speed : 1)
    speedNow = speed
    spreadNow += (p.spread - spreadNow) * (1 - Math.exp(-dt * 11))

    const maxRate = Math.max(0.1, stats.agility) * lead.condition.turn * (has('agility') ? 1.5 / stats.mods.turn : 1)
    // how low and how high it may fly: it skims whatever ground lies ahead, with a little
    // room to spare, so it can get close but never hit anything; the ceiling is a setting
    const clearance = clamp(p.clearance, 2, 60)
    const floorNow = groundAhead(lead, speed) + clearance
    if (floorS === 0) floorS = floorNow
    floorS += (floorNow - floorS) * (1 - Math.exp(-dt * (floorNow > floorS ? 9 : 3)))
    const altLo = floorS
    const altHi = Math.max(altLo, p.altitude, clamp(p.ceiling, 20, 6000))
    const focused = !!p.gunFocus && firing && armed()
    focusAmount += (Number(focused) - focusAmount) * (1 - Math.exp(-real * 12))
    if (!focused && focusAmount < 0.001) focusAmount = 0
    flight.warn = false
    riseNow = 0
    if (ej !== EJ_FLY) stepEject(dt)
    else {
      const chase = vC + vK > 0.5
      const visible = !chase && project(lead.x, lead.y, lead.z)
      const view = { chase, visible, width: W, height: H, steerY: vSteerY, jetX: projected.x, jetY: projected.y, cos: vCos, sin: vSin }
      const movement = flyPlayer(lead, flight, input, view, {
        p, dt, time, introDone, drill, boost, thrust, focused, maxRate, speed, clearance, altLo, altHi, holdCourse: !!carrier,
        crashOn: p.crash && safeT <= 0 && !has('immune'), groundAt, startRoll, finishLoop,
      })
      riseNow = movement.riseNow
      if (movement.struck) startEject('ground', 0)
    }
    stepWreckage(dt)
    sites.step(time, dt, jetSize(), air)
    if (ej === EJ_FLY) crosswind(air, clouds, lead, dt)
    for (const ally of allies) crosswind(air, clouds, ally.j, dt)
    for (const foe of foes) if (foe.state === 0 && !foe.structure) crosswind(air, clouds, foe.j, dt)
    stepClouds(real)
    storm.step(real, p, lead, ej === EJ_FLY && truce <= 0 && introDone, allies, foes)
    stepFoes(dt)
    stepWeapons(dt)
    if (assistedKill) {
      career.assist()
      assistedKill = false
    }
    if (repairElapsed >= stats.repairInterval - 1e-8) {
      repairElapsed = Math.max(0, repairElapsed - stats.repairInterval)
      heal(1)
    }
    if (score.crossedHundred && p.killRewards && p.weapons) century = true
    if ((prizes || century) && !pending()) awardKills()
    score.commit()
    radio.step(time, allies, lead, !drill && ej === EJ_FLY && threatT > 90 && !score.hud.banner && counterT <= 0 && slowT <= 0)
    stepWake(dt)
    // (it watches until the canopy is shut, then glides back to where it flies from)
    const watching = ej === EJ_ROCKET ? ejT > 0.12 : ej !== EJ_FLY
    cine += ((watching ? 1 : 0) - cine) * (1 - Math.exp(-dt * (watching ? 2.4 : 1.3)))
    if (cine < 0.001 && !watching) cine = 0
    const back = ej === EJ_ROCKET || (ej === EJ_CHUTE && ejT - ejAt < 0.5)
    wide += ((back ? 1 : 0) - wide) * (1 - Math.exp(-dt * (back ? 6 : 1.5)))
    if (wide < 0.001 && !back) wide = 0
    // once the crash is over it comes in close on him, and stays there until he is back in a jet
    const close = (ej === EJ_CHUTE && !back) || ej === EJ_DROP || ej === EJ_SEAL
    near += ((close ? 1 : 0) - near) * (1 - Math.exp(-dt * (close ? 1.7 : 1.3)))
    if (near < 0.001 && !close) near = 0
    const mid = ej === EJ_CHUTE || ej === EJ_DROP || ej === EJ_SEAL
    centred += ((mid ? 1 : 0) - centred) * (1 - Math.exp(-dt * (mid ? 1.8 : 1.1)))
    if (centred < 0.001 && !mid) centred = 0
    const canopyUp = ej === EJ_CHUTE ? chute.open * (1 - handed) : 0
    rig += (canopyUp - rig) * (1 - Math.exp(-dt * 2.2))
    if (ej === EJ_FLY) handed = 0

    // wingmen hold formation
    for (let i = 1; i < jets.length; i++) {
      const j = jets[i]
      const side = i === 1 ? -1 : 1
      const lead = pilotAt() // (they keep station on the pilot while he has no jet)
      const tx = lead.x + Math.cos(lead.yaw) * side * formX() - Math.sin(lead.yaw) * formY()
      const ty = lead.y + Math.sin(lead.yaw) * side * formX() + Math.cos(lead.yaw) * formY()
      const k = 1 - Math.exp(-dt * 3.2)
      const ox = j.x
      const oy = j.y
      j.x += lead.vx * dt + (tx - (j.x + lead.vx * dt)) * k
      j.y += lead.vy * dt + (ty - (j.y + lead.vy * dt)) * k
      j.vx = (j.x - ox) / Math.max(dt, 1e-4)
      j.vy = (j.y - oy) / Math.max(dt, 1e-4)
      j.yaw += wrapAngle(lead.yaw - j.yaw) * (1 - Math.exp(-dt * 4))
      j.roll += (lead.roll - j.roll) * (1 - Math.exp(-dt * 3.2))
      j.pitch = j.loop >= 0 ? loopOf(j) : wrapAngle(lead.pitch)
      j.z += (lead.z + Math.sin(time * 1.1 + i * 2) * 1.2 - j.z) * (1 - Math.exp(-dt * 3))
      j.z = Math.max(j.z, groundAt(j.x, j.y) + clearance * 0.7)
    }

    const chainRoll = rollBuffer > 0 && lead.stunt >= 0 && (1 - lead.stunt) * ROLL_T * real <= rollBuffer * dt + 1e-10
    if (rollBuffer > 0) rollBuffer = Math.max(0, rollBuffer - real)
    for (const j of jets) {
      if (j.away) continue
      const gNow = clamp(Math.abs(lead.yawRate) / maxRate + (j.stunt >= 0 || j.loop >= 0 ? 0.7 : 0) + boost * 0.9 + Math.abs(flight.climbTilt), 0, 1)
      j.g += (gNow - j.g) * (1 - Math.exp(-dt * 2.5))
      if (j.stunt >= 0) {
        if (j.stuntDelay > 0) j.stuntDelay -= dt
        else {
          j.stunt += dt / ROLL_T
          if (j.stunt >= 1 - 1e-9) {
            j.stunt = j.nextRoll ? 0 : -1
            if (j.nextRoll) {
              j.stuntDir = j.nextRoll
              j.nextRoll = 0
            }
            if (j === lead && j.pilotRoll) maneuver = j.stuntDir > 0 ? 'rollRight' : 'rollLeft'
          }
        }
      }
      if (j.loop >= 0) {
        if (j.loopDelay > 0) j.loopDelay -= dt
        else {
          j.loop += dt / LOOP_T
          if (j.loop >= 1) {
            j.loop = -1
            if (j === jets[0]) finishLoop(j.loopDir)
          }
        }
      }
      traceWingtips(j, time, jetSize())
    }
    if (chainRoll && lead.stunt < 0) startRoll(true)

    // a little dark smoke off the end of each flame, left hanging in the air behind the jet
    smokeClock += dt
    const every = 0.034 - 0.012 * boost
    if (smokeClock >= every && burn > 0.6 && p.afterburner > 0.05 && spreadNow < 2) {
      smokeClock = 0
      smokeHead = exhaustSmoke(jets, smoke, smokeHead, {
        length: flameLength(boost), bend: flameBend(), boost, afterburner: p.afterburner, time, sc: jetSize(),
      })
    }

    // the view weights glide to their goals (three soft stages each)
    // (while the pilot is out of the jet, the camera goes behind to watch, whatever view it was in)
    const out = ej !== EJ_FLY
    const goC = out || viewTarget === 1 ? 1 : 0
    const goK = !out && viewTarget === 2 ? 1 : 0
    const ease = 1 - Math.exp((-dt * 7.6) / (clamp(p.transition, 0.2, 8) * (ej !== EJ_FLY ? 0.6 : 1)))
    let settled = true
    for (let i = 0; i < 3; i++) {
      wChase[i] += ((i === 0 ? goC : wChase[i - 1]) - wChase[i]) * ease
      wCock[i] += ((i === 0 ? goK : wCock[i - 1]) - wCock[i]) * ease
      if (Math.abs(wChase[i] - goC) > 0.0004 || Math.abs(wCock[i] - goK) > 0.0004) settled = false
    }
    if (settled) {
      wChase.fill(goC)
      wCock.fill(goK)
    }
    vC = wChase[2]
    vK = wCock[2]

    // camera: ahead of the leader, turning part of the way with it
    const cl = focus()
    const look = (22 + 16 * boost) * (1 - vC - vK)
    const tx = cl.x + Math.sin(cl.yaw) * look
    const ty = cl.y - Math.cos(cl.yaw) * look
    const kc = 1 - Math.exp(-dt * (3.5 + (ej !== EJ_FLY ? 4.5 * handed : 0))) // (it keeps up closely as it goes over to the new jet)
    follow.x += cl.vx * dt + (tx - (follow.x + cl.vx * dt)) * kc
    follow.y += cl.vy * dt + (ty - (follow.y + cl.vy * dt)) * kc
    cam.yaw += (-cl.yaw * clamp(p.cameraFollow, 0, 1) - cam.yaw) * (1 - Math.exp(-dt * 1.6))
    // (while the seat's rocket burns it hangs back, so the pilot climbs the picture above the crash)
    // (it goes most of the way with the jet as it climbs or dives, and all but all of it when that
    // is steep, or the jet would leave the frame)
    if (ej === EJ_FLY) follow.alt += riseNow * dt * (0.6 + 0.37 * clamp((Math.abs(riseNow) / Math.max(20, speedNow)) * 1.5, 0, 1))
    follow.alt += (cl.z - follow.alt) * (1 - Math.exp(-dt * (3 + 5 * cine) * (1 - 0.8 * wide)))
    let fix = 0
    camFloor = 0
    if (vC > 0.3 && vQ > 1e-4) {
      const back = 1 / vQ
      const gx = cam.x + vSin * back
      const gy = cam.y + vCos * back
      let top = 0
      for (let iy = -1; iy <= 1; iy++) for (let ix = -1; ix <= 1; ix++) top = Math.max(top, groundAt(gx + ix * 9, gy + iy * 9))
      camFloor = top + 5
      const nominal = follow.alt + vLean * back
      const want = Math.max(nominal, camFloor)
      fix = want - nominal
    }
    camFix += (fix - camFix) * (1 - Math.exp(-dt * 7))
    // the chase camera sits behind the jet and swings round a beat late in turns
    chaseYaw += (-cl.yaw + 0.95 * cine - chaseYaw) * (1 - Math.exp(-dt * (3.4 + 5 * focusAmount))) // (it swings round to one side to watch a pick-up)
    const raw = chaseYaw - cam.yaw
    if (vC === 0 && vK === 0) yawDiff = wrapAngle(raw)
    else yawDiff += wrapAngle(raw - yawDiff)
    updateView()
  }

  // ── drawing
  //
  // One camera covers both views. A world point lands on screen at
  //   scale = S / (1 + q·depth)     x = Cx + scale·across     y = Cy − scale·(height + slope·depth)
  // With q = 0 this is the flat sprite-stack view: every layer is drawn one pixel above the last.
  // Raising q brings the camera in behind the jet: far things shrink and a horizon appears.
  // Switching views only slides q, the slope, the scale and the heading, so there is no cut.

  // The renderer reuses this result in the inner loops. screenPoint returns a snapshot for the HUD.
  const projected = { x: 0, y: 0, scale: 0, distance: 0 }
  function project(x, y, z) {
    const dx = x - cam.x
    const dy = y - cam.y
    const depth = -(dx * vSin + dy * vCos)
    const den = 1 + vQ * depth
    if (den < 0.12) return false
    projected.distance = depth
    projected.scale = vS / den
    projected.x = vCx + projected.scale * (dx * vCos - dy * vSin)
    projected.y = vCy - projected.scale * (z - cam.alt + vTan * depth)
    return projected
  }

  // ── the cockpit view
  //
  // The world is drawn on a larger square sheet and then turned, so the horizon tilts as the
  // jet banks. On top of that come the head-up display, the canopy frame and the instruments.

  /** turn the square sheet by the camera's roll into the frame */
  function turnSheet() {
    const c = Math.cos(vRoll)
    const s = Math.sin(vRoll)
    const half = sheetSide >> 1
    const cx = W >> 1
    const _fb = fb
    const _sh = sheet
    const side = sheetSide
    for (let y = 0; y < H; y++) {
      const dy = y - turnY
      let sx = half - c * cx - s * dy + 0.5
      let sy = half - s * cx + c * dy + 0.5
      let o = y * W
      for (let x = 0; x < W; x++, o++, sx += c, sy += s) _fb[o] = _sh[(sy | 0) * side + (sx | 0)]
    }
  }

  // the cockpit's fixed metalwork is painted once per size and colour scheme
  function cockpitArt() {
    if (!cockpit || cockpit.W !== W || cockpit.H !== H) {
      const body = []
      const hot = []
      for (let t = 0; t < 9; t++) body.push(jetPal[1 + t])
      for (let t = 0; t < 6; t++) hot.push(jetPal[17 + t])
      cockpit = buildCockpit(W, H, { body, hot })
    }
    return cockpit
  }
  const blips = []
  function drawCockpitView(gpu, clean) {
    const lead = pilotAt()
    // the panel and the hoop slide into place over the later part of the move
    const inPlace = cockpitIn()
    if (inPlace <= 0) return
    const h = clamp((vK - 0.72) / 0.28, 0, 1)
    const sn = Math.sin(lead.yaw)
    const cs = Math.cos(lead.yaw)
    blips.length = 0
    function track(j, visible) {
      const ex = j.x - lead.x, ey = j.y - lead.y
      blips.push(ex * cs + ey * sn, ex * sn - ey * cs, visible)
    }
    for (let i = 1; i < jets.length; i++) if (!jets[i].away) track(jets[i], true)
    for (const ally of allies) if (!ally.state) track(ally.j, true)
    const friendlyBlips = blips.length
    for (const foe of foes) if (!foe.state) track(foe.j, visualContact(foe))
    // where the sun is from the seat: to one side or the other, ahead or behind
    const sl = Math.sqrt(sunlight.sunX * sunlight.sunX + sunlight.sunY * sunlight.sunY) || 1
    const sunFront = (-sunlight.sunX * sn + sunlight.sunY * cs) / sl
    const sunSide = (-sunlight.sunX * cs - sunlight.sunY * sn) / sl
    drawCockpit(fb, cockpitArt(), {
      panel: gpu?.panel,
      scope: gpu?.scope,
      pane: gpu?.pane,
      clear: clean && air.rainHere < 0.015 && !effects.onGlass && Math.abs(lead.condition.grade) < 2,
      time,
      inPlace,
      hud: h * h * (3 - 2 * h),
      roll: vRoll,
      pitch: lead.pitch,
      heading: lead.yaw,
      speed: speedNow,
      speedMax: stats.speed * clamp(p.boost, 1, 4) * 1.08,
      alt: lead.z,
      altMax: Math.max(p.altitude, clamp(p.ceiling, 20, 6000)),
      climb: clamp(flight.climbTilt / 0.5, -1, 1),
      turn: clamp(lead.yawRate / Math.max(0.1, stats.agility), -1, 1),
      boost,
      pivotY,
      gunSight: p.gunSight && armed(),
      horizonY: vCy,
      focal: vS / vQ,
      // the head sways with the flying, and shudders while the thrusters are open
      headX: flight.headX,
      headY: flight.headY + (boost > 0.2 ? ((((time * 30) | 0) & 1) - 0.5) * 1.5 * boost : 0),
      // light pours over the pilot's shoulder with the sun behind; the hood shades the panel with it ahead
      sunSide,
      sunReach: 0.72 - 0.28 * sunFront,
      sunColor: sunlight.glass,
      sunPower: (1 + 0.1 * sunlight.warm - 0.55 * sunlight.night) * sunlightAt(air, lead.z) * (1 - air.core),
      discharge: air.light.intensity,
      damage: lead.condition.grade,
      thrust: lead.condition.thrust,
      dischargeSide: air.bolt ? clamp(((air.bolt.top.x - lead.x) * cs + (air.bolt.top.y - lead.y) * sn) /
        Math.max(46, air.bolt.distance), -1, 1) : 0,
      land(right, ahead) {
        const x = lead.x + right * cs + ahead * sn
        const y = lead.y + right * sn - ahead * cs
        const m = matMap[world.at(x, y)]
        return m >= 12 ? 3 : m >= 4 ? 2 : m >= 2 ? 1 : 0
      },
      blips, friendlyBlips,
      jet: aircraftPlan(stats.type), propellers: stats.type === 'bomber',
    })
  }

  const turretInfo = (t) => ({
    name: t.mount.name, forward: !!t.mount.forward, yaw: t.yaw, pitch: t.pitch, fired: t.fired, manual: !!t.manual,
  })
  const contact = (f) => ({
    type: f.type, label: f.label, sealed: f.structure && f.state === 3, x: f.j.x, y: f.j.y, z: f.j.z, vx: f.j.vx, vy: f.j.vy, vz: f.vz,
    serial: f.serial, leader: f.leader, perks: { ...f.tiers }, rolling: f.j.stunt >= 0, rank: f.rank, victories: f.victories, hpMax: f.hpMax,
    yaw: f.j.yaw, state: f.state, hp: f.hp, atk: f.atk, fired: f.fired, launched: f.launched,
    visible: visualContact(f), transmission: f.visual, slot: f.slot, missiles: f.missiles, ai: pilotStatus(f), turrets: f.turrets.map(turretInfo),
  })

  function screenPoint({ x, y, z }) {
    return project(x, y, z) ? { ...projected } : null
  }

  function drawWorld(gpu, rolled, z0, shot, sky) {
    const frame = {
      cinematic: !!shot, ball,
      W, H, fb, zbuf, colY, colLo, colHi, rowLo, rowHi, frameW, frameH, thread, box, screenPoint, project,
      cam, vCos, vSin, vQ, vS, vTan, vCx, vCy, vC, vK, vYaw, fleet: gpu?.fleet, carrierBatch: gpu?.carrier, trails: gpu?.trails, barrier: gpu?.barrier,
    }
    if (!shot) projectFlash(frame, air)
    if (gpu) {
      gpu.begin(frame, { p, time, introT, jets, wreck, carrier, scale: jetSize(), world, terrain, post, sunlight, air: sky, clouds, rolled, vRoll, turnY })
      if (!gpuLayers) {
        z0.fill(1e9)
        sheetZ.fill(1e9)
        gpuLayers = true
      }
      fb.fill(0, rowLo * W, rowHi * W)
    } else {
      gpuLayers = false
      terrain.drawWorld(frame, { p, time, introT, jets, wreck, carrier, scale: jetSize(), air: sky })
      terrain.drawSky(frame, world.skyline(cam.x, cam.y), time, sky)
      software.paint(frame, { air: sky, clouds, sunlight, time, world })
      frame.atmosphere = software
    }
    if (!shot && p.trails) drawTrails(frame, { jets, wreck, jetFade, trailPal, time })
    if (!shot) {
      sites.draw(frame, time, air, sunlight)
      drawWake(frame, { wake, time, sunlight, world, sc: jetSize() })
    }
    if (!shot || falling()) drawSmoke(frame, { smoke, time, darkness: sunlight.night })
    // far jets first
    worldLayer = frame.trails
    if (carrier?.kind === 'zhulong') {
      if (!shot && ej === EJ_FLY && jetFade > 0) {
        const player = jets[0]
        frame.playerDepth = -((player.x - cam.x) * vSin + (player.y - cam.y) * vCos)
      }
      drawDragon ??= createDragonRenderer()
      drawDragon(frame, carrier, sky, sunlight)
    } else if (carrier) {
      drawCarrier ??= createCarrierRenderer()
      drawCarrier(frame, carrier, sky, sunlight, time)
    }
    if (!shot || falling()) drawWreckage()
    if (!shot) drawBolt(frame, air, p.flash)
    gpu?.backdrop(frame)
    worldLayer = null
    if (shot) {
      if (falling()) {
        worldLayer = frame.trails
        drawWeapons()
        gpu?.weapons(frame)
        worldLayer = null
      }
      return false
    }
    const wobble = rattle(rollDenied, p.shake)
    const squad = wobble ? [{ ...jets[0], roll: jets[0].roll + wobble }, ...jets.slice(1)] : jets
    if (!falling()) planes.draw(frame, {
      p, time, introT, sunlight, air, clouds, outlineCol, spreadNow, burn, boost, jetFade, scale: jetSize(),
      lead: squad[0], guard: has('immune') ? Math.round(26 + 6 * Math.cos(time * 4)) : has('shield') ? -15 : 0,
      boarding: ej === EJ_DROP || ej === EJ_SEAL, climbTilt: flight.climbTilt,
      idleFlame: flameLength(0), flameBend: flameBend(), cockpit: cockpitIn(),
    }, { jets: squad, wreck, foes, allies, falling: sites.falling })
    const cockpitSheet = !!gpu && rolled && ej === EJ_FLY && jetFade === 0 && !chute.on && !wreck
    if (ej === EJ_FLY) worldLayer = frame.trails
    drawWeapons()
    if (bombs.airborne.length) drawBombs(frame, bombs)
    if (!cockpitSheet && worldLayer) {
      gpu.weapons(frame)
      worldLayer = null
    }
    if (!falling()) drawPilot()
    if (ej === EJ_FLY && jetFade > 0) effects.draw(frame, jets[0], jetSize(), time, jetFade, sunlight)
    if (p.weapons && !falling()) {
      if (stats.type === 'bomber' && armed()) drawImpact(frame, bombs, bombs.sight(jets[0], riseNow, time, foes), groundAt)
      drawSights(frame, { framed: !rolled, foes, allies, lockOn, lockT, lockTime: stats.lockTime, armed: armed(), time, sc: jetSize(), outlineCol, selected: carrier?.selected })
      drawCannonSight(frame, { solution: currentSight(), me: jets[0], foes, gunLoad: cannon.load(), scale: jetSize() })
    }
    if (cockpitSheet) {
      gpu.weapons(frame)
      worldLayer = null
    }
    return cockpitSheet
  }

  function render(gpu) {
    if (W === 0) return bytes
    if (daylight.sample(p) !== sunlight) rebuildPalettes()
    if (!film(carrier)) {
      updateView()
      vaporMotion(air, cam, vYaw, speedNow)
      return renderFrame(gpu, null, air)
    }
    // 镜头切换只改变本帧的投影，保留玩家操作和下一步物理计算使用的视角。
    const saved = [cam.x, cam.y, cam.alt, vYaw, vCos, vSin, vQ, vS, vCx, vCy, vTan, vC, vK, vRoll]
    const shot = cameraShot(carrier, W, H, p.shake)
    cam.x = shot.x
    cam.y = shot.y
    cam.alt = shot.alt
    vYaw = shot.yaw
    vCos = Math.cos(vYaw)
    vSin = Math.sin(vYaw)
    vQ = shot.q
    vS = shot.scale
    vCx = shot.cx
    vCy = shot.cy
    vTan = shot.tilt
    vC = 1
    vK = vRoll = 0
    try {
      const sky = { ...air, whiteout: 0, mist: 0, obscured: false, bolt: null, flash: 0 }
      return renderFrame(gpu, shot, sky)
    } finally {
      [cam.x, cam.y, cam.alt, vYaw, vCos, vSin, vQ, vS, vCx, vCy, vTan, vC, vK, vRoll] = saved
    }
  }

  function renderFrame(gpu, shot, sky) {
    frameW = W
    frameH = H
    flameOut.count = 0
    aboardDone = false
    // in the cockpit the view rolls with the jet, so the world goes onto the square sheet first
    const rolled = vK > 0 || vRoll !== 0
    const w0 = W
    const h0 = H
    const f0 = fb
    const c0 = colY
    const z0 = zbuf
    const y0 = vCy
    if (rolled) {
      if (!sheet.length) {
        sheet = new Uint32Array(sheetSide * sheetSide)
        sheetColY = new Int32Array(sheetSide)
        sheetZ = new Float32Array(sheetSide * sheetSide)
        if (gpuLayers && gpu) sheetZ.fill(1e9)
      }
      W = sheetSide
      H = sheetSide
      fb = sheet
      colY = sheetColY
      zbuf = sheetZ
      const half = sheetSide >> 1
      vCx = half
      turnY = clamp(Math.round(pivotY * vK + y0 * (1 - vK)), 0, h0)
      vCy = half + (y0 - turnY)
      // only the part of the sheet the turned frame can see is drawn
      const c = Math.abs(Math.cos(vRoll))
      const s = Math.abs(Math.sin(vRoll))
      colLo = Math.max(0, half - Math.ceil(c * (w0 / 2) + s * Math.max(turnY, h0 - turnY)) - 2)
      colHi = Math.min(sheetSide, half + Math.ceil(c * (w0 / 2) + s * Math.max(turnY, h0 - turnY)) + 2)
      // (the frame may be turned right over, so either end of it may be on either side of the pivot)
      const tall = Math.max(turnY, h0 - turnY)
      rowLo = Math.max(0, half - Math.ceil(c * tall + s * (w0 / 2)) - 2)
      rowHi = Math.min(sheetSide, half + Math.ceil(c * tall + s * (w0 / 2)) + 2)
    } else {
      colLo = 0
      colHi = W
      rowLo = 0
      rowHi = H
    }
    let cockpitSheet
    try {
      cockpitSheet = drawWorld(gpu, rolled, z0, shot, sky)
    } finally {
      worldLayer = null
      if (rolled) {
        W = w0
        H = h0
        fb = f0
        colY = c0
        zbuf = z0
        vCx = W >> 1
        vCy = y0
      }
    }
    if (rolled) {
      if (cockpitSheet) fb.fill(0)
      else turnSheet()
      // the smooth flames were placed on the sheet: turn them with it
      const half = sheetSide >> 1
      const rc = Math.cos(vRoll)
      const rs = Math.sin(vRoll)
      for (let i = 0; i < flameOut.count; i++) {
        for (let n = 0; n < 3; n++) {
          const o = i * FLAME_F + n * 2
          const dx = flameData[o] - half
          const dy = flameData[o + 1] - half
          flameData[o] = (W >> 1) + rc * dx + rs * dy
          flameData[o + 1] = turnY - rs * dx + rc * dy
        }
      }
    }
    drawRain(fb, W, H, sky, shot ? 32 : speedNow, vYaw, vRoll, vC + vK, vK)
    if (rolled) {
      if (vK > 0.5 && ej === EJ_FLY) effects.cockpit({ W, H, fb, visor: gpu?.visor }, cockpitIn())
      drawCockpitView(gpu, cockpitSheet)
    }
    if (!shot && p.weapons && ej === EJ_FLY && time - impact.time < 0.62) drawDamage({ W, H, vYaw, vK, thread }, impact, time)
    if (!shot && threatT <= 90 && ej === EJ_FLY) drawThreat({
      W, H, vK, time, lead: jets[0], threatT, threatFrom, screenPoint, thread,
    })
    // the finish: an explosion's flash, glow, colour, darkened corners, grain
    look.bloom = p.bloom
    look.vivid = p.vivid + 0.35 * slowAmt
    look.vignette = p.vignette + 0.6 * slowAmt
    look.grain = p.grain
    look.flash = (shot ? shot.flash : flash) * clamp(p.flash, 0, 1)
    if (gpu) gpu.present(fb, look)
    else post.apply(fb, W, H, look)
    return bytes
  }

  return {
    setParams,
    resize,
    pointerMove,
    pointerLeave,
    replayIntro,
    toggleView,
    roll: requestRoll,
    /** where everyone is, for a map or a test: the lead jet, each enemy (state 0 is flying), and the lock */
    get sight() { return currentSight() },
    get magnification() { return 1 + (FOCUS_ZOOM - 1) * focusAmount },
    paintRadar(pixels) {
      const lead = pilotAt()
      return drawRadar(pixels, { carrier, time, lead, world, clouds, air, foes, allies, inbound, lock: lockOn, locked: lockT >= stats.lockTime, selected: carrier?.selected })
    },
    get tracked() {
      const f = foes[lockOn]
      if (!f || f.state !== 0 || f.visual < 0.35 || lockT < stats.lockTime) return null
      const me = jets[0]
      const range = Math.hypot(f.j.x - me.x, f.j.y - me.y, f.j.z - me.z)
      return { type: f.type, label: f.label, rank: f.rank, leader: f.leader, hp: f.hp, hpMax: f.hpMax, range: Math.round(range) }
    },
    get radar() {
      const lead = jets[0]
      return {
        me: {
          type: stats.type, x: lead.x, y: lead.y, z: lead.z, vx: lead.vx, vy: lead.vy, vz: riseNow,
          yaw: lead.yaw, pitch: lead.pitch, turrets: lead.turrets.map(turretInfo),
        },
        foes: foes.map(contact),
        allies: allies.map(contact),
        inbound: inbound.filter((m) => m.on && !m.ally).map((m) => m.from),
        lock: lockOn,
        locked: lockOn >= 0 && lockT >= stats.lockTime,
        attackers: foes.filter((f) => f.atk && f.state === 0).length,
      }
    },
    /** enemies shot down so far (since the player was last shot down himself) */
    get weather() { return air },
    get hour() { return daylight.current(p) },
    promote,
    get promotion() { return pending() },
    get career() { return career.hud },
    get command() { return command.hud },
    get combatSeconds() { return career.seconds },
    get kills() { return score.hud.total },
    get score() { return score.hud },
    get ended() { return ended() },
    get movie() { return film(carrier) },
    get filmTime() { return carrier?.arrival >= 0 ? carrier.arrival : carrier?.age ?? 0 },
    skipFilm() { skipFilm(carrier, sound) },
    get match() {
      const battle = campaign.encounter
      return {
        ...score.match(), rank: career.rank, finale: !!battle, victory: !!battle && !battle.body.hp,
        boss: battle?.kind, nodes: battle ? battle.nodes.length - battle.remaining : 0,
        ground: battle?.kind === 'zhulong' ? {
          hp: battle.body.hp, hpMax: battle.body.hpMax, beams: battle.beams, beamHits: battle.beamHits, beamEvades: battle.beamEvades, interrupts: battle.interrupts,
          bombs: did.bombs, bombHits: did.bombHits, bombDamage: did.bombDamage,
        } : undefined,
      }
    },
    get boss() { return carrier ? encounterReport(carrier) : null },
    get objective() {
      if (!carrier) return null
      const node = carrier.kind === 'zhulong' ? carrier.nodes[carrier.selected] ?? carrier.body : carrier.nodes[carrier.exposed] ?? carrier.body
      const j = node.j, me = pilotAt()
      const dx = j.x - me.x, dy = j.y - me.y
      const lock = carrier.nodes[carrier.tracking]?.launcher
      return {
        ...encounterReport(carrier), currentHp: node.hp, label: node.label,
        bearing: wrapAngle(Math.atan2(dx, -dy) - me.yaw), altitude: j.z - me.z,
        range: Math.round(Math.hypot(dx, dy, j.z-me.z) / 10) * 10,
        warning: carrier.droneLock?.target === player ? -1 : lock?.target === player ? carrier.tracking + 1 : 0,
        alert: carrier.alertUntil > carrier.clock ? carrier.alert : '',
        ripple: carrier.clock - carrier.ripple < 0.28,
      }
    },
    selectNode() {
      if (!carrier || (carrier.stage !== 'shield' && carrier.stage !== 'siege') || ej !== EJ_FLY || drill) return
      selectNode(carrier)
      lockOn = -1
      lockT = 0
    },
    get sortie() { return score.report() },
    get rewards() { return bonuses.hud },
    /** how many more hits the player's jet will take, and how many it takes when whole */
    get hull() { return Math.ceil(hull) },
    get hullMax() { return stats.hp },
    get repairProgress() { return hull < stats.hp ? repairElapsed / stats.repairInterval : 0 },
    get condition() { return jets[0].condition },
    get aircraft() { return stats },
    get rescuing() { return ej !== EJ_FLY },
    /** the enemy's missiles thrown off by a roll so far */
    get evades() { return evades },
    /** counter-attacks made so far, and whether one may be made right now */
    get counters() { return counters },
    get counterOpen() { return stats.hasRails && counterT > 0 && armed() },
    /** 0..1: how far into the slow motion of a missile thrown off things are */
    get slow() { return slowAmt },
    get region() { return pilotRegion() },
    get coordinates() {
      const jet = pilotAt()
      return { x: (Math.floor(jet.x) + world.offset.x) & (N - 1), y: (Math.floor(jet.y) + world.offset.y) & (N - 1), yaw: jet.yaw }
    },
    get crashSites() { return sites.sites },
    /** seconds until a missile arrives (99 when none is coming) */
    get threat() { return threatT },
    get transmission() { return radio.call },
    /** the cannon's trigger, held or let go */
    setFire(on) {
      if (on && !firing && armed()) {
        if (cannon.load()) sound('empty')
        else triggerTap = true
      }
      firing = on
    },
    /**
     * What is left to fire: rounds and missiles, how many of each when full (0: no limit), and how
     * far through reloading each is (0 while it is not reloading, then up towards 1).
     */
    get ammo() {
      const t = reloadTime()
      ammoOut.staminaMax = jets[0].staminaMax
      ammoOut.stamina = jets[0].stamina
      ammoOut.rolls = Math.floor((jets[0].stamina + 1e-7) / rolls.cost[stats.type])
      ammoOut.cost = rolls.cost[stats.type]
      ammoOut.denied = rollDenied > 0
      ammoOut.boostReserve = afterburner.reserve
      ammoOut.boostFree = !!drill || !p.boostSeconds || has('afterburn')
      ammoOut.boosting = boost > 0.18
      ammoOut.type = stats.type
      ammoOut.repairInterval = stats.repairInterval
      ammoOut.lockTime = stats.lockTime
      ammoOut.hasRails = stats.hasRails
      ammoOut.bombs = stats.type === 'bomber' && !bombs.remaining ? BOMB_COUNT : 0
      ammoOut.bombLoad = bombs.progress
      ammoOut.bombTime = bombs.remaining
      ammoOut.bombEta = bombs.eta
      ammoOut.bombResult = bombs.result
      ammoOut.rounds = cannon.count() * stats.volleySize
      ammoOut.roundsMax = cannon.limit() * stats.volleySize
      ammoOut.gunLoad = cannon.progress(t)
      ammoOut.missiles = rails.count()
      ammoOut.missilesMax = rails.limit()
      ammoOut.missileLoad = rails.progress(t)
      return ammoOut
    },
    /** a missile */
    missile() { if (!pending()) fireMissile() },
    get bombSight() {
      if (stats.type !== 'bomber' || !armed()) return null
      return { ...bombs.sight(jets[0], riseNow, time, foes), impact: bombs.impact, airborne: bombs.airborne.length }
    },
    /** a loop: over the top and round again */
    loop(dir = 1) { if (!pending()) startLoop(dir) },
    /**
     * A training flight begins, changes or ends (''): see Drill. It begins and ends with a clear
     * sky: nothing of the enemy's is left in the air, and the jet is whole.
     */
    drill(mode) {
      if (mode === drill || pending() || !score.lives || falling()) return
      clearRewards()
      if (!drill || !mode) afterburner.reset()
      if (!drill) combatType = stats.type
      const type = mode ? 'fighter' : byType[p.playerType]?.type ?? combatType
      if (stats.type !== type || !drill || !mode) {
        stats = equip(type, mode)
        configurePlayer(jets[0])
        rearm()
      }
      if (!drill || !mode) clearHostileFire()
      if (!drill || !mode) {
        foes.length = 0
        hull = stats.hp
        slowT = 0
        counterT = 0
        volley = 0
        lockOn = -1
        lockT = 0
        for (const m of missiles) m.target = -1
      }
      if (!mode || mode === 'calm') {
        for (const m of inbound) m.on = false
        threatT = 99
      }
      trainingMissileWait = mode === 'attack' ? 2.5 : 0
      drill = mode
      bombs.reset()
      storm.reset(p.seed)
      climate.forecast(drill ? trainingSky : p, daylight.current(p), pilotRegion())
      clouds.arrange()
      syncFoes()
    },
    /** what the player has done so far (counts that only go up) and how things stand, for the tutorial */
    get did() {
      const lead = jets[0]
      did.rolling = lead.stunt >= 0
      did.evades = evades
      did.counters = counters
      did.yaw = lead.yaw
      did.z = lead.z
      did.height = lead.z - groundAt(lead.x, lead.y)
      did.boost = boost
      did.lock = lockOn < 0 || !armed() ? 0 : Math.min(1, lockT / stats.lockTime)
      did.threat = threatT
      did.hands = flight.hands
      did.out = ej !== EJ_FLY
      did.counterOpen = counterT > 0 && armed()
      did.foe = foes.some((f) => f.state === 0)
      did.gunDry = !!cannon.load()
      did.missilesDry = !!rails.load()
      return did
    },
    setKeys,
    step,
    render,
    get width() { return W },
    get height() { return H },
    /** the smooth flames to lay over this frame (none while the flames are drawn in pixels) */
    get flames() { return flameOut },
    /** the view the camera is in, or heading for */
    get view() { return viewTarget === 2 ? 'cockpit' : viewTarget === 1 ? 'chase' : 'top' },
    /**
     * How things stand, for the sound: the thrusters (0..1), the jet's speed against its cruising
     * speed, how far into the cockpit the camera is, how near the jet is to it (1 = flying it),
     * how much open air is rushing past the pilot (he is out of the jet), and the dive warning.
     */
    get audio() {
      const lead = jets[0]
      const out = ej === EJ_ROCKET || ej === EJ_CHUTE || ej === EJ_DROP
      audio.type = stats.type
      audio.rounds = did.rounds
      audio.rate = gunRate
      audio.bank = Math.min(1, Math.abs(lead.roll))
      audio.threatPan = Math.sin(threatFrom) * 0.58
      audio.boost = boost
      audio.speed = (ej === EJ_FLY ? speedNow : lead.away ? 0 : Math.hypot(lead.vx, lead.vy)) / Math.max(1, stats.speed)
      audio.cockpit = vK
      const far = lead.away ? 1e9 : Math.hypot(lead.x - cam.x, lead.y - cam.y, lead.z - cam.alt)
      audio.jet = ej === EJ_FLY ? 1 : 1 / (1 + (far / (46 * jetSize())) ** 2)
      audio.air = out ? 1 : 0
      audio.alarm = flight.warn ? 1 : 0
      audio.spray = spray
      audio.gun = Math.max(armed() && time - lastRound < 1 / byType.fighter.gunRate ? 1 : 0, foeGun * 0.6)
      audio.rain = air.rainHere
      audio.gust = air.gustHere
      audio.cloud = inCloud && ej === EJ_FLY ? 1 : 0
      // (a missile on its way: 0 none … towards 1 as it closes; 1 while a roll would throw it off)
      audio.slow = slowAmt
      audio.threat = threatT > 90 ? 0 : threatT <= PARRY * 0.85 ? 1 : clamp(1 - threatT / 3.5, 0.05, 0.95)
      audio.lock = lockOn < 0 || !armed() ? 0 : Math.max(0.02, Math.min(1, lockT / stats.lockTime))
      if (film(carrier)) {
        audio.jet = 0.22
        audio.gun = audio.alarm = audio.threat = audio.lock = audio.slow = 0
      }
      return audio
    },
    /** the things that have happened since this was last asked, for the sound; asking empties the list */
    takeSounds() {
      const list = heard.slice()
      heard.length = 0
      return list
    },
    takeStunt() {
      const current = maneuver
      maneuver = null
      return !drill && ej === EJ_FLY && counterT <= 0 && threatT > 3 ? current : null
    },
  }
}
