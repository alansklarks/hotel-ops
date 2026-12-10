package com.hotel.modules.housekeeping;

import com.hotel.common.enums.HousekeepingStatus;
import com.hotel.common.enums.HousekeepingType;
import com.hotel.common.enums.Priority;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "housekeeping_tasks")
public class HousekeepingTask {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "hotel_id", nullable = false)
    private Long hotelId;

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(name = "stay_id")
    private Long stayId;

    @Column(name = "employee_id")
    private Long employeeId;

    @Column(name = "assigned_to")
    private String assignedTo;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_type", nullable = false)
    private HousekeepingType taskType = HousekeepingType.STANDARD_CLEANING;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Priority priority = Priority.NORMAL;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private HousekeepingStatus status = HousekeepingStatus.PENDING;

    @Column(name = "inspection_result")
    private String inspectionResult;

    private String notes;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "inspected_at")
    private Instant inspectedAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
