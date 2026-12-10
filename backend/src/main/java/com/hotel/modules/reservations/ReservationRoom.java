package com.hotel.modules.reservations;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "reservation_rooms",
        uniqueConstraints = @UniqueConstraint(columnNames = {"reservation_id", "room_id"}))
public class ReservationRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reservation_id", nullable = false)
    private Long reservationId;

    @Column(name = "room_id", nullable = false)
    private Long roomId;
}
