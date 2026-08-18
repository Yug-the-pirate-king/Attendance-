const EPSILON = 1e-9

/**
 * Given attended lectures, total eligible lectures, and a target percentage,
 * returns either how many more classes can safely be skipped, or how many
 * consecutive classes must be attended to reach the target.
 *
 * If `lectureCount` is provided, the returned `value` is in lecture-credit units.
 */
export function calculateBunkBudget(attended, totalEligible, targetPercent, options = {}) {
  const R = targetPercent / 100
  const lectureCount = options.lectureCount || 1

  if (totalEligible === 0) {
    return { status: 'no_data', value: 0, currentPercent: 0 }
  }

  const currentPercent = (attended / totalEligible) * 100

  if (currentPercent >= targetPercent) {
    // Safe to skip: max S such that attended / (totalEligible + S) >= R
    const raw = attended / R - totalEligible
    const safeSkips = Math.floor(raw + EPSILON)
    return { status: 'safe', value: Math.max(safeSkips, 0) * lectureCount, currentPercent }
  } else {
    // Must attend: min N such that (attended + N) / (totalEligible + N) >= R
    const raw = (R * totalEligible - attended) / (1 - R)
    const mustAttend = Math.ceil(raw - EPSILON)
    return { status: 'catch_up', value: Math.max(mustAttend, 0) * lectureCount, currentPercent }
  }
}
