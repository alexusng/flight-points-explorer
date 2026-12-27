/** Choose several values from a list. Nothing chosen means no restriction. */
export function Picker({ label, any, options, chosen, onChange }: {
  label: string
  any: string
  options: readonly string[]
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  const left = options.filter((option) => !chosen.includes(option))
  return (
    <div className="min-w-0">
      <label>
        <span className="label">{label}</span>
        <select className="field" value="" onChange={(e) => onChange([...chosen, e.target.value])}>
          <option value="" disabled>{chosen.length ? 'Add another' : any}</option>
          {left.map((option) => <option key={option}>{option}</option>)}
        </select>
      </label>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {chosen.map((value) => (
            <li key={value}>
              <button type="button" aria-label={`Remove ${value}`} onClick={() => onChange(chosen.filter((v) => v !== value))}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-tint px-4 text-left text-sm font-medium">
                {value}<span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
