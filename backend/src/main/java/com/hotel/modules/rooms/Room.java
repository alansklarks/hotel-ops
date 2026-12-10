package com.hotel.modules.rooms;

import com.hotel.common.BaseEntity;
import com.hotel.common.enums.HousekeepingStatus;
import com.hotel.common.enums.RoomStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "rooms")
public class Room extends BaseEntity {

    @Column(name = "hotel_id", nullable = false)
    private Long hotelId;

    @Column(name = "floor_id")
    private Long floorId;

    @Column(name = "room_type_id")
    private Long roomTypeId;

    @Column(name = "room_number", nullable = false)
    private String roomNumber;

    private String name;

    @Column(name = "max_occupancy", nullable = false)
    private int maxOccupancy = 2;

    @Column(name = "bed_config")
    private String bedConfig;

    private String description;
    private String amenities;

    @Column(name = "base_rate", nullable = false, precision = 19, scale = 2)
    private BigDecimal baseRate = BigDecimal.ZERO;

    /** Cached/manual status. Effective status is derived in RoomService. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private RoomStatus status = RoomStatus.AVAILABLE;

    @Enumerated(EnumType.STRING)
    @Column(name = "housekeeping_status", nullable = false)
    private HousekeepingStatus housekeepingStatus = HousekeepingStatus.INSPECTED;

    @Column(name = "out_of_service", nullable = false)
    private boolean outOfService;

    @Column(nullable = false)
    private boolean archived;
}
