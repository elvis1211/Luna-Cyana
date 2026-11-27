package com.nexus.backend.auctiondeposit.service.impl;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.auctiondeposit.dto.response.RegisterDepositResponse;
import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import com.nexus.backend.auctiondeposit.repository.AuctionDepositRepository;
import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.common.util.DepositAmounts;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.wallet.entity.Wallet;
import com.nexus.backend.wallet.entity.WalletTransaction;
import com.nexus.backend.wallet.repository.WalletRepository;
import com.nexus.backend.wallet.repository.WalletTransactionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DepositServiceImpl implements DepositService {

    /** Cọc tính bằng DepositAmounts (BR-DEP-01) để Staff và người mua dùng chung. */
    private static final String DEFAULT_CURRENCY = "VND";

    private static final String DEPOSIT_LOCKED = "LOCKED";
    /** Cọc còn hiệu lực = đã được vào phòng đấu giá (HELD: đã thắng, đang chờ thanh toán). */
    private static final Set<String> REGISTERED = Set.of(DEPOSIT_LOCKED, "HELD");

    private static final String TXN_DEPOSIT_LOCK = "DEPOSIT_LOCK";
    private static final String TXN_SUCCESS = "SUCCESS";

    private final AuctionRepository auctionRepository;
    private final AuctionBidLock auctionBidLock;
    private final AuctionDepositRepository depositRepository;
    private final WalletRepository walletRepository;
    private final WalletTransactionRepository walletTransactionRepository;
    private final UserRepository userRepository;

    public DepositServiceImpl(AuctionRepository auctionRepository,
                              AuctionBidLock auctionBidLock,
                              AuctionDepositRepository depositRepository,
                              WalletRepository walletRepository,
                              WalletTransactionRepository walletTransactionRepository,
                              UserRepository userRepository) {
        this.auctionRepository = auctionRepository;
        this.auctionBidLock = auctionBidLock;
        this.depositRepository = depositRepository;
        this.walletRepository = walletRepository;
        this.walletTransactionRepository = walletTransactionRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public DepositRequirementResponse requirement(Long userId, String auctionPublicId) {
        Auction auction = findAuction(auctionPublicId);
        AuctionDeposit deposit = depositRepository
                .findByUser_UserIdAndAuction_AuctionId(userId, auction.getAuctionId()).orElse(null);
        boolean registered = deposit != null && REGISTERED.contains(deposit.getStatus());
        BigDecimal required = registered ? deposit.getRequiredAmount() : requiredAmount(auction);

        Wallet wallet = walletRepository.findByUser_UserId(userId).orElse(null);
        BigDecimal available = wallet == null ? BigDecimal.ZERO : wallet.getBalance();

        return new DepositRequirementResponse(
                PublicId.format(PublicId.AUCTION, auction.getAuctionId()),
                required,
                wallet == null ? DEFAULT_CURRENCY : wallet.getCurrency(),
                available,
                registered || available.compareTo(required) >= 0,
                registered);
    }

    @Override
    @Transactional
    public RegisterResult register(Long userId, String auctionPublicId) {
        // Auction first, then wallet: registration cannot insert a new LOCKED deposit after closing snapshots it.
        Auction auction = findAuction(auctionPublicId, true);
        if (!com.nexus.backend.auction.service.AuctionProductAvailability.listed(auction)) {
            AuctionDeposit existing=depositRepository.findByUser_UserIdAndAuction_AuctionId(userId,auction.getAuctionId()).orElse(null);
            if (existing!=null && REGISTERED.contains(existing.getStatus())) {
                Wallet current=walletRepository.findByUser_UserId(userId)
                        .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,"Không tìm thấy ví của khoản cọc hiện có; vui lòng liên hệ hỗ trợ."));
                return new RegisterResult(toResponse("Already registered",existing,current),false);
            }
            com.nexus.backend.auction.service.AuctionProductAvailability.requireListed(auction);
        }

        OffsetDateTime now = OffsetDateTime.now();
        String status = auction.getStatus();
        if ("ENDED".equals(status) || "CANCELLED".equals(status) || !now.isBefore(auction.getEndTime())) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction has ended");
        }
        if (!"ACTIVE".equals(status) && !"SCHEDULED".equals(status)) {
            throw new ApiException(HttpStatus.CONFLICT, "Registration is closed");
        }
        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), userId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller cannot register for own auction");
        }

        // Khoá ví trước rồi mới đọc cọc: hai request đăng ký song song của cùng user sẽ chạy tuần tự
        Wallet wallet = walletRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance"));

        AuctionDeposit deposit = depositRepository
                .findByUser_UserIdAndAuction_AuctionId(userId, auction.getAuctionId()).orElse(null);
        if (deposit != null && REGISTERED.contains(deposit.getStatus())) {
            return new RegisterResult(toResponse("Already registered", deposit, wallet), false);
        }

        BigDecimal required = requiredAmount(auction);
        if (wallet.getBalance().compareTo(required) < 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance");
        }
        wallet.setBalance(wallet.getBalance().subtract(required));
        wallet.setHeldBalance(wallet.getHeldBalance().add(required));

        WalletTransaction txn = new WalletTransaction();
        txn.setWallet(wallet);
        txn.setTransactionType(TXN_DEPOSIT_LOCK);
        txn.setAmount(required);
        txn.setStatus(TXN_SUCCESS);
        walletTransactionRepository.save(txn);

        // Có sẵn dòng PENDING/REFUNDED (UNIQUE auction_id + user_id) thì dùng lại
        if (deposit == null) {
            deposit = new AuctionDeposit();
            deposit.setAuction(auction);
            deposit.setUser(userRepository.getReferenceById(userId));
        }
        deposit.setRequiredAmount(required);
        deposit.setStatus(DEPOSIT_LOCKED);
        deposit.setPaidAt(now);
        deposit.setRefundedAt(null);
        deposit = depositRepository.save(deposit);

        return new RegisterResult(toResponse("Deposit locked", deposit, wallet), true);
    }

    private Auction findAuction(String auctionPublicId) {
        return findAuction(auctionPublicId, false);
    }

    private Auction findAuction(String auctionPublicId, boolean lock) {
        if (auctionPublicId == null || auctionPublicId.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "auction_id is required");
        }
        Long auctionId = PublicId.parse(PublicId.AUCTION, auctionPublicId);
        if (auctionId == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        return (lock ? auctionBidLock.acquire(auctionId) : auctionRepository.findById(auctionId))
                .filter(a -> !a.isHiddenFromBuyers()) // phiên chưa được duyệt không mở cho người mua
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
    }

    private static BigDecimal requiredAmount(Auction auction) {
        return DepositAmounts.of(auction.getStartPrice());
    }

    private static RegisterDepositResponse toResponse(String message, AuctionDeposit deposit, Wallet wallet) {
        return new RegisterDepositResponse(
                message,
                PublicId.format(PublicId.DEPOSIT, deposit.getDepositId()),
                PublicId.format(PublicId.AUCTION, deposit.getAuction().getAuctionId()),
                deposit.getRequiredAmount(),
                wallet.getCurrency(),
                deposit.getStatus(),
                new RegisterDepositResponse.WalletSnapshot(wallet.getBalance(), wallet.getHeldBalance()));
    }
}
