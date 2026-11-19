package com.nexus.backend.auction;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionCloseService;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.autobid.repository.AutoBidRepository;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.bid.repository.BidRepository;
import com.nexus.backend.user.entity.User;
import com.nexus.backend.wallet.entity.Wallet;
import com.nexus.backend.wallet.entity.WalletTransaction;
import com.nexus.backend.wallet.repository.WalletRepository;
import com.nexus.backend.wallet.repository.WalletTransactionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class AuctionCloseServiceTest {
    @ParameterizedTest
    @CsvSource({"99,100,UNSOLD", "100,100,ENDED", "101,100,ENDED",
            "NONE,100,UNSOLD", "99,NULL,ENDED", "NONE,NULL,ENDED"})
    void closesWithReserveAndRefundsOnlyOnce(String amount, String reserve, String status) {
        AuctionRepository auctions = mock(AuctionRepository.class);
        BidRepository bids = mock(BidRepository.class);
        AutoBidRepository autoBids = mock(AutoBidRepository.class);
        AuctionDepositRepository deposits = mock(AuctionDepositRepository.class);
        WalletRepository wallets = mock(WalletRepository.class);
        WalletTransactionRepository transactions = mock(WalletTransactionRepository.class);
        var events = mock(org.springframework.context.ApplicationEventPublisher.class);
        AuctionCloseService service = new AuctionCloseService(auctions, bids, autoBids, deposits, wallets, transactions, events);
        Auction auction = new Auction();
        auction.setStatus("ACTIVE");
        auction.setEndTime(OffsetDateTime.now().minusMinutes(1));
        auction.setReservePrice("NULL".equals(reserve) ? null : new BigDecimal(reserve));
        when(auctions.findByIdForUpdate(1L)).thenReturn(Optional.of(auction));
        User bidder = new User();
        bidder.setUserId(10L);
        boolean hasBid = !"NONE".equals(amount);
        if (hasBid) {
            Bid bid = new Bid();
            bid.setUser(bidder);
            bid.setBidAmount(new BigDecimal(amount));
            when(bids.findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(1L, "VALID"))
                    .thenReturn(Optional.of(bid));
        }
        boolean won = hasBid && "ENDED".equals(status);
        List<AuctionDeposit> depositList = new ArrayList<>();
        List<Wallet> walletList = new ArrayList<>();
        for (long id : List.of(10L, 20L)) {
            User user = new User(); user.setUserId(id);
            AuctionDeposit d = new AuctionDeposit();
            d.setUser(user); d.setStatus("LOCKED"); d.setRequiredAmount(BigDecimal.TEN);
            depositList.add(d);
            Wallet w = new Wallet(); w.setBalance(new BigDecimal("50")); w.setHeldBalance(BigDecimal.TEN);
            walletList.add(w);
            if (!won || id != 10L) when(wallets.findByUserIdForUpdate(id)).thenReturn(Optional.of(w));
        }
        when(deposits.findAllByAuctionId(1L)).thenReturn(depositList);
        assertTrue(service.close(1L));
        assertEquals(status, auction.getStatus());
        assertNotNull(auction.getClosedAt());
        assertEquals(won ? 10L : null, auction.getWinnerId());
        assertEquals(won ? new BigDecimal(amount) : null, auction.getHammerPrice());
        for (int i = 0; i < 2; i++) {
            boolean held = won && i == 0;
            assertEquals(held ? "HELD" : "REFUNDED", depositList.get(i).getStatus());
            assertEquals(0, walletList.get(i).getBalance().compareTo(new BigDecimal(held ? "50" : "60")));
            assertEquals(0, walletList.get(i).getHeldBalance().compareTo(held ? BigDecimal.TEN : BigDecimal.ZERO));
            if (!held) assertNotNull(depositList.get(i).getRefundedAt());
        }
        assertFalse(service.close(1L));
        var captor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(transactions, times(won ? 1 : 2)).save(captor.capture());
        for (WalletTransaction tx : captor.getAllValues()) {
            assertEquals("DEPOSIT_REFUND", tx.getTransactionType());
            assertEquals("SUCCESS", tx.getStatus());
            assertEquals(BigDecimal.TEN, tx.getAmount());
        }
        verify(autoBids).endAllByAuctionId(eq(1L), any());
    }
}
