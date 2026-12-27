import { useState, type ReactNode } from 'react'
import { formatTimestamp } from '../domain/dates'
import { formatMoney } from '../domain/money'
import type { Transfer } from '../points/convert'
import { PARTNER_DATA } from '../points/partners'
import { centsPerPoint, totalTaxesMinor } from '../points/value'
import type { Evaluated } from '../results'

const n = (value: number) => value.toLocaleString('en-US')
const points = (t: Transfer) => `${t.estimated ? 'at least ' : ''}${n(t.amexPoints)}`

function feesLabel({ offer }: Evaluated): string {
  if (!offer.taxes) return 'fees unknown'
  const { amountMinor, currency, scope } = offer.taxes
  const suffix = { per_person: ' per person', total: ' total', unknown: ' (per person or total not stated)' }[scope]
  return `${formatMoney(amountMinor, currency)}${suffix}`
}

/** One way to book, in brief. Shared by the result card and the details view. */
export function OptionSummary({ item, passengers }: { item: Evaluated; passengers: number }) {
  const { offer, partner, cost, seatCheck } = item
  const seats = offer.seats === null ? 'seats unknown' : `${offer.seats} seat${offer.seats === 1 ? '' : 's'}`
  return (
    <span className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 text-left">
      <span className="font-medium">{offer.programName}</span>
      <span className="text-right text-2xl font-bold tracking-tight text-accent tabular-nums">{cost ? points(cost.incremental) : '—'}</span>
      <span className="text-sm text-muted">
        {offer.milesPerPassenger === null ? 'Miles unknown' : `${n(offer.milesPerPassenger)} miles${passengers > 1 ? ' each' : ''}`}
        {' + '}{feesLabel(item)}{' · '}{seats}
      </span>
      <span className="self-start text-right text-sm text-muted">
        {cost ? 'Amex points' : partner ? 'price unknown' : 'no Amex transfer'}
      </span>
      {partner?.via && <span className="col-span-2 text-sm text-muted">Transfer through {partner.via}</span>}
      {cost && cost.exciseFeeMinor > 0 && (
        <span className="col-span-2 text-sm text-muted">Plus {formatMoney(cost.exciseFeeMinor, 'USD')} Amex transfer fee</span>
      )}
      {seatCheck === 'too_few' && <span className="col-span-2 text-sm font-medium text-bad">Not enough seats for {passengers}</span>}
      {seatCheck === 'unknown' && passengers > 1 && (
        <span className="col-span-2 text-sm font-medium text-warn">May not have {passengers} seats</span>
      )}
      {cost?.shortfall != null && cost.shortfall > 0 && (
        <span className="col-span-2 text-sm text-warn">{n(cost.shortfall)} more than your balance</span>
      )}
    </span>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  )
}

export function OptionDetails({ item, passengers, open }: { item: Evaluated; passengers: number; open: boolean }) {
  const { offer, partner, cost, totalMiles, existingMiles, bonusBps } = item
  const [cash, setCash] = useState('')
  const cashFare = Number(cash)
  const value = cost && cash && Number.isFinite(cashFare) && cashFare > 0
    ? centsPerPoint({
        cashFareTotalMinor: Math.round(cashFare * 100), cashCurrency: 'USD',
        taxes: offer.taxes, passengers, grossAmexPoints: cost.gross.amexPoints, transferFeeMinor: cost.grossExciseFeeMinor,
      })
    : null
  const taxTotal = totalTaxesMinor(offer.taxes, passengers)

  return (
    <li className="border-t border-line first:border-t-0">
      <details open={open} className="group">
        <summary className="block list-none px-4 py-3 hover:bg-tint">
          <OptionSummary item={item} passengers={passengers} />
          <span className="mt-1 flex items-center gap-1 text-sm font-medium text-accent">
            How the points add up
            <svg viewBox="0 0 12 12" className="size-3 group-open:rotate-180" aria-hidden="true">
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </summary>

        <div className="space-y-4 bg-page px-4 py-4 text-sm">
          {!partner && (
            <p>Amex has no transfer to {offer.programName} on our list, so there is no Amex price. You would need miles there already.</p>
          )}
          <dl>
            {totalMiles !== null && <Line label={`Miles for ${passengers}`}>{n(totalMiles)}</Line>}
            {cost && partner && (
              <>
                <Line label="Miles you already have">{n(existingMiles)}</Line>
                <Line label="Transfer rate (Amex : miles)">{partner.amexUnits} : {partner.partnerUnits}</Line>
                <Line label="Full price in Amex points">{points(cost.grossBase)}</Line>
                {bonusBps > 0 && <Line label={`Full price with your ${bonusBps / 100}% bonus`}>{points(cost.gross)}</Line>}
                {bonusBps > 0 && <Line label="To transfer without the bonus">{points(cost.incrementalBase)}</Line>}
                <Line label="Amex points to transfer">{points(cost.incremental)}</Line>
                {partner.exciseFee && <Line label="Amex transfer fee (US airlines)">{formatMoney(cost.exciseFeeMinor, 'USD')}</Line>}
              </>
            )}
            <Line label={`Taxes and fees for ${passengers}`}>
              {offer.taxes && taxTotal !== null ? formatMoney(taxTotal, offer.taxes.currency) : 'Unknown'}
            </Line>
            <Line label="Seats last seen">{offer.observedAt ? formatTimestamp(offer.observedAt) : 'Unknown'}</Line>
            <Line label="Imported">{formatTimestamp(offer.importedAt)}</Line>
          </dl>
          {cost && partner && (
            <div className="space-y-1 text-muted">
              {partner.note && <p className="text-ink">{partner.note}</p>}
              <p>
                Rounded up to {n(partner.increment ?? 1)}-point steps. Rates checked {PARTNER_DATA.verifiedDate} with{' '}
                {PARTNER_DATA.sources.map((s, i) => (
                  <span key={s.url}>{i > 0 && ' and '}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>
                ))}.
                {bonusBps > 0 && ' You entered the bonus yourself, so confirm it with Amex.'}
              </p>
              {cost.incremental.exceedsMax && <p className="text-bad">This is above the most you can transfer to this program.</p>}
            </div>
          )}
          {cost && (
            <div>
              <label className="label" htmlFor={`cash-${offer.id}`}>
                Cash price of the same flight and cabin, {passengers === 1 ? '1 traveler' : `all ${passengers} travelers`} (USD)
              </label>
              <input id={`cash-${offer.id}`} className="field max-w-48" inputMode="decimal" value={cash}
                onChange={(e) => setCash(e.target.value.replace(/[^\d.]/g, ''))} />
              {value && (
                <p className="mt-2" role="status">
                  {'cents' in value
                    ? <>Worth <strong>{value.cents.toFixed(2)}¢ per Amex point</strong>, after fees.</>
                    : <>Can’t work out a value: {value.unavailable}.</>}
                </p>
              )}
            </div>
          )}
          {offer.bookingUrl && (
            <p>
              <a href={offer.bookingUrl} target="_blank" rel="noreferrer">Open link from your import</a>{' '}
              <span className="text-muted">({new URL(offer.bookingUrl).hostname})</span>
            </p>
          )}
        </div>
      </details>
    </li>
  )
}
