// Nội dung trang chủ khách Luna Cyana, lấy từ thiết kế docs/stitch/guest_home.html.
// Dữ liệu mẫu tĩnh (trang khách không gọi API); ảnh đã tải về src/assets/luna.
import heroMoon from '../../assets/luna/hero-moon.jpg'
import catWatch from '../../assets/luna/cat-watch.jpg'
import catBag from '../../assets/luna/cat-bag.jpg'
import catJewelry from '../../assets/luna/cat-jewelry.jpg'
import catSneakers from '../../assets/luna/cat-sneakers.jpg'
import catCard from '../../assets/luna/cat-card.jpg'
import catFigure from '../../assets/luna/cat-figure.jpg'
import catLego from '../../assets/luna/cat-lego.jpg'
import catAntique from '../../assets/luna/cat-antique.jpg'
import catArt from '../../assets/luna/cat-art.jpg'
import catCamera from '../../assets/luna/cat-camera.jpg'
import catMusic from '../../assets/luna/cat-music.jpg'
import catPhone from '../../assets/luna/cat-phone.jpg'
import catLaptop from '../../assets/luna/cat-laptop.jpg'
import catPerfume from '../../assets/luna/cat-perfume.jpg'
import catCar from '../../assets/luna/cat-car.jpg'
import shopLeica from '../../assets/luna/shop-leica.jpg'
import shopJordan from '../../assets/luna/shop-jordan.jpg'
import shopLegoTitanic from '../../assets/luna/shop-lego-titanic.jpg'
import shopPerfume from '../../assets/luna/shop-perfume.jpg'

export { heroMoon }

/** Menu header của trang khách: mỗi mục là một trang riêng (route). */
export const NAV_LINKS = [
  { label: 'Trang chủ', to: '/' },
  { label: 'Mua trên sàn', to: '/mua-tren-san' },
  { label: 'Đấu giá', to: '/dau-gia' },
  { label: 'Danh mục', to: '/danh-muc' },
  { label: 'Hướng dẫn', to: '/huong-dan' },
  { label: 'Giới thiệu', to: '/gioi-thieu' },
]

export interface CategoryArt {
  name: string
  tag: string
  img: string
  desc: string
}

export const CATEGORIES: CategoryArt[] = [
  { name: 'Đồng hồ', tag: 'Haute Horlogerie', img: catWatch,
    desc: 'Đồng hồ cơ khí chính xác, phiên bản giới hạn và các tạo tác thời gian mang tính lịch sử từ Patek Philippe, Rolex, Audemars Piguet, Vacheron Constantin đến Omega.' },
  { name: 'Túi xách hàng hiệu', tag: 'Luxury Leather', img: catBag,
    desc: 'Túi xách haute couture từ Hermès, Chanel, Louis Vuitton với chất liệu da quý hiếm và hồ sơ nguồn gốc rõ ràng.' },
  { name: 'Trang sức & đá quý', tag: 'High Jewelry', img: catJewelry,
    desc: 'Trang sức tinh hoa, kim cương và đá quý có chứng thư kiểm định GIA, GRS từ các nhà kim hoàn danh tiếng.' },
  { name: 'Sneakers', tag: 'Rare Kicks', img: catSneakers,
    desc: 'Sneakers giới hạn, bản collab và những đôi giày mang dấu ấn lịch sử, được kiểm định chính hãng kèm hộp nguyên bản.' },
  { name: 'Trading Card', tag: 'Graded Cards', img: catCard,
    desc: 'Thẻ bài sưu tầm đã chấm điểm PSA, BGS — Pokémon, thể thao và các ấn bản đầu tiên hiếm có.' },
  { name: 'Figure & mô hình', tag: 'Collectible Figures', img: catFigure,
    desc: 'Figure, art toy và mô hình sưu tầm phiên bản giới hạn từ các nhà sản xuất uy tín.' },
  { name: 'LEGO sưu tầm', tag: 'Rare Sets', img: catLego,
    desc: 'Bộ LEGO hiếm, đã ngừng sản xuất hoặc còn nguyên seal dành cho nhà sưu tầm.' },
  { name: 'Đồ cổ', tag: 'Antiques', img: catAntique,
    desc: 'Cổ vật, gốm sứ và đồ trang trí có niên đại, kèm hồ sơ xuất xứ và thẩm định chuyên môn.' },
  { name: 'Tranh nghệ thuật', tag: 'Fine Arts', img: catArt,
    desc: 'Tranh và tác phẩm mỹ thuật nguyên bản của các họa sĩ trong nước và quốc tế.' },
  { name: 'Máy ảnh & ống kính', tag: 'Cameras & Optics', img: catCamera,
    desc: 'Máy ảnh cổ điển, rangefinder và ống kính quang học cao cấp cho người chơi và nhà sưu tầm.' },
  { name: 'Nhạc cụ', tag: 'Musical Instruments', img: catMusic,
    desc: 'Nhạc cụ thủ công, đàn vintage và tác phẩm của những xưởng chế tác danh tiếng.' },
  { name: 'Điện thoại', tag: 'Smartphones', img: catPhone,
    desc: 'Điện thoại phiên bản đặc biệt, chính hãng, tình trạng được kiểm tra kỹ lưỡng.' },
  { name: 'Laptop', tag: 'Premium Laptops', img: catLaptop,
    desc: 'Laptop và máy trạm cao cấp, cấu hình được xác minh, nguồn gốc minh bạch.' },
  { name: 'Nước hoa cao cấp', tag: 'Haute Parfumerie', img: catPerfume,
    desc: 'Nước hoa niche và phiên bản giới hạn, còn nguyên seal, kèm chứng từ nhập khẩu.' },
  { name: 'Xe sưu tầm', tag: 'Classic & Supercars', img: catCar,
    desc: 'Xe cổ điển và siêu xe sưu tầm với số khung nguyên bản, hồ sơ bảo dưỡng đầy đủ.' },
]

/** Ảnh + nhãn phụ + mô tả của danh mục theo tên (15 tên chuẩn khớp Flyway V23_1); tên lạ dùng ảnh mặc định. */
export function categoryArt(name: string): CategoryArt {
  const hit = CATEGORIES.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
  return hit ?? { name, tag: 'Bộ sưu tập', img: catAntique, desc: 'Bộ sưu tập được tuyển chọn và thẩm định bởi Luna Cyana.' }
}

/** Sắp danh mục từ API theo thứ tự của thiết kế (API trả theo tên A→Z); tên lạ xếp cuối, giữ nguyên thứ tự. */
export function sortByDesignOrder<T extends { categoryName: string }>(list: T[]): T[] {
  const rank = (name: string) => {
    const i = CATEGORIES.findIndex((c) => c.name.toLowerCase() === name.trim().toLowerCase())
    return i < 0 ? CATEGORIES.length : i
  }
  return [...list].sort((a, b) => rank(a.categoryName) - rank(b.categoryName))
}

export const TRENDING = [
  'Patek Philippe',
  'Hermès Birkin',
  'Kim cương GIA',
  'Rolex Daytona',
  'LEGO Titanic',
  'Leica M6',
  'Thẻ bài Charizard 1st Edition',
]

export const SHOP_ITEMS = [
  {
    category: 'Máy ảnh & ống kính', name: 'Leica M6 Black Chrome Edition', desc: 'Kèm lens Summicron 35mm f/2, bản kỷ niệm.',
    img: shopLeica, price: '$8,400', oldPrice: '$8,900', condition: 'Tình trạng: Hoàn hảo (Mint 99%)',
  },
  {
    category: 'Sneakers', name: 'Dior x Air Jordan 1 High OG', desc: 'Size 42.5 EU / 9 US, da bê Ý cao cấp.',
    img: shopJordan, price: '$7,200', condition: 'Mới 100% Brand New in Box',
  },
  {
    category: 'LEGO sưu tầm', name: 'LEGO Icons Titanic 10294 Bản Giới Hạn', desc: '9.090 chi tiết, mô hình tỷ lệ 1:200 chuẩn xác.',
    img: shopLegoTitanic, price: '$1,150', condition: 'Mới nguyên seal chưa khui',
  },
  {
    category: 'Nước hoa cao cấp', name: 'Clive Christian No. 1 Imperial Majesty', desc: 'Dung tích 50ml, nắp đính pha lê Baccarat mạ vàng.',
    img: shopPerfume, price: '$4,500', condition: 'Mới 100% Full box giấy tờ chứng nhận',
  },
]

export const REASONS = [
  {
    icon: 'category', title: '1. Sản phẩm đa dạng',
    body: 'Khám phá 15 danh mục tuyển chọn từ đồ xa xỉ, nghệ thuật đến đồ sưu tầm hiếm có được tuyển chọn khắt khe bởi hội đồng quốc tế.',
  },
  {
    icon: 'shield', title: '2. Đấu giá minh bạch',
    body: 'Lịch sử đặt giá công khai, kiểm định độc lập và quy trình chứng thực nguồn gốc nghiêm ngặt với báo cáo 360 độ chi tiết.',
  },
  {
    icon: 'account_balance', title: '3. Thanh toán an toàn',
    body: 'Ký quỹ giao dịch chuẩn ngân hàng quốc tế, bảo hiểm vận chuyển tận tay 100% với giá trị bồi thường lên tới 50 triệu USD.',
  },
  {
    icon: 'support_agent', title: '4. Hỗ trợ khách hàng',
    body: 'Đội ngũ VIP Concierge túc trực 24/7 đồng hành trong mọi giao dịch mua sắm & đấu giá, phòng tiếp khách riêng tại Grand Salon.',
  },
]

export const STEPS = [
  {
    no: '01', title: 'Đăng ký tài khoản', chip: 'Xác thực 3 phút',
    body: 'Xác minh email & danh tính KYC để kích hoạt các tính năng chính và hồ sơ đấu giá VIP.',
  },
  {
    no: '02', title: 'Khám phá sản phẩm', chip: '15 Danh mục độc quyền',
    body: 'Lựa chọn mua trên sàn với giá niêm yết hoặc tham gia các phiên đấu giá trực tuyến theo dõi thời gian thực.',
  },
  {
    no: '03', title: 'Tham gia giao dịch', chip: 'Paddle bảo mật', highlight: true,
    body: 'Mua sản phẩm ngay lập tức hoặc đặt cọc và tham gia trả giá theo thời gian thực với Paddle điện tử.',
  },
  {
    no: '04', title: 'Nhận sản phẩm', chip: 'Bảo hiểm 100%',
    body: 'Theo dõi thanh toán an toàn qua ký quỹ, vận chuyển quốc tế có bảo hiểm và nhận bàn giao tận nhà.',
  },
]

export const FAQS = [
  {
    q: 'Luna Cyana có những hình thức mua hàng nào?',
    a: 'Luna Cyana hỗ trợ hai hình thức giao dịch chính: Mua trên sàn với giá cố định niêm yết (Fixed Price Marketplace) và Tham gia đấu giá trực tuyến (Live / Online Auctions) với hệ thống paddle bảo mật.',
  },
  {
    q: 'Làm thế nào để tham gia đấu giá?',
    a: 'Quý khách chỉ cần hoàn thiện hồ sơ định danh KYC, sau đó đặt tiền ký quỹ tương ứng với từng lô sản phẩm để nhận thẻ số đấu giá (Paddle). Quý khách có thể trả giá trực tiếp khi phiên diễn ra hoặc cài đặt chế độ ủy thác tự động (Auto-bid).',
  },
  {
    q: 'Tiền đặt cọc đấu giá được tính như thế nào?',
    a: 'Tiền đặt cọc thường dao động từ 10% đến 20% giá khởi điểm của lô đấu giá. Số tiền này được phong tỏa an toàn trong tài khoản bảo chứng. Nếu quý khách không thắng phiên, toàn bộ tiền cọc sẽ được hoàn trả tự động trong vòng 24 giờ làm việc.',
  },
  {
    q: 'Làm thế nào để biết mình đang có giá trả cao nhất?',
    a: 'Giao diện đấu giá trực tiếp hiển thị màu xanh lá cùng thông báo "Quý khách đang dẫn đầu". Nếu có người trả giá cao hơn, hệ thống sẽ gửi cảnh báo rung chuông và thông báo đẩy ngay lập tức để quý khách kịp thời nâng mức giá.',
  },
  {
    q: 'Điều gì xảy ra khi phiên đấu giá kết thúc?',
    a: 'Nếu giá cao nhất đạt giá sàn bảo lưu, người dẫn đầu là người thắng và có 24 giờ để thanh toán phần còn lại sau khi trừ cọc; những người khác được hoàn 100% cọc. Nếu chưa đạt giá sàn bảo lưu, phiên không có người thắng và mọi người được hoàn cọc.',
  },
  {
    q: 'Làm thế nào để thanh toán khi thắng đấu giá?',
    a: 'Lô thắng tự vào giỏ đồ của bạn. Thanh toán phần còn lại (giá thắng trừ tiền cọc, cộng phí giao hàng) bằng ví Luna Cyana hoặc VNPAY trong vòng 24 giờ. Quá hạn vì lý do cá nhân sẽ mất cọc và bị trừ 20 điểm uy tín.',
  },
  {
    q: 'Tôi có thể yêu cầu đổi trả trong trường hợp nào?',
    a: 'Trong 7 ngày kể từ khi nhận hàng, bạn được yêu cầu trả hàng nếu sản phẩm sai mô tả, lỗi, thiếu hoặc hư khi vận chuyển. Yêu cầu được chấp nhận thì bạn gửi hàng về trong 7 ngày và được hoàn tiền; người bán chịu phí gửi trả.',
  },
]

export const FOOTER_COLUMNS = [
  {
    title: 'Về Luna Cyana',
    links: [
      { label: 'Câu chuyện thương hiệu', href: '/gioi-thieu' },
      { label: 'Ai làm gì tại Luna Cyana', href: '/gioi-thieu#ai-lam-gi' },
      { label: 'Cam kết của chúng tôi', href: '/gioi-thieu#cam-ket' },
      { label: '15 ngành hàng', href: '/danh-muc' },
    ],
  },
  {
    title: 'Mua sắm',
    links: [
      { label: 'Phiên đấu giá đang diễn ra', href: '/dau-gia' },
      { label: 'Sản phẩm mua trên sàn', href: '/mua-tren-san' },
      { label: 'Danh mục sản phẩm', href: '/danh-muc' },
      { label: 'Quy định đấu giá', href: '/quy-che' },
    ],
  },
  {
    title: 'Hỗ trợ & Hướng dẫn',
    links: [
      { label: 'Hướng dẫn người mua', href: '/huong-dan' },
      { label: 'Hướng dẫn người bán', href: '/huong-dan/nguoi-ban' },
      { label: 'Điểm uy tín hội viên', href: '/huong-dan#diem-uy-tin' },
      { label: 'Biểu phí người bán', href: '/huong-dan/nguoi-ban#bieu-phi' },
      { label: 'Câu hỏi thường gặp', href: '/huong-dan#faq' },
    ],
  },
]

/** Chính sách mua hàng — trang Mua trên sàn và chi tiết sản phẩm */
export const BUY_POLICIES = [
  { icon: 'hourglass_top', title: 'Giữ hàng 15 phút',
    body: 'Khi tiến hành thanh toán qua VNPAY, sản phẩm được tạm khóa giữ riêng cho bạn trong 15 phút. Nếu giao dịch không hoàn tất, hệ thống sẽ mở lại cho người khác và lượt thử lại sẽ không được gia hạn.' },
  { icon: 'notifications_active', title: 'Người bán xác nhận trong 1 giờ',
    body: 'Người bán có 1 giờ để xác nhận hoặc từ chối đơn. Quá hạn đơn tự được xác nhận; người bán tạo vận đơn GHN trong 48 giờ kể từ lúc bạn đặt. Người bán từ chối thì bạn được hoàn 100%.' },
  { icon: 'replay', title: 'Hủy trước khi GHN nhận hàng',
    body: 'Người mua được quyền yêu cầu hủy đơn nếu hàng chưa được GHN lấy đi. Khi người bán chấp thuận, bạn được hoàn 100% số tiền đã trả trước.' },
  { icon: 'verified_user', title: 'Đổi trả trong 7 ngày',
    body: 'Áp dụng hoàn tiền 100% trong vòng 7 ngày khi sản phẩm nhận được sai lệch đáng kể so với mô tả, hư hỏng trong quá trình vận chuyển hoặc thiếu phụ kiện kiểm định. Không áp dụng đổi trả do đổi ý hoặc đặt nhầm.' },
]
