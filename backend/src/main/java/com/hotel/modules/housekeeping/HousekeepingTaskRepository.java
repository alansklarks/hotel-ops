package com.hotel.modules.housekeeping;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.housekeeping.HousekeepingTask;

public interface HousekeepingTaskRepository extends JpaRepository<HousekeepingTask, Long> {
    List<HousekeepingTask> findByHotelId(Long hotelId);
    List<HousekeepingTask> findByHotelIdAndStatus(Long hotelId, com.hotel.common.enums.HousekeepingStatus s);
    List<HousekeepingTask> findByRoomIdOrderByCreatedAtDesc(Long roomId);
    Optional<HousekeepingTask> findTopByRoomIdOrderByCreatedAtDesc(Long roomId);
}
