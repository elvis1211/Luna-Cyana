package com.nexus.backend.auction;

import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.repository.AuctionRepository.StatusCountView;
import com.nexus.backend.auction.service.impl.SellerAuctionServiceImpl;
import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SellerAuctionServiceTest {

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private ProductImageRepository productImageRepository;

    @Mock
    private org.springframework.context.ApplicationEventPublisher eventPublisher;

    @Mock
    private AuditService auditService;

    @Spy
    private ObjectMapper json = JsonMapper.builder().build();

    @InjectMocks
    private SellerAuctionServiceImpl sellerAuctionService;

    private final Long SELLER_ID = 100L;

    @BeforeEach
    void setupSecurityContext() {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(SELLER_ID),
                null,
                List.of(new SimpleGrantedAuthority("ROLE_SELLER"))
        );
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private Product mockProduct(Long productId, String name) {
        Product p = new Product();
        p.setProductId(productId);
        p.setProductName(name);
        p.setProductBranch("Rolex");
        p.setPrice(BigDecimal.valueOf(1000000));
        p.setDescription("A luxury watch");
        p.setReviewStatus(ReviewStatus.APPROVED); // BR-MOD-01: chỉ sản phẩm đã duyệt mới được mở phiên
        Category c = new Category();
        c.setCategoryId(1L);
        c.setCategoryName("Watches");
        p.setCategory(c);
        return p;
    }

    private Auction mockAuction(Long auctionId, Product product, String status) {
        Auction a = new Auction();
        a.setAuctionId(auctionId);
        a.setProduct(product);
        a.setStatus(status);
        a.setStartPrice(BigDecimal.valueOf(1000000));
        a.setBidIncrement(BigDecimal.valueOf(50000));
        a.setStartTime(OffsetDateTime.now().plusDays(1));
        a.setEndTime(OffsetDateTime.now().plusDays(2));
        a.setCreatedAt(OffsetDateTime.now());
        return a;
    }

    // ------------------------------------------------- Act-01 & Act-02 Tests

    @Test
    @DisplayName("Act-01 & Act-02: listMyAuctions trả về danh sách phiên của seller với phân trang và tìm kiếm")
    void testListMyAuctions_Success() {
        Product product = mockProduct(1L, "Rolex Submariner");
        Auction auction = mockAuction(10L, product, "ACTIVE");

        when(auctionRepository.searchSellerAuctions(eq(SELLER_ID), anyString(), anyLong(), eq("ACTIVE"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(auction)));
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());
        when(auctionRepository.findBidStatsForAuctions(anyCollection())).thenReturn(Collections.emptyList());
        when(auctionRepository.findDepositCountsForAuctions(anyCollection())).thenReturn(Collections.emptyList());

        SellerAuctionListResponse res = sellerAuctionService.listMyAuctions(SELLER_ID, "LIVE", null, "UPCOMING_TIME", "Submariner", 1, 10);

        assertNotNull(res);
        assertEquals(1, res.data().size());
        assertEquals("10", res.data().get(0).getAuctionId());
        assertEquals("Rolex Submariner", res.data().get(0).getProductName());
        assertEquals("ACTIVE", res.data().get(0).getStatus());
        assertEquals(1, res.pagination().page());
        assertEquals(1, res.pagination().totalItems());
    }

    @Test
    @DisplayName("Act-01 & Act-02: listMyAuctions chặn truy cập nếu user không có role SELLER")
    void testListMyAuctions_ForbiddenForBuyer() {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(SELLER_ID), null, List.of(new SimpleGrantedAuthority("ROLE_BUYER"))
        ));
        SecurityContextHolder.setContext(context);

        ApiException ex = assertThrows(ApiException.class, () ->
                sellerAuctionService.listMyAuctions(SELLER_ID, "ALL", null, null, null, 1, 10)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.NullSource
    @org.junit.jupiter.params.provider.ValueSource(strings = {"0", "-1", "999999"})
    void createRejectsMissingOrInvalidReserve(String reserve) {
        when(productRepository.findById(1L)).thenReturn(Optional.of(mockProduct(1L, "Watch")));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        CreateAuctionRequest request = new CreateAuctionRequest(
                "1", null, null, null, 1, null, null, null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, reserve == null ? null : new BigDecimal(reserve), true, null, "DRAFT");
        ApiException ex = assertThrows(ApiException.class, () -> sellerAuctionService.createAuction(SELLER_ID, request));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        verify(auctionRepository, never()).save(any());
    }

    // ------------------------------------------------- Act-03 Tests

    @Test
    @DisplayName("Act-03: createAuction thành công khi dữ liệu hợp lệ và sản phẩm thuộc inventory của seller")
    void testCreateAuction_Success() {
        Product product = mockProduct(1L, "Rolex Datejust");
        when(productRepository.findById(1L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(1L)).thenReturn(0L);

        Auction savedAuction = mockAuction(11L, product, "SCHEDULED");
        // Seller xuất bản thì phiên phải chờ Staff duyệt, không được vào thẳng SCHEDULED
        when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> {
            savedAuction.setStatus(call.<Auction>getArgument(0).getStatus());
            savedAuction.setStartPrice(call.<Auction>getArgument(0).getStartPrice());
            return savedAuction;
        });
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());

        OffsetDateTime start = OffsetDateTime.now().plusDays(1);
        OffsetDateTime end = start.plusDays(1);
        CreateAuctionRequest request = new CreateAuctionRequest(
                "1", "Watches", "Rolex", "Geneva", 1, null, "TIMED", null,
                start, end,
                BigDecimal.valueOf(3000000), BigDecimal.valueOf(2000000), true, "Notes", "SCHEDULED"
        );

        SellerAuctionResponse res = sellerAuctionService.createAuction(SELLER_ID, request);

        assertNotNull(res);
        assertEquals("11", res.getAuctionId());
        assertEquals("PENDING_REVIEW", res.getStatus());
        assertEquals("Rolex Datejust", res.getProductName());
        assertNull(res.getLocation(), "Do not invent a location without verified data");
        assertEquals(BigDecimal.valueOf(1000000), savedAuction.getStartPrice());
    }

    @Test
    void legacyCreateRefusesDisablingMandatoryAntiSniping() {
        when(productRepository.findById(1L)).thenReturn(Optional.of(mockProduct(1L, "Watch")));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(1L)).thenReturn(0L);
        org.mockito.Mockito.lenient().when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> {
            Auction auction = call.getArgument(0); auction.setAuctionId(11L); return auction;
        });
        var request = new CreateAuctionRequest("1", null, null, null, 1, null, "TIMED", null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                new BigDecimal("3000000"), new BigDecimal("2000000"), false, null, "DRAFT");
        var error = assertThrows(ApiException.class, () -> sellerAuctionService.createAuction(SELLER_ID, request));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatus());
        verify(auctionRepository, never()).save(any(Auction.class));
    }

    @Test
    void legacyUpdateRefusesDisablingMandatoryAntiSniping() {
        Auction auction = mockAuction(10L, mockProduct(1L, "Watch"), "DRAFT");
        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        org.mockito.Mockito.lenient().when(auctionRepository.save(any(Auction.class))).thenReturn(auction);
        var request = new UpdateAuctionRequest(null, null, null, null, 1, null, null, null,
                auction.getStartTime(), auction.getEndTime(), null, null, false, null, "DRAFT");
        var error = assertThrows(ApiException.class, () -> sellerAuctionService.updateAuction(SELLER_ID, 10L, request));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatus());
        verify(auctionRepository, never()).save(any(Auction.class));
    }

    @Test
    void legacyFalseFlagDoesNotMisrepresentMandatoryEngineProtection() {
        Auction auction = mockAuction(10L, mockProduct(1L, "Watch"), "DRAFT");
        auction.setExtendedBidding(false);
        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        // Phiên DRAFT chỉ chủ phiên xem được: người bán sở hữu sản phẩm
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        assertTrue(sellerAuctionService.getAuctionDetail(SELLER_ID, 10L).isExtendedBidding());
    }

    @Test
    @DisplayName("Act-03: createAuction thất bại khi product không thuộc inventory của seller (403)")
    void testCreateAuction_NotOwned() {
        Product product = mockProduct(2L, "Omega Speedmaster");
        when(productRepository.findById(2L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(2L, SELLER_ID)).thenReturn(0L);

        CreateAuctionRequest request = new CreateAuctionRequest(
                "2", null, null, null, 1, null, null, null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, null, true, null, "DRAFT"
        );

        ApiException ex = assertThrows(ApiException.class, () ->
                sellerAuctionService.createAuction(SELLER_ID, request)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    @DisplayName("Act-03: createAuction thất bại khi product đã có phiên đấu giá SCHEDULED hoặc ACTIVE (409)")
    void testCreateAuction_AlreadyHasAuction() {
        Product product = mockProduct(3L, "Patek Philippe");
        when(productRepository.findById(3L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(3L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(3L)).thenReturn(1L);

        CreateAuctionRequest request = new CreateAuctionRequest(
                "3", null, null, null, 1, null, null, null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, null, true, null, "DRAFT"
        );

        ApiException ex = assertThrows(ApiException.class, () ->
                sellerAuctionService.createAuction(SELLER_ID, request)
        );
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
    }

    @Test
    @DisplayName("Act-03: createAuction thất bại khi end_time <= start_time (400)")
    void testCreateAuction_InvalidTime() {
        Product product = mockProduct(4L, "Cartier Tank");
        when(productRepository.findById(4L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(4L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(4L)).thenReturn(0L);

        OffsetDateTime start = OffsetDateTime.now().plusDays(2);
        OffsetDateTime end = OffsetDateTime.now().plusDays(1); // Trước start
        CreateAuctionRequest request = new CreateAuctionRequest(
                "4", null, null, null, 1, null, null, null,
                start, end, null, null, true, null, "DRAFT"
        );

        ApiException ex = assertThrows(ApiException.class, () ->
                sellerAuctionService.createAuction(SELLER_ID, request)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    @DisplayName("BR-MOD-01 / AC-03: createAuction trả 409 với sản phẩm DRAFT, PENDING_REVIEW, REJECTED")
    void testCreateAuction_ProductNotApproved() {
        for (ReviewStatus notApproved : List.of(ReviewStatus.DRAFT, ReviewStatus.PENDING_REVIEW, ReviewStatus.REJECTED)) {
            Product product = mockProduct(5L, "Unapproved " + notApproved);
            product.setReviewStatus(notApproved);
            when(productRepository.findById(5L)).thenReturn(Optional.of(product));
            when(auctionRepository.countInventoryByProductAndUser(5L, SELLER_ID)).thenReturn(1L);

            CreateAuctionRequest request = new CreateAuctionRequest(
                    "5", null, null, null, 1, null, null, null,
                    OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                    null, null, true, null, "DRAFT"
            );

            ApiException ex = assertThrows(ApiException.class,
                    () -> sellerAuctionService.createAuction(SELLER_ID, request), notApproved.name());
            assertEquals(HttpStatus.CONFLICT, ex.getStatus(), notApproved.name());
        }
        verify(auctionRepository, never()).save(any(Auction.class));
    }

    @Test
    @DisplayName("BR-MOD-01: createAuction chặn sản phẩm chưa duyệt trước cả kiểm tra 'đã có phiên' (không chạm countActiveOrScheduled)")
    void testCreateAuction_NotApprovedChecksBeforeActiveAuctionCount() {
        Product product = mockProduct(6L, "Draft piece");
        product.setReviewStatus(ReviewStatus.DRAFT);
        when(productRepository.findById(6L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(6L, SELLER_ID)).thenReturn(1L);

        CreateAuctionRequest request = new CreateAuctionRequest(
                "6", null, null, null, 1, null, null, null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, null, true, null, "DRAFT"
        );

        assertThrows(ApiException.class, () -> sellerAuctionService.createAuction(SELLER_ID, request));
        verify(auctionRepository, never()).countActiveOrScheduledByProductId(anyLong());
    }

    // ------------------------------------------------- Act-04 Tests

    @Test
    @DisplayName("Act-04: getMyAuctionSummary thống kê chính xác số lượng Total, Live, Upcoming, Drafts...")
    void testGetMyAuctionSummary() {
        StatusCountView liveCount = mock(StatusCountView.class);
        when(liveCount.getStatus()).thenReturn("ACTIVE");
        when(liveCount.getCount()).thenReturn(5L);

        StatusCountView upCount = mock(StatusCountView.class);
        when(upCount.getStatus()).thenReturn("SCHEDULED");
        when(upCount.getCount()).thenReturn(3L);

        StatusCountView draftCount = mock(StatusCountView.class);
        when(draftCount.getStatus()).thenReturn("DRAFT");
        when(draftCount.getCount()).thenReturn(2L);

        StatusCountView endedCount = mock(StatusCountView.class);
        when(endedCount.getStatus()).thenReturn("ENDED");
        when(endedCount.getCount()).thenReturn(10L);

        when(auctionRepository.countAuctionsByStatusForSeller(SELLER_ID))
                .thenReturn(List.of(liveCount, upCount, draftCount, endedCount));
        when(auctionRepository.countNewThisMonthForSeller(eq(SELLER_ID), any(OffsetDateTime.class))).thenReturn(4L);
        when(auctionRepository.findHighestLiveBidForSeller(SELLER_ID)).thenReturn(BigDecimal.valueOf(12500000));
        when(auctionRepository.findNextOpenTimeForSeller(eq(SELLER_ID), any(OffsetDateTime.class)))
                .thenReturn(OffsetDateTime.now().plusDays(1));

        SellerAuctionSummaryResponse summary = sellerAuctionService.getMyAuctionSummary(SELLER_ID);

        assertNotNull(summary);
        assertEquals(20, summary.total());
        assertEquals(5, summary.live());
        assertEquals(3, summary.upcoming());
        assertEquals(2, summary.draft());
        assertEquals(10, summary.ended());
        assertEquals(4, summary.newThisMonth());
        assertEquals(BigDecimal.valueOf(12500000), summary.highestLiveBid());
        assertNotNull(summary.nextOpenTime());
    }

    // ------------------------------------------------- Update & Cancel Tests

    @Test
    @DisplayName("updateAuction cho phép chỉnh sửa khi auction ở trạng thái DRAFT")
    void testUpdateAuction_Success() {
        Product product = mockProduct(1L, "Rolex Submariner");
        Auction auction = mockAuction(10L, product, "DRAFT");

        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.save(any(Auction.class))).thenReturn(auction);
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());

        UpdateAuctionRequest updateReq = new UpdateAuctionRequest(
                null, null, null, null, 1, null, null, null,
                auction.getStartTime(), auction.getEndTime(),
                null, null, true, "Updated notes", "SCHEDULED"
        );

        SellerAuctionResponse res = sellerAuctionService.updateAuction(SELLER_ID, 10L, updateReq);
        assertNotNull(res);
        assertEquals("PENDING_REVIEW", res.getStatus());
        assertEquals(BigDecimal.valueOf(1000000), auction.getStartPrice());
    }

    @Test
    @DisplayName("cancelAuction thành công khi auction là DRAFT hoặc SCHEDULED")
    void testCancelAuction_Success() {
        Product product = mockProduct(1L, "Rolex Submariner");
        Auction auction = mockAuction(10L, product, "SCHEDULED");

        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.save(any(Auction.class))).thenReturn(auction);
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());

        SellerAuctionResponse res = sellerAuctionService.cancelAuction(SELLER_ID, 10L, "Seller requested", null);
        assertNotNull(res);
        assertEquals("CANCELLED", res.getStatus());
    }

    @Test
    @DisplayName("cancelAuction lưu reason, evidence, người huỷ, thời điểm huỷ và ghi audit AUCTION_CANCELLED (AC-05)")
    void testCancelAuction_SavesReasonEvidenceAndAudits() {
        Product product = mockProduct(1L, "Rolex Submariner");
        Auction auction = mockAuction(10L, product, "SCHEDULED");
        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> call.getArgument(0));
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());
        List<String> evidence = List.of("https://img.example.com/a.jpg", " http://img.example.com/b.jpg ");

        SellerAuctionResponse res = sellerAuctionService.cancelAuction(SELLER_ID, 10L, "  Hàng bị lỗi  ", evidence);

        List<String> cleaned = List.of("https://img.example.com/a.jpg", "http://img.example.com/b.jpg");
        assertEquals("CANCELLED", auction.getStatus());
        assertEquals("Hàng bị lỗi", auction.getCancelReason());
        assertEquals("[\"https://img.example.com/a.jpg\",\"http://img.example.com/b.jpg\"]", auction.getCancelEvidence());
        assertEquals(SELLER_ID, auction.getCancelledBy());
        assertNotNull(auction.getCancelledAt());
        assertEquals("Hàng bị lỗi", res.getCancelReason());
        assertEquals(cleaned, res.getCancelEvidence());
        assertEquals(auction.getCancelledAt(), res.getCancelledAt());
        verify(auditService).record(eq(SELLER_ID), eq(AuditAction.AUCTION_CANCELLED), eq("AUCTION"), eq("AUC-010"),
                eq("Hàng bị lỗi"), eq(cleaned), eq(Map.of("status", "SCHEDULED")), any());
    }

    @Test
    @DisplayName("cancelAuction thiếu hoặc rỗng reason: 400, không đổi trạng thái, không ghi audit (AC-05)")
    void testCancelAuction_ReasonRequired() {
        for (String reason : new String[] {null, "", "   "}) {
            ApiException ex = assertThrows(ApiException.class,
                    () -> sellerAuctionService.cancelAuction(SELLER_ID, 10L, reason, null));
            assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        }
        ApiException tooLong = assertThrows(ApiException.class,
                () -> sellerAuctionService.cancelAuction(SELLER_ID, 10L, "x".repeat(501), null));
        assertEquals(HttpStatus.BAD_REQUEST, tooLong.getStatus());
        verify(auctionRepository, never()).save(any());
        verifyNoInteractions(auditService);
    }

    @Test
    @DisplayName("cancelAuction evidence không phải URL http/https hoặc quá 10 mục: 400")
    void testCancelAuction_InvalidEvidence() {
        ApiException notUrl = assertThrows(ApiException.class,
                () -> sellerAuctionService.cancelAuction(SELLER_ID, 10L, "ok", List.of("javascript:alert(1)")));
        assertEquals(HttpStatus.BAD_REQUEST, notUrl.getStatus());
        List<String> eleven = Collections.nCopies(11, "https://img.example.com/a.jpg");
        ApiException tooMany = assertThrows(ApiException.class,
                () -> sellerAuctionService.cancelAuction(SELLER_ID, 10L, "ok", eleven));
        assertEquals(HttpStatus.BAD_REQUEST, tooMany.getStatus());
        verify(auctionRepository, never()).save(any());
        verifyNoInteractions(auditService);
    }

    // ------------------------------------------------- submitted_at (hàng chờ duyệt)

    private ArgumentCaptor<Auction> stubCreate() {
        Product product = mockProduct(1L, "Rolex Datejust");
        when(productRepository.findById(1L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(1L)).thenReturn(0L);
        ArgumentCaptor<Auction> saved = ArgumentCaptor.forClass(Auction.class);
        when(auctionRepository.save(saved.capture())).thenAnswer(call -> call.getArgument(0));
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());
        return saved;
    }

    private void createWithStatus(String status) {
        OffsetDateTime start = OffsetDateTime.now().plusDays(1);
        sellerAuctionService.createAuction(SELLER_ID, new CreateAuctionRequest(
                "1", "Watches", "Rolex", "Geneva", 1, null, "TIMED", null,
                start, start.plusDays(1),
                BigDecimal.valueOf(3000000), BigDecimal.valueOf(2000000), true, "Notes", status));
    }

    @Test
    @DisplayName("submitted_at: tạo mới kèm gửi duyệt thì ghi thời điểm gửi")
    void createSubmittedSetsSubmittedAt() {
        ArgumentCaptor<Auction> saved = stubCreate();
        OffsetDateTime before = OffsetDateTime.now();
        createWithStatus("SCHEDULED");
        Auction a = saved.getValue();
        assertEquals("PENDING_REVIEW", a.getStatus());
        assertNotNull(a.getSubmittedAt());
        assertFalse(a.getSubmittedAt().isBefore(before));
        assertEquals(a.getCreatedAt(), a.getSubmittedAt());
    }

    @Test
    @DisplayName("submitted_at: lưu nháp thì chưa có thời điểm gửi")
    void createDraftHasNoSubmittedAt() {
        ArgumentCaptor<Auction> saved = stubCreate();
        createWithStatus("DRAFT");
        assertEquals("DRAFT", saved.getValue().getStatus());
        assertNull(saved.getValue().getSubmittedAt());
    }

    private Auction stubUpdate(String status, OffsetDateTime submittedAt) {
        Product product = mockProduct(1L, "Rolex Submariner");
        Auction auction = mockAuction(10L, product, status);
        auction.setSubmittedAt(submittedAt);
        when(auctionRepository.findById(10L)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> call.getArgument(0));
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());
        return auction;
    }

    private void updateWithStatus(Auction auction, String status) {
        sellerAuctionService.updateAuction(SELLER_ID, 10L, new UpdateAuctionRequest(
                null, null, null, null, 1, null, null, null,
                auction.getStartTime(), auction.getEndTime(),
                null, null, true, "Updated notes", status));
    }

    @Test
    @DisplayName("submitted_at: nháp -> gửi duyệt thì ghi thời điểm gửi")
    void updateDraftToSubmitSetsSubmittedAt() {
        Auction auction = stubUpdate("DRAFT", null);
        updateWithStatus(auction, "SCHEDULED");
        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertNotNull(auction.getSubmittedAt());
    }

    @Test
    @DisplayName("submitted_at: gửi lại sau khi bị từ chối thì tính lại từ lần gửi mới nhất")
    void resubmitAfterRejectionRefreshesSubmittedAt() {
        OffsetDateTime old = OffsetDateTime.now().minusDays(5);
        Auction auction = stubUpdate("REJECTED", old);
        updateWithStatus(auction, "SCHEDULED");
        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertTrue(auction.getSubmittedAt().isAfter(old));
    }

    @Test
    @DisplayName("submitted_at: sửa phiên đã duyệt (SCHEDULED) thì phải duyệt lại và tính lại lần gửi")
    void editApprovedAuctionRefreshesSubmittedAt() {
        OffsetDateTime old = OffsetDateTime.now().minusDays(5);
        Auction auction = stubUpdate("SCHEDULED", old);
        updateWithStatus(auction, null);
        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertTrue(auction.getSubmittedAt().isAfter(old));
    }

    @Test
    @DisplayName("submitted_at: sửa phiên đang chờ duyệt (kể cả bấm gửi lại) giữ nguyên vị trí trong hàng chờ")
    void editingPendingAuctionKeepsSubmittedAt() {
        OffsetDateTime old = OffsetDateTime.now().minusDays(5);
        Auction auction = stubUpdate("PENDING_REVIEW", old);
        updateWithStatus(auction, null);
        assertEquals(old, auction.getSubmittedAt());
        updateWithStatus(auction, "SCHEDULED");
        assertEquals("PENDING_REVIEW", auction.getStatus());
        assertEquals(old, auction.getSubmittedAt());
    }

    @Test
    @DisplayName("submitted_at: lưu nháp không ghi; đưa phiên chờ duyệt về nháp thì rời hàng chờ")
    void draftSaveNeverSetsSubmittedAt() {
        Auction draft = stubUpdate("DRAFT", null);
        updateWithStatus(draft, "DRAFT");
        assertNull(draft.getSubmittedAt());

        Auction pending = stubUpdate("PENDING_REVIEW", OffsetDateTime.now().minusDays(1));
        updateWithStatus(pending, "DRAFT");
        assertEquals("DRAFT", pending.getStatus());
        assertNull(pending.getSubmittedAt());
    }

    @Test
    @DisplayName("submitted_at: sửa phiên bị từ chối mà chưa gửi lại thì không đổi")
    void editingRejectedWithoutResubmitKeepsSubmittedAt() {
        OffsetDateTime old = OffsetDateTime.now().minusDays(5);
        Auction auction = stubUpdate("REJECTED", old);
        updateWithStatus(auction, null);
        assertEquals("REJECTED", auction.getStatus());
        assertEquals(old, auction.getSubmittedAt());
    }
}
