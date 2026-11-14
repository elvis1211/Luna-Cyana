import { useCallback, useState } from 'react'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService } from '../../services/adminStaffService'
import type { AdminStaff, AdminTask } from '../../types/adminStaff'
import { ReassignDialog, RevokeDialog } from './staffAdminUi'

type Pending = { kind: 'reassign' | 'revoke'; task: AdminTask } | null

/** Luồng "Giao lại" / "Thu hồi" task của Admin, dùng chung cho Dashboard và trang Điều phối task. */
export function useTaskActions(onDone: (message: string) => void) {
  const [pending, setPending] = useState<Pending>(null)
  const [candidates, setCandidates] = useState<AdminStaff[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = useCallback(() => {
    setPending(null)
    setError(null)
  }, [])

  const openReassign = useCallback((task: AdminTask) => {
    setPending({ kind: 'reassign', task })
    setError(null)
    setCandidates(null)
    adminStaffService
      .listStaff({ group: task.queue, size: 100 })
      .then((res) => setCandidates(res.data))
      .catch((cause) => {
        setCandidates([])
        setError(getErrorMessage(cause))
      })
  }, [])

  const openRevoke = useCallback((task: AdminTask) => {
    setPending({ kind: 'revoke', task })
    setError(null)
  }, [])

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setPending(null)
      onDone(message)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const dialog =
    pending?.kind === 'reassign' ? (
      <ReassignDialog
        task={pending.task}
        candidates={candidates}
        busy={busy}
        error={error}
        onCancel={close}
        onConfirm={(assigneeId, reason) => {
          const name = candidates?.find((s) => s.user_id === assigneeId)
          void run(
            () => adminStaffService.reassignTask(pending.task.task_id, assigneeId, reason),
            `Đã giao "${pending.task.title}" cho ${name?.full_name || name?.user_name || 'nhân viên'}.`,
          )
        }}
      />
    ) : pending?.kind === 'revoke' ? (
      <RevokeDialog
        task={pending.task}
        busy={busy}
        error={error}
        onCancel={close}
        onConfirm={(reason) =>
          void run(() => adminStaffService.revokeTask(pending.task.task_id, reason), `Đã thu hồi "${pending.task.title}" về hàng đợi.`)
        }
      />
    ) : null

  return { openReassign, openRevoke, dialog }
}
