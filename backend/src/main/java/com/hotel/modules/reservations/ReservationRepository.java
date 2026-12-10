package com.hotel.modules.reservations;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.reservations.Reservation;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {
    List<Reservation> findByHotelId(Long hotelId);
    List<Reservation> findByHotelIdAndStatus(Long hotelId, com.hotel.common.enums.ReservationStatus s);
    List<Reservation> findByHotelIdAndCheckInDate(Long hotelId, java.time.LocalDate d);
    List<Reservation> findByHotelIdAndCheckOutDate(Long hotelId, java.time.LocalDate d);
    List<Reservation> findByGuestId(Long guestId);
    List<Reservation> findByHotelIdAndCheckInDateBetween(Long hotelId, java.time.LocalDate a, java.time.LocalDate b);
}
