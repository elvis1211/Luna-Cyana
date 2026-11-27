package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.autobid.service.AutoBidEngine;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.bid.service.BidPlacementService.PlaceResult;
import com.nexus.backend.bid.service.impl.BidPlacementServiceImpl;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

class BidIdempotencyTest {

    private static final Long USER_ID = 1L;
    private static final Long AUCTION_ID = 8L;
    private static final PlaceBidRequest REQUEST =
            new PlaceBidRequest("AUC-008", new BigDecimal("2000000"), true, null);

    private BidRepository bidRepository;
    private BidPlacementServiceImpl service;
    private Auction auction;

    @BeforeEach
    void setUp() {
        bidRepository = mock(BidRepository.class);
        AuctionBidLock lock = mock(AuctionBidLock.class);

        // Phiên đã đóng: lần gửi lại vẫn phải nhận bid gốc thay vì 410
        auction = new Auction();
        auction.setAuctionId(AUCTION_ID);
        auction.setStatus("ENDED");
        auction.setStartPrice(new BigDecimal("1000000"));
        auction.setStartTime(OffsetDateTime.now().minusDays(1));
        auction.setEndTime(OffsetDateTime.now().minusMinutes(1));
        when(lock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));

        service = new BidPlacementServiceImpl(mock(AuctionRepository.class), lock, mock(AuctionDepositRepository.class),
                bidRepository, mock(UserRepository.class), mock(AutoBidEngine.class), mock(ApplicationEventPublisher.class), mock(com.nexus.backend.auction.service.AuctionAntiSniping.class));
    }

    @Test
    @DisplayName("Gửi lại cùng khoá: trả về bid gốc, không tạo bid mới")
    void sameKey_returnsOriginalBid() {
        User user = mock(User.class);
        when(user.getUserId()).thenReturn(USER_ID);
        Bid original = new Bid();
        original.setBidId(70L);
        original.setUser(user);
        original.setBidAmount(new BigDecimal("2000000"));
        when(bidRepository.findByUser_UserIdAndAuction_AuctionIdAndIdempotencyKey(USER_ID, AUCTION_ID, "key-1"))
                .thenReturn(Optional.of(original));
        when(bidRepository.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(any(), any()))
                .thenReturn(Optional.of(original));

        PlaceResult result = service.placeBid(USER_ID, REQUEST, "key-1");

        assertFalse(result.created());
        assertEquals(0, new BigDecimal("2000000").compareTo(result.body().bidAmount()));
        verify(bidRepository, never()).save(any());
    }

    @Test
    @DisplayName("Khoá mới thì kiểm tra như bình thường")
    void newKey_isValidatedNormally() {
        ApiException ex = assertThrows(ApiException.class, () -> service.placeBid(USER_ID, REQUEST, "key-2"));
        assertEquals(HttpStatus.GONE, ex.getStatus());
    }

    @Test
    void unlistedProductCannotAcceptNewBid() {
        auction.setStatus("ACTIVE");
        auction.setEndTime(OffsetDateTime.now().plusHours(1));
        var product=new com.nexus.backend.product.entity.Product();
        product.setStatus("INACTIVE");
        auction.setProduct(product);
        ApiException error=assertThrows(ApiException.class, () -> service.placeBid(USER_ID,REQUEST,"new-key"));
        assertEquals(HttpStatus.CONFLICT,error.getStatus());
        org.junit.jupiter.api.Assertions.assertTrue(error.getMessage().contains("ngừng niêm yết"));
        verify(bidRepository,never()).save(any());
    }

    @Test
    @DisplayName("Khoá quá 100 ký tự -> 400")
    void tooLongKey_isRejected() {
        ApiException ex = assertThrows(ApiException.class, () -> service.placeBid(USER_ID, REQUEST, "k".repeat(101)));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }
}
