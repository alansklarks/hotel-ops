package com.hotel.modules.reports;

import com.hotel.common.enums.ReservationStatus;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.maintenance.MaintenanceTaskRepository;
import com.hotel.modules.payments.PaymentRepository;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.modules.rooms.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReservationRepository reservations;
    private final ReservationService reservationService;
    private final PaymentRepository payments;
    private final RoomRepository rooms;
    private final MaintenanceTaskRepository maintenance;
    private final HotelContextService context;

    private static BigDecimal money(BigDecimal v) {
        return v == null ? BigDecimal.ZERO.setScale(2) : v.setScale(2, RoundingMode.HALF_UP);
    }

    private List<LocalDate> days(LocalDate from, LocalDate to) {
        List<LocalDate> result = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) result.add(d);
        return result;
    }

    @GetMapping("/occupancy")
    public List<Map<String, Object>> occupancy(@RequestParam(required = false) LocalDate from,
                                               @RequestParam(required = false) LocalDate to) {
        LocalDate f = from == null ? LocalDate.now().minusDays(29) : from;
        LocalDate t = to == null ? LocalDate.now() : to;
        Long hotelId = context.currentHotelId();
        long total = rooms.findByHotelIdAndArchivedFalse(hotelId).size();
        var all = reservations.findByHotelId(hotelId);
        return days(f, t).stream().map(d -> {
            long occupied = all.stream()
                    .filter(r -> r.getStatus() != ReservationStatus.CANCELLED && r.getStatus() != ReservationStatus.NO_SHOW)
                    .filter(r -> !d.isBefore(r.getCheckInDate()) && d.isBefore(r.getCheckOutDate()))
                    .flatMap(r -> reservationService.roomIdsOf(r.getId()).stream()).distinct().count();
            double pct = total == 0 ? 0 : Math.round(occupied * 1000.0 / total) / 10.0;
            return Map.<String, Object>of("date", d.toString(), "totalRooms", total,
                    "occupiedRooms", occupied, "occupancyPercent", pct);
        }).toList();
    }

    @GetMapping("/revenue")
    public Map<String, Object> revenue(@RequestParam(required = false) LocalDate from,
                                       @RequestParam(required = false) LocalDate to) {
        LocalDate f = from == null ? LocalDate.now().minusDays(29) : from;
        LocalDate t = to == null ? LocalDate.now() : to;
        Instant start = f.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant end = t.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        BigDecimal totalRevenue = money(payments.sumBetween(start, end));
        long totalRooms = rooms.findByHotelIdAndArchivedFalse(context.currentHotelId()).size();
        long periodDays = ChronoUnit.DAYS.between(f, t) + 1;

        // Occupied room-nights from reservations overlapping the period.
        long occupiedRoomNights = 0;
        for (var res : reservations.findByHotelId(context.currentHotelId())) {
            if (res.getStatus() == ReservationStatus.CANCELLED || res.getStatus() == ReservationStatus.NO_SHOW) continue;
            LocalDate s = res.getCheckInDate().isBefore(f) ? f : res.getCheckInDate();
            LocalDate e = res.getCheckOutDate().isAfter(t.plusDays(1)) ? t.plusDays(1) : res.getCheckOutDate();
            if (e.isAfter(s)) {
                occupiedRoomNights += ChronoUnit.DAYS.between(s, e) * Math.max(1, reservationService.roomIdsOf(res.getId()).size());
            }
        }
        BigDecimal adr = occupiedRoomNights == 0 ? BigDecimal.ZERO.setScale(2)
                : totalRevenue.divide(BigDecimal.valueOf(occupiedRoomNights), 2, RoundingMode.HALF_UP);
        long availableRoomNights = totalRooms * periodDays;
        BigDecimal revpar = availableRoomNights == 0 ? BigDecimal.ZERO.setScale(2)
                : totalRevenue.divide(BigDecimal.valueOf(availableRoomNights), 2, RoundingMode.HALF_UP);

        List<Map<String, Object>> daily = days(f, t).stream().map(d -> {
            Instant ds = d.atStartOfDay(ZoneOffset.UTC).toInstant();
            Instant de = d.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
            return Map.<String, Object>of("date", d.toString(), "revenue", money(payments.sumBetween(ds, de)));
        }).toList();

        return Map.of("from", f, "to", t, "totalRevenue", totalRevenue, "daily", daily,
                "occupiedRoomNights", occupiedRoomNights, "availableRoomNights", availableRoomNights,
                "adr", adr, "revpar", revpar, "currency", context.currentHotel().getCurrency());
    }

    @GetMapping("/arrivals-departures")
    public Map<String, Object> arrivalsDepartures(@RequestParam LocalDate date) {
        Long hotelId = context.currentHotelId();
        return Map.of("date", date,
                "arrivals", reservations.findByHotelIdAndCheckInDate(hotelId, date).size(),
                "departures", reservations.findByHotelIdAndCheckOutDate(hotelId, date).size());
    }

    @GetMapping("/outstanding")
    public List<Map<String, Object>> outstanding() {
        return reservations.findByHotelId(context.currentHotelId()).stream()
                .filter(r -> r.getStatus() != ReservationStatus.CANCELLED)
                .map(r -> Map.<String, Object>of("reservationId", r.getId(), "guestId", r.getGuestId(),
                        "totalAmount", money(r.getTotalAmount()),
                        "paidAmount", money(reservationService.paidAmount(r.getId())),
                        "outstandingAmount", money(reservationService.outstanding(r))))
                .filter(m -> ((BigDecimal) m.get("outstandingAmount")).compareTo(BigDecimal.ZERO) > 0)
                .toList();
    }

    @GetMapping("/cancellations")
    public Map<String, Object> cancellations(@RequestParam(required = false) LocalDate from,
                                             @RequestParam(required = false) LocalDate to) {
        var all = reservations.findByHotelId(context.currentHotelId());
        long cancelled = all.stream().filter(r -> r.getStatus() == ReservationStatus.CANCELLED).count();
        long noShow = all.stream().filter(r -> r.getStatus() == ReservationStatus.NO_SHOW).count();
        double rate = all.isEmpty() ? 0 : Math.round(cancelled * 1000.0 / all.size()) / 10.0;
        return Map.of("totalReservations", all.size(), "cancelled", cancelled, "noShow", noShow,
                "cancellationRatePercent", rate);
    }

    @GetMapping("/room-utilization")
    public List<Map<String, Object>> roomUtilization(@RequestParam(required = false) LocalDate from,
                                                     @RequestParam(required = false) LocalDate to) {
        LocalDate f = from == null ? LocalDate.now().minusDays(29) : from;
        LocalDate t = to == null ? LocalDate.now() : to;
        long periodNights = Math.max(1, ChronoUnit.DAYS.between(f, t) + 1);
        Map<Long, Long> nightsByRoom = new HashMap<>();
        for (var res : reservations.findByHotelId(context.currentHotelId())) {
            if (res.getStatus() == ReservationStatus.CANCELLED || res.getStatus() == ReservationStatus.NO_SHOW) continue;
            LocalDate s = res.getCheckInDate().isBefore(f) ? f : res.getCheckInDate();
            LocalDate e = res.getCheckOutDate().isAfter(t.plusDays(1)) ? t.plusDays(1) : res.getCheckOutDate();
            if (!e.isAfter(s)) continue;
            long n = ChronoUnit.DAYS.between(s, e);
            reservationService.roomIdsOf(res.getId()).forEach(rid -> nightsByRoom.merge(rid, n, Long::sum));
        }
        return rooms.findByHotelIdAndArchivedFalse(context.currentHotelId()).stream()
                .map(r -> {
                    long n = nightsByRoom.getOrDefault(r.getId(), 0L);
                    double pct = Math.round(n * 1000.0 / periodNights) / 10.0;
                    return Map.<String, Object>of("roomId", r.getId(), "roomNumber", r.getRoomNumber(),
                            "bookedNights", n, "periodNights", periodNights, "utilizationPercent", pct);
                }).toList();
    }

    @GetMapping("/maintenance-expenses")
    public Map<String, Object> maintenanceExpenses() {
        var tasks = maintenance.findByHotelId(context.currentHotelId());
        BigDecimal total = tasks.stream().map(t -> t.getCost() == null ? BigDecimal.ZERO : t.getCost())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return Map.of("taskCount", tasks.size(), "totalCost", money(total));
    }

    @GetMapping("/export.pdf")
    public ResponseEntity<byte[]> exportPdf(@RequestParam(required = false) LocalDate from,
                                            @RequestParam(required = false) LocalDate to) {
        var occ = occupancy(from, to);
        var rev = revenue(from, to);
        List<String> lines = new ArrayList<>();
        lines.add("Period: " + rev.get("from") + " to " + rev.get("to"));
        lines.add("Total revenue: " + rev.get("totalRevenue") + " " + rev.get("currency"));
        lines.add("ADR: " + rev.get("adr") + "  RevPAR: " + rev.get("revpar"));
        lines.add("");
        lines.add("date, occupancy%, revenue");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> daily = (List<Map<String, Object>>) rev.get("daily");
        Map<String, Object> revByDate = new HashMap<>();
        daily.forEach(d -> revByDate.put(String.valueOf(d.get("date")), d.get("revenue")));
        occ.forEach(row -> lines.add(row.get("date") + ", " + row.get("occupancyPercent") + "%, "
                + revByDate.getOrDefault(String.valueOf(row.get("date")), 0)));
        byte[] pdf = com.hotel.modules.payments.PdfUtil.textPdf(
                "Hotel Report — " + context.currentHotel().getName(), lines);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"hotel-report.pdf\"")
                .body(pdf);
    }

    @GetMapping("/export.csv")
    public ResponseEntity<byte[]> exportCsv(@RequestParam(required = false) LocalDate from,
                                            @RequestParam(required = false) LocalDate to) {
        var occ = occupancy(from, to);
        var rev = revenue(from, to);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> daily = (List<Map<String, Object>>) rev.get("daily");
        Map<String, BigDecimal> revByDate = new HashMap<>();
        daily.forEach(d -> revByDate.put(String.valueOf(d.get("date")), (BigDecimal) d.get("revenue")));

        StringBuilder csv = new StringBuilder("date,totalRooms,occupiedRooms,occupancyPercent,revenue\n");
        occ.forEach(row -> csv.append(row.get("date")).append(",")
                .append(row.get("totalRooms")).append(",")
                .append(row.get("occupiedRooms")).append(",")
                .append(row.get("occupancyPercent")).append(",")
                .append(revByDate.getOrDefault(String.valueOf(row.get("date")), BigDecimal.ZERO))
                .append("\n"));
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"hotel-report.csv\"")
                .body(csv.toString().getBytes(StandardCharsets.UTF_8));
    }
}
