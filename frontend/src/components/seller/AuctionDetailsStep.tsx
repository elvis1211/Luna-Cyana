import { bidIncrementFor } from '../../utils/bidIncrement'
import { formatVnd } from '../../utils/format'
import { Icon } from '../common/Icon'
import { Field, SectionHeading } from './EditorFormElements'
import { amount, inputClass, sectionClass, type FormState } from './editorTypes'

interface AuctionDetailsStepProps {
  form: FormState
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void
  onStartDateChange: (date: string) => void
  todayStr: string
  isStartTimePast: boolean
  isEndTimeInvalid: boolean
}

export function AuctionDetailsStep({
  form,
  setField,
  onStartDateChange,
  todayStr,
  isStartTimePast,
  isEndTimeInvalid,
}: AuctionDetailsStepProps) {
  const startingPrice = amount(form.startingPrice)
  return (
    <section className={sectionClass}>
      <SectionHeading step="2" title="Auction Details" subtitle="Set the opening bid and auction timeframe." />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Auction title" className="sm:col-span-2">
          <input
            value={form.title}
            onChange={(event) => setField('title', event.target.value)}
            placeholder="e.g., Patek Philippe Grand Complications 5270P"
            className={inputClass}
          />
        </Field>
        <Field label="Starting price (VND)">
          <input
            inputMode="numeric"
            value={form.startingPrice}
            onChange={(event) => setField('startingPrice', event.target.value)}
            placeholder="e.g., 500,000,000"
            className={inputClass}
          />
        </Field>
        <Field label="Starting bid increment (VND)">
          <input
            disabled
            value={startingPrice > 0 ? formatVnd(bidIncrementFor(startingPrice)) : ''}
            placeholder="Set automatically"
            className={`${inputClass} cursor-not-allowed opacity-60`}
          />
          <p className="mt-1.5 text-xs text-stone-400">Automatic: 5% of the current price, rounded. Updates after each bid.</p>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start date">
            <div className="relative flex items-center">
              <input
                type="date"
                min={todayStr}
                value={form.startDate}
                onChange={(event) => onStartDateChange(event.target.value)}
                className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
              />
              <span className="pointer-events-none absolute right-3 flex items-center text-[#e8a92e]">
                <Icon name="calendar_month" className="text-xl" />
              </span>
            </div>
          </Field>
          <Field label="Start time">
            <div className="relative flex items-center">
              <input
                type="time"
                value={form.startClock}
                onChange={(event) => setField('startClock', event.target.value)}
                className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
              />
              <span className="pointer-events-none absolute right-3 flex items-center text-[#e8a92e]">
                <Icon name="schedule" className="text-xl" />
              </span>
            </div>
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="End date">
            <div className="relative flex items-center">
              <input
                type="date"
                min={form.startDate || todayStr}
                value={form.endDate}
                onChange={(event) => setField('endDate', event.target.value)}
                className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
              />
              <span className="pointer-events-none absolute right-3 flex items-center text-[#e8a92e]">
                <Icon name="calendar_month" className="text-xl" />
              </span>
            </div>
          </Field>
          <Field label="End time">
            <div className="relative flex items-center">
              <input
                type="time"
                value={form.endClock}
                onChange={(event) => setField('endClock', event.target.value)}
                className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
              />
              <span className="pointer-events-none absolute right-3 flex items-center text-[#e8a92e]">
                <Icon name="schedule" className="text-xl" />
              </span>
            </div>
          </Field>
        </div>
        <div className="sm:col-span-2 space-y-1">
          {isStartTimePast && (
            <p className="flex items-center gap-1.5 text-xs text-amber-400">
              <Icon name="warning" className="text-sm" />
              Start time is set in the past. Please select a future time before publishing.
            </p>
          )}
          {isEndTimeInvalid && (
            <p className="flex items-center gap-1.5 text-xs text-rose-400">
              <Icon name="error" className="text-sm" />
              End time must follow the start time.
            </p>
          )}
          {!isStartTimePast && !isEndTimeInvalid && (
            <p className="flex items-center gap-1.5 text-xs text-stone-400">
              <Icon name="event_available" className="text-sm text-[#e8a92e]" />
              Click on the date field to open the calendar. Past dates are disabled automatically.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
