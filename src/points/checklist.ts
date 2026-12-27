import { STALE_HOURS, hoursSince, describeAge } from '../domain/dates'
import { formatMoney } from '../domain/money'
import type { Evaluated } from '../results'
import { milesCredited } from './convert'

const n = (value: number) => value.toLocaleString('en-US')

/** The ID stays the same when amounts change, so a ticked step stays ticked. */
export type Step = { id: string; text: string }

/** Everything to settle before an irreversible transfer, in order. Empty when the flight cannot be booked. */
export function transferChecklist(item: Evaluated, passengers: number, now = new Date()): Step[] {
  const { offer, partner, cost, existingMiles, bonusBps, totalMiles } = item
  if (!item.bookable || !partner || !cost || totalMiles === null) return []
  const age = offer.observedAt ? hoursSince(offer.observedAt, now) : null
  const seen = offer.observedAt === null ? 'We do not know when it was last seen.'
    : `It was last seen ${describeAge(offer.observedAt, now)}${age! >= STALE_HOURS ? ', so it may be gone' : ''}.`
  const seats = passengers === 1 ? 'the seat is' : `all ${passengers} seats are`
  const price = `${n(totalMiles)} miles`
  const steps: Step[] = []
  const add = (id: string, text: string) => steps.push({ id, text })
  if (cost.shortfall) add('short', `You are ${n(cost.shortfall)} Amex points short. Do not transfer until you have enough for the whole booking.`)
  add('seats', `On ${offer.programName}'s site, check that ${seats} still bookable for ${price}. ${seen}`)

  const points = cost.incremental.amexPoints
  if (points === 0) {
    add('book', `You already have enough miles, so do not transfer anything. Book with ${offer.programName}.`)
    return steps
  }

  const first = partner.via ?? offer.programName
  add('name', `Check that the name on your ${first} account matches your Amex account exactly.`)
  if (partner.via) add('link', `Link your ${partner.via} and ${offer.programName} accounts, and confirm Avios can move between them today.`)
  const credited = milesCredited(points, partner, bonusBps)
  const spare = existingMiles + credited - totalMiles
  add(
    'amount',
    `On Amex's transfer screen, check that ${n(points)} points become ${n(credited)} miles${bonusBps ? ` with your ${bonusBps / 100}% bonus` : ''}` +
      `${cost.exciseFeeMinor ? `, and that the fee is about ${formatMoney(cost.exciseFeeMinor, 'USD')}` : ''}.`,
  )
  add('transfer', `Transfer ${n(points)} points to ${first}. This cannot be undone.`)
  if (partner.via) add('move', `Move ${n(credited)} Avios from ${partner.via} to ${offer.programName}.`)
  add('book', `When the miles arrive, book right away.${spare > 0 ? ` You will have ${n(spare)} miles left over.` : ''}`)
  return steps
}
