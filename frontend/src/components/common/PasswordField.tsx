import { useState } from 'react'
import { Icon } from './Icon'
import { Field } from './Field'
import type { FieldProps } from './Field'

export function PasswordField(props: Omit<FieldProps, 'icon' | 'trailing' | 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <Field
      {...props}
      icon="lock"
      type={show ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          className="text-luna-muted transition hover:text-luna-primary"
        >
          <Icon name={show ? 'visibility_off' : 'visibility'} className="text-base" />
        </button>
      }
    />
  )
}
