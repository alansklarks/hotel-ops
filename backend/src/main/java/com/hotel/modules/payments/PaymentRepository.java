package com.hotel.modules.payments;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.payments.Payment;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    List<Payment> findByReservationId(Long reservationId);
    List<Payment> findByGuestId(Long guestId);
    List<Payment> findByStayId(Long stayId);
    List<Payment> findAllByOrderByReceivedAtDesc();
    @org.springframework.data.jpa.repository.Query("select coalesce(sum(p.amount),0) from Payment p where p.reservationId=:id") java.math.BigDecimal sumByReservationId(@org.springframework.data.repository.query.Param("id") Long id);
    @org.springframework.data.jpa.repository.Query("select coalesce(sum(p.amount),0) from Payment p where p.receivedAt between :a and :b") java.math.BigDecimal sumBetween(@org.springframework.data.repository.query.Param("a") java.time.Instant a, @org.springframework.data.repository.query.Param("b") java.time.Instant b);
}
