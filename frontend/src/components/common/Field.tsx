import type { InputHTMLAttributes, ReactNode } from 'react'
import { labelCls, inputCls } from '../../utils/styles'
import { Icon } from './Icon'

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  icon: string
  error?: string
  trailing?: ReactNode
}

export function Field({ label, icon, error, trailing, id, ...rest }: FieldProps) {
  const inputId = id ?? rest.name
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={labelCls}>
        {label}
      </label>
      <div className="relative">
        <Icon
          name={icon}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-luna-muted"
        />
        <input
          id={inputId}
          aria-invalid={!!error}
          {...rest}
          className={`${inputCls} ${trailing ? 'pr-12' : ''}`}
        />
        {trailing && <div className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</div>}
      </div>
      {error && <p className="text-xs text-luna-danger">{error}</p>}
    </div>
  )
}
