package com.nexus.backend.campaign.entity;

import com.nexus.backend.product.entity.Product;
import java.math.BigDecimal;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng trading.campaigns_product */
@Entity
@Table(name = "campaigns_product", schema = "trading")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class CampaignProduct {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "campaigns_product_id")
    private Long campaignsProductId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "campaigns_id", nullable = false)
    private Campaign campaign;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "discount_percent", precision = 5, scale = 2)
    private BigDecimal discountPercent;

    @Column(name = "discount_amount", precision = 18, scale = 2)
    private BigDecimal discountAmount;

    @Column(name = "max_quantity")
    private Integer maxQuantity;

    @Column(name = "status", nullable = false, length = 30)
    private String status;
}
