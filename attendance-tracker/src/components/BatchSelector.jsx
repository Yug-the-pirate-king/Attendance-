export default function BatchSelector({ value, onChange }) {
  const options = ['Batch 1', 'Batch 2', 'ALL']
  const labels = { 'Batch 1': 'Batch 1', 'Batch 2': 'Batch 2', ALL: 'Entire Class (All Batches)' }

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = value === opt
        return (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            className={`px-4 py-2.5 rounded-full text-xs font-bold min-h-[38px] border transition-colors ${
              active
                ? 'bg-[var(--ink)] border-[var(--ink)] text-white'
                : 'bg-[var(--surface)] border-[var(--surface-border)] text-[var(--ink-soft)]'
            }`}
          >
            {labels[opt]}
          </button>
        )
      })}
    </div>
  )
}
