package com.hotel.modules.stays;

import com.hotel.common.BaseEntity;
import com.hotel.common.enums.StayStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Getter
@Setter
@Entity
@Table(name = "stays")
public class Stay extends BaseEntity {

    @Column(name = "reservation_id")
    private Long reservationId;

    @Column(name = "guest_id", nullable = false)
    private Long guestId;

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(name = "actual_check_in", nullable = false)
    private Instant actualCheckIn;

    @Column(name = "expected_check_out", nullable = false)
    private LocalDate expectedCheckOut;

    @Column(name = "actual_check_out")
    private Instant actualCheckOut;

    @Column(nullable = false)
    private int occupants = 1;

    @Column(name = "extra_charges", nullable = false, precision = 19, scale = 2)
    private BigDecimal extraCharges = BigDecimal.ZERO;

    @Column(name = "final_amount", precision = 19, scale = 2)
    private BigDecimal finalAmount;

    @Column(name = "outstanding_balance", precision = 19, scale = 2)
    private BigDecimal outstandingBalance;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StayStatus status = StayStatus.ACTIVE;
}
