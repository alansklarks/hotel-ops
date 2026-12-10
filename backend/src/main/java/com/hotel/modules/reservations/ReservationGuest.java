package com.hotel.modules.reservations;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "reservation_guests",
        uniqueConstraints = @UniqueConstraint(columnNames = {"reservation_id", "guest_id"}))
public class ReservationGuest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reservation_id", nullable = false)
    private Long reservationId;

    @Column(name = "guest_id", nullable = false)
    private Long guestId;
}
