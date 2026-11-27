package com.nexus.backend.auctiondeposit;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.auctiondeposit.service.DepositService.RegisterResult;
import com.nexus.backend.auctiondeposit.service.impl.DepositServiceImpl;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.wallet.entity.Wallet;
import com.nexus.backend.wallet.repository.WalletRepository;
import com.nexus.backend.wallet.repository.WalletTransactionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepositServiceTest {

    @Mock
    private AuctionRepository auctionRepository;
    @Mock
    private AuctionBidLock auctionBidLock;
    @Mock
    private AuctionDepositRepository depositRepository;
    @Mock
    private WalletRepository walletRepository;
    @Mock
    private WalletTransactionRepository walletTransactionRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private DepositServiceImpl depositService;

    private static final Long USER_ID = 7L;
    private static final Long AUCTION_ID = 1L;

    private Auction auction;

    @BeforeEach
    void setUp() {
        Product product = new Product();
        product.setProductId(50L);
        product.setStatus("ACTIVE");
        auction = new Auction();
        auction.setAuctionId(AUCTION_ID);
        auction.setProduct(product);
        auction.setStatus("ACTIVE");
        auction.setStartPrice(new BigDecimal("120000000"));   // cọc = 10% = 12.000.000
        auction.setStartTime(OffsetDateTime.now().minusHours(1));
        auction.setEndTime(OffsetDateTime.now().plusHours(1));
    }

    private Wallet wallet(String balance) {
        Wallet w = new Wallet();
        w.setBalance(new BigDecimal(balance));
        w.setHeldBalance(BigDecimal.ZERO);
        w.setCurrency("VND");
        return w;
    }

    @Test
    void unlistedProductDoesNotLockNewDeposit() {
        auction.getProduct().setStatus("INACTIVE");
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        var error=assertThrows(ApiException.class, () -> depositService.register(USER_ID,"AUC-001"));
        assertEquals(HttpStatus.CONFLICT,error.getStatus());
        assertTrue(error.getMessage().contains("ngừng niêm yết"));
        verifyNoInteractions(walletRepository,walletTransactionRepository);
    }

    @Test
    void unlistedProductRetainsExistingDepositReplayWithoutMoneyMutation() {
        auction.getProduct().setStatus("INACTIVE");
        Wallet current=wallet("5000000");
        AuctionDeposit existing=new AuctionDeposit();
        existing.setAuction(auction);
        existing.setStatus("LOCKED");
        existing.setRequiredAmount(new BigDecimal("12000000"));
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(depositRepository.findByUser_UserIdAndAuction_AuctionId(USER_ID,AUCTION_ID)).thenReturn(Optional.of(existing));
        when(walletRepository.findByUser_UserId(USER_ID)).thenReturn(Optional.of(current));
        assertFalse(depositService.register(USER_ID,"AUC-001").created());
        assertEquals(new BigDecimal("5000000"),current.getBalance());
        verifyNoInteractions(walletTransactionRepository);
        verify(walletRepository,never()).findByUserIdForUpdate(anyLong());
    }

    @Test
    @DisplayName("Đủ số dư: khoá cọc, chuyển balance sang held_balance")
    void register_locksDeposit() {
        Wallet w = wallet("20000000");
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(walletRepository.findByUserIdForUpdate(USER_ID)).thenReturn(Optional.of(w));
        when(depositRepository.findByUser_UserIdAndAuction_AuctionId(USER_ID, AUCTION_ID)).thenReturn(Optional.empty());
        when(depositRepository.save(any(AuctionDeposit.class))).thenAnswer(inv -> inv.getArgument(0));

        RegisterResult result = depositService.register(USER_ID, "AUC-001");

        assertTrue(result.created());
        assertEquals("LOCKED", result.body().status());
        assertEquals(0, new BigDecimal("12000000").compareTo(result.body().requiredAmount()));
        assertEquals(0, new BigDecimal("8000000").compareTo(w.getBalance()));
        assertEquals(0, new BigDecimal("12000000").compareTo(w.getHeldBalance()));
        verify(walletTransactionRepository).save(any());
    }

    @Test
    @DisplayName("Không đủ số dư -> 402, ví không đổi")
    void register_insufficientBalance() {
        Wallet w = wallet("1000000");
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(walletRepository.findByUserIdForUpdate(USER_ID)).thenReturn(Optional.of(w));
        when(depositRepository.findByUser_UserIdAndAuction_AuctionId(USER_ID, AUCTION_ID)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> depositService.register(USER_ID, "AUC-001"));

        assertEquals(HttpStatus.PAYMENT_REQUIRED, ex.getStatus());
        assertEquals(0, new BigDecimal("1000000").compareTo(w.getBalance()));
        verify(depositRepository, never()).save(any());
    }

    @Test
    @DisplayName("Phiên đã kết thúc -> 409")
    void register_auctionEnded() {
        auction.setEndTime(OffsetDateTime.now().minusMinutes(1));
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));

        ApiException ex = assertThrows(ApiException.class, () -> depositService.register(USER_ID, "AUC-001"));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        verifyNoInteractions(walletRepository);
    }

    @Test
    @DisplayName("Seller không được đặt cọc trên phiên của mình -> 403")
    void register_ownAuction() {
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(auctionRepository.countInventoryByProductAndUser(50L, USER_ID)).thenReturn(1L);

        ApiException ex = assertThrows(ApiException.class, () -> depositService.register(USER_ID, "AUC-001"));

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    @DisplayName("Đã đặt cọc từ trước -> 200, không trừ tiền lần nữa")
    void register_alreadyRegistered() {
        Wallet w = wallet("20000000");
        AuctionDeposit existing = new AuctionDeposit();
        existing.setAuction(auction);
        existing.setStatus("LOCKED");
        existing.setRequiredAmount(new BigDecimal("12000000"));
        when(auctionBidLock.acquire(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(walletRepository.findByUserIdForUpdate(USER_ID)).thenReturn(Optional.of(w));
        when(depositRepository.findByUser_UserIdAndAuction_AuctionId(USER_ID, AUCTION_ID)).thenReturn(Optional.of(existing));

        RegisterResult result = depositService.register(USER_ID, "AUC-001");

        assertFalse(result.created());
        assertEquals(0, new BigDecimal("20000000").compareTo(w.getBalance()));
        verify(walletTransactionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Requirement: báo không đủ số dư khi ví ít hơn tiền cọc")
    void requirement_reportsInsufficient() {
        when(auctionRepository.findById(AUCTION_ID)).thenReturn(Optional.of(auction));
        when(depositRepository.findByUser_UserIdAndAuction_AuctionId(USER_ID, AUCTION_ID)).thenReturn(Optional.empty());
        when(walletRepository.findByUser_UserId(USER_ID)).thenReturn(Optional.of(wallet("5000000")));

        DepositRequirementResponse res = depositService.requirement(USER_ID, "AUC-001");

        assertFalse(res.sufficient());
        assertFalse(res.registered());
        assertEquals(0, new BigDecimal("12000000").compareTo(res.requiredAmount()));
    }
}
