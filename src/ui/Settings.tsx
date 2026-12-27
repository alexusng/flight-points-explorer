import { PARTNER_DATA, PARTNERS } from '../points/partners'
import { activeBonusBps, type Bonus, type Preferences } from '../preferences'
import { useInstallPrompt } from './install'

function CountInput({ id, value, onChange }: { id: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <input
      id={id}
      className="field"
      inputMode="numeric"
      autoComplete="off"
      value={value === null ? '' : value.toLocaleString('en-US')}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 9)
        onChange(digits ? Number(digits) : null)
      }}
    />
  )
}

function without<T>(record: Record<string, T>, id: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== id))
}

export function Settings({ prefs, onChange, onClear }: {
  prefs: Preferences
  onChange: (prefs: Preferences) => void
  onClear: () => void
}) {
  const install = useInstallPrompt()
  const setMiles = (id: string, miles: number | null) =>
    onChange({ ...prefs, programMiles: miles === null ? without(prefs.programMiles, id) : { ...prefs.programMiles, [id]: miles } })
  const setBonus = (id: string, bonus: Bonus | null) =>
    onChange({ ...prefs, bonuses: bonus ? { ...prefs.bonuses, [id]: bonus } : without(prefs.bonuses, id) })

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>

      <section className="panel">
        <h2 className="text-lg font-semibold">Your points</h2>
        <p className="mt-1 text-sm text-muted">
          Saved only in this browser. Anyone who can use this browser profile can see them.
        </p>
        <div className="mt-3 max-w-xs">
          <label className="label" htmlFor="amex-balance">Amex Membership Rewards points</label>
          <CountInput id="amex-balance" value={prefs.amexBalance} onChange={(amexBalance) => onChange({ ...prefs, amexBalance })} />
        </div>
        <div className="mt-4 max-w-xs">
          <label className="label" htmlFor="min-cents">Lowest value you accept per point</label>
          <select id="min-cents" className="field" value={prefs.minCents} onChange={(e) => onChange({ ...prefs, minCents: Number(e.target.value) })}>
            {[0.8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((c) => <option key={c} value={c}>{c}¢</option>)}
          </select>
          <p className="mt-1 text-sm text-muted">Below this, the app says to pay cash. At 1.3 times this or more, it is a good deal.</p>
        </div>
      </section>

      <section className="panel">
        <h2 className="text-lg font-semibold">Airline programs</h2>
        <p className="mt-1 text-sm text-muted">
          Add miles you already have, or a transfer bonus Amex is offering you. Rates checked {PARTNER_DATA.verifiedDate} with{' '}
          {PARTNER_DATA.sources.map((s, i) => (
            <span key={s.url}>{i > 0 && (i === PARTNER_DATA.sources.length - 1 ? ' and ' : ', ')}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>
          ))}. Your account may differ.
        </p>
        <ul className="mt-3 divide-y divide-line">
          {PARTNERS.map((p) => {
            const miles = prefs.programMiles[p.id] ?? null
            const bonus = prefs.bonuses[p.id]
            return (
              <li key={p.id}>
                <details>
                  <summary className="py-3">
                    <span className="font-medium">{p.name}</span>{' '}
                    <span className="text-sm text-muted">
                      {p.amexUnits}:{p.partnerUnits}{p.via && ` via ${p.via}`}
                      {miles !== null && ` · ${miles.toLocaleString('en-US')} miles`}
                      {bonus && (activeBonusBps(bonus) ? ` · ${bonus.bps / 100}% bonus` : ' · bonus expired')}
                    </span>
                  </summary>
                  <div className="grid grid-cols-2 gap-3 pb-4 sm:grid-cols-3">
                    <div className="min-w-0">
                      <label className="label" htmlFor={`miles-${p.id}`}>Miles you have</label>
                      <CountInput id={`miles-${p.id}`} value={miles} onChange={(v) => setMiles(p.id, v)} />
                    </div>
                    <div className="min-w-0">
                      <label className="label" htmlFor={`bonus-${p.id}`}>Bonus %</label>
                      <CountInput id={`bonus-${p.id}`} value={bonus ? bonus.bps / 100 : null}
                        onChange={(v) => setBonus(p.id, v ? { bps: Math.min(v, 200) * 100, expires: bonus?.expires ?? null } : null)} />
                    </div>
                    {bonus && (
                      <div className="min-w-0">
                        <label className="label" htmlFor={`expires-${p.id}`}>Bonus ends</label>
                        <input id={`expires-${p.id}`} type="date" className="field" value={bonus.expires ?? ''}
                          onChange={(e) => setBonus(p.id, { ...bonus, expires: e.target.value || null })} />
                      </div>
                    )}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="panel">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <label className="label mt-2" htmlFor="theme">Theme</label>
        <select id="theme" className="field max-w-xs" value={prefs.theme}
          onChange={(e) => onChange({ ...prefs, theme: e.target.value as Preferences['theme'] })}>
          <option value="system">Match device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </section>

      <section className="panel">
        <h2 className="text-lg font-semibold">Install on your phone</h2>
        {install && <button type="button" className="btn-main mt-3" onClick={install}>Install app</button>}
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>iPhone: open this page in Safari, tap Share, then Add to Home Screen.</li>
          <li>Android: open the Chrome menu, then Add to Home screen or Install app.</li>
        </ul>
      </section>

      <section className="panel">
        <h2 className="text-lg font-semibold">Where results come from</h2>
        <p className="mt-1">
          This app never searches airlines itself. It shows what you import, usually from an assistant using <a href="https://seats.aero" target="_blank" rel="noreferrer">Seats.aero</a>. That data is cached and can be out of date.
        </p>
      </section>

      <section className="panel">
        <h2 className="text-lg font-semibold">Clear stored data</h2>
        <p className="mt-1 text-sm text-muted">Removes your points, miles, bonuses, theme, last search, saved trips and imported results from this device.</p>
        <button type="button" className="btn mt-3 text-bad" onClick={() => confirm('Clear everything saved on this device?') && onClear()}>
          Clear everything
        </button>
      </section>
    </div>
  )
}
