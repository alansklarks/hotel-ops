package com.hotel.modules.hotel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "room_types")
public class RoomType {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "hotel_id", nullable = false)
    private Long hotelId;

    @Column(nullable = false)
    private String name;

    private String code;
    private String description;

    @Column(name = "max_occupancy", nullable = false)
    private int maxOccupancy = 2;

    @Column(name = "base_rate", nullable = false, precision = 19, scale = 2)
    private BigDecimal baseRate = BigDecimal.ZERO;

    private String amenities;
}
