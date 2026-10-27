import { Field, SectionHeading, Toggle } from './EditorFormElements'
import { inputClass, sectionClass, type FormState } from './editorTypes'

interface OptionalSettingsStepProps {
  form: FormState
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void
}

export function OptionalSettingsStep({ form, setField }: OptionalSettingsStepProps) {
  return (
    <section className={sectionClass}>
      <SectionHeading
        step="3"
        title="Optional Settings"
        subtitle="Configure reserve, buy-now, and bidding preferences."
      />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Reserve price (VND)">
          <input
            inputMode="numeric"
            value={form.reserve}
            onChange={(event) => setField('reserve', event.target.value)}
            placeholder="Leave blank if no reserve"
            className={inputClass}
          />
        </Field>
        <Field label="Buy now price (VND)">
          <input
            inputMode="numeric"
            value={form.buyNow}
            onChange={(event) => setField('buyNow', event.target.value)}
            placeholder="Leave blank if auction only"
            className={inputClass}
          />
        </Field>
      </div>
      <div className="mt-4 divide-y divide-white/10">
        <Toggle
          label="Extended bidding"
          description="Automatically extend the auction closing time when bids arrive in the final minutes."
          checked={form.extended}
          onChange={(value) => setField('extended', value)}
        />
      </div>
      <Field label="Seller notes / Item description" className="mt-4">
        <textarea
          rows={3}
          value={form.description}
          onChange={(event) => setField('description', event.target.value)}
          placeholder="Enter additional description, provenance, or condition notes..."
          className={`${inputClass} resize-y`}
        />
      </Field>
    </section>
  )
}
