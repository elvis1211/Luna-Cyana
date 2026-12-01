package com.nexus.backend.auction.service.impl;

import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionBidRecordResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionItemResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.repository.AuctionRepository.AuctionBidStatView;
import com.nexus.backend.auction.repository.AuctionRepository.AuctionDepositCountView;
import com.nexus.backend.auction.repository.AuctionRepository.StatusCountView;
import com.nexus.backend.auction.service.SellerAuctionService;
import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.bid.entity.Bid;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Service
public class SellerAuctionServiceImpl implements SellerAuctionService {

    /** Hạn thanh toán của người thắng (cấu hình app.cart.payment-window-hours, tính từ lúc đủ dữ liệu) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.auction.service.WinnerPaymentClock paymentClock;


    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final Set<String> ALLOWED_CREATE_STATUSES = Set.of("DRAFT", "SCHEDULED");
    private static final Set<String> VALID_AUCTION_STATUSES = Set.of("DRAFT", "PENDING_REVIEW", "REJECTED", "SCHEDULED", "ACTIVE", "ENDED", "UNSOLD", "CANCELLED");
    /** Seller xuất bản thì phiên chờ Staff duyệt; chỉ Staff mới chuyển được sang SCHEDULED. */
    private static final String PENDING_REVIEW = "PENDING_REVIEW";
    private static final int MAX_CANCEL_REASON_LENGTH = 500;
    private static final int MAX_CANCEL_EVIDENCE = 10;
    private static final int MAX_EVIDENCE_URL_LENGTH = 2048;
    private static final String AUDIT_TARGET_AUCTION = "AUCTION";

    private final AuctionRepository auctionRepository;
    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final AuditService auditService;
    private final ObjectMapper json;

    public SellerAuctionServiceImpl(AuctionRepository auctionRepository,
                                   ProductRepository productRepository,
                                   ProductImageRepository productImageRepository,
                                   ApplicationEventPublisher eventPublisher,
                                   AuditService auditService,
                                   ObjectMapper json) {
        this.auctionRepository = auctionRepository;
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.eventPublisher = eventPublisher;
        this.auditService = auditService;
        this.json = json;
    }

    // ------------------------------------------------- Act-01 & Act-02

    @Override
    @Transactional(readOnly = true)
    public SellerAuctionListResponse listMyAuctions(Long userId, String tab, String status, String sort, String search, int page, int size) {
        verifySellerRole();
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid page or size (page >= 1, 1 <= size <= " + MAX_PAGE_SIZE + ")");
        }
        if (search != null && search.length() > MAX_KEYWORD_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Search keyword is too long (max " + MAX_KEYWORD_LENGTH + " characters)");
        }

        String statusFilter = resolveStatusFilter(tab, status);
        Sort sortOrder = parseSort(sort);
        long exactId = parseExactAuctionId(search);
        String pattern = likePattern(search);

        Page<Auction> auctionPage = auctionRepository.searchSellerAuctions(
                userId,
                pattern,
                exactId,
                statusFilter,
                PageRequest.of(page - 1, size, sortOrder)
        );

        List<Auction> content = auctionPage.getContent();
        if (content.isEmpty()) {
            PaginationResponse pagination = PaginationResponse.of(page, size, auctionPage.getTotalElements());
            return SellerAuctionListResponse.of(Collections.emptyList(), pagination);
        }

        List<Long> auctionIds = content.stream().map(Auction::getAuctionId).toList();
        List<Long> productIds = content.stream().map(a -> a.getProduct().getProductId()).distinct().toList();

        // Batch load images
        Map<Long, List<String>> productImagesMap = loadProductImages(productIds);

        // Batch load bid stats
        Map<Long, AuctionBidStatView> bidStatsMap = new HashMap<>();
        for (AuctionBidStatView stat : auctionRepository.findBidStatsForAuctions(auctionIds)) {
            bidStatsMap.put(stat.getAuctionId(), stat);
        }

        // Batch load deposit counts
        Map<Long, Long> depositCountsMap = new HashMap<>();
        for (AuctionDepositCountView dep : auctionRepository.findDepositCountsForAuctions(auctionIds)) {
            depositCountsMap.put(dep.getAuctionId(), dep.getDepositCount());
        }

        List<SellerAuctionResponse> dtoList = content.stream()
                .map(a -> buildAuctionResponse(a, productImagesMap, bidStatsMap, depositCountsMap, null))
                .toList();

        PaginationResponse pagination = PaginationResponse.of(page, size, auctionPage.getTotalElements());
        return SellerAuctionListResponse.of(dtoList, pagination);
    }

    // ------------------------------------------------- Act-03

    @Override
    @Transactional
    public SellerAuctionResponse createAuction(Long userId, CreateAuctionRequest request) {
        verifySellerRole();
        if (request == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Request body is required");
        }

        Long productId = resolveProductId(request.productId(), request.items());
        if (productId == null || productId <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Product ID is required and must be valid");
        }

        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));

        // Kiểm tra quyền sở hữu sản phẩm: product phải có trong catalog.inventory của seller
        if (auctionRepository.countInventoryByProductAndUser(productId, userId) == 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller permission denied: Product does not belong to your inventory");
        }

        // BR-MOD-01: sản phẩm chưa được duyệt (DRAFT / PENDING_REVIEW / REJECTED) không được mở phiên đấu giá
        requireApprovedProduct(product);

        // Kiểm tra xem product đã có phiên đấu giá nào đang SCHEDULED hoặc ACTIVE chưa
        if (auctionRepository.countActiveOrScheduledByProductId(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product already has an active or scheduled auction");
        }

        BigDecimal startingPrice = startingPriceOf(product);

        OffsetDateTime startTime = request.startTime();
        OffsetDateTime endTime = request.endTime();
        if (startTime == null || endTime == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Start time and end time are required");
        }
        if (!endTime.isAfter(startTime)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "End time must be after start time");
        }

        String status = request.status() != null && !request.status().isBlank()
                ? request.status().trim().toUpperCase(Locale.ROOT)
                : "DRAFT";

        if (!ALLOWED_CREATE_STATUSES.contains(status)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Initial auction status must be DRAFT or SCHEDULED");
        }

        OffsetDateTime now = OffsetDateTime.now();
        if ("SCHEDULED".equals(status) && startTime.isBefore(now)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Start time must be in the future for scheduled auctions");
        }

        BigDecimal buyNowPrice = request.buyNowPrice();
        if (buyNowPrice != null && buyNowPrice.compareTo(BigDecimal.ZERO) > 0) {
            if (buyNowPrice.compareTo(startingPrice) <= 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Buy now price must be higher than starting price");
            }
        } else {
            buyNowPrice = null;
        }

        BigDecimal reservePrice = request.reservePrice();
        if (reservePrice == null || reservePrice.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reserve price is required and must be greater than 0");
        }
        if (reservePrice.compareTo(startingPrice) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reserve price must be greater than or equal to starting price");
        }

        if (Boolean.FALSE.equals(request.extendedBidding())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Extended bidding is mandatory and cannot be disabled");
        }
        String description = request.description() != null && !request.description().isBlank()
                ? request.description().trim()
                : null;

        Auction auction = new Auction();
        auction.setProduct(product);
        auction.setStartPrice(startingPrice);
        auction.setBidIncrementPercent(new BigDecimal("5"));
        auction.setBidIncrement(BidIncrements.of(auction, startingPrice));
        auction.setStartTime(startTime);
        auction.setEndTime(endTime);
        auction.setSpotPrice(buyNowPrice);
        auction.setReservePrice(reservePrice);
        auction.setExtendedBidding(true);
        auction.setDescription(description);
        auction.setStatus("SCHEDULED".equals(status) ? PENDING_REVIEW : status);
        auction.setCreatedAt(now);
        if (PENDING_REVIEW.equals(auction.getStatus())) {
            auction.setSubmittedAt(now); // gửi duyệt ngay khi tạo; bản nháp chưa có thời điểm gửi
        }

        Auction saved = auctionRepository.save(auction);

        // Fetch product images
        Map<Long, List<String>> productImagesMap = loadProductImages(List.of(productId));

        return buildAuctionResponse(saved, productImagesMap, Collections.emptyMap(), Collections.emptyMap(), null);
    }

    // ------------------------------------------------- Act-04

    @Override
    @Transactional(readOnly = true)
    public SellerAuctionSummaryResponse getMyAuctionSummary(Long userId) {
        verifySellerRole();

        List<StatusCountView> statusCounts = auctionRepository.countAuctionsByStatusForSeller(userId);
        long live = 0;
        long upcoming = 0;
        long draft = 0;
        long ended = 0;
        long cancelled = 0;
        long pendingReview = 0;
        long rejected = 0;
        long total = 0;

        for (StatusCountView sc : statusCounts) {
            long count = sc.getCount();
            total += count;
            String st = sc.getStatus();
            if ("ACTIVE".equalsIgnoreCase(st)) {
                live = count;
            } else if ("SCHEDULED".equalsIgnoreCase(st)) {
                upcoming = count;
            } else if ("DRAFT".equalsIgnoreCase(st)) {
                draft = count;
            } else if ("ENDED".equalsIgnoreCase(st)) {
                ended = count;
            } else if ("CANCELLED".equalsIgnoreCase(st)) {
                cancelled = count;
            } else if (PENDING_REVIEW.equalsIgnoreCase(st)) {
                pendingReview = count;
            } else if ("REJECTED".equalsIgnoreCase(st)) {
                rejected = count;
            }
        }

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime startOfMonth = now.withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
        long newThisMonth = auctionRepository.countNewThisMonthForSeller(userId, startOfMonth);
        BigDecimal highestLiveBid = auctionRepository.findHighestLiveBidForSeller(userId);
        OffsetDateTime nextOpenTime = auctionRepository.findNextOpenTimeForSeller(userId, now);

        return new SellerAuctionSummaryResponse(
                total,
                live,
                upcoming,
                draft,
                ended,
                cancelled,
                newThisMonth,
                highestLiveBid,
                nextOpenTime,
                live,       // live_now
                0,          // ending_soon (tính linh hoạt nếu cần)
                live,       // most_popular
                pendingReview,
                rejected
        );
    }

    // ------------------------------------------------- Detail / Update / Cancel

    @Override
    @Transactional(readOnly = true)
    public SellerAuctionResponse getAuctionDetail(Long userId, Long auctionId) {
        // Phiên chưa công khai (nháp / chờ duyệt / bị từ chối) chỉ chủ phiên, Staff và Admin xem được; người dùng khác nhận 404
        // như khách, để không lộ giá sàn, lý do từ chối và cả sự tồn tại của phiên.
        Auction auction = auctionRepository.findById(auctionId)
                .filter(a -> !a.isHiddenFromBuyers() || (userId != null && (isStaffOrAdmin()
                        || auctionRepository.countInventoryByProductAndUser(a.getProduct().getProductId(), userId) > 0)))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));

        Long productId = auction.getProduct().getProductId();
        Map<Long, List<String>> productImagesMap = loadProductImages(List.of(productId));

        // Bid stats
        Map<Long, AuctionBidStatView> bidStatsMap = new HashMap<>();
        for (AuctionBidStatView stat : auctionRepository.findBidStatsForAuctions(List.of(auctionId))) {
            bidStatsMap.put(stat.getAuctionId(), stat);
        }

        // Deposit counts
        Map<Long, Long> depositCountsMap = new HashMap<>();
        for (AuctionDepositCountView dep : auctionRepository.findDepositCountsForAuctions(List.of(auctionId))) {
            depositCountsMap.put(dep.getAuctionId(), dep.getDepositCount());
        }

        // Load bid history
        List<Bid> bids = userId == null ? List.of() : auctionRepository.findValidBidsForAuction(auctionId);
        List<SellerAuctionBidRecordResponse> bidHistory = new ArrayList<>();
        int totalBids = bids.size();
        for (int i = 0; i < totalBids; i++) {
            Bid bid = bids.get(i);
            int sequence = totalBids - i;
            String bidderLabel = "Paddle #" + (bid.getUser().getUserId() % 900 + 100);
            bidHistory.add(new SellerAuctionBidRecordResponse(
                    sequence,
                    bidderLabel,
                    bid.getBidAmount(),
                    bid.getBidTime(),
                    "VERIFIED"
            ));
        }

        SellerAuctionResponse response = buildAuctionResponse(auction, productImagesMap, bidStatsMap, depositCountsMap,
                userId == null ? null : bidHistory);
        if (userId == null) {
            response.setReservePrice(null);
            response.setWinnerId(null);
            response.setSettlementStatus(null);
            response.setRejectReason(null);
            response.setCancelEvidence(null);
            response.setCancelReason(null);
        }
        return response;
    }

    @Override
    @Transactional
    public SellerAuctionResponse updateAuction(Long userId, Long auctionId, UpdateAuctionRequest request) {
        verifySellerRole();
        if (request == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Request body is required");
        }

        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));

        Long currentProductId = auction.getProduct().getProductId();
        if (auctionRepository.countInventoryByProductAndUser(currentProductId, userId) == 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not the auction owner or insufficient permissions");
        }

        // Chỉ cho phép sửa khi DRAFT, đang chờ duyệt, bị từ chối hoặc (SCHEDULED và chưa bắt đầu)
        String currentStatus = auction.getStatus();
        if (!Set.of("DRAFT", PENDING_REVIEW, "REJECTED", "SCHEDULED").contains(currentStatus)) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction has started/ended and cannot be updated (current status: " + currentStatus + ")");
        }
        OffsetDateTime now = OffsetDateTime.now();
        if ("SCHEDULED".equals(currentStatus) && auction.getStartTime().isBefore(now)) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction has already started and cannot be updated");
        }
        if (Boolean.FALSE.equals(request.extendedBidding())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Extended bidding is mandatory and cannot be disabled");
        }

        // Cập nhật sản phẩm nếu có yêu cầu đổi
        Long newProductId = resolveProductId(request.productId(), request.items());
        if (newProductId != null && !Objects.equals(newProductId, currentProductId)) {
            Product newProduct = productRepository.findById(newProductId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "New product not found"));
            if (auctionRepository.countInventoryByProductAndUser(newProductId, userId) == 0) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Seller permission denied: New product does not belong to your inventory");
            }
            requireApprovedProduct(newProduct);
            if (auctionRepository.countActiveOrScheduledByProductIdExcluding(newProductId, auctionId) > 0) {
                throw new ApiException(HttpStatus.CONFLICT, "New product already has an active or scheduled auction");
            }
            auction.setProduct(newProduct);
        }

        // Giá khởi điểm luôn theo giá seller nhập ở inventory, cả khi đổi sản phẩm hoặc đã sửa giá sản phẩm
        BigDecimal startingPrice = startingPriceOf(auction.getProduct());
        auction.setStartPrice(startingPrice);
        auction.setBidIncrement(BidIncrements.of(auction, startingPrice));

        if (request.startTime() != null) {
            auction.setStartTime(request.startTime());
        }
        if (request.endTime() != null) {
            auction.setEndTime(request.endTime());
        }
        if (!auction.getEndTime().isAfter(auction.getStartTime())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "End time must be after start time");
        }

        if (request.status() != null && !request.status().isBlank()) {
            String newStatus = request.status().trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_CREATE_STATUSES.contains(newStatus)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Auction status can only be updated to DRAFT or SCHEDULED");
            }
            if ("SCHEDULED".equals(newStatus) && auction.getStartTime().isBefore(now)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Start time must be in the future for scheduled auctions");
            }
            if ("SCHEDULED".equals(newStatus)
                    && auctionRepository.countActiveOrScheduledByProductIdExcluding(auction.getProduct().getProductId(), auctionId) > 0) {
                throw new ApiException(HttpStatus.CONFLICT, "Product already has an active or scheduled auction");
            }
            auction.setStatus("SCHEDULED".equals(newStatus) ? PENDING_REVIEW : newStatus);
        } else if ("SCHEDULED".equals(currentStatus)) {
            auction.setStatus(PENDING_REVIEW); // đã duyệt mà sửa nội dung thì phải duyệt lại
        }
        // submitted_at = lần gửi duyệt gần nhất: gửi lại sau khi bị từ chối / sửa phiên đã duyệt / chuyển từ nháp thì tính lại từ bây giờ.
        // Sửa phiên đang chờ duyệt mà không gửi lại thì giữ nguyên để seller không tự đẩy mình lên đầu hàng; về nháp thì rời hàng chờ.
        if (PENDING_REVIEW.equals(auction.getStatus())) {
            if (!PENDING_REVIEW.equals(currentStatus) || auction.getSubmittedAt() == null) {
                auction.setSubmittedAt(now);
            }
        } else if ("DRAFT".equals(auction.getStatus())) {
            auction.setSubmittedAt(null);
        }
        if (!"REJECTED".equals(auction.getStatus())) {
            auction.setRejectReason(null);
            auction.setReviewedBy(null);
            auction.setReviewedAt(null);
        }

        if (request.buyNowPrice() != null) {
            if (request.buyNowPrice().compareTo(BigDecimal.ZERO) > 0) {
                if (request.buyNowPrice().compareTo(auction.getStartPrice()) <= 0) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Buy now price must be higher than starting price");
                }
                auction.setSpotPrice(request.buyNowPrice());
            } else {
                auction.setSpotPrice(null);
            }
        }

        if (request.reservePrice() != null) {
            if (request.reservePrice().compareTo(BigDecimal.ZERO) > 0) {
                if (request.reservePrice().compareTo(auction.getStartPrice()) < 0) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Reserve price must be greater than or equal to starting price");
                }
                auction.setReservePrice(request.reservePrice());
            } else {
                auction.setReservePrice(null);
            }
        }

        // Giá sản phẩm có thể đã đổi nên kiểm tra lại cả giá mua ngay và giá sàn đang lưu
        if (auction.getSpotPrice() != null && auction.getSpotPrice().compareTo(startingPrice) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Buy now price must be higher than starting price");
        }
        if (auction.getReservePrice() != null && auction.getReservePrice().compareTo(startingPrice) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reserve price must be greater than or equal to starting price");
        }

        if (request.extendedBidding() != null) {
            auction.setExtendedBidding(request.extendedBidding());
        }

        if (request.description() != null) {
            String desc = request.description().trim();
            auction.setDescription(desc.isEmpty() ? null : desc);
        }

        Auction updated = auctionRepository.save(auction);
        Map<Long, List<String>> productImagesMap = loadProductImages(List.of(updated.getProduct().getProductId()));
        return buildAuctionResponse(updated, productImagesMap, Collections.emptyMap(), Collections.emptyMap(), null);
    }

    @Override
    @Transactional
    public SellerAuctionResponse cancelAuction(Long userId, Long auctionId, String reason, List<String> evidence) {
        verifySellerRole();
        String cancelReason = requireCancelReason(reason);
        List<String> cancelEvidence = normalizeEvidence(evidence);
        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));

        Long productId = auction.getProduct().getProductId();
        if (auctionRepository.countInventoryByProductAndUser(productId, userId) == 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not the auction owner or insufficient permissions");
        }

        String status = auction.getStatus();
        if ("CANCELLED".equals(status)) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction has already been cancelled");
        }
        if ("ENDED".equals(status) || "UNSOLD".equals(status)) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction has already ended and cannot be cancelled");
        }
        if ("ACTIVE".equals(status)) {
            List<Bid> bids = auctionRepository.findValidBidsForAuction(auctionId);
            if (!bids.isEmpty()) {
                throw new ApiException(HttpStatus.CONFLICT, "Auction is currently active with bids and cannot be cancelled by seller");
            }
        }

        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        auction.setStatus("CANCELLED");
        auction.setCancelReason(cancelReason);
        auction.setCancelEvidence(cancelEvidence == null ? null : json.writeValueAsString(cancelEvidence));
        auction.setCancelledBy(userId);
        auction.setCancelledAt(now);
        Auction cancelled = auctionRepository.save(auction);
        // BR-STA-05: cùng transaction với việc đổi trạng thái, rollback thì audit cũng mất.
        auditService.record(userId, AuditAction.AUCTION_CANCELLED, AUDIT_TARGET_AUCTION,
                PublicId.format(PublicId.AUCTION, auctionId), cancelReason, cancelEvidence,
                Map.of("status", status), Map.of("status", "CANCELLED", "cancelled_at", now.toString()));
        eventPublisher.publishEvent(new AuctionChangedEvent(auctionId));
        Map<Long, List<String>> productImagesMap = loadProductImages(List.of(productId));
        return buildAuctionResponse(cancelled, productImagesMap, Collections.emptyMap(), Collections.emptyMap(), null);
    }

    // ------------------------------------------------- Helper methods

    /** reason bắt buộc, 1–500 ký tự sau khi trim (BR-STA-05). */
    private static String requireCancelReason(String reason) {
        String r = reason == null ? "" : reason.trim();
        if (r.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reason is required");
        }
        if (r.length() > MAX_CANCEL_REASON_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reason must be at most " + MAX_CANCEL_REASON_LENGTH + " characters");
        }
        return r;
    }

    /** evidence tuỳ chọn: tối đa 10 URL http/https, mỗi URL ≤ 2048 ký tự. Rỗng => null. */
    private static List<String> normalizeEvidence(List<String> evidence) {
        if (evidence == null || evidence.isEmpty()) {
            return null;
        }
        if (evidence.size() > MAX_CANCEL_EVIDENCE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "At most " + MAX_CANCEL_EVIDENCE + " evidence items are allowed");
        }
        List<String> urls = new ArrayList<>(evidence.size());
        for (String item : evidence) {
            String url = item == null ? "" : item.trim();
            String lower = url.toLowerCase(Locale.ROOT);
            if (url.length() > MAX_EVIDENCE_URL_LENGTH || !(lower.startsWith("http://") || lower.startsWith("https://"))) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid evidence URL");
            }
            urls.add(url);
        }
        return urls;
    }

    /** 409 nếu sản phẩm chưa APPROVED (BR-MOD-01) — áp cho luồng tạo/đổi sản phẩm của phiên đấu giá (luồng cũ). */
    private static void requireApprovedProduct(Product product) {
        if (!product.isApproved()) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has not been approved yet and cannot be auctioned");
        }
    }

    /** Giá khởi điểm = giá seller nhập khi thêm sản phẩm vào inventory. */
    private static BigDecimal startingPriceOf(Product product) {
        BigDecimal price = product.getPrice();
        if (price == null || price.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Product price must be greater than 0");
        }
        return price;
    }

    private static boolean isStaffOrAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().map(a -> a.getAuthority().toUpperCase(java.util.Locale.ROOT))
                .anyMatch(r -> r.equals("ROLE_STAFF") || r.equals("STAFF") || r.equals("ROLE_ADMIN") || r.equals("ADMIN"));
    }

    private void verifySellerRole() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        boolean hasSeller = auth.getAuthorities().stream().anyMatch(a -> {
            String role = a.getAuthority();
            return "ROLE_SELLER".equalsIgnoreCase(role)
                    || "SELLER".equalsIgnoreCase(role)
                    || "ROLE_ADMIN".equalsIgnoreCase(role)
                    || "ADMIN".equalsIgnoreCase(role);
        });
        if (!hasSeller) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Seller permission denied");
        }
    }

    private Long resolveProductId(String rawId, List<CreateAuctionRequest.AuctionItemPayload> items) {
        if (rawId != null && !rawId.isBlank()) {
            String clean = rawId.replaceAll("(?i)^PRD-?", "").trim();
            try {
                return Long.parseLong(clean);
            } catch (NumberFormatException ignored) {}
        }
        if (items != null && !items.isEmpty()) {
            String itemProductId = items.get(0).productId();
            if (itemProductId != null && !itemProductId.isBlank()) {
                String clean = itemProductId.replaceAll("(?i)^PRD-?", "").trim();
                try {
                    return Long.parseLong(clean);
                } catch (NumberFormatException ignored) {}
            }
        }
        return null;
    }

    private String resolveStatusFilter(String tab, String status) {
        if (tab != null && !tab.isBlank()) {
            String normalizedTab = tab.trim().toUpperCase(Locale.ROOT);
            return switch (normalizedTab) {
                case "LIVE" -> "ACTIVE";
                case "UPCOMING" -> "SCHEDULED";
                case "DRAFT" -> "DRAFT";
                case "PENDING_REVIEW" -> PENDING_REVIEW;
                case "REJECTED" -> "REJECTED";
                case "ENDED" -> "ENDED";
                case "UNSOLD" -> "UNSOLD";
                case "CANCELLED" -> "CANCELLED";
                case "ALL" -> "";
                default -> "";
            };
        }
        if (status != null && !status.isBlank()) {
            String normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
            return VALID_AUCTION_STATUSES.contains(normalizedStatus) ? normalizedStatus : "";
        }
        return "";
    }

    private Sort parseSort(String sort) {
        if ("UPCOMING_TIME".equalsIgnoreCase(sort)) {
            return Sort.by(Sort.Direction.ASC, "startTime").and(Sort.by(Sort.Direction.DESC, "auctionId"));
        }
        // Mặc định hoặc ADDED_TIME: mới tạo trước
        return Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "auctionId"));
    }

    private long parseExactAuctionId(String search) {
        if (search == null || search.isBlank()) {
            return 0L;
        }
        String clean = search.replaceAll("(?i)^AUC-?", "").trim();
        try {
            return Long.parseLong(clean);
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static String likePattern(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return "%";
        }
        String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    private Map<Long, List<String>> loadProductImages(List<Long> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<ProductImage> images = productImageRepository.findByProductIds(productIds);
        Map<Long, List<String>> result = new HashMap<>();
        for (ProductImage img : images) {
            Long pid = img.getProduct().getProductId();
            result.computeIfAbsent(pid, k -> new ArrayList<>()).add(img.getImageUrl());
        }
        return result;
    }

    private SellerAuctionResponse buildAuctionResponse(
            Auction a,
            Map<Long, List<String>> imagesMap,
            Map<Long, AuctionBidStatView> bidStatsMap,
            Map<Long, Long> depositCountsMap,
            List<SellerAuctionBidRecordResponse> bidHistory) {

        Product p = a.getProduct();
        Category c = p.getCategory();
        List<String> images = imagesMap.getOrDefault(p.getProductId(), Collections.emptyList());
        String primaryImage = images.isEmpty() ? null : images.get(0);

        AuctionBidStatView stat = bidStatsMap.get(a.getAuctionId());
        int bidCount = stat != null ? (int) stat.getBidCount() : 0;
        int bidderCount = stat != null ? (int) stat.getBidderCount() : 0;
        BigDecimal highestBid = stat != null ? stat.getHighestBid() : null;

        long depositCount = depositCountsMap.getOrDefault(a.getAuctionId(), 0L);

        // Estimate range: estimate_low = start_price (hoặc giá sản phẩm); estimate_high = spot_price hoặc estimate_low * 1.35
        BigDecimal estimateLow = a.getStartPrice() != null ? a.getStartPrice() : p.getPrice();
        BigDecimal estimateHigh = a.getSpotPrice() != null
                ? a.getSpotPrice()
                : estimateLow.multiply(BigDecimal.valueOf(1.35)).setScale(0, RoundingMode.HALF_UP);

        BigDecimal currentBid = null;
        if ("ACTIVE".equals(a.getStatus())) {
            currentBid = highestBid != null ? highestBid : a.getStartPrice();
        } else if ("ENDED".equals(a.getStatus())) {
            currentBid = a.getHammerPrice() != null ? a.getHammerPrice() : highestBid;
        }

        String settlementStatus = a.getSettlementStatus();
        if (settlementStatus == null && "ENDED".equals(a.getStatus())) {
            settlementStatus = a.getWinnerId() != null ? "AWAITING_PAYMENT" : null;
        }

        return SellerAuctionResponse.builder()
                .auctionId(String.valueOf(a.getAuctionId()))
                .productId(String.valueOf(p.getProductId()))
                .productName(p.getProductName())
                .category(c != null ? c.getCategoryName() : "General")
                .brand(p.getProductBranch() != null ? p.getProductBranch() : "")
                .location(null)
                .lotCount(1)
                .items(List.of(new SellerAuctionItemResponse(String.valueOf(p.getProductId()), 1)))
                .format("TIMED")
                .serviceType(a.isPremium() ? "PREMIUM" : "ONLINE")
                .imageUrl(primaryImage)
                .imageUrls(images)
                .status(a.getStatus())
                .startTime(a.getStartTime())
                .endTime(a.getEndTime())
                .createdAt(a.getCreatedAt())
                .currentBid(currentBid)
                .bidCount(bidCount)
                .bidderCount(bidderCount)
                .estimateLow(estimateLow)
                .estimateHigh(estimateHigh)
                .startingPrice(a.getStartPrice())
                .bidIncrement(BidIncrements.of(a, currentBid != null ? currentBid : a.getStartPrice()))
                .buyNowPrice(a.getSpotPrice())
                // The bidding engine enforces anti-sniping for historical auctions too.
                .extendedBidding(true)
                .reservePrice(a.getReservePrice())
                .description(a.getDescription() != null && !a.getDescription().isBlank() ? a.getDescription() : p.getDescription())
                .bidHistory(bidHistory)
                .preRegistered((int) depositCount)
                .hammerPrice(a.getHammerPrice())
                .settlementStatus(settlementStatus)
                .winnerId(a.getWinnerId())
                .awaitingSellerData(a.getWinnerId() != null && a.isAwaitingSellerData())
                .paymentDueAt(a.getWinnerId() != null && paymentClock != null ? paymentClock.dueAt(a.paymentClockStart()) : null)
                .rejectReason(a.getRejectReason())
                .cancelReason(a.getCancelReason())
                .cancelEvidence(a.getCancelEvidence() == null ? null
                        : json.readValue(a.getCancelEvidence(), new TypeReference<List<String>>() { }))
                .cancelledAt(a.getCancelledAt())
                .build();
    }
}
