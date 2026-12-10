package com.hotel.modules.hotel;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.hotel.HotelSetting;

public interface HotelSettingRepository extends JpaRepository<HotelSetting, Long> {
    List<HotelSetting> findByHotelId(Long hotelId);
    Optional<HotelSetting> findByHotelIdAndKey(Long hotelId, String key);
}
