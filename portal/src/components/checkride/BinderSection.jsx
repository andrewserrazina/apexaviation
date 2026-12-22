import { useState } from 'react'

// One binder section with the student's notes. Values are keyed by
// section key, which carries the certificate prefix.
export default function BinderSection({ sectionKey, body, entries, onSave }) {
  const [drafts, setDrafts] = useState({})
  return (
    <section className="card" aria-labelledby={`${sectionKey}-title`}>
      <h3 className="card__title" id={`${sectionKey}-title`}>{body.title}</h3>
      {body.items.map((item) => {
        const inputId = `${sectionKey}-${item.id}`
        const stored = entries.find((e) => e.section_key === sectionKey && e.entry_key === item.id)?.value ?? ''
        const value = drafts[inputId] ?? stored
        return (
          <div className="form-group" key={item.id}>
            <label htmlFor={inputId}>{item.label}</label>
            {item.tip && <p>{item.tip}</p>}
            <input
              id={inputId}
              type="text"
              maxLength={4000}
              value={value}
              onChange={(e) => setDrafts((d) => ({ ...d, [inputId]: e.target.value }))}
              onBlur={() => { if (value !== stored) onSave(sectionKey, item.id, value) }}
            />
          </div>
        )
      })}
    </section>
  )
}
