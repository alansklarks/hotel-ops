package com.hotel.modules.maintenance;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.maintenance.RoomBlock;

public interface RoomBlockRepository extends JpaRepository<RoomBlock, Long> {
    List<RoomBlock> findByHotelId(Long hotelId);
    List<RoomBlock> findByRoomIdAndActiveTrue(Long roomId);
}
