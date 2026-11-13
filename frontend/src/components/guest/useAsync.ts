import { useEffect, useState } from 'react'
import { getErrorMessage } from '../../services/apiError'
import type { Slice } from './useGuestHomeData'

/**
 * Gọi một hàm async mỗi khi `key` đổi, trả về Slice (đang tải / dữ liệu / lỗi).
 * Bỏ kết quả của lần gọi cũ nếu key đã đổi trong lúc chờ (tránh ghi đè dữ liệu mới).
 */
export function useAsync<T>(fn: () => Promise<T>, key: string): Slice<T> {
  const [state, setState] = useState<Slice<T> & { key: string }>({ data: null, loading: true, error: '', key })

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại trạng thái "đang tải" khi tham số đổi
    setState((s) => ({ ...s, loading: true, error: '', key }))
    fn().then(
      (data) => !cancelled && setState({ data, loading: false, error: '', key }),
      (err) => !cancelled && setState({ data: null, loading: false, error: getErrorMessage(err), key }),
    )
    return () => {
      cancelled = true
    }
    // fn thường là closure mới mỗi lần render; key mới là tín hiệu cần gọi lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return { data: state.data, loading: state.loading, error: state.error }
}
