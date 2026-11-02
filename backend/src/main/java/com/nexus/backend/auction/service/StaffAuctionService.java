package com.nexus.backend.auction.service;

import com.nexus.backend.auction.dto.response.AuctionReviewDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewDetailResponse.SellerSummary;
import com.nexus.backend.auction.dto.response.AuctionReviewListResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewSummaryResponse;
import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.event.AuctionApprovedEvent;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.auction.repository.AuctionRepository.ProductSellerContactView;
import com.nexus.backend.auction.repository.AuctionRepository.ProductSellerView;
import com.nexus.backend.auction.repository.AuctionRepository.StatusCountView;
import com.nexus.backend.auth.repository.UserRatingRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.DepositAmounts;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.user.entity.UserRating;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Kiểm duyệt đấu giá: PENDING_REVIEW -> SCHEDULED (duyệt) hoặc REJECTED (từ chối kèm lý do).
 * Quyền truy cập khai báo ở SecurityConfig. Chỉ duyệt được khi giờ bắt đầu còn ở tương lai; phiên đã quá giờ thì Staff từ chối để seller đặt lịch lại.
 */
@Service
public class StaffAuctionService {

    private static final String PENDING_REVIEW = "PENDING_REVIEW";
    private static final String REJECTED = "REJECTED";
    private static final String CANCELLED = "CANCELLED";
    private static final int MAX_PAGE_SIZE = 100;

    private final AuctionRepository auctionRepository;
    private final ProductImageRepository productImageRepository;
    private final UserRatingRepository userRatingRepository;
    private final ApplicationEventPublisher eventPublisher;

    public StaffAuctionService(AuctionRepository auctionRepository, ProductImageRepository productImageRepository,
                               UserRatingRepository userRatingRepository, ApplicationEventPublisher eventPublisher) {
        this.auctionRepository = auctionRepository;
        this.productImageRepository = productImageRepository;
        this.userRatingRepository = userRatingRepository;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Chi tiết một phiên (mọi trạng thái) cho màn hình duyệt: các trường của danh sách cộng bước giá, tiền cọc, tóm tắt seller.
     * Chỉ đọc: không đổi trạng thái/trường duyệt và không ghi lượt xem (auction_view) dù Staff mở bao nhiêu lần.
     */
    @Transactional(readOnly = true)
    public AuctionReviewDetailResponse get(Long auctionId) {
        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        Long productId = auction.getProduct().getProductId();
        List<Long> productIds = List.of(productId);
        AuctionReviewResponse base = toResponse(auction, loadImages(productIds), loadSellers(productIds));
        return new AuctionReviewDetailResponse(
                base.auctionId(), base.productName(), base.category(), base.brand(), base.sellerName(),
                base.description(), base.imageUrls(), base.startingPrice(), base.buyNowPrice(), base.reservePrice(),
                base.startTime(), base.endTime(), base.createdAt(), base.status(), base.rejectReason(), base.reviewedAt(),
                BidIncrements.of(auction.getStartPrice()),
                DepositAmounts.of(auction.getStartPrice()),
                loadSellerSummary(productId));
    }

    /**
     * Seller = chủ kho có user id thấp nhất của sản phẩm (cùng quy ước với thông báo duyệt). Không có thì trả null.
     * total_auctions đếm mọi phiên của seller ở mọi trạng thái, gồm cả phiên đang xem; cancelled_auctions đếm status CANCELLED
     * (hệ thống không phân biệt ai huỷ). Chưa có dòng user_rating thì rating_score null, rating_count 0.
     */
    private SellerSummary loadSellerSummary(Long productId) {
        List<ProductSellerContactView> contacts = auctionRepository.findSellerContacts(productId);
        if (contacts.isEmpty()) {
            return null;
        }
        ProductSellerContactView seller = contacts.get(0);
        long total = 0;
        long cancelled = 0;
        for (StatusCountView row : auctionRepository.countAuctionsByStatusForSeller(seller.getSellerId())) {
            total += row.getCount();
            if (CANCELLED.equals(row.getStatus())) {
                cancelled += row.getCount();
            }
        }
        UserRating rating = userRatingRepository.findById(seller.getSellerId()).orElse(null);
        return new SellerSummary(
                PublicId.format(PublicId.USER, seller.getSellerId()),
                seller.getSellerName(),
                rating == null ? null : rating.getAvgScore(),
                rating == null || rating.getReviewCount() == null ? 0 : rating.getReviewCount(),
                total,
                cancelled);
    }

    @Transactional(readOnly = true)
    public AuctionReviewListResponse list(String status, int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid page or size (page >= 1, 1 <= size <= " + MAX_PAGE_SIZE + ")");
        }
        String filter = status == null || status.isBlank() ? PENDING_REVIEW : status.trim().toUpperCase(Locale.ROOT);
        if (!PENDING_REVIEW.equals(filter) && !REJECTED.equals(filter)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Status must be PENDING_REVIEW or REJECTED");
        }
        // Chờ duyệt: phiên gửi sớm nhất lên trước; đã từ chối: mới xử lý lên trước
        Sort sort = PENDING_REVIEW.equals(filter)
                ? Sort.by(Sort.Direction.ASC, "createdAt", "auctionId")
                : Sort.by(Sort.Direction.DESC, "reviewedAt", "auctionId");
        Page<Auction> result = auctionRepository.findForReview(filter, PageRequest.of(page - 1, size, sort));

        List<Long> productIds = result.getContent().stream().map(a -> a.getProduct().getProductId()).distinct().toList();
        Map<Long, List<String>> images = loadImages(productIds);
        Map<Long, String> sellers = loadSellers(productIds);
        List<AuctionReviewResponse> data = result.getContent().stream().map(a -> toResponse(a, images, sellers)).toList();
        return new AuctionReviewListResponse(data, PaginationResponse.of(page, size, result.getTotalElements()));
    }

    @Transactional(readOnly = true)
    public AuctionReviewSummaryResponse summary() {
        OffsetDateTime startOfDay = OffsetDateTime.now().truncatedTo(ChronoUnit.DAYS);
        return new AuctionReviewSummaryResponse(
                auctionRepository.countByStatus(PENDING_REVIEW),
                auctionRepository.countApprovedSince(startOfDay),
                auctionRepository.countRejectedSince(startOfDay));
    }

    @Transactional
    public AuctionReviewResponse approve(Long reviewerId, Long auctionId) {
        Auction auction = pendingAuction(reviewerId, auctionId);
        OffsetDateTime now = OffsetDateTime.now();
        // Giờ bắt đầu phải còn ở tương lai (phiên đã hết hạn cũng đã quá giờ bắt đầu nên bị chặn ở đây)
        if (!auction.getStartTime().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction start time has already passed; reject it so the seller can reschedule");
        }
        if (auctionRepository.countActiveOrScheduledByProductIdExcluding(auction.getProduct().getProductId(), auctionId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product already has an active or scheduled auction");
        }
        auction.setStatus("SCHEDULED");
        auction.setRejectReason(null);
        AuctionReviewResponse response = saveReview(auction, reviewerId, now);
        publishApproved(auction, reviewerId, now);
        return response;
    }

    /** Phát AuctionApproved; listener chỉ chạy sau khi transaction commit nên gom sẵn dữ liệu thuần, không dùng entity lazy ngoài transaction. */
    private void publishApproved(Auction auction, Long reviewerId, OffsetDateTime decidedAt) {
        Product p = auction.getProduct();
        List<ProductSellerContactView> contacts = auctionRepository.findSellerContacts(p.getProductId());
        ProductSellerContactView seller = contacts.isEmpty() ? null : contacts.get(0);
        eventPublisher.publishEvent(new AuctionApprovedEvent(
                auction.getAuctionId(), reviewerId, decidedAt, auction.getProduct().getProductName(), auction.getStartTime(),
                seller == null ? null : seller.getSellerId(),
                seller == null ? null : seller.getSellerName(),
                seller == null ? null : seller.getSellerMail()));
    }

    @Transactional
    public AuctionReviewResponse reject(Long reviewerId, Long auctionId, String reason) {
        Auction auction = pendingAuction(reviewerId, auctionId);
        auction.setStatus(REJECTED);
        auction.setRejectReason(reason.trim());
        return saveReview(auction, reviewerId, OffsetDateTime.now());
    }

    /** Khoá dòng để 2 Staff không xử lý cùng lúc một phiên. */
    private Auction pendingAuction(Long reviewerId, Long auctionId) {
        Auction auction = auctionRepository.findByIdForUpdate(auctionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction not found"));
        if (!PENDING_REVIEW.equals(auction.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Auction is not waiting for review (current status: " + auction.getStatus() + ")");
        }
        if (auctionRepository.countInventoryByProductAndUser(auction.getProduct().getProductId(), reviewerId) > 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You cannot review your own auction");
        }
        return auction;
    }

    private AuctionReviewResponse saveReview(Auction auction, Long reviewerId, OffsetDateTime now) {
        auction.setReviewedBy(reviewerId);
        auction.setReviewedAt(now);
        Auction saved = auctionRepository.save(auction);
        List<Long> productIds = List.of(saved.getProduct().getProductId());
        return toResponse(saved, loadImages(productIds), loadSellers(productIds));
    }

    private Map<Long, List<String>> loadImages(List<Long> productIds) {
        if (productIds.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, List<String>> images = new HashMap<>();
        for (ProductImage image : productImageRepository.findByProductIds(productIds)) {
            images.computeIfAbsent(image.getProduct().getProductId(), k -> new ArrayList<>()).add(image.getImageUrl());
        }
        return images;
    }

    private Map<Long, String> loadSellers(List<Long> productIds) {
        if (productIds.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, String> sellers = new HashMap<>();
        for (ProductSellerView view : auctionRepository.findSellerNames(productIds)) {
            sellers.putIfAbsent(view.getProductId(), view.getSellerName());
        }
        return sellers;
    }

    private static AuctionReviewResponse toResponse(Auction a, Map<Long, List<String>> images, Map<Long, String> sellers) {
        Product p = a.getProduct();
        String description = a.getDescription() != null && !a.getDescription().isBlank() ? a.getDescription() : p.getDescription();
        return new AuctionReviewResponse(
                String.valueOf(a.getAuctionId()),
                p.getProductName(),
                p.getCategory() != null ? p.getCategory().getCategoryName() : null,
                p.getProductBranch(),
                sellers.get(p.getProductId()),
                description,
                images.getOrDefault(p.getProductId(), Collections.emptyList()),
                a.getStartPrice(),
                a.getSpotPrice(),
                a.getReservePrice(),
                a.getStartTime(),
                a.getEndTime(),
                a.getCreatedAt(),
                a.getStatus(),
                a.getRejectReason(),
                a.getReviewedAt());
    }
}
