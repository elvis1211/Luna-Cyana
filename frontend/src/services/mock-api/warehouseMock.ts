// Mock API — dashboard kho cho Staff nhóm OPERATIONS
import type {
  InboundIssuePayload,
  InboundListParams,
  InboundListResponse,
  InboundOrder,
  InboundReceiveDetail,
  InboundReceivePayload,
  InboundRange,
  InboundStatus,
  OutboundCarrier,
  OutboundHandoverResult,
  OutboundListParams,
  OutboundListResponse,
  OutboundOrder,
  OutboundStatus,
  PendingPackage,
  ReturnCheck,
  ReturnFlagPayload,
  ReturnInspectionPayload,
  ReturnItem,
  ReturnListParams,
  ReturnListResponse,
  ReturnReason,
  ReturnResolution,
  ReturnStage,
  ReturnTagCheck,
  StorageLocation,
  WarehouseDashboard,
  WarehouseMap,
  WarehouseMapItem,
  WarehouseSlot,
} from '../../types/warehouse'
import { ApiError } from '../apiError'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=200&q=80`

const PENDING: PendingPackage[] = [
  {
    package_id: 'PKG-88219',
    item_name: 'Patek Philippe 5270P Chronograph',
    item_detail: "Hộp gốc + Giấy giám định Sotheby's",
    image_url: MOCK_PRODUCT_IMAGE,
    owner_name: 'Trịnh Vĩnh Hoàng',
    owner_note: 'VIP Private Member',
    priority: 'VIP',
  },
  {
    package_id: 'PKG-88204',
    item_name: "Tranh sơn mài 'Hoàng Hôn Cố Đô' (1954)",
    item_detail: 'Khung gỗ lim nguyên bản 120x80cm',
    image_url: img('photo-1578301978693-85fa9c0320b9'),
    owner_name: "Gallerie L'Aurore",
    owner_note: 'Đơn vị uỷ thác',
    priority: 'NORMAL',
  },
  {
    package_id: 'PKG-88198',
    item_name: 'Chuỗi Ngọc Lục Bảo Colombia 18K',
    item_detail: 'GIA Emerald Certificate #4419',
    image_url: img('photo-1599643478518-a784e5dc4c8f'),
    owner_name: 'Bà Lê Mai Phương',
    owner_note: 'Đấu giá thành công',
    priority: 'NORMAL',
  },
  {
    package_id: 'PKG-88177',
    item_name: 'Bình gốm Chu Đậu thế kỷ XV',
    item_detail: 'Sai lệch kích thước bao bì',
    image_url: img('photo-1578749556568-bc2c40e68b61'),
    owner_name: 'Cty Cổ phần Di sản Á Đông',
    owner_note: 'Đơn từ chối nhận',
    priority: 'ISSUE',
  },
  {
    package_id: 'PKG-88160',
    item_name: 'Hermès Kelly 28 Togo Gold',
    item_detail: 'Túi bụi, hộp cam, hoá đơn 2021',
    image_url: img('photo-1584917865442-de89df76afd3'),
    owner_name: 'Nguyễn Thảo Vy',
    owner_note: 'VIP Private Member',
    priority: 'VIP',
  },
  {
    package_id: 'PKG-88151',
    item_name: 'Leica M3 Double Stroke 1955',
    item_detail: 'Ống kính Summicron 50mm kèm theo',
    image_url: img('photo-1516035069371-29a1b244cc32'),
    owner_name: 'Phạm Quốc Bảo',
    owner_note: 'Ký gửi đấu giá',
    priority: 'NORMAL',
  },
]

/** Số kiện còn lại không có trong danh sách mẫu (để tổng khớp KPI 14 kiện) */
const PENDING_TOTAL = 14

export async function getWarehouseDashboard(params: { q?: string; page: number; size: number }): Promise<WarehouseDashboard> {
  await mockDelay()
  const q = params.q?.trim().toLowerCase()
  const matched = q
    ? PENDING.filter((p) => [p.package_id, p.item_name, p.item_detail, p.owner_name].some((v) => v.toLowerCase().includes(q)))
    : PENDING
  const start = (params.page - 1) * params.size
  return {
    shift: { warehouse_name: 'Kho trung tâm Vault 01', shift_name: 'Hôm nay', synced_at: new Date().toISOString() },
    kpis: {
      inbound_waiting: 14,
      inbound_vip: 8,
      inbound_returns: 6,
      stored_items: 128,
      insured_value: 84_500_000_000,
      outbound_waiting: 9,
      outbound_note: 'Đã niêm phong, chờ tài xế GHN đến nhận',
      done_today: 32,
      done_today_breakdown: { inbound_received: 10, outbound_handed_over: 18, buyer_returns_checked: 4, consignment_returns_handed_over: 0 },
      daily_target: 32,
    },
    pending: matched.slice(start, start + params.size),
    pending_total: q ? matched.length : PENDING_TOTAL,
    handovers: [
      {
        run_id: 'run-1500',
        carrier: 'GHN Express',
        time: '15:00',
        detail: 'Tài xế Nguyễn Văn Hùng · 29H-821.44',
        package_count: 5,
        vip: false,
        status: 'ARRIVING',
        note: 'Biên bản xuất kho đã ký điện tử',
      },
      {
        run_id: 'run-1630',
        carrier: 'Luna Cyana Armored Van',
        time: '16:30',
        detail: 'Vận chuyển áp tải VIP Hà Nội – Hải Phòng',
        package_count: 4,
        vip: true,
        status: 'WAITING_OTP',
        note: 'Chờ xác nhận mã OTP từ Giám đốc Kho',
      },
      {
        run_id: 'run-1030',
        carrier: 'GHN Express',
        time: '10:30',
        detail: 'Đã bàn giao an toàn 23 kiện hàng đấu giá',
        package_count: 23,
        vip: false,
        status: 'DONE',
        note: '',
      },
    ],
    vault: {
      zones: [
        { zone_id: 'art', name: 'Kho tranh cổ', icon: 'palette', temperature: 21.5, target_min: 20, target_max: 22, humidity: 52 },
        { zone_id: 'watch', name: 'Khoang đồng hồ', icon: 'watch', temperature: 20, target_min: 19, target_max: 21, humidity: 45 },
      ],
      inert_gas_ok: true,
      inert_gas_stability: 99.2,
    },
    rfid: { device: 'Zebra TC52', gate: 'cửa nhập #A2', battery: 94, ready: true },
  }
}

// ── Đơn gửi kho ──

const HOUR = 3_600_000
const DAY = 24 * HOUR

type InboundSeed = Omit<InboundOrder, 'order_id' | 'created_at' | 'status' | 'status_note'>

/** 5 đơn mẫu theo mockup, còn lại sinh từ danh mục bên dưới cho đủ 42 đơn */
const INBOUND_SEED: InboundSeed[] = [
  {
    item_name: 'Patek Philippe Nautilus 5711/1R',
    item_detail: 'Đồng hồ cao cấp · Thụy Sĩ · Full hộp & sổ',
    image_url: MOCK_PRODUCT_IMAGE,
    sender_name: 'Trần Hoàng Vũ',
    sender_phone: '0918 234 889',
    sender_note: 'VIP Collector',
    method: 'CARRIER',
    tracking_code: 'GHN-884920',
    method_note: '',
    estimated_value: 2_450_000_000,
    handling_note: 'Bảo hiểm 100%',
  },
  {
    item_name: 'Bình gốm hoa lam thời Lê Sơ',
    item_detail: 'Cổ vật TK 15 · Men lam Chu Đậu · Kèm đế gỗ lim',
    image_url: img('photo-1578749556568-bc2c40e68b61'),
    sender_name: 'Lê Trung Kiên',
    sender_phone: '0903 889 123',
    sender_note: 'Nhà sưu tầm cổ vật',
    method: 'DROP_OFF',
    tracking_code: null,
    method_note: 'Bàn giao tại quầy lễ tân kho',
    estimated_value: 850_000_000,
    handling_note: 'Hàng dễ vỡ cấp A',
  },
  {
    item_name: 'Tranh sơn mài "Vùng ven biển"',
    item_detail: 'Tác giả Nguyễn Gia Trí · 120 x 80 cm · Năm 1968',
    image_url: img('photo-1578301978693-85fa9c0320b9'),
    sender_name: 'Phạm Mai Phương',
    sender_phone: '0988 776 655',
    sender_note: 'Phòng trưng bày Phương Nam',
    method: 'CARRIER',
    tracking_code: 'GHN-990145',
    method_note: '',
    estimated_value: 4_200_000_000,
    handling_note: 'Thùng pallet chuyên dụng',
  },
  {
    item_name: 'Dây chuyền Ngọc lục bảo Colombia',
    item_detail: 'Trọng lượng 14.5 carats · Chứng thư GIA 2024',
    image_url: img('photo-1599643478518-a784e5dc4c8f'),
    sender_name: 'Hoàng Thị Thùy Linh',
    sender_phone: '0933 221 199',
    sender_note: 'Khách hàng uỷ thác VIP',
    method: 'CARRIER',
    tracking_code: 'GHN-772911',
    method_note: '',
    estimated_value: 1_950_000_000,
    handling_note: 'Két sắt bảo mật A3',
  },
  {
    item_name: 'Tượng Phật Bà Quán Thế Âm đồng thếp vàng',
    item_detail: 'Thế kỷ 18 · Chiều cao 54 cm · Nặng 12.8 kg',
    image_url: img('photo-1528181304800-259b08848526'),
    sender_name: 'Đoàn Văn Hiếu',
    sender_phone: '0945 667 788',
    sender_note: 'Nhà bảo tồn tư nhân',
    method: 'DROP_OFF',
    tracking_code: null,
    method_note: 'Đã có biên bản giao sơ bộ',
    estimated_value: 5_400_000_000,
    handling_note: 'Hiện vật đặc biệt',
  },
]

const EXTRA_ITEMS: [name: string, detail: string, photo: string, value: number, handling: string][] = [
  ['Rolex Daytona 116500LN', 'Đồng hồ · Thụy Sĩ · 2021 · Full set', 'photo-1523170335258-f5ed11844a49', 1_150_000_000, 'Bảo hiểm 100%'],
  ['Hermès Birkin 30 Togo', 'Túi xách · Pháp · Kèm hoá đơn', 'photo-1584917865442-de89df76afd3', 780_000_000, 'Hộp chống ẩm'],
  ['Leica M3 Double Stroke', 'Máy ảnh · Đức · 1955 · Summicron 50mm', 'photo-1516035069371-29a1b244cc32', 210_000_000, 'Hàng dễ vỡ cấp B'],
  ['Nhẫn kim cương 3.2 carat', 'Trang sức · Kiểm định GIA · Bạch kim', 'photo-1605100804763-247f67b3557e', 2_100_000_000, 'Két sắt bảo mật A1'],
  ['Đĩa men rạn thời Nguyễn', 'Cổ vật · TK 19 · Đường kính 32 cm', 'photo-1578749556568-bc2c40e68b61', 320_000_000, 'Hàng dễ vỡ cấp A'],
  ['Tranh lụa "Thiếu nữ bên hoa"', 'Hội hoạ · 60 x 90 cm · Có chứng nhận', 'photo-1578301978693-85fa9c0320b9', 1_600_000_000, 'Kiểm soát độ ẩm'],
]
const SENDERS: [name: string, phone: string, note: string][] = [
  ['Ngô Minh Khang', '0912 445 019', 'Nhà sưu tầm'],
  ['Vũ Ngọc Anh', '0977 301 552', 'Khách hàng uỷ thác'],
  ['Cty TNHH Di sản Việt', '028 3822 1199', 'Đối tác doanh nghiệp'],
  ['Bùi Quang Huy', '0909 118 774', 'VIP Collector'],
]

const STATUS_NOTE: Record<InboundStatus, string> = {
  IN_TRANSIT: 'Dự kiến tới trong ngày',
  ARRIVED: 'Chờ kiểm đếm tại cửa nhập',
  RECEIVED: 'Đã niêm phong, xếp kệ',
  ISSUE: 'Đã báo cáo sai lệch, chờ xử lý',
}

function buildInbound(): InboundOrder[] {
  const now = Date.now()
  // 18 đang vận chuyển, 14 đã đến kho, 10 đã nhập kho (khớp số trên tab)
  const statuses: InboundStatus[] = [
    ...Array<InboundStatus>(18).fill('IN_TRANSIT'),
    ...Array<InboundStatus>(14).fill('ARRIVED'),
    ...Array<InboundStatus>(10).fill('RECEIVED'),
  ]
  // 5 đơn mẫu nhận hôm nay, xen trạng thái để tab nào cũng có đơn mới
  const seedStatus: InboundStatus[] = ['ARRIVED', 'IN_TRANSIT', 'ARRIVED', 'IN_TRANSIT', 'RECEIVED']
  const seedHours = [1, 3.5, 5.5, 6.5, 7]
  seedStatus.forEach((s) => statuses.splice(statuses.indexOf(s), 1))

  const seeded = INBOUND_SEED.map<InboundOrder>((o, i) => ({
    ...o,
    order_id: `INB-2026-${String(88 - i).padStart(3, '0')}`,
    created_at: new Date(now - seedHours[i] * HOUR).toISOString(),
    status: seedStatus[i],
    status_note: STATUS_NOTE[seedStatus[i]],
  }))
  const generated = statuses.map<InboundOrder>((status, i) => {
    const [name, detail, photo, value, handling] = EXTRA_ITEMS[i % EXTRA_ITEMS.length]
    const [sender, phone, note] = SENDERS[i % SENDERS.length]
    const carrier = i % 3 !== 0
    return {
      order_id: `INB-2026-${String(83 - i).padStart(3, '0')}`,
      created_at: new Date(now - (8 + i * 9) * HOUR).toISOString(),
      item_name: name,
      item_detail: detail,
      image_url: img(photo),
      sender_name: sender,
      sender_phone: phone,
      sender_note: note,
      method: carrier ? 'CARRIER' : 'DROP_OFF',
      tracking_code: carrier ? `GHN-${600_000 + i * 7919}` : null,
      method_note: carrier ? '' : 'Hẹn giao tại quầy lễ tân kho',
      estimated_value: value,
      handling_note: handling,
      status,
      status_note: STATUS_NOTE[status],
    }
  })
  return [...seeded, ...generated]
}

const INBOUND = buildInbound()
const RANGE_MS: Record<InboundRange, number> = { TODAY: DAY, '7D': 7 * DAY, '30D': 30 * DAY, ALL: Number.POSITIVE_INFINITY }

export async function listInboundOrders(params: InboundListParams): Promise<InboundListResponse> {
  await mockDelay()
  const now = Date.now()
  const q = params.q?.trim().toLowerCase()
  const base = INBOUND.filter(
    (o) =>
      (!params.method || o.method === params.method) &&
      now - Date.parse(o.created_at) <= RANGE_MS[params.range ?? 'ALL'] &&
      (!q || [o.order_id, o.item_name, o.sender_name, o.sender_phone ?? '', o.tracking_code ?? ''].some((v) => v.toLowerCase().includes(q))),
  )
  const counts = { ALL: base.length, IN_TRANSIT: 0, ARRIVED: 0, RECEIVED: 0, ISSUE: 0 }
  base.forEach((o) => counts[o.status]++)
  const rows = params.status ? base.filter((o) => o.status === params.status) : base
  const start = (params.page - 1) * params.size
  const pending = INBOUND.filter((o) => o.status === 'IN_TRANSIT' || o.status === 'ARRIVED')
  return {
    data: rows.slice(start, start + params.size),
    pagination: { page: params.page, size: params.size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / params.size)) },
    counts,
    summary: {
      pending_items: pending.length,
      pending_value: pending.reduce((sum, o) => sum + o.estimated_value, 0),
      hub_name: 'Bắc Ninh Logistics Hub #01',
      synced_at: new Date().toISOString(),
    },
  }
}

// ── Tiếp nhận một kiện ──

const LOCATIONS: StorageLocation[] = [
  { location_id: 'A-04', name: 'Két sắt bảo mật A-04', description: 'Khu phân tầng cấp độ 5, có camera AI nhận diện', free_slots: 2, total_slots: 4, vip_priority: true },
  { location_id: 'B-12', name: 'Phòng kiểm soát độ ẩm B-12', description: '45% RH · 21°C, dành riêng đồ da và ngọc', free_slots: 8, total_slots: 12, vip_priority: false },
  { location_id: 'C-03', name: 'Kệ chống sốc C-03', description: 'Đệm chống rung, dành cho gốm sứ và tượng', free_slots: 5, total_slots: 20, vip_priority: false },
  { location_id: 'D-01', name: 'Kho tranh D-01', description: 'Giá treo đứng, kiểm soát ánh sáng', free_slots: 0, total_slots: 10, vip_priority: false },
]

/** Kết quả tiếp nhận đã ghi (theo mã đơn) */
const RECEIPTS = new Map<string, NonNullable<InboundReceiveDetail['receipt']>>()
const ISSUES = new Map<string, NonNullable<InboundReceiveDetail['issue']>>()
const WEIGHT_TOLERANCE_KG = 0.005

function currentStaffName() {
  try {
    return sessionStorage.getItem('nexus_mock_session') === 'ops@gmail.com' ? 'Hoàng Nam' : 'Nhân viên kho'
  } catch {
    return 'Nhân viên kho'
  }
}

function receiveDetail(order: InboundOrder): InboundReceiveDetail {
  const n = Number(order.order_id.replace(/\D/g, '').slice(-3)) || 1
  return {
    order,
    declared_weight_kg: order.order_id === 'INB-2026-088' ? 1.85 : Math.round((0.6 + (n % 9) * 0.85) * 100) / 100,
    seal_code: `SL-${99_000 + n * 7}`,
    sender_tier: order.sender_note.includes('VIP') ? 'Member Diamond VIP' : null,
    station_name: 'South 02',
    weight_tolerance_kg: WEIGHT_TOLERANCE_KG,
    locations: LOCATIONS.map((l) => ({ ...l })),
    receipt: RECEIPTS.get(order.order_id) ?? null,
    issue: ISSUES.get(order.order_id) ?? null,
  }
}

function findInbound(orderId: string) {
  const order = INBOUND.find((o) => o.order_id === orderId)
  if (!order) throw new ApiError(404, 'Không tìm thấy đơn gửi kho này.')
  return order
}

export async function getInboundReceiveDetail(orderId: string): Promise<InboundReceiveDetail> {
  await mockDelay()
  return receiveDetail(findInbound(orderId))
}

export async function ghnDemoArrived(orderId: string): Promise<InboundReceiveDetail> {
  await mockDelay()
  const order = findInbound(orderId)
  if (order.status !== 'IN_TRANSIT') throw new ApiError(409, 'Kiện không còn ở trạng thái đang vận chuyển.')
  order.status = 'ARRIVED'
  order.status_note = 'GHN đã giao tới kho, chờ nhận'
  return receiveDetail(order)
}

export async function receiveInboundOrder(orderId: string, payload: InboundReceivePayload): Promise<InboundReceiveDetail> {
  await mockDelay()
  const order = findInbound(orderId)
  if (order.status !== 'ARRIVED') throw new ApiError(409, 'Kiện này không còn ở trạng thái chờ tiếp nhận. Tải lại trang để xem trạng thái mới.')
  const detail = receiveDetail(order)
  if (!payload.box_intact || !payload.seal_intact) throw new ApiError(422, 'Kiện chưa đạt kiểm tra ngoại quan. Hãy báo cáo sai lệch thay vì nhập kho.')
  if (detail.declared_weight_kg && Math.abs(payload.measured_weight_kg - detail.declared_weight_kg) > WEIGHT_TOLERANCE_KG + 1e-9) {
    throw new ApiError(422, 'Khối lượng cân thực tế lệch so với khai báo. Hãy báo cáo sai lệch.')
  }
  if (Object.keys(payload.photos).length < 4) throw new ApiError(422, 'Cần đủ 4 ảnh khui kiện.')
  const location = LOCATIONS.find((l) => l.location_id === payload.location_id)
  if (!location) throw new ApiError(422, 'Vị trí lưu kho không hợp lệ.')
  if (location.free_slots <= 0) throw new ApiError(409, `${location.name} đã hết chỗ. Chọn vị trí khác.`)
  location.free_slots -= 1
  order.status = 'RECEIVED'
  order.status_note = `Đã xếp vào ${location.name}`
  RECEIPTS.set(order.order_id, { location_name: location.name, received_at: new Date().toISOString(), received_by: currentStaffName(), note: payload.note })
  return receiveDetail(order)
}

export async function reportInboundIssue(orderId: string, payload: InboundIssuePayload): Promise<InboundReceiveDetail> {
  await mockDelay()
  const order = findInbound(orderId)
  if (order.status !== 'ARRIVED') throw new ApiError(409, 'Kiện này không còn ở trạng thái chờ tiếp nhận.')
  if (!payload.reason.trim()) throw new ApiError(422, 'Vui lòng mô tả sai lệch.')
  order.status = 'ISSUE'
  order.status_note = 'Đã báo cáo sai lệch, chờ xử lý'
  ISSUES.set(order.order_id, { type: payload.type, reason: payload.reason.trim(), reported_at: new Date().toISOString(), reported_by: currentStaffName() })
  return receiveDetail(order)
}

// ── Xuất kho & Bàn giao ──

type OutboundSeed = [
  item: string,
  photo: string | null,
  recipient: string,
  address: string,
  phone: string,
  value: number,
  packageNote: string,
  carrier: OutboundCarrier,
  carrierNote: string,
  status: OutboundStatus,
]

const OUTBOUND_SEED: OutboundSeed[] = [
  ['Rolex Daytona Platinum 116506', 'photo-1523170335258-f5ed11844a49', 'Trần Đình Khang', 'Villa 14, Palm Garden, TP. Thủ Đức, TP. HCM', '0903 ••• 882', 1_850_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Vận tải giá trị cao', 'READY'],
  ['Túi Hermès Birkin 25 Togo', 'photo-1584917865442-de89df76afd3', 'Bùi Phương Thảo', 'Căn Penthouse B, Sky Oasis, Ecopark, Hưng Yên', '0912 ••• 345', 640_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Hoả tốc liên tỉnh', 'READY'],
  ['Vòng cổ kim cương Chopard', 'photo-1599643478518-a784e5dc4c8f', 'Lê Vũ Hoàng Yến', 'Tòa Sapphire 1, Vinhomes Metropolis, Ba Đình, Hà Nội', '0988 ••• 102', 920_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Giao nội thành ưu tiên', 'READY'],
  ['Patek Philippe Nautilus 5711', MOCK_PRODUCT_IMAGE, 'Nguyễn Tuấn Cường', 'Tòa Sun Marina Town, P. Bãi Cháy, Hạ Long', '0936 ••• 999', 4_200_000_000, 'Két sắt bảo mật xe hơi', 'BLUEMOON_SECURE', 'Đội xe bảo mật hộ tống', 'READY'],
  ['Bình gốm Chu Đậu thế kỷ XV', 'photo-1578749556568-bc2c40e68b61', 'Phạm Đức Trung', 'Khu Ngoại giao đoàn, Bắc Từ Liêm, Hà Nội', '0971 ••• 441', 480_000_000, 'Kiện hàng chống sốc hạng A', 'GHN', 'Hàng dễ vỡ đặc biệt', 'READY'],
  ['Tranh sơn mài "Mùa hoa gạo"', 'photo-1578301978693-85fa9c0320b9', 'Hoàng Nhật Minh', '108 Nguyễn Du, Q.1, TP. HCM', '0909 ••• 112', 310_000_000, 'Đã đối soát cước', 'GHN', 'Giao tiêu chuẩn', 'HANDED_OVER'],
  ['Leica M6 Titanium 1992', 'photo-1516035069371-29a1b244cc32', 'Đặng Quốc Việt', '22 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội', '0915 ••• 270', 185_000_000, 'Hộp chống ẩm', 'GHN', 'Giao tiêu chuẩn', 'READY'],
  ['Nhẫn kim cương 3.2 carat', 'photo-1605100804763-247f67b3557e', 'Vũ Ngọc Anh', 'Landmark 81, Bình Thạnh, TP. HCM', '0977 ••• 552', 2_100_000_000, 'Két sắt bảo mật xe hơi', 'BLUEMOON_SECURE', 'Đội xe bảo mật hộ tống', 'READY'],
  ['Hermès Kelly 28 Gold', 'photo-1584917865442-de89df76afd3', 'Ngô Minh Khang', '45 Trần Phú, Hải Châu, Đà Nẵng', '0912 ••• 019', 720_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Hoả tốc liên tỉnh', 'READY'],
  ['Đĩa men rạn thời Nguyễn', 'photo-1578749556568-bc2c40e68b61', 'Bùi Quang Huy', '12 Lê Lợi, TP. Huế', '0909 ••• 774', 320_000_000, 'Kiện hàng chống sốc hạng A', 'GHN', 'Hàng dễ vỡ đặc biệt', 'READY'],
  ['Omega Speedmaster Moonwatch', 'photo-1524592094714-0f0654e20314', 'Lý Thanh Tùng', '8 Nguyễn Huệ, Q.1, TP. HCM', '0938 ••• 615', 260_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Giao nội thành ưu tiên', 'READY'],
  ['Tượng đồng "Thiếu nữ"', null, 'Cty TNHH Di sản Việt', '99 Hai Bà Trưng, Hoàn Kiếm, Hà Nội', '028 ••• 199', 540_000_000, 'Thùng pallet chuyên dụng', 'BLUEMOON_SECURE', 'Đội xe bảo mật hộ tống', 'READY'],
  ['Bút Montblanc Meisterstück 149', null, 'Trịnh Vĩnh Hoàng', '27 Phan Đình Phùng, Ba Đình, Hà Nội', '0904 ••• 338', 95_000_000, 'Hộp quà niêm phong', 'GHN', 'Giao tiêu chuẩn', 'READY'],
  ['Tranh lụa "Thiếu nữ bên hoa"', 'photo-1578301978693-85fa9c0320b9', 'Phạm Mai Phương', '5 Đồng Khởi, Q.1, TP. HCM', '0988 ••• 655', 1_600_000_000, 'Kiểm soát độ ẩm', 'GHN', 'Vận tải giá trị cao', 'PACKING'],
  ['Cartier Tank Louis', 'photo-1547996160-81dfa63595aa', 'Hoàng Thị Thùy Linh', '17 Tôn Đức Thắng, Q.1, TP. HCM', '0933 ••• 199', 380_000_000, 'Gói VIP · Bảo hiểm 100%', 'GHN', 'Giao nội thành ưu tiên', 'PACKING'],
  ['Bộ ấm trà Tử Sa cổ', null, 'Lê Trung Kiên', '3 Hàng Bài, Hoàn Kiếm, Hà Nội', '0903 ••• 123', 150_000_000, 'Hàng dễ vỡ cấp A', 'GHN', 'Hàng dễ vỡ đặc biệt', 'PACKING'],
  ['Vòng ngọc phỉ thuý Myanmar', 'photo-1599643478518-a784e5dc4c8f', 'Đoàn Văn Hiếu', '61 Lạch Tray, Ngô Quyền, Hải Phòng', '0945 ••• 788', 890_000_000, 'Két sắt bảo mật xe hơi', 'BLUEMOON_SECURE', 'Đội xe bảo mật hộ tống', 'PACKING'],
  ['Máy ảnh Hasselblad 500C/M', 'photo-1516035069371-29a1b244cc32', 'Nguyễn Thảo Vy', '210 Võ Văn Tần, Q.3, TP. HCM', '0918 ••• 460', 120_000_000, 'Hộp chống ẩm', 'GHN', 'Giao tiêu chuẩn', 'PACKING'],
]

const OUTBOUND: OutboundOrder[] = OUTBOUND_SEED.map((s, i) => {
  const [item, photo, recipient, address, phone, value, packageNote, carrier, carrierNote, status] = s
  const packed = Date.now() - (6 - i * 0.3) * HOUR
  return {
    order_id: `OUT-2026-${551 + i}`,
    packed_at: new Date(packed).toISOString(),
    item_name: item,
    image_url: photo == null ? null : photo.startsWith('photo-') ? img(photo) : photo,
    recipient_name: recipient,
    recipient_address: address,
    recipient_phone_masked: phone,
    insured_value: value,
    package_note: packageNote,
    carrier,
    carrier_note: carrierNote,
    tracking_code: status === 'HANDED_OVER' ? `GHN${889_211 + i}` : null,
    // Kiện đang đóng gói chưa có seal
    seal_code: status === 'PACKING' ? null : `${carrier === 'GHN' ? 'BM' : 'SEC'}-${carrier === 'GHN' ? 99_198 + i * 3 : 41 + i}`,
    seal_verified: status !== 'PACKING',
    status,
    handed_over_at: status === 'HANDED_OVER' ? new Date(packed + HOUR).toISOString() : null,
  }
})

export async function listOutboundOrders(params: OutboundListParams): Promise<OutboundListResponse> {
  await mockDelay()
  const q = params.q?.trim().toLowerCase()
  const base = OUTBOUND.filter(
    (o) =>
      (!params.carrier || o.carrier === params.carrier) &&
      (!q || [o.order_id, o.item_name, o.recipient_name, o.recipient_address, o.seal_code ?? '', o.tracking_code ?? ''].some((v) => v.toLowerCase().includes(q))),
  )
  const counts = { ALL: base.length, PACKING: 0, READY: 0, HANDED_OVER: 0 }
  base.forEach((o) => counts[o.status]++)
  const rows = params.status ? base.filter((o) => o.status === params.status) : base
  const start = (params.page - 1) * params.size
  const ready = OUTBOUND.filter((o) => o.status === 'READY')
  return {
    data: rows.slice(start, start + params.size),
    pagination: { page: params.page, size: params.size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / params.size)) },
    counts,
    summary: {
      warehouse_name: 'Kho tổng Hoa Sen',
      line_name: 'Line 04',
      carrier_connected: true,
      ready_count: ready.length,
      seal_ok_percent: ready.length ? Math.round((ready.filter((o) => o.seal_verified).length / ready.length) * 100) : 100,
      packing_count: OUTBOUND.filter((o) => o.status === 'PACKING').length,
      trucks: [
        { carrier: 'GHN', eta_minutes: 8, plate: '29C-892.44', driver: 'Vũ Đình Toàn' },
        { carrier: 'BLUEMOON_SECURE', eta_minutes: 35, plate: '30K-118.09', driver: 'Trần Quốc Bảo' },
      ],
      synced_at: new Date().toISOString(),
    },
  }
}

export async function ghnDemoDelivered(orderId: string): Promise<{ order_id: string; order_status: string; delivered_at: string }> {
  await mockDelay()
  const target = OUTBOUND.find((o) => o.order_id === orderId)
  if (!target) throw new ApiError(404, 'Không tìm thấy kiện.')
  if (target.status !== 'HANDED_OVER' || target.delivered) throw new ApiError(409, 'Kiện chưa bàn giao GHN hoặc đã giao rồi.')
  const at = new Date().toISOString()
  target.delivered = true
  target.delivered_at = at
  return { order_id: orderId, order_status: 'DELIVERED', delivered_at: at }
}

export async function handoverOutboundOrders(orderIds: string[]): Promise<OutboundHandoverResult> {
  await mockDelay()
  const targets = OUTBOUND.filter((o) => orderIds.includes(o.order_id))
  if (targets.length !== orderIds.length) throw new ApiError(404, 'Có kiện không còn trong danh sách xuất kho. Tải lại rồi thử lại.')
  if (targets.some((o) => o.status !== 'READY' || !o.seal_verified)) {
    throw new ApiError(409, 'Chỉ bàn giao được kiện đã niêm phong và đang chờ bàn giao.')
  }
  const at = new Date().toISOString()
  targets.forEach((o, i) => {
    o.status = 'HANDED_OVER'
    o.handed_over_at = at
    o.tracking_code = o.carrier === 'GHN' ? `GHN${Date.now().toString().slice(-6)}${i}` : null
  })
  return { handed_over: targets.length, handed_over_at: at }
}

// ── Hàng trả về ──

type ReturnSeed = [item: string, category: string, photo: string, buyer: string, city: string, carrier: string, tracking: string, reason: ReturnReason, note: string, stage: ReturnStage, check: ReturnCheck]

const RETURN_SEED: ReturnSeed[] = [
  ['Lọ gốm hoa lam thế kỷ XIX', 'Cổ vật gốm sứ', 'photo-1578749556568-bc2c40e68b61', 'Nguyễn Văn Bách', 'Hà Nội', 'GHN', 'VN884920412', 'DAMAGED', 'Khiếu nại vết nứt chân đế sau khi nhận hàng', 'INSPECTING', 'SUSPECTED'],
  ['Đồng hồ Rolex Submariner Date', 'Đồng hồ cao cấp', 'photo-1523170335258-f5ed11844a49', 'Trần Đình Khang', 'TP. HCM', 'DHL', 'DHL-8830114', 'NOT_AS_DESCRIBED', 'Khách cho rằng mặt số khác ảnh mô tả', 'AWAITING', 'PENDING'],
  ["Tranh sơn mài 'Hoàng Hôn Cố Đô'", 'Mỹ thuật hiện đại', 'photo-1578301978693-85fa9c0320b9', 'Lê Hoàng Quân', 'Đà Nẵng', 'EMS', 'EMS-VN-44021', 'LATE_DELIVERY', 'Khách huỷ nhận vì giao trễ 5 ngày', 'INSPECTING', 'MATCHED'],
  ['Túi Hermès Kelly 28 Gold', 'Túi xách', 'photo-1584917865442-de89df76afd3', 'Vũ Ngọc Anh', 'TP. HCM', 'GHN', 'VN884933107', 'NOT_AS_DESCRIBED', 'Màu da khác ảnh, nghi hàng tân trang', 'INSPECTING', 'PENDING'],
  ['Leica M6 Titanium 1992', 'Máy ảnh cổ', 'photo-1516035069371-29a1b244cc32', 'Đặng Quốc Việt', 'Hà Nội', 'GHN', 'VN884940551', 'DAMAGED', 'Màn trập kẹt khi nhận', 'AWAITING', 'PENDING'],
  ['Nhẫn kim cương 1.5 carat', 'Trang sức', 'photo-1605100804763-247f67b3557e', 'Hoàng Thị Thùy Linh', 'TP. HCM', 'GHN', 'VN884951208', 'WRONG_ITEM', 'Giấy kiểm định không khớp số khắc laser', 'AWAITING', 'PENDING'],
  ['Omega Speedmaster Moonwatch', 'Đồng hồ cao cấp', 'photo-1524592094714-0f0654e20314', 'Lý Thanh Tùng', 'TP. HCM', 'DHL', 'DHL-8830502', 'LATE_DELIVERY', 'Khách từ chối nhận do giao trễ', 'AWAITING', 'PENDING'],
  ['Đĩa men rạn thời Nguyễn', 'Cổ vật gốm sứ', 'photo-1578749556568-bc2c40e68b61', 'Bùi Quang Huy', 'Huế', 'EMS', 'EMS-VN-44310', 'DAMAGED', 'Mẻ miệng đĩa khi mở hộp', 'AWAITING', 'PENDING'],
  ['Vòng ngọc phỉ thuý Myanmar', 'Trang sức', 'photo-1599643478518-a784e5dc4c8f', 'Đoàn Văn Hiếu', 'Hải Phòng', 'GHN', 'VN884962730', 'NOT_AS_DESCRIBED', 'Độ trong khác mô tả', 'AWAITING', 'PENDING'],
]

const TZ = 'Asia/Ho_Chi_Minh'
const RETURN_SELLERS = ['Bảo Tín Vintage Vault', 'Bảo tàng Sưu tầm Tư nhân Á Châu', 'Gallery Cố Đô', 'Hermès Pre-loved Saigon', 'Leica Collectors HN', 'Kim Hoàn Minh Châu']
const RETURN_VALUES = [34_500_000, 86_200_000, 18_000_000, 245_000_000, 52_000_000, 120_000_000, 64_000_000, 9_800_000, 52_000_000]

/** Thông tin bổ sung cho màn tiếp nhận: vận đơn GHN, hàng Premium, người bán, trị giá hoàn */
function returnExtras(i: number, stage: ReturnStage): Partial<ReturnItem> {
  const approved = Date.now() - (30 + i * 5) * HOUR
  const atHub = stage === 'AWAITING' ? i % 3 !== 1 : true
  const iso = (t: number) => new Date(t).toISOString()
  return {
    premium: i % 4 !== 3,
    seller_name: RETURN_SELLERS[i % RETURN_SELLERS.length],
    buyer_tier: i % 3 === 0 ? 'VIP Diamond' : null,
    refund_value: RETURN_VALUES[i % RETURN_VALUES.length],
    approved_at: iso(approved),
    insured: RETURN_VALUES[i % RETURN_VALUES.length] >= 50_000_000,
    ...(stage === 'AWAITING'
      ? {
          transit: atHub ? 'AT_HUB' : 'IN_TRANSIT',
          transit_status: atHub ? 'Đã tới bưu cục phát, chờ giao vào kho' : 'Đang vận chuyển liên tỉnh',
          transit_detail: atHub ? 'Bưu tá đang mang kiện tới cửa nhập kho BLUEMOON.' : `Dự kiến tới kho ${new Date(Date.now() + (6 + i) * HOUR).toLocaleString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}.`,
          route: [
            { label: 'Lấy hàng', at: iso(approved + 3 * HOUR), done: true },
            { label: 'Trung chuyển', at: iso(approved + 12 * HOUR), done: true },
            { label: 'Kho BLUEMOON', at: atHub ? iso(Date.now() - (i + 1) * 20 * 60_000) : null, done: atHub },
          ],
        }
      : {}),
  }
}

const RETURN_REASON_FILL: ReturnReason[] = ['DAMAGED', 'NOT_AS_DESCRIBED', 'LATE_DELIVERY', 'WRONG_ITEM']
/** Chỉ 1/15 kiện đã xử lý bị cách ly, sát tỷ lệ tráo hàng thực tế */
const returnResolution = (i: number): ReturnResolution => (i === 7 ? 'ESCALATED' : i % 3 === 1 ? 'RETURNED_TO_SELLER' : 'RESTOCKED')

const RETURNS: ReturnItem[] = [
  ...RETURN_SEED.map<ReturnItem>((s, i) => {
    const [item, category, photo, buyer, city, carrier, tracking, reason, note, stage, check] = s
    return {
      return_id: `CLM-2026-${String(81 - i * 2).padStart(3, '0')}`,
      item_name: item,
      category,
      image_url: img(photo),
      original_images: [img(photo), MOCK_PRODUCT_IMAGE].slice(0, photo.includes('1523170335258') ? 2 : 1),
      buyer_name: buyer,
      buyer_city: city,
      carrier,
      tracking_code: tracking,
      reason,
      reason_note: note,
      stage,
      check,
      check_note:
        check === 'SUSPECTED' ? 'Vân nứt không trùng ảnh quét 3D lúc xuất kho' : check === 'MATCHED' ? 'Thẻ NFC khớp 100% · Không xước mới' : stage === 'AWAITING' ? 'Bưu tá đang giao tới kho' : 'Chưa đối chiếu thẻ NFC',
      arrived_at: stage === 'AWAITING' ? null : new Date(Date.now() - (i + 1) * HOUR).toISOString(),
      resolution: null,
      completed_at: null,
      ...returnExtras(i, stage),
    }
  }),
  // 15 kiện đã xử lý xong
  ...Array.from({ length: 15 }, (_, i): ReturnItem => {
    const [name, detail, photo] = EXTRA_ITEMS[i % EXTRA_ITEMS.length]
    const [buyer] = SENDERS[i % SENDERS.length]
    const resolution = returnResolution(i)
    return {
      return_id: `CLM-2026-${String(60 - i).padStart(3, '0')}`,
      item_name: name,
      category: detail.split(' · ')[0],
      image_url: img(photo),
      original_images: [img(photo)],
      buyer_name: buyer,
      buyer_city: ['Hà Nội', 'TP. HCM', 'Đà Nẵng'][i % 3],
      carrier: 'GHN',
      tracking_code: `VN88480${1000 + i * 37}`,
      reason: RETURN_REASON_FILL[i % RETURN_REASON_FILL.length],
      reason_note: 'Khiếu nại đã được CSKH chấp thuận',
      stage: 'COMPLETED',
      check: resolution === 'ESCALATED' ? 'SUSPECTED' : 'MATCHED',
      check_note: resolution === 'ESCALATED' ? 'Đã chuyển khoang cách ly' : 'Thẻ NFC khớp · Không xước mới',
      arrived_at: new Date(Date.now() - (30 + i * 6) * HOUR).toISOString(),
      resolution,
      completed_at: new Date(Date.now() - (28 + i * 6) * HOUR).toISOString(),
      ...returnExtras(i + 9, 'COMPLETED'),
    }
  }),
]
// Vài kiện xử lý xong trong hôm nay để số liệu "đã nhận & kiểm định hôm nay" có ý nghĩa
RETURNS.filter((r) => r.stage === 'COMPLETED')
  .slice(0, 4)
  .forEach((r, i) => {
    r.completed_at = new Date(Date.now() - (i + 1) * 40 * 60_000).toISOString()
  })

/** Mã thẻ NFC dán lúc xuất kho (chỉ server biết). Mock: BM-NFC-<3 số cuối mã khiếu nại> */
const expectedTag = (r: ReturnItem) => `BM-NFC-${r.return_id.slice(-3)}`

function findReturn(id: string) {
  const r = RETURNS.find((x) => x.return_id === id)
  if (!r) throw new ApiError(404, 'Không tìm thấy kiện hoàn trả này.')
  return r
}

export async function listReturns(params: ReturnListParams): Promise<ReturnListResponse> {
  await mockDelay()
  const q = params.q?.trim().toLowerCase()
  const base = RETURNS.filter((r) => !q || [r.return_id, r.item_name, r.buyer_name, r.tracking_code].some((v) => v.toLowerCase().includes(q)))
  const scoped = base.filter((r) => !params.premium || r.premium)
  const counts = { AWAITING: 0, INSPECTING: 0, COMPLETED: 0, IN_TRANSIT: 0, AT_HUB: 0, ALL: scoped.length }
  scoped.forEach((r) => {
    counts[r.stage]++
    if (r.stage === 'AWAITING' && r.transit) counts[r.transit]++
  })
  const rows = scoped.filter((r) => (!params.stage || r.stage === params.stage) && (!params.transit || (r.stage === 'AWAITING' && r.transit === params.transit)))
  const start = (params.page - 1) * params.size
  const done = RETURNS.filter((r) => r.stage === 'COMPLETED')
  return {
    data: rows.slice(start, start + params.size),
    pagination: { page: params.page, size: params.size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / params.size)) },
    counts,
    summary: {
      handed_this_shift: RETURNS.filter((r) => r.arrived_at && Date.now() - Date.parse(r.arrived_at) < 12 * HOUR).length,
      avg_inspect_minutes: 14.5,
      mismatch_rate: done.length ? done.filter((r) => r.resolution === 'ESCALATED').length / done.length : 0,
      quarantine_bay: 'Khoang cách ly SEC-BAY 02',
      quarantine_ready: true,
      camera_name: 'Camera bóc hộp BAY-04',
      camera_online: true,
      completed_today: done.filter((r) => r.completed_at && new Date(r.completed_at).toLocaleDateString('sv-SE', { timeZone: TZ }) === new Date().toLocaleDateString('sv-SE', { timeZone: TZ })).length,
      seal_mismatch: RETURNS.filter((r) => r.check === 'SUSPECTED').length,
    },
  }
}

export async function confirmReturnArrival(id: string): Promise<ReturnItem> {
  await mockDelay()
  const r = findReturn(id)
  if (r.stage !== 'AWAITING') throw new ApiError(409, 'Kiện này đã được xác nhận nhận từ trước.')
  if (r.transit === 'IN_TRANSIT') throw new ApiError(409, 'Kiện chưa tới kho, chưa thể xác nhận nhận hàng.')
  r.stage = 'INSPECTING'
  r.transit = undefined
  if (r.route) r.route = r.route.map((x) => ({ ...x, done: true, at: x.at ?? new Date().toISOString() }))
  r.arrived_at = new Date().toISOString()
  r.check_note = 'Chưa đối chiếu thẻ NFC'
  return { ...r }
}

export async function verifyReturnTag(id: string, tagCode: string): Promise<ReturnTagCheck> {
  await mockDelay()
  const r = findReturn(id)
  if (r.stage !== 'INSPECTING') throw new ApiError(409, 'Chỉ đối chiếu được kiện đang kiểm tra.')
  const match = r.check !== 'SUSPECTED' && tagCode.trim().toUpperCase() === expectedTag(r)
  r.check = match ? 'MATCHED' : 'SUSPECTED'
  r.check_note = match ? 'Thẻ NFC khớp với lúc xuất kho' : 'Thẻ NFC không khớp lúc xuất kho'
  return {
    match,
    message: match ? 'Khớp mã thẻ dán lúc xuất kho.' : 'Không khớp mã thẻ dán lúc xuất kho. Không nghiệm thu; gửi cảnh báo nghi vấn sai lệch.',
  }
}

export async function completeReturnInspection(id: string, p: ReturnInspectionPayload): Promise<ReturnItem> {
  await mockDelay()
  const r = findReturn(id)
  if (r.stage !== 'INSPECTING') throw new ApiError(409, 'Kiện này không còn ở bước kiểm tra.')
  if (r.check !== 'MATCHED' || p.tag_code.trim().toUpperCase() !== expectedTag(r)) throw new ApiError(422, 'Thẻ NFC chưa được đối chiếu khớp.')
  if (!p.packaging_ok || !p.wear_matches_original) throw new ApiError(422, 'Chưa đủ tiêu chí nghiệm thu.')
  if (!p.video.size) throw new ApiError(422, 'Thiếu video bóc hộp.')
  r.stage = 'COMPLETED'
  r.resolution = p.resolution
  r.completed_at = new Date().toISOString()
  r.check_note = p.resolution === 'RESTOCKED' ? 'Đã hoàn kho, chờ bán lại' : 'Đã chuyển trả người bán'
  return { ...r }
}

export async function flagReturnMismatch(id: string, p: ReturnFlagPayload): Promise<ReturnItem> {
  await mockDelay()
  const r = findReturn(id)
  if (r.stage !== 'INSPECTING') throw new ApiError(409, 'Kiện này không còn ở bước kiểm tra.')
  if (!p.reason.trim()) throw new ApiError(422, 'Vui lòng mô tả nghi vấn.')
  r.stage = 'COMPLETED'
  r.check = 'SUSPECTED'
  r.resolution = 'ESCALATED'
  r.completed_at = new Date().toISOString()
  r.check_note = 'Đã chuyển khoang cách ly SEC-BAY 02'
  return { ...r }
}

// ── Sơ đồ kho (mock): 3 dãy × 4 kệ × 4 tầng × 3 ô, tầng 1 chịu 50 kg … tầng 4 chịu 3 kg ──

const MAP_LEVEL_MAX = [50, 20, 8, 3]
const MAP_FLOOR_MAX = 500
const MAP_FLOOR_SLOTS = 6
const MAP_FLOOR_ITEMS = 4
const mapCode = (zone: string, rack: number, level: number, pos: number) => `${zone}-${String(rack).padStart(2, '0')}-T${level}-${pos}`
const mapItem = (n: number, name: string, kg: number): WarehouseMapItem => ({
  inbound_id: `INB-${String(n).padStart(3, '0')}`,
  consignment_id: `CSG-${String(n).padStart(3, '0')}`,
  product_name: name,
  image_url: MOCK_PRODUCT_IMAGE,
  weight_kg: kg,
  received_at: new Date(Date.now() - n * 36e5).toISOString(),
})
type MockSlot = Omit<WarehouseSlot, 'item' | 'load_kg' | 'overloaded'>
const mapSlots: MockSlot[] = ['A', 'B', 'C'].flatMap((zone): MockSlot[] =>
  [1, 2, 3, 4].flatMap((rack) =>
    MAP_LEVEL_MAX.flatMap((max, i) => [1, 2, 3].map((position) => ({
      slot_code: mapCode(zone, rack, i + 1, position), kind: 'SHELF', zone, rack, level: i + 1, position, max_weight_kg: max, max_items: 1, items: [],
    }))),
  ),
).concat(Array.from({ length: MAP_FLOOR_SLOTS }, (_, i): MockSlot => ({
  slot_code: `PL-${String(i + 1).padStart(2, '0')}`, kind: 'FLOOR', zone: 'PL', rack: 1, level: 1, position: i + 1,
  max_weight_kg: MAP_FLOOR_MAX, max_items: MAP_FLOOR_ITEMS, items: [],
})))
const mapLoad = (s: MockSlot) => s.items.reduce((t, it) => t + (it.weight_kg ?? 0), 0)
const placeMock = (code: string, item: WarehouseMapItem) => {
  mapSlots.find((s) => s.slot_code === code)?.items.push({ ...item, assigned_at: new Date().toISOString() })
}
placeMock('A-01-T1-1', mapItem(11, 'Tủ gỗ trắc chạm khắc', 32))
placeMock('A-01-T2-2', mapItem(12, 'Bình gốm Bát Tràng men lam', 6.5))
placeMock('A-02-T3-1', mapItem(13, 'Máy ảnh Leica M3', 1.2))
placeMock('B-01-T4-3', mapItem(14, 'Đồng hồ Omega Seamaster', 0.4))
placeMock('B-03-T2-1', mapItem(15, 'Tượng đồng Phật Bà', 14))
placeMock('PL-01', mapItem(18, 'Tủ thờ gỗ gụ khảm xà cừ', 120))
placeMock('PL-01', mapItem(21, 'Bộ bàn ghế đá ong', 160))
let mapUnplaced: WarehouseMapItem[] = [mapItem(16, 'Đàn guitar Martin D-28', 4.8), mapItem(17, 'Bộ ấm trà Tử Sa', 1.1), mapItem(19, 'Sập gụ chân quỳ', 95), mapItem(20, 'Chuông đồng đại', 640)]

const mockFits = (s: MockSlot, kg: number) => s.items.length < s.max_items && mapLoad(s) + kg <= s.max_weight_kg

function suggestMock(kg: number | null) {
  const need = kg ?? MAP_LEVEL_MAX[0]
  return [...mapSlots]
    .filter((s) => mockFits(s, need))
    .sort((a, b) => a.max_weight_kg - b.max_weight_kg || b.items.length - a.items.length || a.zone.localeCompare(b.zone) || a.rack - b.rack || a.position - b.position)[0]?.slot_code ?? null
}

function mapSnapshot(): WarehouseMap {
  const slots: WarehouseSlot[] = mapSlots.map((s) => {
    const load_kg = mapLoad(s)
    const overloaded = load_kg > s.max_weight_kg
    const items = s.items.map((it) => ({ ...it, overweight: overloaded }))
    return { ...s, items, item: items[0] ?? null, load_kg, overloaded }
  })
  const used = slots.filter((s) => s.items.length).length
  return {
    warehouses: [{ warehouse_id: 1, name: 'Kho trung tâm Hồ Chí Minh' }, { warehouse_id: 2, name: 'Kho Hà Nội' }],
    warehouse: { warehouse_id: 1, name: 'Kho trung tâm Hồ Chí Minh' },
    levels: MAP_LEVEL_MAX.map((max_weight_kg, i) => ({ level: i + 1, max_weight_kg })),
    floor: { max_weight_kg: MAP_FLOOR_MAX, max_items: MAP_FLOOR_ITEMS },
    slots,
    unplaced: mapUnplaced.map((u) => {
      const suggested_slot = suggestMock(u.weight_kg)
      // Mock: kho khác luôn còn chỗ cho kiện không quá khổ
      const other_warehouses = suggested_slot || (u.weight_kg ?? 0) > MAP_FLOOR_MAX ? [] : [{ warehouse_id: 2, name: 'Kho Hà Nội', free_slots: 4 }]
      return { ...u, suggested_slot, other_warehouses }
    }),
    stats: { total: slots.length, used, free: slots.length - used, overweight: slots.filter((s) => s.overloaded).length, unplaced: mapUnplaced.length },
  }
}

export async function getWarehouseMap(warehouseId?: number): Promise<WarehouseMap> {
  void warehouseId
  await mockDelay()
  return mapSnapshot()
}

export async function assignWarehouseSlot(inboundId: string, slotCode: string): Promise<WarehouseMap> {
  await mockDelay()
  const slot = mapSlots.find((s) => s.slot_code === slotCode)
  if (!slot) throw new ApiError(400, 'Không có ô này trong sơ đồ.')
  const from = mapSlots.find((s) => s.items.some((it) => it.inbound_id === inboundId))
  const item = from?.items.find((it) => it.inbound_id === inboundId) ?? mapUnplaced.find((u) => u.inbound_id === inboundId)
  if (!item) throw new ApiError(404, 'Không tìm thấy kiện này trong kho.')
  if (from === slot) return mapSnapshot()
  if ((item.weight_kg ?? 0) > slot.max_weight_kg) throw new ApiError(400, 'Kiện nặng hơn sức chịu tải của ô: đồ nặng phải để tầng thấp hơn.')
  if (slot.items.length >= slot.max_items) throw new ApiError(409, 'Ô này đã đủ số kiện tối đa. Hãy chọn ô khác.')
  if (mapLoad(slot) + (item.weight_kg ?? 0) > slot.max_weight_kg) throw new ApiError(400, 'Thêm kiện này thì pallet vượt sức chịu tải. Hãy chọn pallet khác.')
  if (from) from.items = from.items.filter((it) => it.inbound_id !== inboundId)
  mapUnplaced = mapUnplaced.filter((u) => u.inbound_id !== inboundId)
  placeMock(slotCode, item)
  return mapSnapshot()
}
