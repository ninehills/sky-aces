import pkg from '../../package.json' with { type: 'json' }
import { PROTECTION } from '../lib/career.js'
import { rewards } from '../lib/rewards.js'

export const trialRules = {
  version: pkg.version,
  effectSeconds: {
    promotion: PROTECTION,
    ...Object.fromEntries(rewards.filter(effect => effect.seconds).map(({ id, seconds }) => [id, seconds])),
  },
}
