package com.hotel.modules.maintenance;

import com.hotel.common.enums.MaintenanceStatus;
import com.hotel.common.enums.Priority;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.rooms.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/maintenance/tasks")
@RequiredArgsConstructor
public class MaintenanceController {

    private final MaintenanceTaskRepository tasks;
    private final MaintenanceService service;
    private final HotelContextService context;
    private final RoomRepository rooms;
    private final RoomBlockRepository blocks;

    public record TaskDto(Long id, Long hotelId, Long roomId, String roomNumber, Long employeeId,
                          String assignedTo, String title, String description, String priority,
                          String status, BigDecimal cost, String notes,
                          Instant createdAt, Instant startedAt, Instant completedAt) {
        static TaskDto of(MaintenanceTask t, String roomNumber) {
            return new TaskDto(t.getId(), t.getHotelId(), t.getRoomId(), roomNumber, t.getEmployeeId(),
                    t.getAssignedTo(), t.getTitle(), t.getDescription(), t.getPriority().name(),
                    t.getStatus().name(), t.getCost(), t.getNotes(),
                    t.getCreatedAt(), t.getStartedAt(), t.getCompletedAt());
        }
    }

    public record CreateRequest(Long roomId, Long employeeId, String assignedTo, String title,
                                String description, String priority, BigDecimal cost,
                                Boolean blockRoom, LocalDate blockFrom, LocalDate blockTo,
                                Boolean outOfService) {}

    public record UpdateRequest(String title, String description, String priority, String status,
                                BigDecimal cost, String assignedTo, Long employeeId, String notes) {}

    public record BlockDto(Long id, Long roomId, String roomNumber, LocalDate startDate, LocalDate endDate,
                           String reason, boolean active) {}

    @GetMapping
    public List<TaskDto> list() {
        return tasks.findByHotelId(context.currentHotelId()).stream()
                .map(t -> TaskDto.of(t, roomNumber(t))).toList();
    }

    @GetMapping("/{id}")
    public TaskDto get(@PathVariable Long id) {
        var t = task(id);
        return TaskDto.of(t, roomNumber(t));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','MAINTENANCE','RECEPTIONIST')")
    public TaskDto create(@RequestBody CreateRequest req) {
        if (req.title() == null || req.title().isBlank()) throw ApiException.badRequest("title is required");
        var t = service.create(context.currentHotelId(), req.roomId(), req.employeeId(), req.assignedTo(),
                req.title(), req.description(),
                req.priority() == null ? null : Priority.valueOf(req.priority()),
                req.cost(), Boolean.TRUE.equals(req.blockRoom()), req.blockFrom(), req.blockTo(),
                Boolean.TRUE.equals(req.outOfService()));
        return TaskDto.of(t, roomNumber(t));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','MAINTENANCE','RECEPTIONIST')")
    public TaskDto update(@PathVariable Long id, @RequestBody UpdateRequest req) {
        var t = service.update(id, req.title(), req.description(),
                req.priority() == null ? null : Priority.valueOf(req.priority()),
                req.status() == null ? null : MaintenanceStatus.valueOf(req.status()),
                req.cost(), req.assignedTo(), req.employeeId(), req.notes());
        return TaskDto.of(t, roomNumber(t));
    }

    @GetMapping("/blocks")
    public List<BlockDto> blocks() {
        return blocks.findByHotelId(context.currentHotelId()).stream()
                .map(b -> new BlockDto(b.getId(), b.getRoomId(),
                        rooms.findById(b.getRoomId()).map(r -> r.getRoomNumber()).orElse(null),
                        b.getStartDate(), b.getEndDate(), b.getReason(), b.isActive())).toList();
    }

    private MaintenanceTask task(Long id) {
        return tasks.findById(id).orElseThrow(() -> ApiException.notFound("MaintenanceTask", id));
    }

    private String roomNumber(MaintenanceTask t) {
        return t.getRoomId() == null ? null
                : rooms.findById(t.getRoomId()).map(r -> r.getRoomNumber()).orElse(null);
    }
}
