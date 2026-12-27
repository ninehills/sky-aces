import { createCampaign } from '../eject/scene.js'
import { threshold, MAX_RANK } from '../career.js'
import { balanced } from '../perks.js'

function practice(plan, rank) {
  return createCampaign(undefined, { initialXP: threshold(MAX_RANK), preset: plan.slice(0, rank) })
}

export function finalApproach(plan = balanced) {
  return practice(plan, MAX_RANK - 1)
}

export function bossPractice(opponent, plan = balanced) {
  const campaign = practice(plan, MAX_RANK)
  campaign.practice = opponent
  return campaign
}
