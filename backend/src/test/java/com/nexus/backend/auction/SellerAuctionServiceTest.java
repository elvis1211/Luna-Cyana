package com.nexus.backend.auction;

import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.repository.AuctionRepository.StatusCountView;
import com.nexus.backend.auction.service.impl.SellerAuctionServiceImpl;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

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
        assertEquals("Rolex Submariner", res.data().get(0).getTitle());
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

    // ------------------------------------------------- Act-03 Tests

    @Test
    @DisplayName("Act-03: createAuction thành công khi dữ liệu hợp lệ và sản phẩm thuộc inventory của seller")
    void testCreateAuction_Success() {
        Product product = mockProduct(1L, "Rolex Datejust");
        when(productRepository.findById(1L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(1L, SELLER_ID)).thenReturn(1L);
        when(auctionRepository.countActiveOrScheduledByProductId(1L)).thenReturn(0L);

        Auction savedAuction = mockAuction(11L, product, "SCHEDULED");
        savedAuction.setTitle("Rolex Datejust Auction");
        // Seller xuất bản thì phiên phải chờ Staff duyệt, không được vào thẳng SCHEDULED
        when(auctionRepository.save(any(Auction.class))).thenAnswer(call -> {
            savedAuction.setStatus(call.<Auction>getArgument(0).getStatus());
            return savedAuction;
        });
        when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());

        OffsetDateTime start = OffsetDateTime.now().plusDays(1);
        OffsetDateTime end = start.plusDays(1);
        CreateAuctionRequest request = new CreateAuctionRequest(
                "1", "Rolex Datejust Auction", "Watches", "Rolex", "Geneva", 1, null, "TIMED", null,
                BigDecimal.valueOf(2000000), start, end,
                BigDecimal.valueOf(3000000), BigDecimal.valueOf(2000000), true, "Notes", "SCHEDULED"
        );

        SellerAuctionResponse res = sellerAuctionService.createAuction(SELLER_ID, request);

        assertNotNull(res);
        assertEquals("11", res.getAuctionId());
        assertEquals("PENDING_REVIEW", res.getStatus());
        assertEquals("Rolex Datejust Auction", res.getTitle());
    }

    @Test
    @DisplayName("Act-03: createAuction thất bại khi product không thuộc inventory của seller (403)")
    void testCreateAuction_NotOwned() {
        Product product = mockProduct(2L, "Omega Speedmaster");
        when(productRepository.findById(2L)).thenReturn(Optional.of(product));
        when(auctionRepository.countInventoryByProductAndUser(2L, SELLER_ID)).thenReturn(0L);

        CreateAuctionRequest request = new CreateAuctionRequest(
                "2", null, null, null, null, 1, null, null, null,
                BigDecimal.valueOf(1000000),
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
                "3", null, null, null, null, 1, null, null, null,
                BigDecimal.valueOf(5000000),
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
                "4", null, null, null, null, 1, null, null, null,
                BigDecimal.valueOf(1000000),
                start, end, null, null, true, null, "DRAFT"
        );

        ApiException ex = assertThrows(ApiException.class, () ->
                sellerAuctionService.createAuction(SELLER_ID, request)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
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
                null, "Updated Title", null, null, null, 1, null, null, null,
                BigDecimal.valueOf(1200000),
                auction.getStartTime(), auction.getEndTime(),
                null, null, true, "Updated notes", "SCHEDULED"
        );

        SellerAuctionResponse res = sellerAuctionService.updateAuction(SELLER_ID, 10L, updateReq);
        assertNotNull(res);
        assertEquals("PENDING_REVIEW", res.getStatus());
        assertEquals(BigDecimal.valueOf(1200000), auction.getStartPrice());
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

        SellerAuctionResponse res = sellerAuctionService.cancelAuction(SELLER_ID, 10L, "Seller requested");
        assertNotNull(res);
        assertEquals("CANCELLED", res.getStatus());
    }
}
