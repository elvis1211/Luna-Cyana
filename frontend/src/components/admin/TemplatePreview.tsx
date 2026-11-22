// Xem trước mẫu thông báo với giá trị mẫu: email (desktop / mobile) và SMS / Push trên điện thoại.
import { Icon } from '../common/Icon'
import type { EmailContent, NotificationTemplate } from '../../types/notificationTemplate'
import { fillSample, renderMarkdown } from '../../utils/templateMarkdown'

/** Email được vẽ đúng như hộp thư người nhận (nền sáng), không theo giao diện tối của trang quản trị */
export function EmailPreview({ template, email, mobile }: { template: NotificationTemplate; email: EmailContent; mobile: boolean }) {
  const vars = template.variables
  const recipient = vars.find((v) => v.name === 'user_name' || v.name === 'staff_name' || v.name === 'seller_name')?.sample ?? 'Người nhận'
  const subject = fillSample(email.subject, vars).replace(/^\p{Extended_Pictographic}\s*/u, '')
  return (
    <div className="flex flex-col gap-3">
      <dl className="rounded-lg bg-[#010a11] p-3 font-mono text-[11px] leading-5 text-luna-body">
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-luna-text">Người gửi:</dt>
          <dd className="truncate">Luna Cyana &lt;no-reply@bluemoon.vn&gt;</dd>
        </div>
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-luna-text">Người nhận:</dt>
          <dd className="truncate">{recipient}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="shrink-0 font-semibold text-luna-text">Tiêu đề:</dt>
          <dd className="truncate text-luna-primary">{fillSample(email.subject, vars) || '(trống)'}</dd>
        </div>
      </dl>
      <div className="rounded-xl bg-[#f4f0e8] px-3 py-6 sm:px-5">
        <p className="mb-4 text-center text-[10px] font-semibold uppercase tracking-[0.25em] text-[#9a8f78]">Thông báo tự động · Luna Cyana</p>
        <article
          className={`mx-auto overflow-hidden rounded-2xl border border-[#e7dfcf] bg-white text-[14px] leading-7 text-[#3d3a33] shadow-[0_10px_30px_rgb(60_45_10/0.08)] transition-all ${mobile ? 'max-w-[340px]' : 'max-w-[600px]'}`}
        >
          <header className="px-6 pb-6 pt-8 text-center">
            <p className="font-serif text-2xl font-semibold tracking-[0.45em] text-[#14130f]">LUNA CYANA</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#b0893a]">Nhà đấu giá nghệ thuật &amp; cổ vật</p>
          </header>
          <div aria-hidden className="h-px bg-gradient-to-r from-transparent via-[#c9a55a] to-transparent" />
          <div className={mobile ? 'px-5 py-7' : 'px-10 py-9'}>
            <p className="text-center">
              <span className="inline-block rounded-full border border-[#e2cf9f] bg-[#fbf5e6] px-4 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8a6a22]">{template.name}</span>
            </p>
            <h3 className={`mt-4 text-center font-serif font-semibold leading-tight text-[#14130f] ${mobile ? 'text-2xl' : 'text-[1.9rem]'}`}>{subject || 'Tiêu đề email'}</h3>
            <div className="mt-5 break-words [&_a]:text-[#8a6a22] [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-[3px] [&_blockquote]:border-[#c9a55a] [&_blockquote]:bg-[#faf7f1] [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:text-[13px] [&_blockquote]:not-italic [&_blockquote]:opacity-100 [&_strong]:text-[#14130f]">
              {email.body.trim() ? renderMarkdown(email.body, vars, { kvTable: true }) : <p className="text-[#9a8f78]">Nội dung email đang trống.</p>}
            </div>
            {email.cta_label.trim() && (
              <p className="mt-6 text-center">
                <span className="inline-block rounded-full border-2 border-[#b0893a] px-7 py-3 text-[13px] font-bold uppercase tracking-[0.12em] text-[#8a6a22]">{fillSample(email.cta_label, vars)}</span>
              </p>
            )}
          </div>
          <footer className="bg-[#f7f4ee] px-6 py-6 text-center text-[12px] leading-6 text-[#6b6455]">
            <p className="font-serif text-sm font-semibold uppercase tracking-[0.18em] text-[#14130f]">Chăm sóc khách hàng Luna Cyana</p>
            <p className="mt-2">
              Hotline 24/7: <b className="text-[#14130f]">+84 1800 8899</b>
            </p>
            <p className="mt-3 border-t border-[#e7dfcf] pt-3 text-[11px] text-[#9a8f78]">Email tự động, vui lòng không trả lời. Bạn nhận email này vì có giao dịch trên sàn Luna Cyana.</p>
          </footer>
        </article>
      </div>
    </div>
  )
}

export function ShortPreview({ template, text }: { template: NotificationTemplate; text: string }) {
  const filled = fillSample(text, template.variables)
  return (
    <div className="mx-auto w-full max-w-[320px] rounded-[2rem] border border-white/10 bg-[#010a11] p-4">
      <p className="text-center font-mono text-[11px] text-luna-muted">09:41</p>
      {template.channels.includes('PUSH') && (
        <div className="mt-4 rounded-2xl bg-white/10 p-3 backdrop-blur">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-luna-body">
            <span className="grid size-5 place-items-center rounded bg-luna-primary text-luna-on-primary">
              <Icon name="dark_mode" className="text-xs!" />
            </span>
            Luna Cyana · bây giờ
          </p>
          <p className="mt-1.5 text-sm font-semibold text-luna-text">{template.name}</p>
          <p className="mt-0.5 text-sm leading-5 text-luna-text">{filled || '(trống)'}</p>
        </div>
      )}
      {template.channels.includes('SMS') && (
        <div className="mt-4">
          <p className="text-center text-[11px] text-luna-muted">Tin nhắn · Luna Cyana</p>
          <p className="mt-2 max-w-[85%] rounded-2xl rounded-bl-sm bg-luna-card px-3 py-2 text-sm leading-5 text-luna-text">{filled || '(trống)'}</p>
        </div>
      )}
    </div>
  )
}
