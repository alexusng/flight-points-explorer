import type { AwardOffer } from './types'

/** Identifies one physical flight and cabin. Null when the source left out part of its identity. */
export function flightKey(offer: AwardOffer): string | null {
  const { operatingCarrier, flightNumber, departureAt, origin, destination, cabin } = offer
  if (!operatingCarrier || !flightNumber || !departureAt) return null
  return [operatingCarrier, flightNumber, origin, destination, departureAt, cabin].join('|').toUpperCase()
}
