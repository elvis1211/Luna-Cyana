// Mock API — Điều chỉnh tồn kho hiện vật, duyệt 2 cấp với khoá chéo (người tạo / người ký L1 không ký L2).
import catWatch from '../../assets/luna/cat-watch.jpg'
import catAntique from '../../assets/luna/cat-antique.jpg'
import catArt from '../../assets/luna/cat-art.jpg'
import catJewelry from '../../assets/luna/cat-jewelry.jpg'
import catBag from '../../assets/luna/cat-bag.jpg'
import catCamera from '../../assets/luna/cat-camera.jpg'
import { ApiError } from '../apiError'
import type {
  AdjustmentInput,
  AdjustmentList,
  AdjustmentParams,
  AdjustmentSigner,
  AdjustmentStatus,
  AdjustmentType,
  InventoryAdjustment,
  VaultItem,
} from '../../types/inventoryAdjustment'
import { getMockSessionUser } from './authMock'
import { mockDelay } from './mockUtils'

/** Đặc tả v0.8 bỏ duyệt kép (BR-FIN-03, Sprint 5 mục 3): điều chỉnh có hiệu lực ngay, giống backend (ngưỡng null) */
const L2_THRESHOLD = Number.POSITIVE_INFINITY
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

const items: VaultItem[] = [
  { item_id: 'IT-942', name: 'Đồng hồ Patek Philippe Calatrava 5227R', image_url: catWatch, insured_value: 850_000_000, location: 'Két A-03 · Kho bảo mật Sài Gòn', condition: 'Niêm phong loại A' },
  { item_id: 'IT-885', name: 'Bình gốm Chu Đậu thế kỷ XV', image_url: catAntique, insured_value: 420_000_000, location: 'Kệ chống sốc C-11', condition: 'Đã phục chế men' },
  { item_id: 'IT-308', name: 'Tranh sơn mài "Phố cổ"', image_url: catArt, insured_value: 260_000_000, location: 'Phòng tranh kiểm soát ẩm B-02', condition: 'Khung có vết lệch' },
  { item_id: 'IT-102', name: 'Nhẫn ngọc phỉ thuý Imperial', image_url: catJewelry, insured_value: 1_250_000_000, location: 'Két A-07', condition: 'Niêm phong loại A' },
  { item_id: 'IT-514', name: 'Đồng hồ Cartier Santos Dumont', image_url: catWatch, insured_value: 310_000_000, location: 'Két A-04', condition: 'Mặt kính có vết xước' },
  { item_id: 'IT-777', name: 'Túi Hermès Birkin 30 Crocodile', image_url: catBag, insured_value: 980_000_000, location: 'Tủ da kiểm soát ẩm D-01', condition: 'Niêm phong loại A' },
  { item_id: 'IT-640', name: 'Leica M3 Double Stroke 1954', image_url: catCamera, insured_value: 95_000_000, location: 'Kệ quang học E-05', condition: 'Hoạt động tốt' },
]

const STAFF = {
  quan: { user_id: 'USR-15', name: 'Trần Minh Quân' },
  nam: { user_id: 'USR-16', name: 'Lê Hoàng Nam' },
  mai: { user_id: 'USR-17', name: 'Vũ Thị Mai' },
  trang: { user_id: 'USR-18', name: 'Đặng Thu Trang' },
}

type Row = Omit<InventoryAdjustment, 'created_by_me' | 'l1_by_me' | 'item'> & { item_id: string }

function me(): AdjustmentSigner {
  const u = getMockSessionUser()
  return { user_id: String(u?.user_id ?? 'ME'), name: u?.full_name ?? u?.user_name ?? 'Nhân viên', at: new Date().toISOString() }
}

let seq = 50
function seed(item_id: string, type: AdjustmentType, delta: number, reason: string, status: AdjustmentStatus, by: { user_id: string; name: string } | 'ME', minutes: number, l1?: { user_id: string; name: string }, reject?: string): Row {
  seq += 1
  const creator = by === 'ME' ? { ...me(), at: ago(minutes) } : { ...by, at: ago(minutes) }
  return {
    adjustment_id: `ADJ-${seq}`,
    item_id,
    type,
    delta,
    reason,
    evidence: [
      { name: 'bien-ban-giam-dinh.pdf', size_bytes: 1_400_000 },
      { name: 'anh-hien-trang.jpg', size_bytes: 3_800_000 },
    ],
    status,
    requires_l2: Math.abs(delta) >= L2_THRESHOLD,
    created_by: creator,
    l1: l1 ? { ...l1, at: ago(minutes - 30) } : null,
    l2: status === 'APPROVED' && Math.abs(delta) >= L2_THRESHOLD ? { ...STAFF.trang, at: ago(minutes - 60) } : null,
    reject_reason: reject ?? null,
  }
}

const rows: Row[] = [
  seed('IT-942', 'DECREASE', -45_000_000, 'Phát hiện vết xước nông 2mm trên vành bezel vàng hồng tại đợt kiểm kê định kỳ. Giảm giá trị theo biên bản thẩm định độc lập.', 'APPROVED', STAFF.quan, 260),
  seed('IT-885', 'INCREASE', 40_000_000, 'Hoàn tất phục chế lớp men rạn bởi chuyên gia gốm cổ, có chứng nhận giám định sau phục chế.', 'APPROVED', STAFF.nam, 420),
  seed('IT-308', 'COUNT_DIFF', -8_500_000, 'Khung tranh lệch so với hồ sơ nhập kho, kiểm kê đối chiếu ảnh niêm phong phát hiện chênh lệch giá trị khung.', 'APPROVED', STAFF.mai, 90),
  seed('IT-102', 'INCREASE', 18_000_000, 'Làm sạch siêu âm theo quy trình chuẩn, hiện vật đạt độ trong cao hơn đánh giá lúc nhập kho.', 'APPROVED', 'ME', 40),
  seed('IT-514', 'DECREASE', -32_000_000, 'Nghi ngờ xước mặt sau phát sinh trong lưu kho; cần đối chiếu ảnh niêm phong lúc nhập.', 'REJECTED', STAFF.trang, 1500, undefined, 'Thiếu ảnh niêm phong lúc nhập kho để đối chiếu, bổ sung chứng từ rồi gửi lại.'),
  seed('IT-777', 'DECREASE', -12_000_000, 'Vệt ố nhẹ ở quai do độ ẩm tủ vượt ngưỡng trong 2 giờ, đã có biên bản sự cố thiết bị.', 'APPROVED', STAFF.nam, 300, STAFF.quan),
  seed('IT-640', 'INCREASE', 6_500_000, 'Bảo dưỡng màn trập và căn chỉnh rangefinder, có phiếu kỹ thuật.', 'APPROVED', STAFF.mai, 200, STAFF.nam),
]

const vnDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

function view(r: Row): InventoryAdjustment {
  const u = me()
  const { item_id, ...rest } = r
  return {
    ...structuredClone(rest),
    item: structuredClone(items.find((i) => i.item_id === item_id)!),
    created_by_me: r.created_by.user_id === u.user_id,
    l1_by_me: r.l1?.user_id === u.user_id,
  }
}

const sum = (list: Row[]) => ({ count: list.length, amount: list.reduce((s, r) => s + Math.abs(r.delta), 0) })

export async function listVaultItems(): Promise<VaultItem[]> {
  await mockDelay()
  return structuredClone(items)
}

export async function listAdjustments(params: AdjustmentParams = {}): Promise<AdjustmentList> {
  await mockDelay()
  const kw = params.keyword?.trim().toLowerCase()
  const base = [...rows]
    .sort((a, b) => b.created_by.at.localeCompare(a.created_by.at))
    .filter((r) => !kw || items.find((i) => i.item_id === r.item_id)!.name.toLowerCase().includes(kw) || r.created_by.name.toLowerCase().includes(kw))
  const filtered = base.filter((r) => !params.status || r.status === params.status)
  const size = params.size ?? 6
  const total_pages = Math.max(1, Math.ceil(filtered.length / size))
  const page = Math.min(Math.max(1, params.page ?? 1), total_pages)
  const today = vnDay(new Date().toISOString())
  const by = (s: AdjustmentStatus) => rows.filter((r) => r.status === s)
  return {
    data: filtered.slice((page - 1) * size, page * size).map(view),
    pagination: { page, size, total_items: filtered.length, total_pages },
    counts: {
      all: base.length,
      PENDING_L1: base.filter((r) => r.status === 'PENDING_L1').length,
      PENDING_L2: base.filter((r) => r.status === 'PENDING_L2').length,
      APPROVED: base.filter((r) => r.status === 'APPROVED').length,
      REJECTED: base.filter((r) => r.status === 'REJECTED').length,
    },
    summary: {
      pending_l1: sum(by('PENDING_L1')),
      pending_l2: sum(by('PENDING_L2')),
      approved_today: sum(by('APPROVED').filter((r) => vnDay((r.l2 ?? r.l1 ?? r.created_by).at) === today)),
      rejected: sum(by('REJECTED')),
    },
    l2_threshold: null,
  }
}

export async function createAdjustment(input: AdjustmentInput): Promise<InventoryAdjustment> {
  await mockDelay()
  const item = items.find((i) => i.item_id === input.item_id)
  if (!item) throw new ApiError(404, 'Không tìm thấy hiện vật')
  if (!(input.amount > 0)) throw new ApiError(400, 'Giá trị điều chỉnh phải lớn hơn 0')
  if (input.reason.trim().length < 20) throw new ApiError(400, 'Lý do tối thiểu 20 ký tự')
  if (input.evidence.length === 0) throw new ApiError(400, 'Cần đính kèm ít nhất một bằng chứng')
  const negative = input.type === 'DECREASE' || input.type === 'WRITE_OFF' || (input.type === 'COUNT_DIFF' && input.direction === 'DECREASE')
  if (negative && input.amount > item.insured_value) throw new ApiError(400, 'Giá trị giảm vượt giá trị bảo hiểm hiện tại')
  if (rows.some((r) => r.item_id === item.item_id && (r.status === 'PENDING_L1' || r.status === 'PENDING_L2'))) {
    throw new ApiError(409, 'Hiện vật đang có yêu cầu điều chỉnh chờ duyệt')
  }
  seq += 1
  const row: Row = {
    adjustment_id: `ADJ-${seq}`,
    item_id: item.item_id,
    type: input.type,
    delta: negative ? -input.amount : input.amount,
    reason: input.reason.trim(),
    evidence: input.evidence.map((f) => ({ name: f.name, size_bytes: f.size })),
    status: 'APPROVED',
    requires_l2: false,
    created_by: me(),
    l1: null,
    l2: null,
    reject_reason: null,
  }
  rows.push(row)
  applyToItem(row)
  return view(row)
}

function find(id: string) {
  const r = rows.find((x) => x.adjustment_id === id)
  if (!r) throw new ApiError(404, 'Không tìm thấy yêu cầu')
  return r
}

export async function approveAdjustment(id: string): Promise<InventoryAdjustment> {
  await mockDelay()
  const r = find(id)
  const u = me()
  if (r.created_by.user_id === u.user_id) throw new ApiError(409, 'Người tạo yêu cầu không thể tự duyệt')
  if (r.status === 'PENDING_L1') {
    r.l1 = u
    if (r.requires_l2) r.status = 'PENDING_L2'
    else {
      r.status = 'APPROVED'
      applyToItem(r)
    }
  } else if (r.status === 'PENDING_L2') {
    if (r.l1?.user_id === u.user_id) throw new ApiError(409, 'Người đã duyệt L1 không thể duyệt L2')
    r.l2 = u
    r.status = 'APPROVED'
    applyToItem(r)
  } else throw new ApiError(409, 'Yêu cầu không còn chờ duyệt')
  return view(r)
}

function applyToItem(r: Row) {
  const item = items.find((i) => i.item_id === r.item_id)!
  item.insured_value = Math.max(0, item.insured_value + r.delta)
}

export async function rejectAdjustment(id: string, reason: string): Promise<InventoryAdjustment> {
  await mockDelay()
  const r = find(id)
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do từ chối')
  if (r.created_by.user_id === me().user_id) throw new ApiError(409, 'Người tạo yêu cầu không thể tự xử lý')
  if (r.status !== 'PENDING_L1' && r.status !== 'PENDING_L2') throw new ApiError(409, 'Yêu cầu không còn chờ duyệt')
  r.status = 'REJECTED'
  r.reject_reason = reason.trim()
  return view(r)
}
