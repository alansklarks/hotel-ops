package com.hotel.modules.stays;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.stays.Stay;

public interface StayRepository extends JpaRepository<Stay, Long> {
    List<Stay> findByStatus(com.hotel.common.enums.StayStatus s);
    List<Stay> findByRoomIdAndStatus(Long roomId, com.hotel.common.enums.StayStatus s);
    Optional<Stay> findByReservationId(Long reservationId);
    List<Stay> findByGuestId(Long guestId);
}
