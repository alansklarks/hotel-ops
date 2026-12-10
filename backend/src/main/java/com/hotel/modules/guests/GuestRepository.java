package com.hotel.modules.guests;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.guests.Guest;

public interface GuestRepository extends JpaRepository<Guest, Long> {
    List<Guest> findByHotelId(Long hotelId);
    List<Guest> findByHotelIdAndLastNameContainingIgnoreCase(Long hotelId, String q);
    List<Guest> findByHotelIdAndFirstNameContainingIgnoreCase(Long hotelId, String q);
    List<Guest> findByHotelIdAndEmailContainingIgnoreCase(Long hotelId, String q);
}
