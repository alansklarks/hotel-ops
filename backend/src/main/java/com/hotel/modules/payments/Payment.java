package com.hotel.modules.payments;

import com.hotel.common.enums.PaymentMethod;
import com.hotel.common.enums.PaymentType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "payments")
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reservation_id")
    private Long reservationId;

    @Column(name = "stay_id")
    private Long stayId;

    @Column(name = "guest_id")
    private Long guestId;

    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "refund_of_id")
    private Long refundOfId;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount = BigDecimal.ZERO;

    @Column(nullable = false)
    private String currency = "USD";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PaymentMethod method = PaymentMethod.CASH;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PaymentType type = PaymentType.PAYMENT;

    @Column(nullable = false)
    private String status = "COMPLETED";

    private String reference;

    @Column(name = "received_at")
    private Instant receivedAt;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "created_at")
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
        if (receivedAt == null) receivedAt = createdAt;
    }
}
