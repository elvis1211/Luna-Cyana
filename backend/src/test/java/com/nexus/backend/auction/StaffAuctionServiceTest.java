package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.dto.response.AuctionReviewDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewDetailResponse.SellerSummary;
import com.nexus.backend.auction.dto.response.AuctionReviewResponse;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.event.AuctionApprovedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.auth.repository.UserRatingRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.DepositAmounts;
import com.nexus.backend.user.entity.UserRating;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.repository.ProductImageRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.TimeZone;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class StaffAuctionServiceTest {

    private static final Long STAFF_ID = 9L;
    private static final Long AUCTION_ID = 10L;
    private static final Long PRODUCT_ID = 1L;

    @Mock
    private AuctionRepository auctionRepository;
    @Mock
    private ProductImageRepository productImageRepository;
    @Mock
    private UserRatingRepository userRatingRepository;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private com.nexus.backend.audit.service.AuditService auditService;
    @InjectMocks
    private StaffAuctionService service;

    private Auction auction;

    @BeforeEach
    void setUp() {
        Product product = new Product();
        product.setProductId(PRODUCT_ID);
        product.setProductName("Rolex");
        auction = new Auction();
        auction.setAuctionId(AUCTION_ID);
        auction.setProduct(product);
        auction.setStatus("PENDING_REVIEW");
        auction.setStartPrice(BigDecimal.TEN);
        auction.setStartTime(OffsetDateTime.now().plusDays(1));
        auction.setEndTime(OffsetDateTime.now().plusDays(2));
        when(auctionRepository.findByIdForUpdate(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> call.getArgument(0));
    }

    private void assertRefused(HttpStatus expected, Runnable action) {
        ApiException ex = assertThrows(ApiException.class, action::run);
        assertEquals(expected, ex.getStatus());
        verify(auctionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any(Object.class));
    }

    @Test
    @DisplayName("Duyệt: chuyển sang SCHEDULED và ghi người duyệt")
    void approveSchedulesAuction() {
        AuctionReviewResponse res = service.approve(STAFF_ID, AUCTION_ID);
        assertEquals("SCHEDULED", res.status());
        assertEquals(STAFF_ID, auction.getReviewedBy());
        assertNull(auction.getRejectReason());
        assertNotNull(auction.getReviewedAt());
    }

    @Test
    @DisplayName("Duyệt thành công: phát đúng 1 sự kiện AuctionApproved kèm thông tin seller")
    void approvePublishesEventOnce() {
        AuctionRepository.ProductSellerContactView seller = mock(AuctionRepository.ProductSellerContactView.class);
        when(seller.getSellerId()).thenReturn(5L);
        when(seller.getSellerName()).thenReturn("shop");
        when(seller.getSellerMail()).thenReturn("shop@example.com");
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(List.of(seller));

        service.approve(STAFF_ID, AUCTION_ID);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, times(1)).publishEvent(captor.capture());
        AuctionApprovedEvent event = (AuctionApprovedEvent) captor.getValue();
        assertEquals(AUCTION_ID, event.auctionId());
        assertEquals(STAFF_ID, event.reviewerId());
        assertEquals(auction.getReviewedAt(), event.reviewedAt());
        assertEquals("Rolex", event.auctionTitle());
        assertEquals(auction.getStartTime(), event.startTime());
        assertEquals("shop@example.com", event.sellerEmail());
        assertEquals(5L, event.sellerId());
    }

    @Test
    @DisplayName("Sản phẩm không có seller: vẫn duyệt và phát sự kiện với seller rỗng")
    void approveWithoutSeller() {
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(List.of());
        assertEquals("SCHEDULED", service.approve(STAFF_ID, AUCTION_ID).status());
        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertNull(((AuctionApprovedEvent) captor.getValue()).sellerEmail());
    }

    @Test
    @DisplayName("Từ chối không phát sự kiện AuctionApproved")
    void rejectDoesNotPublish() {
        service.reject(STAFF_ID, AUCTION_ID, "x");
        verify(eventPublisher, never()).publishEvent(any(Object.class));
    }

    @Test
    @DisplayName("Duyệt lần 2 hoặc sau khi Staff khác đã quyết định: 409, không đổi gì")
    void secondDecisionIsConflict() {
        service.approve(STAFF_ID, AUCTION_ID);
        OffsetDateTime reviewedAt = auction.getReviewedAt();
        ApiException again = assertThrows(ApiException.class, () -> service.approve(8L, AUCTION_ID));
        assertEquals(HttpStatus.CONFLICT, again.getStatus());
        ApiException rejectAfter = assertThrows(ApiException.class, () -> service.reject(8L, AUCTION_ID, "x"));
        assertEquals(HttpStatus.CONFLICT, rejectAfter.getStatus());
        assertEquals(STAFF_ID, auction.getReviewedBy());
        assertEquals(reviewedAt, auction.getReviewedAt());
        verify(eventPublisher, times(1)).publishEvent(any(Object.class));
    }

    @Test
    @DisplayName("Chi tiết: trả về phiên ở mọi trạng thái, 404 nếu không có")
    void detail() {
        auction.setStatus("SCHEDULED");
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        AuctionReviewDetailResponse res = service.get(AUCTION_ID);
        assertEquals("SCHEDULED", res.status());
        assertEquals(String.valueOf(AUCTION_ID), res.auctionId());
        when(auctionRepository.findById(99L)).thenReturn(Optional.empty());
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> service.get(99L)).getStatus());
    }

    @Test
    @DisplayName("Từ chối: chuyển sang REJECTED và lưu lý do")
    void rejectStoresReason() {
        AuctionReviewResponse res = service.reject(STAFF_ID, AUCTION_ID, "  Ảnh không rõ  ");
        assertEquals("REJECTED", res.status());
        assertEquals("Ảnh không rõ", auction.getRejectReason());
        assertEquals(STAFF_ID, auction.getReviewedBy());
    }

    @ParameterizedTest
    @ValueSource(strings = {"DRAFT", "SCHEDULED", "ACTIVE", "REJECTED", "ENDED", "CANCELLED"})
    @DisplayName("Phiên không ở trạng thái chờ duyệt: 409")
    void onlyPendingCanBeReviewed(String status) {
        auction.setStatus(status);
        assertRefused(HttpStatus.CONFLICT, () -> service.approve(STAFF_ID, AUCTION_ID));
        assertRefused(HttpStatus.CONFLICT, () -> service.reject(STAFF_ID, AUCTION_ID, "x"));
    }

    @Test
    @DisplayName("Không có phiên: 404")
    void missingAuction() {
        when(auctionRepository.findByIdForUpdate(AUCTION_ID)).thenReturn(Optional.empty());
        assertRefused(HttpStatus.NOT_FOUND, () -> service.approve(STAFF_ID, AUCTION_ID));
    }

    @Test
    @DisplayName("Đã quá giờ bắt đầu hoặc kết thúc: 409 kèm thông báo rõ, vẫn từ chối được")
    void pastStartCannotBeApproved() {
        auction.setStartTime(OffsetDateTime.now().minusMinutes(1));
        ApiException ex = assertThrows(ApiException.class, () -> service.approve(STAFF_ID, AUCTION_ID));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("Auction start time has already passed; reject it so the seller can reschedule", ex.getMessage());
        assertRefused(HttpStatus.CONFLICT, () -> service.approve(STAFF_ID, AUCTION_ID));
        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertNull(auction.getReviewedBy());
        auction.setEndTime(OffsetDateTime.now().minusMinutes(1));
        assertRefused(HttpStatus.CONFLICT, () -> service.approve(STAFF_ID, AUCTION_ID));
        assertEquals("REJECTED", service.reject(STAFF_ID, AUCTION_ID, "Hết hạn").status());
    }

    @Test
    @DisplayName("Sản phẩm đã có phiên khác: 409")
    void productConflict() {
        when(auctionRepository.countActiveOrScheduledByProductIdExcluding(PRODUCT_ID, AUCTION_ID)).thenReturn(1L);
        assertRefused(HttpStatus.CONFLICT, () -> service.approve(STAFF_ID, AUCTION_ID));
    }

    @Test
    @DisplayName("Không được tự duyệt phiên của mình: 403")
    void cannotReviewOwnAuction() {
        when(auctionRepository.countInventoryByProductAndUser(PRODUCT_ID, STAFF_ID)).thenReturn(1L);
        assertRefused(HttpStatus.FORBIDDEN, () -> service.approve(STAFF_ID, AUCTION_ID));
        assertRefused(HttpStatus.FORBIDDEN, () -> service.reject(STAFF_ID, AUCTION_ID, "x"));
    }

    @Test
    @DisplayName("Phiên chưa được duyệt bị ẩn với người mua, phiên đã duyệt thì không")
    void hiddenFromBuyers() {
        assertTrue(auction.isHiddenFromBuyers());
        auction.setStatus("REJECTED");
        assertTrue(auction.isHiddenFromBuyers());
        auction.setStatus("SCHEDULED");
        assertEquals(false, auction.isHiddenFromBuyers());
    }

    @Test
    @DisplayName("Lọc sai trạng thái: 400")
    void invalidListStatus() {
        ApiException ex = assertThrows(ApiException.class, () -> service.list("ACTIVE", null, null, null, null, null, 1, 10));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    private AuctionRepository.ProductSellerContactView sellerContact(long id, String name) {
        AuctionRepository.ProductSellerContactView c = mock(AuctionRepository.ProductSellerContactView.class);
        when(c.getSellerId()).thenReturn(id);
        when(c.getSellerName()).thenReturn(name);
        return c;
    }

    private AuctionRepository.StatusCountView count(String status, long n) {
        AuctionRepository.StatusCountView v = mock(AuctionRepository.StatusCountView.class);
        when(v.getStatus()).thenReturn(status);
        when(v.getCount()).thenReturn(n);
        return v;
    }

    @ParameterizedTest
    @ValueSource(strings = {"1000000", "30000000", "54000000", "123456789"})
    @DisplayName("Chi tiết: bước giá và tiền cọc khớp BidIncrements/DepositAmounts theo giá khởi điểm")
    void detailBidIncrementAndDeposit(String price) {
        auction.setStartPrice(new BigDecimal(price));
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        AuctionReviewDetailResponse res = service.get(AUCTION_ID);
        assertEquals(BidIncrements.of(new BigDecimal(price)), res.bidIncrement());
        assertEquals(DepositAmounts.of(new BigDecimal(price)), res.requiredDeposit());
    }

    @Test
    @DisplayName("Chi tiết: cọc 10%, làm tròn lên tới 10.000, tối thiểu 10.000, không vượt giá khởi điểm")
    void depositRules() {
        assertEquals(0, new BigDecimal("50000").compareTo(DepositAmounts.of(new BigDecimal("500000"))));
        assertEquals(0, new BigDecimal("1000000").compareTo(DepositAmounts.of(new BigDecimal("10000000"))));
        assertEquals(0, new BigDecimal("12500000").compareTo(DepositAmounts.of(new BigDecimal("125000000"))));
        assertEquals(0, new BigDecimal("130000").compareTo(DepositAmounts.of(new BigDecimal("1234567"))));
        assertEquals(0, new BigDecimal("10000").compareTo(DepositAmounts.of(new BigDecimal("50000"))));
        assertEquals(0, new BigDecimal("5000").compareTo(DepositAmounts.of(new BigDecimal("5000"))));
    }

    @Test
    @DisplayName("Chi tiết: seller có đánh giá, đếm tổng và số phiên CANCELLED qua nhiều trạng thái")
    void detailSeller() {
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        var contacts = List.of(sellerContact(5L, "An"), sellerContact(7L, "Binh"));
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(contacts);
        var counts = List.of(count("PENDING_REVIEW", 1), count("ENDED", 4), count("CANCELLED", 2), count("ACTIVE", 1));
        when(auctionRepository.countAuctionsByStatusForSeller(5L)).thenReturn(counts);
        UserRating rating = new UserRating();
        rating.setAvgScore(new BigDecimal("4.50"));
        rating.setReviewCount(12);
        when(userRatingRepository.findById(5L)).thenReturn(Optional.of(rating));

        SellerSummary seller = service.get(AUCTION_ID).seller();
        assertNotNull(seller);
        assertEquals("An", seller.name());
        assertEquals(0, new BigDecimal("4.50").compareTo(seller.ratingScore()));
        assertEquals(12, seller.ratingCount());
        assertEquals(8, seller.totalAuctions());
        assertEquals(2, seller.cancelledAuctions());
    }

    @Test
    @DisplayName("Chi tiết: seller chưa có dòng rating thì score null, count 0, không lỗi")
    void detailSellerWithoutRating() {
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        var contacts = List.of(sellerContact(5L, "An"));
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(contacts);
        var counts = List.of(count("PENDING_REVIEW", 1));
        when(auctionRepository.countAuctionsByStatusForSeller(5L)).thenReturn(counts);
        when(userRatingRepository.findById(5L)).thenReturn(Optional.empty());

        SellerSummary seller = service.get(AUCTION_ID).seller();
        assertNull(seller.ratingScore());
        assertEquals(0, seller.ratingCount());
        assertEquals(1, seller.totalAuctions());
        assertEquals(0, seller.cancelledAuctions());
    }

    @Test
    @DisplayName("Chi tiết: sản phẩm không xác định được seller thì seller null, không lỗi")
    void detailWithoutSeller() {
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(List.of());
        AuctionReviewDetailResponse res = service.get(AUCTION_ID);
        assertNull(res.seller());
        assertEquals("PENDING_REVIEW", res.status());
        verify(auctionRepository, never()).countAuctionsByStatusForSeller(anyLong());
    }

    @Test
    @DisplayName("Chi tiết chỉ đọc: không đổi trạng thái/trường duyệt, không ghi, không ghi lượt xem")
    void detailIsReadOnly() throws NoSuchMethodException {
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        var contacts = List.of(sellerContact(5L, "An"));
        when(auctionRepository.findSellerContacts(PRODUCT_ID)).thenReturn(contacts);
        service.get(AUCTION_ID);
        service.get(AUCTION_ID);

        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertNull(auction.getReviewedBy());
        assertNull(auction.getReviewedAt());
        assertNull(auction.getRejectReason());
        verify(auctionRepository, never()).save(any());
        verify(auctionRepository, never()).findByIdForUpdate(anyLong());
        verify(auctionRepository, never()).recordViewIfNew(anyLong(), anyLong(), anyInt());
        verify(eventPublisher, never()).publishEvent(any(Object.class));

        org.springframework.transaction.annotation.Transactional tx =
                StaffAuctionService.class.getMethod("get", Long.class)
                        .getAnnotation(org.springframework.transaction.annotation.Transactional.class);
        assertNotNull(tx);
        assertTrue(tx.readOnly());
    }

    // ------------------------------------------------- Hàng chờ duyệt: tìm kiếm, lọc, sắp xếp

    private static final String NONE = null;

    /** Các tham số service đã chuyển cho repository khi gọi list(). */
    private record Query(String status, String pattern, long exactId, long categoryId, String sellerPattern,
                         boolean useFrom, OffsetDateTime from, boolean useTo, OffsetDateTime toExclusive, Pageable pageable) {
    }

    private Query listQuery(String status, String keyword, String categoryId, String seller, String from, String to) {
        clearInvocations(auctionRepository); // một test gọi nhiều lần
        when(auctionRepository.findForReview(any(), any(), anyLong(), anyLong(), any(), anyBoolean(), any(), anyBoolean(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(auction)));
        service.list(status, keyword, categoryId, seller, from, to, 1, 10);
        ArgumentCaptor<String> st = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> pattern = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Long> exact = ArgumentCaptor.forClass(Long.class);
        ArgumentCaptor<Long> cat = ArgumentCaptor.forClass(Long.class);
        ArgumentCaptor<String> sellerPattern = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Boolean> useFrom = ArgumentCaptor.forClass(Boolean.class);
        ArgumentCaptor<OffsetDateTime> fromTime = ArgumentCaptor.forClass(OffsetDateTime.class);
        ArgumentCaptor<Boolean> useTo = ArgumentCaptor.forClass(Boolean.class);
        ArgumentCaptor<OffsetDateTime> toTime = ArgumentCaptor.forClass(OffsetDateTime.class);
        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(auctionRepository).findForReview(st.capture(), pattern.capture(), exact.capture(), cat.capture(), sellerPattern.capture(),
                useFrom.capture(), fromTime.capture(), useTo.capture(), toTime.capture(), page.capture());
        return new Query(st.getValue(), pattern.getValue(), exact.getValue(), cat.getValue(), sellerPattern.getValue(),
                useFrom.getValue(), fromTime.getValue(), useTo.getValue(), toTime.getValue(), page.getValue());
    }

    private ApiException listError(String keyword, String categoryId, String seller, String from, String to) {
        clearInvocations(auctionRepository);
        ApiException ex = assertThrows(ApiException.class, () -> service.list(null, keyword, categoryId, seller, from, to, 1, 10));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        verify(auctionRepository, never()).findForReview(any(), any(), anyLong(), anyLong(), any(), anyBoolean(), any(), anyBoolean(), any(), any());
        return ex;
    }

    @Test
    @DisplayName("Không truyền bộ lọc (hoặc toàn khoảng trắng): giá trị 'không lọc'")
    void noFiltersUsesNeutralValues() {
        Query q = listQuery(null, "  ", "", " ", "", "  ");
        assertEquals("PENDING_REVIEW", q.status());
        assertEquals("%", q.pattern());
        assertEquals(0L, q.exactId());
        assertEquals(-1L, q.categoryId());
        assertEquals("%", q.sellerPattern());
        assertEquals(false, q.useFrom());
        assertEquals(false, q.useTo());
    }

    @Test
    @DisplayName("Từ khoá: ID chính xác 123 / AUC-123 / auc-007 hoặc một phần tên; chữ thì không phải ID")
    void keywordMatchesIdOrName() {
        assertEquals(123L, listQuery(null, "123", NONE, NONE, NONE, NONE).exactId());
        assertEquals(123L, listQuery(null, "AUC-123", NONE, NONE, NONE, NONE).exactId());
        assertEquals(7L, listQuery(null, " auc-007 ", NONE, NONE, NONE, NONE).exactId());
        Query name = listQuery(null, "RoLex", NONE, NONE, NONE, NONE);
        assertEquals(0L, name.exactId());
        assertEquals("%rolex%", name.pattern());
        // "AUC-123" vừa là ID vừa là một phần tên: repository dùng OR nên sản phẩm tên chứa "auc-123" vẫn khớp
        assertEquals("%auc-123%", listQuery(null, "AUC-123", NONE, NONE, NONE, NONE).pattern());
    }

    @Test
    @DisplayName("Từ khoá: escape ký tự đại diện LIKE (% _ !) như SellerAuctionServiceImpl.likePattern")
    void keywordEscapesLikeWildcards() {
        assertEquals("%50!%!_off!!%", listQuery(null, "50%_off!", NONE, NONE, NONE, NONE).pattern());
        assertEquals("%!%%", listQuery(null, "%", NONE, NONE, NONE, NONE).pattern());
    }

    @Test
    @DisplayName("Danh mục: nhận CAT-002 / cat-2 / 2, sai định dạng: 400")
    void categoryParsing() {
        assertEquals(2L, listQuery(null, NONE, "CAT-002", NONE, NONE, NONE).categoryId());
        assertEquals(2L, listQuery(null, NONE, " cat-2 ", NONE, NONE, NONE).categoryId());
        assertEquals(2L, listQuery(null, NONE, "2", NONE, NONE, NONE).categoryId());
        for (String bad : new String[] {"abc", "CAT-", "CAT-1x", "-1", "PRD-001"}) {
            assertEquals("Invalid categoryId format", listError(NONE, bad, NONE, NONE, NONE).getMessage());
        }
    }

    @Test
    @DisplayName("Seller: khớp một phần tên, không phân biệt hoa thường, escape LIKE")
    void sellerPattern() {
        assertEquals("%nguyen a%", listQuery(null, NONE, NONE, " Nguyen A ", NONE, NONE).sellerPattern());
        assertEquals("%a!_b%", listQuery(null, NONE, NONE, "a_b", NONE, NONE).sellerPattern());
    }

    @Test
    @DisplayName("Ngày gửi duyệt theo giờ Việt Nam, gồm cả hai đầu: [00:00 ngày từ, 00:00 ngày sau ngày đến)")
    void submittedRangeUsesVietnamDays() {
        Query q = listQuery(null, NONE, NONE, NONE, "2026-03-10", "2026-03-12");
        assertTrue(q.useFrom());
        assertTrue(q.useTo());
        assertEquals(OffsetDateTime.parse("2026-03-09T17:00:00Z").toInstant(), q.from().toInstant());
        assertEquals(OffsetDateTime.parse("2026-03-12T17:00:00Z").toInstant(), q.toExclusive().toInstant());
        assertEquals("+07:00", q.from().getOffset().getId());
    }

    @Test
    @DisplayName("Chỉ có một đầu ngày: chỉ bật đầu đó; cùng một ngày hợp lệ")
    void submittedRangeOpenEndedAndSameDay() {
        Query fromOnly = listQuery(null, NONE, NONE, NONE, "2026-03-10", NONE);
        assertTrue(fromOnly.useFrom());
        assertEquals(false, fromOnly.useTo());
        Query toOnly = listQuery(null, NONE, NONE, NONE, NONE, "2026-03-10");
        assertEquals(false, toOnly.useFrom());
        assertTrue(toOnly.useTo());
        Query same = listQuery(null, NONE, NONE, NONE, "2026-03-10", "2026-03-10");
        assertEquals(OffsetDateTime.parse("2026-03-09T17:00:00Z").toInstant(), same.from().toInstant());
        assertEquals(OffsetDateTime.parse("2026-03-10T17:00:00Z").toInstant(), same.toExclusive().toInstant());
    }

    @Test
    @DisplayName("Ngày sai định dạng / không tồn tại / khoảng ngược: 400 với thông báo rõ")
    void invalidDatesAreRejected() {
        for (String bad : new String[] {"10/03/2026", "2026-3-1", "2026-02-30", "2026-13-01", "abc", "2026-03-10T00:00:00Z"}) {
            assertEquals("Invalid submittedFrom (expected yyyy-MM-dd)", listError(NONE, NONE, NONE, bad, NONE).getMessage());
            assertEquals("Invalid submittedTo (expected yyyy-MM-dd)", listError(NONE, NONE, NONE, NONE, bad).getMessage());
        }
        assertEquals("submittedFrom must not be after submittedTo", listError(NONE, NONE, NONE, "2026-03-11", "2026-03-10").getMessage());
    }

    @Test
    @DisplayName("Từ khoá/seller quá 100 ký tự: 400")
    void tooLongKeywordIsRejected() {
        String longText = "a".repeat(101);
        listError(longText, NONE, NONE, NONE, NONE);
        listError(NONE, NONE, longText, NONE, NONE);
        assertEquals("%" + "a".repeat(100) + "%", listQuery(null, "a".repeat(100), NONE, NONE, NONE, NONE).pattern());
    }

    @Test
    @DisplayName("Sắp xếp: chờ duyệt = submittedAt tăng dần rồi auctionId; đã từ chối = reviewedAt giảm dần rồi auctionId")
    void sortOrderPerStatus() {
        Pageable pending = listQuery("PENDING_REVIEW", NONE, NONE, NONE, NONE, NONE).pageable();
        assertEquals(Sort.by(Sort.Direction.ASC, "submittedAt", "auctionId"), pending.getSort());
        Pageable rejected = listQuery("rejected", NONE, NONE, NONE, NONE, NONE).pageable();
        assertEquals(Sort.by(Sort.Direction.DESC, "reviewedAt", "auctionId"), rejected.getSort());
    }

    @Test
    @DisplayName("Bộ lọc áp dụng cho cả REJECTED và kết hợp với nhau")
    void filtersApplyToRejectedAndCombine() {
        Query q = listQuery("REJECTED", "rolex", "CAT-003", "an", "2026-03-01", "2026-03-31");
        assertEquals("REJECTED", q.status());
        assertEquals("%rolex%", q.pattern());
        assertEquals(3L, q.categoryId());
        assertEquals("%an%", q.sellerPattern());
        assertTrue(q.useFrom() && q.useTo());
    }

    @Test
    @DisplayName("Danh sách và chi tiết có submitted_at; phân trang lấy từ trang kết quả")
    void responsesIncludeSubmittedAt() {
        OffsetDateTime submitted = OffsetDateTime.parse("2026-03-09T17:00:00Z");
        auction.setSubmittedAt(submitted);
        when(auctionRepository.findForReview(any(), any(), anyLong(), anyLong(), any(), anyBoolean(), any(), anyBoolean(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(auction), PageRequest.of(0, 10), 25));
        var res = service.list(null, null, null, null, null, null, 1, 10);
        assertEquals(submitted, res.data().get(0).submittedAt());
        assertEquals(25L, res.pagination().totalItems());
        assertEquals(3, res.pagination().totalPages());

        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        assertEquals(submitted, service.get(AUCTION_ID).submittedAt());
    }

    @Test
    @DisplayName("Danh sách rỗng: data rỗng, total_items 0, total_pages 1")
    void emptyResult() {
        when(auctionRepository.findForReview(any(), any(), anyLong(), anyLong(), any(), anyBoolean(), any(), anyBoolean(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));
        var res = service.list(null, "khongco", null, null, null, null, 1, 10);
        assertTrue(res.data().isEmpty());
        assertEquals(0L, res.pagination().totalItems());
        assertEquals(1, res.pagination().totalPages());
    }

    @Test
    @DisplayName("Số liệu 'hôm nay' tính từ 00:00 giờ Việt Nam, không phụ thuộc múi giờ máy chủ")
    void summaryUsesVietnamMidnight() {
        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("America/Los_Angeles"));
            service.summary();
        } finally {
            TimeZone.setDefault(original);
        }
        ArgumentCaptor<OffsetDateTime> since = ArgumentCaptor.forClass(OffsetDateTime.class);
        verify(auctionRepository).countApprovedSince(since.capture());
        verify(auctionRepository).countRejectedSince(since.getValue());
        ZoneId vn = ZoneId.of("Asia/Ho_Chi_Minh");
        assertEquals(LocalDate.now(vn).atStartOfDay(vn).toInstant(), since.getValue().toInstant());
        assertEquals("+07:00", since.getValue().getOffset().getId());
    }

    @ParameterizedTest
    @ValueSource(strings = {"5", "10", "15", "7.5"})
    void selectsIncrementOnNewAuction(String percent) {
        auction.setBidIncrementPercent(new BigDecimal("5"));
        auction.setBidIncrement(new BigDecimal("51000000"));
        auction.setStartPrice(new BigDecimal("1020000000"));
        service.selectBidIncrement(STAFF_ID, AUCTION_ID, new BigDecimal(percent));
        assertEquals(new BigDecimal(percent), auction.getBidIncrementPercent());
        assertEquals(BidIncrements.fromStartingPrice(auction.getStartPrice(), new BigDecimal(percent)), auction.getBidIncrement());
    }

    @Test
    void rejectsThreePercent() {
        auction.setBidIncrementPercent(new BigDecimal("5"));
        assertRefused(HttpStatus.BAD_REQUEST, () -> service.selectBidIncrement(STAFF_ID, AUCTION_ID, new BigDecimal("3")));
        assertEquals(new BigDecimal("5"), auction.getBidIncrementPercent());
    }

    @Test
    void cannotChangeLegacyOrActiveAuction() {
        assertRefused(HttpStatus.CONFLICT, () -> service.selectBidIncrement(STAFF_ID, AUCTION_ID, BigDecimal.TEN));
        auction.setBidIncrementPercent(new BigDecimal("5"));
        auction.setStatus("ACTIVE");
        assertRefused(HttpStatus.CONFLICT, () -> service.selectBidIncrement(STAFF_ID, AUCTION_ID, BigDecimal.TEN));
        assertEquals(new BigDecimal("5"), auction.getBidIncrementPercent());
    }
}
