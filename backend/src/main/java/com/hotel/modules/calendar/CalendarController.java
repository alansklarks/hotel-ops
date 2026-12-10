package com.hotel.modules.calendar;

import com.hotel.common.enums.ReservationStatus;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.maintenance.MaintenanceTaskRepository;
import com.hotel.modules.maintenance.RoomBlockRepository;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationRoomRepository;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.stays.StayRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/calendar")
@RequiredArgsConstructor
public class CalendarController {

    private final RoomRepository rooms;
    private final ReservationRepository reservations;
    private final ReservationRoomRepository reservationRooms;
    private final StayRepository stays;
    private final MaintenanceTaskRepository maintenance;
    private final RoomBlockRepository blocks;
    private final GuestRepository guests;
    private final HotelContextService context;

    public record RoomResource(String id, String title, String roomNumber, Long roomId, String roomType) {}

    public record CalendarEvent(String id, String title, String start, String end, String resourceId,
                                String type, Long reservationId, Long roomId, String status, String guestName) {}

    @GetMapping("/rooms")
    public List<RoomResource> rooms() {
        List<RoomResource> result = new ArrayList<>();
        result.add(new RoomResource("unassigned", "Unassigned", null, null, null));
        rooms.findByHotelIdAndArchivedFalse(context.currentHotelId()).stream()
                .sorted(Comparator.comparing(r -> r.getRoomNumber()))
                .forEach(r -> result.add(new RoomResource(String.valueOf(r.getId()),
                        "Room " + r.getRoomNumber(), r.getRoomNumber(), r.getId(), null)));
        return result;
    }

    @GetMapping("/events")
    public List<CalendarEvent> events(@RequestParam(required = false) LocalDate from,
                                      @RequestParam(required = false) LocalDate to,
                                      @RequestParam(required = false) Long roomTypeId,
                                      @RequestParam(required = false) String status) {
        LocalDate start = from == null ? LocalDate.now().minusDays(7) : from;
        LocalDate end = to == null ? LocalDate.now().plusDays(30) : to;
        Long hotelId = context.currentHotelId();
        List<CalendarEvent> events = new ArrayList<>();

        for (var res : reservations.findByHotelId(hotelId)) {
            if (status != null && !res.getStatus().name().equalsIgnoreCase(status)) continue;
            if (res.getCheckOutDate().isBefore(start) || res.getCheckInDate().isAfter(end)) continue;
            var roomIds = reservationRooms.findByReservationId(res.getId()).stream()
                    .map(rr -> rr.getRoomId()).toList();
            String guestName = guests.findById(res.getGuestId())
                    .map(g -> g.getFirstName() + " " + g.getLastName()).orElse("Guest");
            if (roomIds.isEmpty()) {
                events.add(new CalendarEvent("res-" + res.getId() + "-none", guestName + " (unassigned)",
                        res.getCheckInDate().toString(), res.getCheckOutDate().toString(), "unassigned",
                        "RESERVATION", res.getId(), null, res.getStatus().name(), guestName));
            }
            for (Long roomId : roomIds) {
                if (roomTypeId != null) {
                    var room = rooms.findById(roomId).orElse(null);
                    if (room == null || !roomTypeId.equals(room.getRoomTypeId())) continue;
                }
                String roomNumber = rooms.findById(roomId).map(r -> r.getRoomNumber()).orElse("?");
                events.add(new CalendarEvent("res-" + res.getId() + "-" + roomId,
                        guestName + " · Room " + roomNumber,
                        res.getCheckInDate().toString(), res.getCheckOutDate().toString(), String.valueOf(roomId),
                        "RESERVATION", res.getId(), roomId, res.getStatus().name(), guestName));
            }
        }

        for (var stay : stays.findByStatus(com.hotel.common.enums.StayStatus.ACTIVE)) {
            if (stay.getExpectedCheckOut().isBefore(start)) continue;
            String guestName = guests.findById(stay.getGuestId())
                    .map(g -> g.getFirstName() + " " + g.getLastName()).orElse("Guest");
            events.add(new CalendarEvent("stay-" + stay.getId(), guestName + " (in-house)",
                    stay.getActualCheckIn().atZone(java.time.ZoneOffset.UTC).toLocalDate().toString(), stay.getExpectedCheckOut().toString(),
                    String.valueOf(stay.getRoomId()), "STAY", stay.getReservationId(), stay.getRoomId(),
                    "ACTIVE", guestName));
        }

        for (var b : blocks.findByHotelId(hotelId)) {
            if (!b.isActive() || b.getEndDate().isBefore(start) || b.getStartDate().isAfter(end)) continue;
            events.add(new CalendarEvent("block-" + b.getId(), "Blocked: " + (b.getReason() == null ? "" : b.getReason()),
                    b.getStartDate().toString(), b.getEndDate().plusDays(1).toString(),
                    String.valueOf(b.getRoomId()), "BLOCK", null, b.getRoomId(), "BLOCKED", null));
        }

        for (var t : maintenance.findByHotelId(hotelId)) {
            if (t.getRoomId() == null) continue;
            if (t.getStatus() == com.hotel.common.enums.MaintenanceStatus.COMPLETED
                    || t.getStatus() == com.hotel.common.enums.MaintenanceStatus.CANCELLED) continue;
            LocalDate s = t.getCreatedAt() == null ? start : t.getCreatedAt().atZone(java.time.ZoneOffset.UTC).toLocalDate();
            if (s.isBefore(start)) s = start;
            events.add(new CalendarEvent("maint-" + t.getId(), "Maintenance: " + t.getTitle(),
                    s.toString(), end.toString(), String.valueOf(t.getRoomId()),
                    "MAINTENANCE", null, t.getRoomId(), t.getStatus().name(), null));
        }
        return events;
    }

    @GetMapping("/availability")
    public Map<String, Object> availability(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        Long hotelId = context.currentHotelId();
        Set<Long> blocked = new HashSet<>();
        for (var res : reservations.findByHotelId(hotelId)) {
            if (res.getStatus() == ReservationStatus.CANCELLED || res.getStatus() == ReservationStatus.NO_SHOW
                    || res.getStatus() == ReservationStatus.CHECKED_OUT) continue;
            if (from.isBefore(res.getCheckOutDate()) && to.isAfter(res.getCheckInDate())) {
                reservationRooms.findByReservationId(res.getId()).forEach(rr -> blocked.add(rr.getRoomId()));
            }
        }
        List<Map<String, Object>> free = rooms.findByHotelIdAndArchivedFalse(hotelId).stream()
                .filter(r -> !r.isOutOfService() && !blocked.contains(r.getId()))
                .map(r -> Map.<String, Object>of("roomId", r.getId(), "roomNumber", r.getRoomNumber()))
                .toList();
        return Map.of("from", from, "to", to, "availableRooms", free);
    }
}
