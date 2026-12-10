package com.hotel.modules.payments;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.payments.Invoice;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    List<Invoice> findByHotelId(Long hotelId);
    Optional<Invoice> findByReservationId(Long reservationId);
}
