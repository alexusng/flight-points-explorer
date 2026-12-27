import type { AwardOffer } from './types'

/** Identifies one physical flight and cabin. Null when the source left out part of its identity. */
export function flightKey(offer: AwardOffer): string | null {
  const { operatingCarrier, flightNumber, departureAt, origin, destination, cabin } = offer
  if (!operatingCarrier || !flightNumber || !departureAt) return null
  return [operatingCarrier, flightNumber, origin, destination, departureAt, cabin].join('|').toUpperCase()
}

/** Equal for the same offer, whichever import or check it came from. */
export const offerIdentity = (offer: AwardOffer): string =>
  JSON.stringify({ ...offer, id: null, importedAt: null, observedAt: null, bookingUrl: null })

/** Identifies a flight in saved trips and cash prices, even when its flight number or time is missing. */
export const saveKey = (offer: AwardOffer): string => flightKey(offer) ?? offerIdentity(offer)
