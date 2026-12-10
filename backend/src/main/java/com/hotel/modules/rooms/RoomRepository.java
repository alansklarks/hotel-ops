package com.hotel.modules.rooms;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.rooms.Room;

public interface RoomRepository extends JpaRepository<Room, Long> {
    List<Room> findByHotelIdAndArchivedFalse(Long hotelId);
    List<Room> findByHotelId(Long hotelId);
    List<Room> findByHotelIdAndFloorId(Long hotelId, Long floorId);
    List<Room> findByHotelIdAndRoomTypeId(Long hotelId, Long roomTypeId);
    boolean existsByHotelIdAndRoomNumberAndArchivedFalse(Long hotelId, String roomNumber);
}
