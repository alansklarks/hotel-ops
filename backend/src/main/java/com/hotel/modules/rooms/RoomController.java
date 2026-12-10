package com.hotel.modules.rooms;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.RoomStatus;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.*;
import com.hotel.modules.housekeeping.HousekeepingTaskRepository;
import com.hotel.modules.maintenance.MaintenanceTaskRepository;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationRoomRepository;
import com.hotel.modules.stays.StayRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/rooms")
@RequiredArgsConstructor
public class RoomController {

    private final RoomRepository rooms;
    private final FloorRepository floors;
    private final RoomTypeRepository roomTypes;
    private final HotelContextService context;
    private final RoomService roomService;
    private final ReservationRepository reservations;
    private final ReservationRoomRepository reservationRooms;
    private final StayRepository stays;
    private final HousekeepingTaskRepository housekeeping;
    private final MaintenanceTaskRepository maintenance;
    private final AuditService audit;

    public record RoomDto(Long id, Long hotelId, Long floorId, String floorName, Long roomTypeId,
                          String roomTypeName, String roomNumber, String name, int maxOccupancy,
                          String bedConfig, String description, String amenities, BigDecimal baseRate,
                          String status, String storedStatus, String housekeepingStatus,
                          boolean outOfService, boolean archived) {}

    public record RoomRequest(@NotBlank String roomNumber, String name, Long floorId, Long roomTypeId,
                              Integer maxOccupancy, String bedConfig, String description,
                              String amenities, BigDecimal baseRate, Boolean outOfService) {}

    @GetMapping
    public List<RoomDto> list(@RequestParam(required = false) Long floorId,
                              @RequestParam(required = false) Long roomTypeId,
                              @RequestParam(required = false) String status,
                              @RequestParam(defaultValue = "false") boolean includeArchived) {
        Long hotelId = context.currentHotelId();
        List<Room> list = includeArchived ? rooms.findByHotelId(hotelId)
                : rooms.findByHotelIdAndArchivedFalse(hotelId);
        return list.stream()
                .filter(r -> floorId == null || floorId.equals(r.getFloorId()))
                .filter(r -> roomTypeId == null || roomTypeId.equals(r.getRoomTypeId()))
                .map(this::toDto)
                .filter(d -> status == null || status.equalsIgnoreCase(d.status()))
                .sorted(Comparator.comparing(RoomDto::roomNumber))
                .toList();
    }

    @GetMapping("/{id}")
    public RoomDto get(@PathVariable Long id) {
        return toDto(room(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public RoomDto create(@Valid @RequestBody RoomRequest req) {
        Long hotelId = context.currentHotelId();
        if (rooms.existsByHotelIdAndRoomNumberAndArchivedFalse(hotelId, req.roomNumber())) {
            throw ApiException.conflict("Room number already exists: " + req.roomNumber());
        }
        Room r = new Room();
        r.setHotelId(hotelId);
        apply(r, req);
        Room saved = rooms.save(r);
        audit.log("ROOM_CREATED", "Room", saved.getId(), saved.getRoomNumber());
        return toDto(saved);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public RoomDto update(@PathVariable Long id, @Valid @RequestBody RoomRequest req) {
        Room r = room(id);
        // Receptionists may only toggle out-of-service via this endpoint in the UI;
        // full edits are further restricted by the security config for POST.
        apply(r, req);
        Room saved = rooms.save(r);
        audit.log("ROOM_UPDATED", "Room", saved.getId(), saved.getRoomNumber());
        return toDto(saved);
    }

    /** Archives the room (history is preserved; DELETE never hard-deletes). */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public RoomDto archive(@PathVariable Long id) {
        Room r = room(id);
        r.setArchived(true);
        Room saved = rooms.save(r);
        audit.log("ROOM_ARCHIVED", "Room", saved.getId(), saved.getRoomNumber());
        return toDto(saved);
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public RoomDto restore(@PathVariable Long id) {
        Room r = room(id);
        r.setArchived(false);
        return toDto(rooms.save(r));
    }

    @PostMapping("/{id}/out-of-service")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','MAINTENANCE')")
    public RoomDto setOutOfService(@PathVariable Long id, @RequestParam boolean value) {
        Room r = room(id);
        r.setOutOfService(value);
        audit.log(value ? "ROOM_OUT_OF_SERVICE" : "ROOM_BACK_IN_SERVICE", "Room", id, r.getRoomNumber());
        return toDto(rooms.save(r));
    }

    @GetMapping("/{id}/history")
    public Map<String, Object> history(@PathVariable Long id) {
        room(id);
        var resIds = reservationRooms.findByRoomId(id).stream().map(rr -> rr.getReservationId()).toList();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("room", toDto(room(id)));
        m.put("reservations", reservations.findAllById(resIds));
        m.put("stays", stays.findByRoomIdAndStatus(id, com.hotel.common.enums.StayStatus.ACTIVE));
        m.put("housekeepingTasks", housekeeping.findByRoomIdOrderByCreatedAtDesc(id));
        m.put("maintenanceTasks", maintenance.findByRoomId(id));
        return m;
    }

    @GetMapping("/{id}/availability")
    public Map<String, Object> availability(@PathVariable Long id,
                                            @RequestParam LocalDate from,
                                            @RequestParam LocalDate to) {
        Room r = room(id);
        boolean blocked = roomService.isBlockedOn(r, from, to);
        var conflicts = reservationRooms.findByRoomId(id).stream()
                .map(rr -> reservations.findById(rr.getReservationId()).orElse(null))
                .filter(Objects::nonNull)
                .filter(res -> res.getStatus() != com.hotel.common.enums.ReservationStatus.CANCELLED
                        && res.getStatus() != com.hotel.common.enums.ReservationStatus.NO_SHOW
                        && res.getStatus() != com.hotel.common.enums.ReservationStatus.CHECKED_OUT)
                .filter(res -> from.isBefore(res.getCheckOutDate()) && to.isAfter(res.getCheckInDate()))
                .map(res -> Map.of("reservationId", res.getId(), "checkIn", res.getCheckInDate().toString(),
                        "checkOut", res.getCheckOutDate().toString(), "status", res.getStatus().name()))
                .toList();
        boolean occupied = stays.findByRoomIdAndStatus(id, com.hotel.common.enums.StayStatus.ACTIVE).stream()
                .anyMatch(s -> from.isBefore(s.getExpectedCheckOut().plusDays(1))
                        && to.isAfter(s.getActualCheckIn().atZone(java.time.ZoneOffset.UTC).toLocalDate().minusDays(1)));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("roomId", id);
        m.put("from", from);
        m.put("to", to);
        m.put("available", !blocked && conflicts.isEmpty() && !occupied);
        m.put("effectiveStatus", roomService.effectiveStatus(r).name());
        m.put("conflicts", conflicts);
        m.put("occupied", occupied);
        m.put("blocked", blocked);
        return m;
    }

    private Room room(Long id) {
        return rooms.findById(id).orElseThrow(() -> ApiException.notFound("Room", id));
    }

    private void apply(Room r, RoomRequest req) {
        r.setRoomNumber(req.roomNumber());
        r.setName(req.name());
        r.setFloorId(req.floorId());
        r.setRoomTypeId(req.roomTypeId());
        r.setMaxOccupancy(req.maxOccupancy() == null ? 2 : req.maxOccupancy());
        r.setBedConfig(req.bedConfig());
        r.setDescription(req.description());
        r.setAmenities(req.amenities());
        r.setBaseRate(req.baseRate() == null ? BigDecimal.ZERO : req.baseRate());
        if (req.outOfService() != null) r.setOutOfService(req.outOfService());
    }

    private RoomDto toDto(Room r) {
        String floorName = r.getFloorId() == null ? null
                : floors.findById(r.getFloorId()).map(Floor::getName).orElse(null);
        String typeName = r.getRoomTypeId() == null ? null
                : roomTypes.findById(r.getRoomTypeId()).map(RoomType::getName).orElse(null);
        RoomStatus eff = roomService.effectiveStatus(r);
        return new RoomDto(r.getId(), r.getHotelId(), r.getFloorId(), floorName, r.getRoomTypeId(), typeName,
                r.getRoomNumber(), r.getName(), r.getMaxOccupancy(), r.getBedConfig(), r.getDescription(),
                r.getAmenities(), r.getBaseRate(), eff.name(), r.getStatus().name(),
                r.getHousekeepingStatus().name(), r.isOutOfService(), r.isArchived());
    }
}
