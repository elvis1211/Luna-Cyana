import { useCallback, useSyncExternalStore } from 'react'

const KEY = 'nexus:balance-hidden'
const EVENT = 'nexus:balance-hidden-changed'

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}

/** Trạng thái ẩn/hiện số dư, nhớ qua localStorage và đồng bộ giữa Navbar và trang ví */
export function useBalanceHidden() {
  const hidden = useSyncExternalStore(subscribe, read, () => false)
  const toggle = useCallback(() => {
    try {
      localStorage.setItem(KEY, read() ? '0' : '1')
    } catch {
      /* bỏ qua: không lưu được thì thôi */
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])
  return { hidden, toggle }
}

export const MASKED_AMOUNT = '••••••'
