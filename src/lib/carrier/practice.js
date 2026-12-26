import { createCampaign } from '../eject/scene.js'
import { createCareer, threshold, MAX_RANK } from '../career.js'
import { balanced } from '../perks.js'

export function finalApproach(plan = balanced) {
  const campaign = createCampaign()
  campaign.career = createCareer(threshold(MAX_RANK))
  for (let i = 0; i < MAX_RANK - 1; i++) campaign.career.promote(plan[i])
  return campaign
}

export function bossPractice(opponent, plan = balanced) {
  const campaign = finalApproach(plan)
  campaign.career.promote(plan[MAX_RANK - 1])
  campaign.practice = opponent
  return campaign
}
