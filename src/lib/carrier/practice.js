import { createCampaign } from '../eject/scene.js'
import { createCareer, threshold, MAX_RANK } from '../career.js'
import { balanced } from '../perks.js'

export function finalApproach() {
  const campaign = createCampaign()
  campaign.career = createCareer(threshold(MAX_RANK))
  for (let i = 0; i < MAX_RANK - 1; i++) campaign.career.promote(balanced[i])
  return campaign
}

export function bossPractice(opponent) {
  const campaign = finalApproach()
  campaign.career.promote(balanced[MAX_RANK - 1])
  campaign.practice = opponent
  return campaign
}
