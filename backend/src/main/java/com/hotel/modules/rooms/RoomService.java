package com.hotel.modules.rooms;

import com.hotel.common.enums.*;
import com.hotel.modules.housekeeping.HousekeepingTask;
import com.hotel.modules.housekeeping.HousekeepingTaskRepository;
import com.hotel.modules.maintenance.MaintenanceTaskRepository;
import com.hotel.modules.maintenance.RoomBlockRepository;
import com.hotel.modules.reservations.Reservation;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationRoomRepository;
import com.hotel.modules.stays.StayRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * Room status is derived, never trusted from a single stored field:
 * maintenance blocks/tasks, active stays, housekeeping state and
 * reservations covering today all contribute (PLAN §4.2 / §15).
 */
@Service
@RequiredArgsConstructor
public class RoomService {

    private final RoomRepository rooms;
    private final StayRepository stays;
    private final HousekeepingTaskRepository housekeeping;
    private final MaintenanceTaskRepository maintenance;
    private final RoomBlockRepository blocks;
    private final ReservationRepository reservations;
    private final ReservationRoomRepository reservationRooms;

    private static final Set<MaintenanceStatus> OPEN_MAINTENANCE = Set.of(
            MaintenanceStatus.OPEN, MaintenanceStatus.ASSIGNED,
            MaintenanceStatus.IN_PROGRESS, MaintenanceStatus.WAITING_FOR_PARTS);

    @Transactional(readOnly = true)
    public RoomStatus effectiveStatus(Room room) {
        return effectiveStatus(room, LocalDate.now());
    }

    @Transactional(readOnly = true)
    public RoomStatus effectiveStatus(Room room, LocalDate date) {
        if (room.isArchived() || room.isOutOfService()) return RoomStatus.OUT_OF_SERVICE;

        boolean blocked = blocks.findByRoomIdAndActiveTrue(room.getId()).stream()
                .anyMatch(b -> !date.isBefore(b.getStartDate()) && !date.isAfter(b.getEndDate()));
        if (blocked) return RoomStatus.MAINTENANCE;

        boolean openMaintenance = maintenance.findByRoomId(room.getId()).stream()
                .anyMatch(t -> OPEN_MAINTENANCE.contains(t.getStatus()));
        if (openMaintenance) return RoomStatus.MAINTENANCE;

        boolean occupied = !stays.findByRoomIdAndStatus(room.getId(), StayStatus.ACTIVE).isEmpty();
        if (occupied) return RoomStatus.OCCUPIED;

        var latest = housekeeping.findTopByRoomIdOrderByCreatedAtDesc(room.getId());
        if (latest.isPresent()) {
            HousekeepingTask t = latest.get();
            switch (t.getStatus()) {
                case PENDING, REQUIRES_ATTENTION -> { return RoomStatus.DIRTY; }
                case CLEANING -> { return RoomStatus.CLEANING; }
                case CLEAN -> { return RoomStatus.CLEAN; }
                case INSPECTED -> { /* fall through to availability */ }
            }
        }

        boolean reservedToday = reservationRooms.findByRoomId(room.getId()).stream()
                .map(rr -> reservations.findById(rr.getReservationId()).orElse(null))
                .filter(r -> r != null)
                .filter(r -> r.getStatus() == ReservationStatus.CONFIRMED
                        || r.getStatus() == ReservationStatus.PENDING
                        || r.getStatus() == ReservationStatus.CHECKED_IN)
                .anyMatch(r -> !date.isBefore(r.getCheckInDate()) && date.isBefore(r.getCheckOutDate()));
        if (reservedToday) return RoomStatus.RESERVED;

        return RoomStatus.AVAILABLE;
    }

    /** A room may be checked into only when inspected/clean-ready and not blocked. */
    @Transactional(readOnly = true)
    public boolean isReadyForCheckIn(Room room) {
        RoomStatus eff = effectiveStatus(room);
        if (eff == RoomStatus.MAINTENANCE || eff == RoomStatus.OUT_OF_SERVICE
                || eff == RoomStatus.DIRTY || eff == RoomStatus.CLEANING
                || eff == RoomStatus.CLEAN || eff == RoomStatus.OCCUPIED) {
            return false;
        }
        // If any housekeeping task is still open (not inspected), not ready.
        var latest = housekeeping.findTopByRoomIdOrderByCreatedAtDesc(room.getId());
        return latest.isEmpty() || latest.get().getStatus() == HousekeepingStatus.INSPECTED;
    }

    /** True when an active block/maintenance restriction overlaps [in,out). */
    @Transactional(readOnly = true)
    public boolean isBlockedOn(Room room, LocalDate in, LocalDate out) {
        if (room.isOutOfService() || room.isArchived()) return true;
        boolean blocked = blocks.findByRoomIdAndActiveTrue(room.getId()).stream()
                .anyMatch(b -> in.isBefore(b.getEndDate().plusDays(1)) && out.isAfter(b.getStartDate().minusDays(1)));
        if (blocked) return true;
        return maintenance.findByRoomId(room.getId()).stream()
                .anyMatch(t -> OPEN_MAINTENANCE.contains(t.getStatus()));
    }

    @Transactional(readOnly = true)
    public List<Room> activeRooms(Long hotelId) {
        return rooms.findByHotelIdAndArchivedFalse(hotelId);
    }
}
