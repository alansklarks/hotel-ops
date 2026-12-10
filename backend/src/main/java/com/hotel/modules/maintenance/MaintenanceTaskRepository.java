package com.hotel.modules.maintenance;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.maintenance.MaintenanceTask;

public interface MaintenanceTaskRepository extends JpaRepository<MaintenanceTask, Long> {
    List<MaintenanceTask> findByHotelId(Long hotelId);
    List<MaintenanceTask> findByRoomId(Long roomId);
    List<MaintenanceTask> findByHotelIdAndStatusNotIn(Long hotelId, java.util.Collection<com.hotel.common.enums.MaintenanceStatus> s);
}
