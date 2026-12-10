package com.hotel.modules.hotel;

import com.hotel.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Single-hotel MVP: the current property is the (only/first) hotel row.
 * Every entity carries hotelId so multi-property support can be introduced
 * by returning the authenticated user's hotel here instead.
 */
@Service
@RequiredArgsConstructor
public class HotelContextService {

    private final HotelRepository hotels;

    public Hotel currentHotel() {
        return hotels.findAll().stream().findFirst()
                .orElseThrow(() -> ApiException.badRequest("No hotel configured"));
    }

    public Long currentHotelId() {
        return currentHotel().getId();
    }
}
