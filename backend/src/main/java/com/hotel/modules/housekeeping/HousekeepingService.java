package com.hotel.modules.housekeeping;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.HousekeepingStatus;
import com.hotel.common.enums.HousekeepingType;
import com.hotel.common.enums.Priority;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class HousekeepingService {

    private final HousekeepingTaskRepository tasks;
    private final RoomRepository rooms;
    private final AuditService audit;

    @Transactional
    public HousekeepingTask create(Long hotelId, Long roomId, Long stayId, Long employeeId,
                                   String assignedTo, HousekeepingType type, Priority priority, String notes) {
        Room room = rooms.findById(roomId).orElseThrow(() -> ApiException.notFound("Room", roomId));
        HousekeepingTask t = new HousekeepingTask();
        t.setHotelId(hotelId);
        t.setRoomId(roomId);
        t.setStayId(stayId);
        t.setEmployeeId(employeeId);
        t.setAssignedTo(assignedTo);
        t.setTaskType(type == null ? HousekeepingType.STANDARD_CLEANING : type);
        t.setPriority(priority == null ? Priority.NORMAL : priority);
        t.setStatus(HousekeepingStatus.PENDING);
        t.setNotes(notes);
        HousekeepingTask saved = tasks.save(t);
        room.setHousekeepingStatus(HousekeepingStatus.PENDING);
        rooms.save(room);
        audit.log("HOUSEKEEPING_CREATED", "HousekeepingTask", saved.getId(), "room " + room.getRoomNumber());
        return saved;
    }

    @Transactional
    public HousekeepingTask autoCreateAfterCheckout(Long hotelId, Long roomId, Long stayId) {
        return create(hotelId, roomId, stayId, null, null,
                HousekeepingType.STANDARD_CLEANING, Priority.NORMAL, "Automatic task after check-out");
    }

    @Transactional
    public HousekeepingTask start(Long id) {
        HousekeepingTask t = task(id);
        if (t.getStatus() != HousekeepingStatus.PENDING) {
            throw ApiException.badRequest("Only PENDING tasks can be started (current: " + t.getStatus() + ")");
        }
        t.setStatus(HousekeepingStatus.CLEANING);
        t.setStartedAt(Instant.now());
        HousekeepingTask saved = tasks.save(t);
        rooms.findById(t.getRoomId()).ifPresent(r -> { r.setHousekeepingStatus(HousekeepingStatus.CLEANING); rooms.save(r); });
        return saved;
    }

    @Transactional
    public HousekeepingTask complete(Long id) {
        HousekeepingTask t = task(id);
        if (t.getStatus() == HousekeepingStatus.INSPECTED) {
            throw ApiException.badRequest("Task already inspected");
        }
        t.setStatus(HousekeepingStatus.CLEAN);
        t.setCompletedAt(Instant.now());
        HousekeepingTask saved = tasks.save(t);
        rooms.findById(t.getRoomId()).ifPresent(r -> { r.setHousekeepingStatus(HousekeepingStatus.CLEAN); rooms.save(r); });
        audit.log("HOUSEKEEPING_COMPLETED", "HousekeepingTask", id, "room #" + t.getRoomId());
        return saved;
    }

    @Transactional
    public HousekeepingTask inspect(Long id, String result) {
        HousekeepingTask t = task(id);
        if (t.getStatus() != HousekeepingStatus.CLEAN && t.getStatus() != HousekeepingStatus.CLEANING
                && t.getStatus() != HousekeepingStatus.PENDING) {
            throw ApiException.badRequest("Only cleaned tasks can be inspected (current: " + t.getStatus() + ")");
        }
        boolean pass = result == null || !result.toLowerCase().contains("fail")
                && !result.toLowerCase().contains("attention");
        t.setInspectionResult(result);
        t.setInspectedAt(Instant.now());
        t.setStatus(pass ? HousekeepingStatus.INSPECTED : HousekeepingStatus.REQUIRES_ATTENTION);
        HousekeepingTask saved = tasks.save(t);
        rooms.findById(t.getRoomId()).ifPresent(r -> {
            r.setHousekeepingStatus(pass ? HousekeepingStatus.INSPECTED : HousekeepingStatus.REQUIRES_ATTENTION);
            rooms.save(r);
        });
        audit.log("HOUSEKEEPING_INSPECTED", "HousekeepingTask", id, String.valueOf(pass));
        return saved;
    }

    @Transactional
    public HousekeepingTask updateAssignment(Long id, Long employeeId, String assignedTo, Priority priority) {
        HousekeepingTask t = task(id);
        if (employeeId != null) t.setEmployeeId(employeeId);
        if (assignedTo != null) t.setAssignedTo(assignedTo);
        if (priority != null) t.setPriority(priority);
        return tasks.save(t);
    }

    private HousekeepingTask task(Long id) {
        return tasks.findById(id).orElseThrow(() -> ApiException.notFound("HousekeepingTask", id));
    }
}
