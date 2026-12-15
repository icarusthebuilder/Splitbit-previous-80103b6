import { expect, it } from 'vitest'
import { tokenWeightedMean } from '@splitbit/shared'

it('weights launchpad scores by measured tokens, including small cohorts', () => {
  const days = [{ tokens: 1, fairness: 100 }, { tokens: 9, fairness: 40 }]
  expect(tokenWeightedMean(days, day => day.fairness)).toBe(46)
  expect(tokenWeightedMean([], () => 100)).toBe(0)
})
