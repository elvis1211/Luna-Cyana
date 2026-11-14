import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { AddressBook } from '../components/profile/AddressBook'

const NOTES = [
  { icon: 'lock', text: 'Địa chỉ chỉ dùng để giao hiện vật và in vận đơn' },
  { icon: 'local_shipping', text: 'Hàng giá trị cao được giao kèm bảo hiểm vận chuyển' },
  { icon: 'verified', text: 'Địa chỉ mặc định được chọn sẵn khi thanh toán' },
]

/** Sổ địa chỉ giao nhận của người mua (trang riêng, cùng dữ liệu với mục Sổ địa chỉ trong Hồ sơ). */
export function BuyerAddressBookPage() {
  const openAdd = useRef<() => void>(() => undefined)
  return (
    <div className="min-h-screen font-sans text-stone-200 selection:bg-[#74dce5] selection:text-[#061b2a]">
      <Navbar />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 sm:px-8 lg:px-16">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs tracking-[.2em] text-stone-500">
          <Link to="/buyer/profile" className="hover:text-[#a3e9ef]">
            TÀI KHOẢN
          </Link>
          <span className="px-2">/</span>
          <span className="text-[#5fcbd6]">SỔ ĐỊA CHỈ</span>
        </nav>
        <section className="mb-10 rounded-2xl border border-white/5 bg-gradient-to-br from-[#0a2537] to-[#061b2a] p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[.2em] text-[#5fcbd6]">
                <span aria-hidden className="size-1.5 rounded-full bg-[#5fcbd6]" /> Giao nhận hiện vật
              </p>
              <h1 className="mt-2 font-serif text-4xl text-stone-50 sm:text-5xl">Sổ địa chỉ bàn giao</h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300">
                Quản lý địa chỉ nhận hiện vật trúng đấu giá và sản phẩm đã mua. Địa chỉ mặc định được chọn sẵn ở bước thanh toán.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAdd.current()}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-md bg-[#74dce5] px-6 text-xs font-bold tracking-[.12em] text-[#061b2a] transition hover:bg-[#a3e9ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#74dce5] lg:self-auto"
            >
              <Icon name="add_location_alt" className="text-lg" />
              THÊM ĐỊA CHỈ MỚI
            </button>
          </div>
          <ul className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-3">
            {NOTES.map((n) => (
              <li key={n.icon} className="flex items-center gap-3 rounded-lg bg-[#061b2a]/80 px-4 py-3 text-sm text-stone-300">
                <Icon name={n.icon} className="text-lg text-[#5fcbd6]" />
                {n.text}
              </li>
            ))}
          </ul>
        </section>

        <AddressBook
          bare
          onAddRef={(open) => {
            openAdd.current = open
          }}
        />
      </main>
      <Footer />
    </div>
  )
}
