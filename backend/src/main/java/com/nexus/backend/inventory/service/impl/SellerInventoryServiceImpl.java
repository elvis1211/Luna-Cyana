package com.nexus.backend.inventory.service.impl;

import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.category.repository.CategoryRepository;
import com.nexus.backend.product.service.PackedMeasurements;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.FieldIssue;
import com.nexus.backend.common.exception.FieldValidationException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.inventory.entity.Warehouse;
import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.DeleteProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductsResponse;
import com.nexus.backend.inventory.dto.response.SubmitReviewResponse;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.inventory.repository.WarehouseRepository;
import com.nexus.backend.inventory.service.SellerInventoryService;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductImageRepository.PrimaryImageView;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.enums.SalesChannel;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.repository.ProductRevisionRepository;
import com.nexus.backend.product.service.ProductImageService;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class SellerInventoryServiceImpl implements SellerInventoryService {

    private static final Set<String> PRODUCT_STATUSES = Set.of("DRAFT", "ACTIVE", "INACTIVE");
    /** Phiên đấu giá còn "sống": sắp diễn ra hoặc đang diễn ra -> has_active_auction = true. */
    private static final List<String> LIVE_AUCTION_STATUSES = List.of("PENDING_REVIEW", "SCHEDULED", "ACTIVE");
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final String SORT_CREATED_AT = "createdAt";
    private static final String SORT_PRICE = "price";
    private static final String SORT_QUANTITY = "quantity";
    private static final String INITIAL_STATUS = "ACTIVE";
    private static final int DESCRIPTION_MIN = 25;
    /** BR-INV-03 v0.8: mô tả 25 đến 2.000 ký tự, áp dụng cho cả Kho bán trực tiếp và Kho ký gửi */
    private static final int DESCRIPTION_MAX = 2000;
    private static final String PRODUCT_REF_TYPE = "PRODUCT";
    private static final String REVISION_REF_TYPE = "PRODUCT_REVISION";

    @org.springframework.beans.factory.annotation.Autowired
    private com.nexus.backend.category.service.CategoryBrandService categoryBrands;

    /** Thương hiệu chỉ được chọn trong danh sách của danh mục hoặc "Khác" (V50); unit test dựng tay không có bean thì giữ như cũ */
    private String brandFor(Category category, String requested, String current) {
        return categoryBrands == null ? blankToNull(requested) : categoryBrands.normalize(category.getCategoryId(), requested, current);
    }

    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final InventoryRepository inventoryRepository;
    private final WarehouseRepository warehouseRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final ProductRevisionRepository productRevisionRepository;

    /** BR-REP-02: chặn thao tác mới khi điểm uy tín ở mức Hạn chế/Khoá (null trong unit test dựng tay) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;
    private final ProductImageService productImageService;
    private final StaffTaskService staffTaskService;
    private final ObjectMapper json;

    public SellerInventoryServiceImpl(ProductRepository productRepository,
                                      ProductImageRepository productImageRepository,
                                      InventoryRepository inventoryRepository,
                                      WarehouseRepository warehouseRepository,
                                      CategoryRepository categoryRepository,
                                      UserRepository userRepository,
                                      ProductRevisionRepository productRevisionRepository,
                                      ProductImageService productImageService,
                                      StaffTaskService staffTaskService,
                                      ObjectMapper json) {
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.inventoryRepository = inventoryRepository;
        this.warehouseRepository = warehouseRepository;
        this.categoryRepository = categoryRepository;
        this.userRepository = userRepository;
        this.productRevisionRepository = productRevisionRepository;
        this.productImageService = productImageService;
        this.staffTaskService = staffTaskService;
        this.json = json;
    }

    // ------------------------------------------------- Act-01 / Act-02 / Act-05

    @Override
    @Transactional(readOnly = true)
    public MyProductsResponse listMyProducts(Long userId, String keyword, String categoryId, String status,
                                             String salesChannel, String reviewStatus,
                                             String sortBy, String order, int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw badRequest("Invalid page or size (page >= 1, 1 <= size <= " + MAX_PAGE_SIZE + ")");
        }
        if (keyword != null && keyword.length() > MAX_KEYWORD_LENGTH) {
            throw badRequest("Keyword is too long");
        }
        String sortKey = parseSortBy(sortBy);
        Sort.Direction direction = parseDirection(order);
        String statusFilter = parseStatus(status);
        long categoryFilter = parseCategoryId(categoryId);
        SalesChannel channelFilter = parseSalesChannel(salesChannel);
        ReviewStatus reviewFilter = parseReviewStatus(reviewStatus);
        // Không lọc -> truyền đủ mọi giá trị enum kèm cờ false (tập rỗng/null làm PostgreSQL không suy được kiểu).
        boolean filterChannel = channelFilter != null;
        boolean filterReview = reviewFilter != null;
        List<SalesChannel> channels = filterChannel ? List.of(channelFilter) : List.of(SalesChannel.values());
        List<ReviewStatus> reviews = filterReview ? List.of(reviewFilter) : List.of(ReviewStatus.values());
        String pattern = likePattern(keyword);

        // Mặc định mới nhất trước. productId làm khoá phụ để phân trang ổn định khi trùng giá trị sắp xếp.
        Page<Product> result;
        if (SORT_QUANTITY.equals(sortKey)) {
            // Tồn kho nằm ở bảng inventory (tổng theo seller) nên sắp ở query chứ không qua Sort của Pageable.
            PageRequest unsorted = PageRequest.of(page - 1, size);
            result = direction == Sort.Direction.ASC
                    ? productRepository.searchSellerProductsByQuantityAsc(userId, pattern, categoryFilter, statusFilter,
                            filterChannel, channels, filterReview, reviews, unsorted)
                    : productRepository.searchSellerProductsByQuantityDesc(userId, pattern, categoryFilter, statusFilter,
                            filterChannel, channels, filterReview, reviews, unsorted);
        } else {
            Sort sort = Sort.by(direction, sortKey).and(Sort.by(direction, "productId"));
            result = productRepository.searchSellerProducts(userId, pattern, categoryFilter, statusFilter,
                    filterChannel, channels, filterReview, reviews, PageRequest.of(page - 1, size, sort));
        }

        List<Long> ids = result.getContent().stream().map(Product::getProductId).toList();
        Map<Long, String> primaryImages = new HashMap<>();
        Set<Long> inAuction = Set.of();
        Map<Long, Integer> quantities = new HashMap<>();
        if (!ids.isEmpty()) {
            for (Inventory row : inventoryRepository.findByUserUserIdAndProductProductIdIn(userId, ids)) {
                quantities.merge(row.getProduct().getProductId(),
                        row.getTotalQuantity() == null ? 0 : row.getTotalQuantity(), Integer::sum);
            }
            for (PrimaryImageView image : productImageRepository.findPrimaryImages(ids)) {
                primaryImages.putIfAbsent(image.getProductId(), image.getImageUrl()); // dòng đầu (display_order nhỏ nhất) thắng
            }
            inAuction = Set.copyOf(productRepository.findProductIdsWithAuctionStatus(ids, LIVE_AUCTION_STATUSES));
        }

        Set<Long> liveAuctionProducts = inAuction;
        List<MyProductResponse> items = result.getContent().stream()
                .map(p -> new MyProductResponse(
                        String.valueOf(p.getProductId()),
                        p.getProductName(),
                        p.getCategory().getCategoryName(),
                        p.getPrice(),
                        primaryImages.get(p.getProductId()),
                        p.getStatus(),
                        liveAuctionProducts.contains(p.getProductId()),
                        p.getCreatedAt(),
                        p.getReviewStatus() == null ? null : p.getReviewStatus().name(),
                        p.getRejectReason(),
                        p.getSalesChannel() == null ? null : p.getSalesChannel().name(),
                        quantities.getOrDefault(p.getProductId(), 0)))
                .toList();
        return new MyProductsResponse(page, size, result.getTotalElements(), items);
    }

    // ------------------------------------------------------------------ Act-03

    @Override
    @Transactional
    public CreateProductResponse addProduct(Long userId, CreateProductRequest request) {
        if (reputation != null) {
            reputation.requireNotRestricted(userId, com.nexus.backend.reputation.ReputationRole.SELLER, "list new products");
        }
        String description = requiredDescription(request.description());
        Long categoryId = PublicId.parse(PublicId.CATEGORY, request.categoryId());
        if (categoryId == null || categoryId < 1) {
            throw badRequest("Invalid categoryId");
        }
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
        if (!"ACTIVE".equalsIgnoreCase(category.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Category is inactive");
        }
        Warehouse warehouse = resolveWarehouse(request.warehouseId());

        Product product = new Product();
        product.setCategory(category);
        product.setProductName(request.productName().trim());
        product.setProductCondition(blankToNull(request.productCondition()));
        product.setProductBranch(brandFor(category, request.productBranch(), null));
        product.setDescription(description);
        product.setPrice(priceFor(request.salesChannel(), request.price(), null));
        product.setStatus(INITIAL_STATUS);
        product.setCreatedAt(OffsetDateTime.now());
        product.setReviewStatus(ReviewStatus.DRAFT); // AC-01: tạo mới luôn ở DRAFT
        product.setSalesChannel(request.salesChannel());
        product.setSerialNumber(blankToNull(request.serialNumber()));
        PackedMeasurements.merge(product,request.shippingWeightGrams(),request.shippingLengthCm(),request.shippingWidthCm(),request.shippingHeightCm()).apply(product);
        product = productRepository.save(product);

        String imageUrl = blankToNull(request.imageUrl());
        if (imageUrl != null) {
            ProductImage image = new ProductImage();
            image.setProduct(product);
            image.setImageUrl(imageUrl);
            image.setIsPrimary(true);
            image.setDisplayOrder(1);
            productImageRepository.save(image);
        }

        Inventory inventory = new Inventory();
        inventory.setUser(userRepository.getReferenceById(userId));
        inventory.setWarehouse(warehouse);
        inventory.setProduct(product);
        String sku = blankToNull(request.sku());
        inventory.setSku(sku != null ? sku : "SKU-" + product.getProductId());
        inventory.setTotalQuantity(request.totalQuantity());
        inventory.setReservedQuantity(0);
        inventory.setUnavailableQuantity(0);
        inventory = inventoryRepository.save(inventory);

        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, category.getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(inventory.getInventoryId()),
                warehouse.getWarehouseId(),
                inventory.getSku(),
                inventory.getTotalQuantity(),
                imageUrl,
                enumName(product.getSalesChannel()),
                enumName(product.getReviewStatus()),
                product.getRejectReason(),
                product.getSerialNumber(),
                null);
    }

    // ------------------------------------------------------------------ Sửa sản phẩm

    @Override
    @Transactional
    public CreateProductResponse updateProduct(Long userId, String productId, UpdateProductRequest request) {
        Long id = PublicId.parse(PublicId.PRODUCT, productId);
        if (id == null || id < 1) {
            throw badRequest("Invalid productId");
        }
        Product product = productRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        List<Inventory> mine = inventoryRepository.findByUserUserIdAndProductProductId(userId, id);
        if (mine.isEmpty()) {
            // Sản phẩm của seller khác trả 404 như không tồn tại (AC-04), không lộ việc sản phẩm có thật.
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        ReviewStatus review = product.getReviewStatus();
        if (review == ReviewStatus.PENDING_REVIEW) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is pending review and cannot be edited"); // AC-04
        }
        boolean parcelFillOnly=isParcelFillOnly(product,mine,request);
        // Only a reviewed fill of missing parcel metadata can bypass listing locks.
        if (!parcelFillOnly && !productRepository.findProductIdsWithAuctionStatus(List.of(id), LIVE_AUCTION_STATUSES).isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in an active auction and cannot be edited");
        }
        // v0.8 BR-MOD-04: hàng ký gửi có yêu cầu dịch vụ đang chạy thì khoá mọi chỉnh sửa; muốn sửa phải rút yêu cầu trước
        if (!parcelFillOnly && productRepository.hasActiveConsignment(id)) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has a consignment request in progress; withdraw it before editing");
        }
        // AC-09 / BR-INV-01: không chuyển sản phẩm giữa Kho Bày Bán và Kho Ký Gửi.
        SalesChannel requestedChannel = request.salesChannel();
        if (requestedChannel != null && product.getSalesChannel() != null && requestedChannel != product.getSalesChannel()) {
            throw new ApiException(HttpStatus.CONFLICT, "sales_channel cannot be changed after the product is created");
        }
        if (parcelFillOnly) {
            PackedMeasurements.merge(product,request.shippingWeightGrams(),request.shippingLengthCm(),request.shippingWidthCm(),request.shippingHeightCm()).requireComplete();
            // Preserve legacy metadata even when it predates current brand, image or description requirements.
            return createRevision(product,product.getCategory(),mine,request,product.getDescription(),null,product.getProductBranch());
        }
        String description = requiredDescription(request.description());

        Long categoryId = PublicId.parse(PublicId.CATEGORY, request.categoryId());
        if (categoryId == null || categoryId < 1) {
            throw badRequest("Invalid categoryId");
        }
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
        // Giữ nguyên danh mục cũ thì được, kể cả khi danh mục đó đã ngừng hoạt động
        if (!categoryId.equals(product.getCategory().getCategoryId()) && !"ACTIVE".equalsIgnoreCase(category.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Category is inactive");
        }

        // Sản phẩm có thể nằm ở nhiều kho: phần chênh lệch ghi vào dòng tồn kho đầu tiên
        Inventory first = mine.get(0);
        int otherQuantity = mine.stream().skip(1).mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity()).sum();
        int firstQuantity = request.totalQuantity() - otherQuantity;
        int reserved = first.getReservedQuantity() == null ? 0 : first.getReservedQuantity();
        if (firstQuantity < reserved) {
            throw new ApiException(HttpStatus.CONFLICT, "Quantity cannot be lower than reserved inventory");
        }

        String brand = brandFor(category, request.productBranch(), product.getProductBranch());
        if (review == ReviewStatus.APPROVED) {
            return updateApproved(product, category, mine, first, firstQuantity, request, description, brand);
        }

        // DRAFT hoặc REJECTED: sửa trực tiếp. REJECTED giữ nguyên trạng thái cho tới khi nộp lại.
        product.setCategory(category);
        product.setProductName(request.productName().trim());
        product.setProductCondition(blankToNull(request.productCondition()));
        product.setProductBranch(brand);
        product.setDescription(description);
        product.setPrice(priceFor(product.getSalesChannel() != null ? product.getSalesChannel() : requestedChannel,
                request.price(), product.getPrice()));
        product.setSerialNumber(blankToNull(request.serialNumber()));
        PackedMeasurements.merge(product,request.shippingWeightGrams(),request.shippingLengthCm(),request.shippingWidthCm(),request.shippingHeightCm()).apply(product);
        if (product.getSalesChannel() == null && requestedChannel != null) {
            product.setSalesChannel(requestedChannel); // sản phẩm tạo khi chưa có kênh: đặt một lần, sau đó không đổi
        }
        first.setTotalQuantity(firstQuantity);

        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, category.getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(first.getInventoryId()),
                first.getWarehouse().getWarehouseId(),
                first.getSku(),
                request.totalQuantity(),
                null,
                enumName(product.getSalesChannel()),
                enumName(product.getReviewStatus()),
                product.getRejectReason(),
                product.getSerialNumber(),
                null);
    }

    /**
     * Sửa sản phẩm đã APPROVED theo v0.8 (mục 3.4, BR-MOD-04):
     * <ul>
     *   <li>Giá và số lượng: áp dụng ngay, không cần duyệt. Đơn đã đặt giữ giá lúc đặt (order_product.unit_price).
     *       Số lượng không thấp hơn phần đang giữ cho đơn (đã kiểm ở trên). Có Serial thì số lượng phải bằng 1.</li>
     *   <li>Nội dung (tên, mô tả, danh mục, tình trạng, brand, serial, ảnh): tạo bản chỉnh sửa chờ REVIEW, bản cũ vẫn
     *       hiển thị cho tới khi bản mới được duyệt.</li>
     * </ul>
     */
    private CreateProductResponse updateApproved(Product product, Category category, List<Inventory> mine, Inventory first,
                                                 int firstQuantity, UpdateProductRequest request, String description, String brand) {
        Long id = product.getProductId();
        List<String> images = request.imageUrls() == null ? null : productImageService.validateRevisionImages(id, request.imageUrls());
        boolean imagesChanged = images != null && !images.equals(productImageService.currentImageUrls(id));
        var parcel=PackedMeasurements.merge(product,request.shippingWeightGrams(),request.shippingLengthCm(),request.shippingWidthCm(),request.shippingHeightCm());
        boolean contentChanged = !category.getCategoryId().equals(product.getCategory().getCategoryId())
                || !java.util.Objects.equals(request.productName().trim(), product.getProductName())
                || !java.util.Objects.equals(blankToNull(request.productCondition()), product.getProductCondition())
                || !java.util.Objects.equals(brand, product.getProductBranch())
                || !java.util.Objects.equals(description, product.getDescription())
                || !java.util.Objects.equals(blankToNull(request.serialNumber()), product.getSerialNumber())
                || imagesChanged
                || !parcel.equals(PackedMeasurements.of(product));
        if (contentChanged && !isParcelFillOnly(product,mine,request) && invalidDescription(description)) {
            throw new FieldValidationException("Product is not ready to be submitted for review", List.of(descriptionIssue()));
        }
        String serial = contentChanged ? blankToNull(request.serialNumber()) : product.getSerialNumber();
        if (serial != null && request.totalQuantity() != 1) {
            throw new FieldValidationException("Product is not ready to be submitted for review",
                    List.of(new FieldIssue("totalQuantity", "totalQuantity must be 1 when serialNumber is set")));
        }
        // Giá và số lượng: áp dụng ngay
        product.setPrice(priceFor(product.getSalesChannel(), request.price(), product.getPrice()));
        first.setTotalQuantity(firstQuantity);
        if (contentChanged) {
            parcel.requireComplete();
            return createRevision(product, category, mine, request, description, imagesChanged ? images : null, brand);
        }
        int liveQuantity = mine.stream().mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity()).sum();
        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, product.getCategory().getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(first.getInventoryId()),
                first.getWarehouse().getWarehouseId(),
                first.getSku(),
                liveQuantity,
                null,
                enumName(product.getSalesChannel()),
                enumName(product.getReviewStatus()),
                product.getRejectReason(),
                product.getSerialNumber(),
                null);
    }

    /**
     * Lưu bản sửa nội dung vào product_revision và mở task PRODUCT_REVISION_REVIEW trong cùng transaction.
     * Bản sửa KHÔNG chứa giá và số lượng (đã áp dụng ngay) để khi được duyệt không ghi đè thay đổi mới hơn của Seller.
     * Task tham chiếu theo revision_id (ref_type PRODUCT_REVISION) vì một sản phẩm có thể có nhiều bản sửa theo thời gian.
     */
    /**
     * Giá lưu cho sản phẩm. Kho Mua ngay: bắt buộc, lấy giá người bán nhập. Kho Ký Gửi: người bán không nhập giá vì giá sàn
     * mong muốn khai báo khi gửi yêu cầu ký gửi và giá chính thức do bộ phận đấu giá đề xuất; giữ giá cũ nếu có, mới thì 0.
     */
    private static BigDecimal priceFor(SalesChannel channel, BigDecimal requested, BigDecimal current) {
        if (channel == SalesChannel.CONSIGNMENT) {
            return current != null ? current : BigDecimal.ZERO;
        }
        if (requested == null) {
            throw new FieldValidationException("Product is not ready to be submitted for review",
                    List.of(new FieldIssue("price", "price is required")));
        }
        return requested;
    }

    private boolean isParcelFillOnly(Product product,List<Inventory> mine,UpdateProductRequest request) {
        if (!product.isApproved() || PackedMeasurements.of(product).complete()
                || request.shippingWeightGrams()==null || request.shippingLengthCm()==null
                || request.shippingWidthCm()==null || request.shippingHeightCm()==null) return false;
        if ((product.getShippingWeightGrams()!=null && !product.getShippingWeightGrams().equals(request.shippingWeightGrams()))
                || (product.getShippingLengthCm()!=null && !product.getShippingLengthCm().equals(request.shippingLengthCm()))
                || (product.getShippingWidthCm()!=null && !product.getShippingWidthCm().equals(request.shippingWidthCm()))
                || (product.getShippingHeightCm()!=null && !product.getShippingHeightCm().equals(request.shippingHeightCm()))) return false;
        if (!java.util.Objects.equals(PublicId.parse(PublicId.CATEGORY,request.categoryId()),product.getCategory().getCategoryId())
                || !java.util.Objects.equals(request.productName().trim(),product.getProductName())
                || !java.util.Objects.equals(blankToNull(request.productCondition()),blankToNull(product.getProductCondition()))
                || !java.util.Objects.equals(blankToNull(request.productBranch()),blankToNull(product.getProductBranch()))
                || !java.util.Objects.equals(blankToNull(request.description()),blankToNull(product.getDescription()))
                || !java.util.Objects.equals(blankToNull(request.serialNumber()),blankToNull(product.getSerialNumber()))
                || priceFor(product.getSalesChannel(), request.price(), product.getPrice()).compareTo(product.getPrice())!=0
                || request.totalQuantity()!=mine.stream().mapToInt(i -> i.getTotalQuantity()==null?0:i.getTotalQuantity()).sum()
                || (request.salesChannel()!=null && request.salesChannel()!=product.getSalesChannel())) return false;
        return request.imageUrls()==null || request.imageUrls().equals(productImageService.currentImageUrls(product.getProductId()));
    }

    private CreateProductResponse createRevision(Product product, Category category, List<Inventory> mine,
                                                 UpdateProductRequest request, String description, List<String> imageUrls, String brand) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("categoryId", category.getCategoryId());
        payload.put("productName", request.productName().trim());
        payload.put("productCondition", blankToNull(request.productCondition()));
        payload.put("productBranch", brand);
        payload.put("description", description);
        payload.put("serialNumber", blankToNull(request.serialNumber()));
        var parcel=PackedMeasurements.merge(product,request.shippingWeightGrams(),request.shippingLengthCm(),request.shippingWidthCm(),request.shippingHeightCm());
        payload.put("shippingWeightGrams",parcel.weightGrams()); payload.put("shippingLengthCm",parcel.lengthCm());
        payload.put("shippingWidthCm",parcel.widthCm()); payload.put("shippingHeightCm",parcel.heightCm());
        if (isParcelFillOnly(product,mine,request)) {
            payload.put("parcelFillOnly",true);
            var base=new LinkedHashMap<String,Object>();
            base.put("category_id",product.getCategory().getCategoryId().toString());
            base.put("product_name",product.getProductName()); base.put("description",product.getDescription());
            base.put("product_condition",product.getProductCondition()); base.put("product_branch",product.getProductBranch());
            base.put("serial_number",product.getSerialNumber()); base.put("sales_channel",enumName(product.getSalesChannel()));
            base.put("price",product.getPrice().stripTrailingZeros().toPlainString());
            base.put("total_quantity",Integer.toString(mine.stream().mapToInt(i -> i.getTotalQuantity()==null?0:i.getTotalQuantity()).sum()));
            base.put("shipping_weight_grams",product.getShippingWeightGrams()==null?null:product.getShippingWeightGrams().toString());
            base.put("shipping_length_cm",product.getShippingLengthCm()==null?null:product.getShippingLengthCm().toString());
            base.put("shipping_width_cm",product.getShippingWidthCm()==null?null:product.getShippingWidthCm().toString());
            base.put("shipping_height_cm",product.getShippingHeightCm()==null?null:product.getShippingHeightCm().toString());
            payload.put("parcelFillBase",base);
            payload.put("parcelFillImages",productImageService.currentImageUrls(product.getProductId()));
        }
        if (imageUrls != null) {
            payload.put("imageUrls", imageUrls);
        }

        Long revisionId = productRevisionRepository.insertPending(product.getProductId(), json.writeValueAsString(payload))
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "Product already has a revision pending review"));
        staffTaskService.open(TaskTypes.PRODUCT_REVISION_REVIEW, REVISION_REF_TYPE, revisionId);

        Inventory first = mine.get(0);
        int liveQuantity = mine.stream().mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity()).sum();
        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, product.getCategory().getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(first.getInventoryId()),
                first.getWarehouse().getWarehouseId(),
                first.getSku(),
                liveQuantity,
                null,
                enumName(product.getSalesChannel()),
                enumName(product.getReviewStatus()),
                product.getRejectReason(),
                product.getSerialNumber(),
                String.valueOf(revisionId));
    }

    // ------------------------------------------------------------------ Nộp lên duyệt

    @Override
    @Transactional
    public SubmitReviewResponse submitReview(Long userId, String productId) {
        if (reputation != null) {
            reputation.requireNotRestricted(userId, com.nexus.backend.reputation.ReputationRole.SELLER, "list new products");
        }
        Long id = PublicId.parse(PublicId.PRODUCT, productId);
        if (id == null || id < 1) {
            throw badRequest("Invalid productId");
        }
        // Khoá dòng sản phẩm: hai request nộp đồng thời được xếp hàng, request sau thấy PENDING_REVIEW và nhận 409.
        // Unique index ux_staff_task_active_ref (S-03) là chốt chặn thứ hai ở DB: không bao giờ có hai task REVIEW đang mở.
        Product product = productRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        List<Inventory> mine = inventoryRepository.findByUserUserIdAndProductProductId(userId, id);
        if (mine.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found"); // của seller khác: 404 (AC-04)
        }
        ReviewStatus review = product.getReviewStatus();
        if (review != ReviewStatus.DRAFT && review != ReviewStatus.REJECTED) {
            throw new ApiException(HttpStatus.CONFLICT, "Product cannot be submitted for review while it is " + review);
        }
        List<FieldIssue> issues = collectSubmitIssues(product, mine);
        if (!issues.isEmpty()) {
            throw new FieldValidationException("Product is not ready to be submitted for review", issues);
        }

        // Đổi trạng thái và mở task phải cùng một transaction: tách ra thì sản phẩm có thể kẹt PENDING_REVIEW không có task.
        OffsetDateTime now = OffsetDateTime.now();
        product.setReviewStatus(ReviewStatus.PENDING_REVIEW);
        product.setSubmittedAt(now);
        product.setRejectReason(null); // lần nộp mới: lý do từ chối của lần trước đã được seller xử lý (AC-08)
        productRepository.saveAndFlush(product);
        StaffTask task = staffTaskService.open(TaskTypes.PRODUCT_REVIEW, PRODUCT_REF_TYPE, id);

        return new SubmitReviewResponse(String.valueOf(id), product.getReviewStatus().name(), now,
                StaffTaskService.publicId(task.taskId()));
    }

    /** Quy tắc khi nộp (BR-INV-02/03/04): thu thập mọi lỗi để trả một lần theo từng trường. */
    private List<FieldIssue> collectSubmitIssues(Product product, List<Inventory> mine) {
        List<FieldIssue> issues = new ArrayList<>();
        if (!PackedMeasurements.of(product).complete()) issues.add(new FieldIssue("shippingWeightGrams", "Khai đủ khối lượng đóng gói (g) và dài, rộng, cao (cm) thực tế trước khi gửi duyệt."));
        if (!"ACTIVE".equalsIgnoreCase(product.getCategory().getStatus())) {
            issues.add(new FieldIssue("categoryId", "Category must be active to submit for review"));
        }
        SalesChannel channel = product.getSalesChannel();
        if (channel == null) {
            issues.add(new FieldIssue("salesChannel", "salesChannel is required (DIRECT_SALE or CONSIGNMENT)"));
        }
        for (String message : productImageService.checkImagesForSubmit(product.getProductId())) {
            issues.add(new FieldIssue("images", message));
        }
        String description = product.getDescription() == null ? "" : product.getDescription().trim();
        if (invalidDescription(description)) {
            issues.add(descriptionIssue());
        }
        if (channel == SalesChannel.CONSIGNMENT && !isPresent(product.getProductCondition())) {
            issues.add(new FieldIssue("productCondition", "productCondition is required for consignment"));
        }
        if (isPresent(product.getSerialNumber())) {
            int quantity = mine.stream().mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity()).sum();
            if (quantity != 1) {
                issues.add(new FieldIssue("totalQuantity", "totalQuantity must be 1 when serialNumber is set"));
            }
        }
        return issues;
    }

    // ------------------------------------------------------------------ Act-04

    @Override
    @Transactional
    public DeleteProductResponse deleteProduct(Long userId, Long productId) {
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));

        List<Inventory> mine = inventoryRepository.findByUserUserIdAndProductProductId(userId, productId);
        if (mine.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found"); // của seller khác: 404 (AC-04)
        }
        if (product.getReviewStatus() == ReviewStatus.PENDING_REVIEW) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is pending review and cannot be deleted"); // AC-04
        }
        if (mine.stream().anyMatch(i -> i.getReservedQuantity() != null && i.getReservedQuantity() > 0)) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has reserved inventory");
        }
        if (productRepository.countAuctions(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is used in an auction");
        }
        if (productRepository.hasActiveConsignment(productId)) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has a consignment request in progress; withdraw it before deleting");
        }
        if (productRepository.countOrderLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in an order");
        }
        if (productRepository.countCartLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in a cart");
        }
        if (productRepository.countCampaignLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in a campaign");
        }

        inventoryRepository.deleteAll(mine);
        // Chỉ xoá hẳn sản phẩm khi không còn dòng tồn kho nào khác trỏ tới (tránh lỗi FK).
        // Ảnh sản phẩm (product_image) tự xoá theo ON DELETE CASCADE ở database.
        if (!inventoryRepository.existsByProductProductId(productId)) {
            productRepository.delete(product);
        }
        return new DeleteProductResponse("Product deleted", String.valueOf(productId));
    }

    // ------------------------------------------------------------------ helpers

    private static String requiredDescription(String description) {
        String trimmed = description == null ? "" : description.trim();
        if (trimmed.isEmpty()) {
            throw badRequest("Description is required");
        }
        return trimmed;
    }

    private static boolean invalidDescription(String description) {
        return description.length() < DESCRIPTION_MIN || description.length() > DESCRIPTION_MAX;
    }

    private static FieldIssue descriptionIssue() {
        return new FieldIssue("description",
                "description must be " + DESCRIPTION_MIN + " to " + DESCRIPTION_MAX + " characters");
    }

    private Warehouse resolveWarehouse(Long warehouseId) {
        if (warehouseId != null) {
            return warehouseRepository.findById(warehouseId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Warehouse not found"));
        }
        return warehouseRepository.findFirstByOrderByWarehouseIdAsc()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "No warehouse is available"));
    }

    private static Sort.Direction parseDirection(String order) {
        if (!isPresent(order)) {
            return Sort.Direction.DESC;
        }
        return switch (order.trim().toLowerCase(Locale.ROOT)) {
            case "desc" -> Sort.Direction.DESC;
            case "asc" -> Sort.Direction.ASC;
            default -> throw badRequest("Invalid order (asc or desc)");
        };
    }

    /** Mặc định createdAt. Chỉ nhận createdAt, price, quantity (tồn kho). */
    private static String parseSortBy(String sortBy) {
        if (!isPresent(sortBy)) {
            return SORT_CREATED_AT;
        }
        return switch (sortBy.trim()) {
            case SORT_CREATED_AT -> SORT_CREATED_AT;
            case SORT_PRICE -> SORT_PRICE;
            case SORT_QUANTITY -> SORT_QUANTITY;
            default -> throw badRequest("Invalid sortBy (createdAt, price or quantity)");
        };
    }

    /** null = không lọc. */
    private static SalesChannel parseSalesChannel(String salesChannel) {
        if (!isPresent(salesChannel)) {
            return null;
        }
        try {
            return SalesChannel.valueOf(salesChannel.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw badRequest("Invalid sales_channel (DIRECT_SALE or CONSIGNMENT)");
        }
    }

    /** null = không lọc. */
    private static ReviewStatus parseReviewStatus(String reviewStatus) {
        if (!isPresent(reviewStatus)) {
            return null;
        }
        try {
            return ReviewStatus.valueOf(reviewStatus.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw badRequest("Invalid review_status (DRAFT, PENDING_REVIEW, APPROVED or REJECTED)");
        }
    }

    /** "" = không lọc. */
    private static String parseStatus(String status) {
        if (!isPresent(status)) {
            return "";
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (!PRODUCT_STATUSES.contains(normalized)) {
            throw badRequest("Invalid status (DRAFT, ACTIVE or INACTIVE)");
        }
        return normalized;
    }

    /** 0 = không lọc (id trong DB bắt đầu từ 1). */
    private static long parseCategoryId(String categoryId) {
        if (!isPresent(categoryId)) {
            return 0L;
        }
        // Nhận "CAT-001" (như category_list trả về) hoặc "1".
        Long id = PublicId.parse(PublicId.CATEGORY, categoryId);
        if (id == null || id < 1) {
            throw badRequest("Invalid categoryId");
        }
        return id;
    }

    /** Pattern LIKE đã lower-case; escape '!' '%' '_' để người dùng gõ ký tự đặc biệt vẫn tìm đúng nghĩa đen. */
    static String likePattern(String keyword) {
        if (!isPresent(keyword)) {
            return "%";
        }
        String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    private static String enumName(Enum<?> value) {
        return value == null ? null : value.name();
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }

    private static String blankToNull(String value) {
        return isPresent(value) ? value.trim() : null;
    }

    private static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
