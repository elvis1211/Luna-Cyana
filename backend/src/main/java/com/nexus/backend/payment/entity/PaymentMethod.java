package com.nexus.backend.payment.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng commerce.payment_method */
@Entity
@Table(name = "payment_method", schema = "commerce")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class PaymentMethod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "method_id")
    private Long methodId;

    @Column(name = "method_name", nullable = false, length = 100)
    private String methodName;

    @Column(name = "provider_code", length = 50)
    private String providerCode;

    @Column(name = "status", nullable = false, length = 30)
    private String status;
}
