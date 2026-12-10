package com.hotel.modules.maintenance;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.MaintenanceStatus;
import com.hotel.common.enums.Priority;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.rooms.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Service
@RequiredArgsConstructor
public class MaintenanceService {

    private final MaintenanceTaskRepository tasks;
    private final RoomBlockRepository blocks;
    private final RoomRepository rooms;
    private final AuditService audit;

    @Transactional
    public MaintenanceTask create(Long hotelId, Long roomId, Long employeeId, String assignedTo,
                                  String title, String description, Priority priority, BigDecimal cost,
                                  boolean blockRoom, LocalDate blockFrom, LocalDate blockTo,
                                  boolean outOfService) {
        MaintenanceTask t = new MaintenanceTask();
        t.setHotelId(hotelId);
        t.setRoomId(roomId);
        t.setEmployeeId(employeeId);
        t.setAssignedTo(assignedTo);
        t.setTitle(title);
        t.setDescription(description);
        t.setPriority(priority == null ? Priority.NORMAL : priority);
        t.setCost(cost == null ? BigDecimal.ZERO : cost);
        MaintenanceTask saved = tasks.save(t);

        if (roomId != null && blockRoom) {
            RoomBlock b = new RoomBlock();
            b.setHotelId(hotelId);
            b.setRoomId(roomId);
            b.setStartDate(blockFrom == null ? LocalDate.now() : blockFrom);
            b.setEndDate(blockTo == null ? LocalDate.now().plusDays(7) : blockTo);
            b.setReason(title);
            blocks.save(b);
        }
        if (roomId != null && outOfService) {
            rooms.findById(roomId).ifPresent(r -> { r.setOutOfService(true); rooms.save(r); });
        }
        audit.log("MAINTENANCE_CREATED", "MaintenanceTask", saved.getId(), title);
        return saved;
    }

    @Transactional
    public MaintenanceTask update(Long id, String title, String description, Priority priority,
                                  MaintenanceStatus status, BigDecimal cost, String assignedTo,
                                  Long employeeId, String notes) {
        MaintenanceTask t = tasks.findById(id).orElseThrow(() -> ApiException.notFound("MaintenanceTask", id));
        if (title != null) t.setTitle(title);
        if (description != null) t.setDescription(description);
        if (priority != null) t.setPriority(priority);
        if (cost != null) t.setCost(cost);
        if (assignedTo != null) t.setAssignedTo(assignedTo);
        if (employeeId != null) t.setEmployeeId(employeeId);
        if (notes != null) t.setNotes(notes);
        if (status != null) {
            if (status == MaintenanceStatus.IN_PROGRESS && t.getStartedAt() == null) t.setStartedAt(Instant.now());
            if (status == MaintenanceStatus.COMPLETED) {
                t.setCompletedAt(Instant.now());
                releaseRoom(t);
            }
            t.setStatus(status);
        }
        MaintenanceTask saved = tasks.save(t);
        audit.log("MAINTENANCE_UPDATED", "MaintenanceTask", id, String.valueOf(status));
        return saved;
    }

    private void releaseRoom(MaintenanceTask t) {
        if (t.getRoomId() == null) return;
        // Deactivate blocks created for this title and restore the room unless
        // another open maintenance task still targets it.
        blocks.findByRoomIdAndActiveTrue(t.getRoomId()).stream()
                .filter(b -> t.getTitle().equals(b.getReason()))
                .forEach(b -> { b.setActive(false); blocks.save(b); });
        boolean otherOpen = tasks.findByRoomId(t.getRoomId()).stream()
                .anyMatch(o -> !o.getId().equals(t.getId())
                        && o.getStatus() != MaintenanceStatus.COMPLETED
                        && o.getStatus() != MaintenanceStatus.CANCELLED);
        if (!otherOpen) {
            rooms.findById(t.getRoomId()).ifPresent(r -> { r.setOutOfService(false); rooms.save(r); });
        }
    }
}
