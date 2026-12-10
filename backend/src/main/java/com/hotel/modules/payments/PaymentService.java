package com.hotel.modules.payments;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.PaymentMethod;
import com.hotel.common.enums.PaymentType;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.reservations.Reservation;
import com.hotel.modules.reservations.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository payments;
    private final ReservationRepository reservations;
    private final AuditService audit;

    static BigDecimal money(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_UP);
    }

    @Transactional
    public Payment record(Long reservationId, Long stayId, Long guestId, BigDecimal amount,
                          String currency, PaymentMethod method, PaymentType type,
                          String reference, String createdBy) {
        BigDecimal amt = money(amount);
        if (type == PaymentType.REFUND) {
            if (amt.compareTo(BigDecimal.ZERO) >= 0) amt = amt.negate();
        } else if (amt.compareTo(BigDecimal.ZERO) <= 0) {
            throw ApiException.badRequest("Payment amount must be greater than zero");
        }
        Payment p = new Payment();
        p.setReservationId(reservationId);
        p.setStayId(stayId);
        p.setGuestId(guestId);
        p.setAmount(amt);
        p.setCurrency(currency == null ? "USD" : currency);
        p.setMethod(method == null ? PaymentMethod.CASH : method);
        p.setType(type == null ? PaymentType.PAYMENT : type);
        p.setReference(reference);
        p.setCreatedBy(createdBy);
        Payment saved = payments.save(p);
        if (reservationId != null) refreshReservationPaymentStatus(reservationId);
        audit.log(type == PaymentType.REFUND ? "PAYMENT_REFUNDED" : "PAYMENT_RECORDED",
                "Payment", saved.getId(), String.valueOf(amt));
        return saved;
    }

    @Transactional
    public Payment refund(Long paymentId) {
        Payment original = payments.findById(paymentId)
                .orElseThrow(() -> ApiException.notFound("Payment", paymentId));
        if (original.getType() == PaymentType.REFUND) {
            throw ApiException.badRequest("A refund cannot be refunded");
        }
        Payment refund = new Payment();
        refund.setReservationId(original.getReservationId());
        refund.setStayId(original.getStayId());
        refund.setGuestId(original.getGuestId());
        refund.setInvoiceId(original.getInvoiceId());
        refund.setRefundOfId(original.getId());
        refund.setAmount(money(original.getAmount()).negate());
        refund.setCurrency(original.getCurrency());
        refund.setMethod(original.getMethod());
        refund.setType(PaymentType.REFUND);
        refund.setReference("Refund of payment #" + original.getId());
        Payment saved = payments.save(refund);
        original.setStatus("REFUNDED");
        payments.save(original);
        if (original.getReservationId() != null) refreshReservationPaymentStatus(original.getReservationId());
        audit.log("PAYMENT_REFUNDED", "Payment", saved.getId(), "of #" + paymentId);
        return saved;
    }

    @Transactional(readOnly = true)
    public BigDecimal paidForReservation(Long reservationId) {
        return money(payments.sumByReservationId(reservationId));
    }

    private void refreshReservationPaymentStatus(Long reservationId) {
        reservations.findById(reservationId).ifPresent(res -> {
            BigDecimal paid = paidForReservation(reservationId);
            res.setPaymentStatus(
                    paid.compareTo(BigDecimal.ZERO) <= 0 ? com.hotel.common.enums.PaymentStatus.UNPAID
                    : paid.compareTo(res.getTotalAmount()) >= 0
                        ? (paid.compareTo(res.getTotalAmount()) > 0
                            ? com.hotel.common.enums.PaymentStatus.OVERPAID
                            : com.hotel.common.enums.PaymentStatus.PAID)
                        : com.hotel.common.enums.PaymentStatus.PARTIALLY_PAID);
            reservations.save(res);
        });
    }
}
