import { STALE_HOURS, hoursSince, describeAge } from '../domain/dates'
import { formatMoney } from '../domain/money'
import type { Evaluated } from '../results'
import { milesCredited } from './convert'

const n = (value: number) => value.toLocaleString('en-US')

/** Everything to settle before an irreversible transfer, in order. */
export function transferChecklist(item: Evaluated, passengers: number, now = new Date()): string[] {
  const { offer, partner, cost, existingMiles, bonusBps, totalMiles } = item
  if (!partner || !cost || totalMiles === null) return []
  const age = offer.observedAt ? hoursSince(offer.observedAt, now) : null
  const seen = offer.observedAt === null ? 'We do not know when it was last seen.'
    : `It was last seen ${describeAge(offer.observedAt, now)}${age! >= STALE_HOURS ? ', so it may be gone' : ''}.`
  const seats = passengers === 1 ? 'the seat is' : `all ${passengers} seats are`
  const price = `${n(totalMiles)} miles`
  const steps = [`On ${offer.programName}'s site, check that ${seats} still bookable for ${price}. ${seen}`]

  const points = cost.incremental.amexPoints
  if (points === 0) return [...steps, `You already have enough miles, so do not transfer anything. Book with ${offer.programName}.`]

  const first = partner.via ?? offer.programName
  steps.push(`Check that the name on your ${first} account matches your Amex account exactly.`)
  if (partner.via) steps.push(`Link your ${partner.via} and ${offer.programName} accounts, and confirm Avios can move between them today.`)
  const credited = milesCredited(points, partner, bonusBps)
  const spare = existingMiles + credited - totalMiles
  steps.push(
    `On Amex's transfer screen, check that ${n(points)} points become ${n(credited)} miles${bonusBps ? ` with your ${bonusBps / 100}% bonus` : ''}` +
      `${cost.exciseFeeMinor ? `, and that the fee is about ${formatMoney(cost.exciseFeeMinor, 'USD')}` : ''}.`,
    `Transfer ${n(points)} points to ${first}. This cannot be undone.`,
  )
  if (partner.via) steps.push(`Move ${n(credited)} Avios from ${partner.via} to ${offer.programName}.`)
  steps.push(`When the miles arrive, book right away.${spare > 0 ? ` You will have ${n(spare)} miles left over.` : ''}`)
  return steps
}
