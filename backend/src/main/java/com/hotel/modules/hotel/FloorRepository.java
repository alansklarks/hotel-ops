package com.hotel.modules.hotel;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.hotel.Floor;

public interface FloorRepository extends JpaRepository<Floor, Long> {
    List<Floor> findByHotelIdOrderBySortOrderAsc(Long hotelId);
}
