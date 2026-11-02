package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.dto.response.AuctionReviewResponse;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.event.AuctionApprovedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.common.exception.ApiException;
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
        AuctionReviewResponse res = service.get(AUCTION_ID);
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
}
