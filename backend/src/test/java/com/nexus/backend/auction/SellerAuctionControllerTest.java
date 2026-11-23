package com.nexus.backend.auction;

import com.nexus.backend.auction.controller.SellerAuctionController;
import com.nexus.backend.auction.dto.request.CancelAuctionRequest;
import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import com.nexus.backend.auction.service.SellerAuctionService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.security.AuthenticatedUser;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SellerAuctionControllerTest {

    @Mock
    private SellerAuctionService sellerAuctionService;

    @InjectMocks
    private SellerAuctionController sellerAuctionController;

    private final AuthenticatedUser USER = new AuthenticatedUser(100L);

    private void enableLegacyWrite() {
        ReflectionTestUtils.setField(sellerAuctionController, "legacyWriteEnabled", true);
    }

    @Test
    @DisplayName("Act-01 & Act-02: Controller myAuctions trả về SellerAuctionListResponse")
    void testMyAuctions() {
        SellerAuctionResponse auction = SellerAuctionResponse.builder()
                .auctionId("1")
                .productId("10")
                .productName("Rolex Submariner")
                .status("ACTIVE")
                .build();
        PaginationResponse pagination = PaginationResponse.of(1, 10, 1);
        SellerAuctionListResponse listResponse = SellerAuctionListResponse.of(List.of(auction), pagination);

        when(sellerAuctionService.listMyAuctions(eq(100L), eq("LIVE"), isNull(), eq("UPCOMING_TIME"), eq("Submariner"), eq(1), eq(10)))
                .thenReturn(listResponse);

        SellerAuctionListResponse res = sellerAuctionController.myAuctions(USER, "LIVE", null, "UPCOMING_TIME", "Submariner", 1, 10);

        assertNotNull(res);
        assertEquals(1, res.data().size());
        assertEquals("Rolex Submariner", res.data().get(0).getProductName());
    }

    @Test
    @DisplayName("Act-04: Controller mySummary trả về SellerAuctionSummaryResponse")
    void testMySummary() {
        SellerAuctionSummaryResponse summary = new SellerAuctionSummaryResponse(
                10, 3, 2, 1, 4, 0, 2, BigDecimal.valueOf(5000000), OffsetDateTime.now().plusDays(1), 3, 0, 3, 1, 1
        );
        when(sellerAuctionService.getMyAuctionSummary(100L)).thenReturn(summary);

        SellerAuctionSummaryResponse res = sellerAuctionController.mySummary(USER);

        assertNotNull(res);
        assertEquals(10, res.total());
        assertEquals(3, res.live());
        assertEquals(2, res.upcoming());
        assertEquals(1, res.draft());
    }

    @Test
    @DisplayName("v0.8: Seller không tự tạo/sửa/hủy phiên - mặc định trả 410 và không gọi service")
    void legacyWritesDisabledByDefault() {
        CreateAuctionRequest create = new CreateAuctionRequest(
                "10", null, null, null, 1, null, "TIMED", null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, null, true, null, "SCHEDULED"
        );
        UpdateAuctionRequest update = new UpdateAuctionRequest(
                null, null, null, null, 1, null, null, null,
                null, null, null, null, null, null, null
        );
        assertEquals(HttpStatus.GONE, assertThrows(ApiException.class, () -> sellerAuctionController.createAuction(USER, create)).getStatus());
        assertEquals(HttpStatus.GONE, assertThrows(ApiException.class, () -> sellerAuctionController.updateAuction(USER, "5", update)).getStatus());
        assertEquals(HttpStatus.GONE, assertThrows(ApiException.class,
                () -> sellerAuctionController.cancelAuction(USER, "5", new CancelAuctionRequest("r", null))).getStatus());
        verifyNoInteractions(sellerAuctionService);
    }

    @Test
    @DisplayName("Act-03: Controller createAuction trả về 201 Created và auction đã tạo (khi bật lại cờ)")
    void testCreateAuction() {
        enableLegacyWrite();
        CreateAuctionRequest request = new CreateAuctionRequest(
                "10", null, null, null, 1, null, "TIMED", null,
                OffsetDateTime.now().plusDays(1), OffsetDateTime.now().plusDays(2),
                null, null, true, null, "SCHEDULED"
        );
        SellerAuctionResponse created = SellerAuctionResponse.builder()
                .auctionId("2")
                .productId("10")
                .status("SCHEDULED")
                .build();

        when(sellerAuctionService.createAuction(eq(100L), any(CreateAuctionRequest.class))).thenReturn(created);

        ResponseEntity<SellerAuctionResponse> response = sellerAuctionController.createAuction(USER, request);

        assertEquals(HttpStatus.CREATED, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("2", response.getBody().getAuctionId());
    }

    @Test
    @DisplayName("Controller auctionDetail trả về chi tiết auction kể cả với format AUC-001")
    void testAuctionDetail() {
        SellerAuctionResponse detail = SellerAuctionResponse.builder()
                .auctionId("5")
                .productId("10")
                .productName("Rolex Daytona")
                .status("ACTIVE")
                .build();

        when(sellerAuctionService.getAuctionDetail(100L, 5L)).thenReturn(detail);

        SellerAuctionResponse res = sellerAuctionController.auctionDetail(USER, "AUC-005");

        assertNotNull(res);
        assertEquals("5", res.getAuctionId());
        assertEquals("Rolex Daytona", res.getProductName());
    }

    @Test
    @DisplayName("Controller updateAuction gọi service update với auctionId đã parse")
    void testUpdateAuction() {
        enableLegacyWrite();
        UpdateAuctionRequest req = new UpdateAuctionRequest(
                null, null, null, null, 1, null, null, null,
                null, null, null, null, null, null, null
        );
        SellerAuctionResponse updated = SellerAuctionResponse.builder()
                .auctionId("5")
                .status("DRAFT")
                .build();

        when(sellerAuctionService.updateAuction(100L, 5L, req)).thenReturn(updated);

        SellerAuctionResponse res = sellerAuctionController.updateAuction(USER, "5", req);

        assertNotNull(res);
        assertEquals("5", res.getAuctionId());
    }

    @Test
    @DisplayName("Controller cancelAuction gọi service cancel và trả về auction đã cancel")
    void testCancelAuction() {
        enableLegacyWrite();
        SellerAuctionResponse cancelled = SellerAuctionResponse.builder()
                .auctionId("5")
                .status("CANCELLED")
                .build();

        when(sellerAuctionService.cancelAuction(100L, 5L, "Test reason", List.of("https://e.x/1.jpg"))).thenReturn(cancelled);

        SellerAuctionResponse res = sellerAuctionController.cancelAuction(USER, "5", new CancelAuctionRequest("Test reason", List.of("https://e.x/1.jpg")));

        assertNotNull(res);
        assertEquals("CANCELLED", res.getStatus());
    }
}
