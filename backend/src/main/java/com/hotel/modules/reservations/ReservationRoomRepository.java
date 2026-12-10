package com.hotel.modules.reservations;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.reservations.ReservationRoom;

public interface ReservationRoomRepository extends JpaRepository<ReservationRoom, Long> {
    List<ReservationRoom> findByReservationId(Long reservationId);
    List<ReservationRoom> findByRoomId(Long roomId);
    void deleteByReservationId(Long reservationId);
}
