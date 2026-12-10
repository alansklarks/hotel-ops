package com.hotel.modules.housekeeping;

import com.hotel.common.enums.HousekeepingStatus;
import com.hotel.common.enums.HousekeepingType;
import com.hotel.common.enums.Priority;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.rooms.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/housekeeping/tasks")
@RequiredArgsConstructor
public class HousekeepingController {

    private final HousekeepingTaskRepository tasks;
    private final HousekeepingService service;
    private final HotelContextService context;
    private final RoomRepository rooms;

    public record TaskDto(Long id, Long hotelId, Long roomId, String roomNumber, Long stayId,
                          Long employeeId, String assignedTo, String taskType, String priority,
                          String status, String inspectionResult, String notes,
                          Instant createdAt, Instant startedAt, Instant completedAt, Instant inspectedAt) {
        static TaskDto of(HousekeepingTask t, String roomNumber) {
            return new TaskDto(t.getId(), t.getHotelId(), t.getRoomId(), roomNumber, t.getStayId(),
                    t.getEmployeeId(), t.getAssignedTo(), t.getTaskType().name(), t.getPriority().name(),
                    t.getStatus().name(), t.getInspectionResult(), t.getNotes(),
                    t.getCreatedAt(), t.getStartedAt(), t.getCompletedAt(), t.getInspectedAt());
        }
    }

    public record CreateRequest(Long roomId, Long employeeId, String assignedTo, String taskType,
                                String priority, String notes) {}

    public record UpdateRequest(Long employeeId, String assignedTo, String priority, String status) {}

    @GetMapping
    public List<TaskDto> list(@RequestParam(required = false) String status) {
        Long hotelId = context.currentHotelId();
        var all = status == null ? tasks.findByHotelId(hotelId)
                : tasks.findByHotelIdAndStatus(hotelId, HousekeepingStatus.valueOf(status));
        return all.stream().map(t -> TaskDto.of(t, roomNumber(t))).toList();
    }

    @GetMapping("/{id}")
    public TaskDto get(@PathVariable Long id) {
        return TaskDto.of(task(id), roomNumber(task(id)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','HOUSEKEEPING')")
    public TaskDto create(@RequestBody CreateRequest req) {
        if (req.roomId() == null) throw ApiException.badRequest("roomId is required");
        var t = service.create(context.currentHotelId(), req.roomId(), null, req.employeeId(),
                req.assignedTo(),
                req.taskType() == null ? null : HousekeepingType.valueOf(req.taskType()),
                req.priority() == null ? null : Priority.valueOf(req.priority()),
                req.notes());
        return TaskDto.of(t, roomNumber(t));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','HOUSEKEEPING')")
    public TaskDto update(@PathVariable Long id, @RequestBody UpdateRequest req) {
        HousekeepingTask t = task(id);
        if (req.status() != null) {
            return switch (HousekeepingStatus.valueOf(req.status())) {
                case CLEANING -> TaskDto.of(service.start(id), roomNumber(t));
                case CLEAN -> TaskDto.of(service.complete(id), roomNumber(t));
                case INSPECTED -> TaskDto.of(service.inspect(id, "Passed"), roomNumber(t));
                default -> TaskDto.of(service.updateAssignment(id, req.employeeId(), req.assignedTo(),
                        req.priority() == null ? null : Priority.valueOf(req.priority())), roomNumber(t));
            };
        }
        var saved = service.updateAssignment(id, req.employeeId(), req.assignedTo(),
                req.priority() == null ? null : Priority.valueOf(req.priority()));
        return TaskDto.of(saved, roomNumber(saved));
    }

    @PostMapping("/{id}/start")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','HOUSEKEEPING')")
    public TaskDto start(@PathVariable Long id) {
        var t = service.start(id);
        return TaskDto.of(t, roomNumber(t));
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST','HOUSEKEEPING')")
    public TaskDto complete(@PathVariable Long id) {
        var t = service.complete(id);
        return TaskDto.of(t, roomNumber(t));
    }

    public record InspectRequest(String result) {}

    @PostMapping("/{id}/inspect")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','HOUSEKEEPING')")
    public TaskDto inspect(@PathVariable Long id, @RequestBody(required = false) InspectRequest req) {
        var t = service.inspect(id, req == null ? "Passed" : req.result());
        return TaskDto.of(t, roomNumber(t));
    }

    private HousekeepingTask task(Long id) {
        return tasks.findById(id).orElseThrow(() -> ApiException.notFound("HousekeepingTask", id));
    }

    private String roomNumber(HousekeepingTask t) {
        return rooms.findById(t.getRoomId()).map(r -> r.getRoomNumber()).orElse(null);
    }
}
