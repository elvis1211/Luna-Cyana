package com.nexus.backend.product.entity;

import com.nexus.backend.category.entity.Category;
import com.nexus.backend.product.constant.ProductLimits;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.enums.SalesChannel;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng catalog.product */
@Entity
@Table(name = "product", schema = "catalog")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "product_id")
    private Long productId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "product_name", nullable = false, length = 255)
    private String productName;

    @Column(name = "product_condition", length = ProductLimits.CONDITION_MAX)
    private String productCondition;

    @Column(name = "product_branch", length = 100)
    private String productBranch;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "price", nullable = false, precision = 18, scale = 2)
    private BigDecimal price;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    /** Mặc định DRAFT giống DB; sản phẩm tạo trước V26 đã được migration gán APPROVED. */
    @Enumerated(EnumType.STRING)
    @Column(name = "review_status", nullable = false, length = 20)
    private ReviewStatus reviewStatus = ReviewStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Column(name = "sales_channel", length = 20)
    private SalesChannel salesChannel;

    @Column(name = "reviewed_by")
    private Long reviewedBy;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    @Column(name = "reject_reason", columnDefinition = "TEXT")
    private String rejectReason;

    @Column(name = "submitted_at")
    private OffsetDateTime submittedAt;

    /** Số seri của món hàng (V27). Có số seri thì số lượng phải bằng 1 khi nộp duyệt. */
    @Column(name = "serial_number", length = 100)
    private String serialNumber;

    @Column(name = "shipping_weight_grams")
    private Integer shippingWeightGrams;
    @Column(name = "shipping_length_cm")
    private Integer shippingLengthCm;
    @Column(name = "shipping_width_cm")
    private Integer shippingWidthCm;
    @Column(name = "shipping_height_cm")
    private Integer shippingHeightCm;

    /** Sản phẩm đã được duyệt -> được phép hiện công khai / mở phiên đấu giá. */
    public boolean isApproved() {
        return reviewStatus == ReviewStatus.APPROVED;
    }
}
