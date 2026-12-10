package com.hotel.modules.dashboard;

import com.hotel.common.enums.ReservationStatus;
import com.hotel.common.enums.RoomStatus;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.housekeeping.HousekeepingTaskRepository;
import com.hotel.modules.payments.PaymentRepository;
import com.hotel.modules.reservations.Reservation;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.rooms.RoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final RoomRepository rooms;
    private final RoomService roomService;
    private final ReservationRepository reservations;
    private final ReservationService reservationService;
    private final HousekeepingTaskRepository housekeeping;
    private final PaymentRepository payments;
    private final GuestRepository guests;
    private final HotelContextService context;

    public record ArrivalDto(Long reservationId, Long guestId, String guestName, String roomNumber,
                             LocalDate checkIn, LocalDate checkOut, String status) {}

    @GetMapping("/summary")
    public Map<String, Object> summary() {
        Long hotelId = context.currentHotelId();
        LocalDate today = LocalDate.now();
        var activeRooms = rooms.findByHotelIdAndArchivedFalse(hotelId);
        Map<RoomStatus, Long> byStatus = activeRooms.stream()
                .map(r -> roomService.effectiveStatus(r))
                .collect(Collectors.groupingBy(s -> s, Collectors.counting()));

        var todaysReservations = reservations.findByHotelIdAndCheckInDate(hotelId, today);
        var departures = reservations.findByHotelIdAndCheckOutDate(hotelId, today);
        var upcoming = reservations.findByHotelId(hotelId).stream()
                .filter(r -> (r.getStatus() == ReservationStatus.CONFIRMED || r.getStatus() == ReservationStatus.PENDING)
                        && !r.getCheckInDate().isBefore(today))
                .sorted(Comparator.comparing(Reservation::getCheckInDate))
                .limit(5).map(this::arrivalDto).toList();

        BigDecimal outstanding = reservations.findByHotelId(hotelId).stream()
                .filter(r -> r.getStatus() != ReservationStatus.CANCELLED)
                .map(reservationService::outstanding)
                .filter(o -> o.compareTo(BigDecimal.ZERO) > 0)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Instant dayStart = today.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant dayEnd = today.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        BigDecimal revenueToday = payments.sumBetween(dayStart, dayEnd);

        long occupied = byStatus.getOrDefault(RoomStatus.OCCUPIED, 0L);
        long total = activeRooms.size();
        BigDecimal occupancy = total == 0 ? BigDecimal.ZERO
                : BigDecimal.valueOf(occupied * 100.0 / total).setScale(1, RoundingMode.HALF_UP);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalRooms", total);
        m.put("availableRooms", byStatus.getOrDefault(RoomStatus.AVAILABLE, 0L));
        m.put("occupiedRooms", occupied);
        m.put("reservedRooms", byStatus.getOrDefault(RoomStatus.RESERVED, 0L));
        m.put("dirtyRooms", byStatus.getOrDefault(RoomStatus.DIRTY, 0L));
        m.put("cleaningRooms", byStatus.getOrDefault(RoomStatus.CLEANING, 0L) + byStatus.getOrDefault(RoomStatus.CLEAN, 0L));
        m.put("maintenanceRooms", byStatus.getOrDefault(RoomStatus.MAINTENANCE, 0L));
        m.put("outOfServiceRooms", byStatus.getOrDefault(RoomStatus.OUT_OF_SERVICE, 0L));
        m.put("roomsRequiringCleaning", byStatus.getOrDefault(RoomStatus.DIRTY, 0L) + byStatus.getOrDefault(RoomStatus.CLEANING, 0L));
        m.put("arrivalsToday", todaysReservations.size());
        m.put("departuresToday", departures.size());
        m.put("expectedCheckIns", todaysReservations.size());
        m.put("expectedCheckOuts", departures.size());
        m.put("occupancyPercent", occupancy);
        m.put("outstandingPayments", outstanding.setScale(2, RoundingMode.HALF_UP));
        m.put("revenueToday", revenueToday == null ? BigDecimal.ZERO : revenueToday);
        m.put("housekeepingWorkload", housekeeping.findByHotelIdAndStatus(hotelId,
                com.hotel.common.enums.HousekeepingStatus.PENDING).size());
        m.put("upcomingReservations", upcoming);
        m.put("arrivals", todaysReservations.stream().map(this::arrivalDto).toList());
        m.put("departures", departures.stream().map(this::arrivalDto).toList());
        m.put("currency", context.currentHotel().getCurrency());
        return m;
    }

    @GetMapping("/arrivals")
    public List<ArrivalDto> arrivals() {
        return reservations.findByHotelIdAndCheckInDate(context.currentHotelId(), LocalDate.now())
                .stream().map(this::arrivalDto).toList();
    }

    @GetMapping("/departures")
    public List<ArrivalDto> departures() {
        return reservations.findByHotelIdAndCheckOutDate(context.currentHotelId(), LocalDate.now())
                .stream().map(this::arrivalDto).toList();
    }

    @GetMapping("/occupancy")
    public Map<String, Object> occupancy(@RequestParam(defaultValue = "14") int days) {
        Long hotelId = context.currentHotelId();
        long total = rooms.findByHotelIdAndArchivedFalse(hotelId).size();
        List<Map<String, Object>> series = new ArrayList<>();
        LocalDate today = LocalDate.now();
        var all = reservations.findByHotelId(hotelId);
        for (int i = days - 1; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            long occupied = all.stream()
                    .filter(r -> r.getStatus() == ReservationStatus.CHECKED_IN
                            || r.getStatus() == ReservationStatus.CONFIRMED
                            || r.getStatus() == ReservationStatus.PENDING)
                    .filter(r -> !d.isBefore(r.getCheckInDate()) && d.isBefore(r.getCheckOutDate()))
                    .flatMap(r -> reservationService.roomIdsOf(r.getId()).stream()).distinct().count();
            double pct = total == 0 ? 0 : Math.round(occupied * 1000.0 / total) / 10.0;
            series.add(Map.of("date", d.toString(), "occupiedRooms", occupied, "totalRooms", total, "occupancyPercent", pct));
        }
        return Map.of("days", days, "series", series);
    }

    private ArrivalDto arrivalDto(Reservation r) {
        String guestName = guests.findById(r.getGuestId()).map(g -> g.getFirstName() + " " + g.getLastName()).orElse(null);
        String roomNumber = reservationService.roomIdsOf(r.getId()).stream().findFirst()
                .flatMap(id -> rooms.findById(id)).map(room -> room.getRoomNumber()).orElse(null);
        return new ArrivalDto(r.getId(), r.getGuestId(), guestName, roomNumber, r.getCheckInDate(), r.getCheckOutDate(), r.getStatus().name());
    }
}
