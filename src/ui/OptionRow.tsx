import type { ReactNode } from 'react'
import { describeAge, formatTimestamp, hoursSince, STALE_HOURS } from '../domain/dates'
import { formatMoney } from '../domain/money'
import { transferChecklist } from '../points/checklist'
import type { Transfer } from '../points/convert'
import { PARTNER_DATA } from '../points/partners'
import { totalTaxesMinor } from '../points/value'
import { judge, VERDICT_LABELS, type Verdict } from '../points/verdict'
import type { Evaluated } from '../results'
import { Chevron } from './icons'

const n = (value: number) => value.toLocaleString('en-US')
const points = (t: Transfer) => `${t.estimated ? 'at least ' : ''}${n(t.amexPoints)}`

export function feesLabel({ offer }: Evaluated, passengers: number): string {
  if (!offer.taxes) return 'fees unknown'
  const { amountMinor, currency, scope } = offer.taxes
  const suffix = { per_person: ' per person', total: ' total', unknown: ' (per person or total not stated)' }[scope]
  // For one traveler, per person and total are the same amount.
  return `${formatMoney(amountMinor, currency)}${passengers > 1 ? suffix : ''}`
}

/** Fees in other currencies are converted, so the result is only close. */
export const overallLabel = ({ overallMinor, offer }: Evaluated) =>
  overallMinor === null ? null : `${offer.taxes?.currency === 'USD' ? '' : 'about '}${formatMoney(overallMinor, 'USD')}`

type OptionProps = {
  item: Evaluated
  passengers: number
  /** Cash price for one traveler, in US cents. */
  fare: number | undefined
  minCents: number
}

const VERDICT_STYLES = { good: 'bg-accent text-on-accent', fair: 'bg-tint text-ink', cash: 'bg-warn-bg text-warn' }

function VerdictTag({ verdict }: { verdict: Verdict | null }) {
  if (!verdict || verdict.kind === 'unknown') return null
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VERDICT_STYLES[verdict.kind]}`}>
      {VERDICT_LABELS[verdict.kind]} · {verdict.cents.toFixed(1)}¢ per point
    </span>
  )
}

/** Miles, fees and seats for one way to book. */
export function priceLine(item: Evaluated, passengers: number): string {
  const { milesPerPassenger: miles, seats } = item.offer
  return [
    `${miles === null ? 'Miles unknown' : `${n(miles)} miles${passengers > 1 ? ' each' : ''}`} + ${feesLabel(item, passengers)}`,
    seats === null ? 'seats unknown' : `${seats} seat${seats === 1 ? '' : 's'}`,
  ].join(' · ')
}

export function AmexPrice({ item: { cost, partner } }: { item: Evaluated }) {
  return (
    <span className="text-right">
      <span className="block text-2xl leading-tight font-semibold tracking-tight tabular-nums">{cost ? points(cost.incremental) : '—'}</span>
      <span className="block text-sm text-muted">{cost ? 'Amex points' : partner ? 'price unknown' : 'no Amex transfer'}</span>
    </span>
  )
}

/** Everything about one way to book that could change the decision. */
export function OptionNotes({ item, passengers, fare, minCents }: OptionProps) {
  const verdict = fare ? judge(item, passengers, fare, minCents) : null
  const { offer, partner, cost, seatCheck, bookable } = item
  return (
    <>
      <VerdictTag verdict={verdict} />
      {offer.observedAt && hoursSince(offer.observedAt) >= STALE_HOURS && <span className="text-warn">Last seen {describeAge(offer.observedAt)}</span>}
      {partner?.via && <span className="text-muted">Transfer through {partner.via}{partner.relay && ', which can take days'}</span>}
      {cost && cost.exciseFeeMinor > 0 && <span className="text-muted">Plus {formatMoney(cost.exciseFeeMinor, 'USD')} Amex transfer fee</span>}
      {!bookable && seatCheck !== 'too_few' && <span className="font-medium text-bad">This flight has left</span>}
      {seatCheck === 'too_few' && <span className="font-medium text-bad">Not enough seats for {passengers}</span>}
      {seatCheck === 'unknown' && passengers > 1 && <span className="font-medium text-warn">May not have {passengers} seats</span>}
      {cost?.shortfall != null && cost.shortfall > 0 && <span className="text-warn">{n(cost.shortfall)} more than your balance</span>}
    </>
  )
}

/** One way to book, in brief. Shared by the result card and the details view. */
export function OptionSummary(props: OptionProps) {
  const { item, passengers } = props
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-left">
      <span>
        <span className="block font-medium">{item.offer.programName}</span>
        <span className="block text-sm text-muted">{priceLine(item, passengers)}</span>
      </span>
      <AmexPrice item={item} />
      <span className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 text-sm empty:hidden"><OptionNotes {...props} /></span>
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

export function OptionDetails({ item, passengers, fare, minCents, open, ticks, onTick }: OptionProps & {
  open: boolean
  /** IDs of the checklist steps already done. */
  ticks: string[]
  onTick: (step: string, done: boolean) => void
}) {
  const { offer, partner, cost, totalMiles, existingMiles, bonusBps } = item
  const verdict = fare ? judge(item, passengers, fare, minCents) : null
  const steps = transferChecklist(item, passengers)
  const taxTotal = totalTaxesMinor(offer.taxes, passengers)

  return (
    <li className="border-t border-line first:border-t-0">
      <details open={open} className="group">
        <summary className="block list-none px-4 py-3 hover:bg-tint">
          <OptionSummary item={item} passengers={passengers} fare={fare} minCents={minCents} />
          <span className="mt-1 flex items-center gap-1 text-sm font-medium text-accent">
            How the points add up
            <Chevron className="size-3 group-open:rotate-180" />
          </span>
        </summary>

        <div className="space-y-4 bg-page px-4 py-4 text-sm">
          {verdict && (
            <p role="status" className="text-base">
              {verdict.kind === 'unknown'
                ? <>No verdict: {verdict.reason}.</>
                : <><strong>{VERDICT_LABELS[verdict.kind]}.</strong> Each point replaces {verdict.cents.toFixed(2)}¢ of cash. Your minimum is {minCents}¢.</>}
            </p>
          )}
          {!partner && (
            <p>We know no way to turn Amex points into {offer.programName} miles, so there is no Amex price. You would need miles there already.</p>
          )}
          <dl>
            {totalMiles !== null && <Line label={`Miles for ${passengers}`}>{n(totalMiles)}</Line>}
            {cost && partner && (
              <>
                <Line label="Miles you already have">{n(existingMiles)}</Line>
                <Line label="Transfer rate (Amex : miles)">{partner.amexUnits} : {partner.partnerUnits}{partner.relay && partner.relay.blockBonus > 0 && `, plus ${n(partner.relay.blockBonus)} per ${n(partner.relay.blockPoints)}`}</Line>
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
            {overallLabel(item) && <Line label={`Overall, with points and miles held at ${minCents}¢`}>{overallLabel(item)}</Line>}
            <Line label="Seats last seen">{offer.observedAt ? formatTimestamp(offer.observedAt) : 'Unknown'}</Line>
            <Line label="Imported">{formatTimestamp(offer.importedAt)}</Line>
          </dl>
          {cost && partner && (
            <div className="space-y-1 text-muted">
              {partner.note && <p className="text-ink">{partner.note}</p>}
              <p>
                Rounded up to {n(partner.increment ?? 1)}-point steps. Rates checked {PARTNER_DATA.verifiedDate} with{' '}
                {PARTNER_DATA.sources.map((s, i) => (
                  <span key={s.url}>{i > 0 && (i === PARTNER_DATA.sources.length - 1 ? ' and ' : ', ')}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>
                ))}.
                {bonusBps > 0 && ' You entered the bonus yourself, so confirm it with Amex.'}
              </p>
              {cost.incremental.exceedsMax && <p className="text-bad">This is above the most you can transfer to this program.</p>}
            </div>
          )}
          {steps.length > 0 && (
            <details className="rounded-xl border border-line bg-card">
              <summary className="px-4 py-3 text-base font-semibold">Transfer checklist</summary>
              <ol className="space-y-1 px-4 pb-4">
                {steps.map((step) => (
                  <li key={step.id}>
                    <label className="flex gap-3 py-2">
                      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={ticks.includes(step.id)}
                        onChange={(e) => onTick(step.id, e.target.checked)} />
                      <span>{step.text}</span>
                    </label>
                  </li>
                ))}
              </ol>
            </details>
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
