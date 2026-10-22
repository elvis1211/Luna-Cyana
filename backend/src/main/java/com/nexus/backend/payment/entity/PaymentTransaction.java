package com.nexus.backend.payment.entity;

import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng commerce.payment_transaction */
@Entity
@Table(name = "payment_transaction", schema = "commerce")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class PaymentTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "transaction_id")
    private Long transactionId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "payment_id", nullable = false)
    private Payment payment;

    @Column(name = "gateway_txn_ref", length = 100)
    private String gatewayTxnRef;

    @Column(name = "txn_type", length = 30)
    private String txnType;

    @Column(name = "response_code", length = 30)
    private String responseCode;

    @Column(name = "response_message", columnDefinition = "TEXT")
    private String responseMessage;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
