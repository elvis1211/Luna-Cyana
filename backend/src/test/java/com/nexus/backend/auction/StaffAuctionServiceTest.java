package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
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
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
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
        ApiException ex = assertThrows(ApiException.class, () -> service.list("ACTIVE", 1, 10));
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
    @DisplayName("Chi tiết: cọc tối thiểu 5 triệu và làm tròn tới triệu")
    void depositRules() {
        assertEquals(0, new BigDecimal("5000000").compareTo(DepositAmounts.of(new BigDecimal("10000000"))));
        assertEquals(0, new BigDecimal("12000000").compareTo(DepositAmounts.of(new BigDecimal("120000000"))));
        assertEquals(0, new BigDecimal("13000000").compareTo(DepositAmounts.of(new BigDecimal("125000000"))));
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
}
