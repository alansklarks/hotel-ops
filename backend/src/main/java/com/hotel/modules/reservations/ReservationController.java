package com.hotel.modules.reservations;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.ReservationStatus;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.guests.Guest;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/reservations")
@RequiredArgsConstructor
public class ReservationController {

    private final ReservationRepository reservations;
    private final ReservationService service;
    private final GuestRepository guests;
    private final RoomRepository rooms;
    private final HotelContextService context;
    private final CurrentUser currentUser;
    private final AuditService audit;

    public record ReservationDto(Long id, Long guestId, String guestName, List<Long> roomIds,
                                 List<String> roomNumbers, LocalDate checkInDate, LocalDate checkOutDate,
                                 int adults, int children, int nights, BigDecimal ratePerNight,
                                 BigDecimal discount, BigDecimal taxAmount, BigDecimal totalAmount,
                                 BigDecimal depositAmount, BigDecimal paidAmount, BigDecimal outstandingAmount,
                                 String currency, String status, String paymentStatus,
                                 String bookingSource, String specialRequests, String internalNotes) {
        static ReservationDto of(Reservation r, String guestName, List<Room> assigned,
                                 BigDecimal paid, BigDecimal outstanding, String paymentStatus) {
            return new ReservationDto(r.getId(), r.getGuestId(), guestName,
                    assigned.stream().map(Room::getId).toList(),
                    assigned.stream().map(Room::getRoomNumber).toList(),
                    r.getCheckInDate(), r.getCheckOutDate(), r.getAdults(), r.getChildren(), r.getNights(),
                    r.getRatePerNight(), r.getDiscount(), r.getTaxAmount(), r.getTotalAmount(),
                    r.getDepositAmount(), paid, outstanding, r.getCurrency(), r.getStatus().name(),
                    paymentStatus, r.getBookingSource(), r.getSpecialRequests(), r.getInternalNotes());
        }
    }

    public record ReservationRequest(@NotNull Long guestId, List<Long> roomIds,
                                     @NotNull LocalDate checkInDate, @NotNull LocalDate checkOutDate,
                                     Integer adults, Integer children, BigDecimal ratePerNight,
                                     BigDecimal discount, BigDecimal depositAmount,
                                     String bookingSource, String specialRequests, String internalNotes,
                                     String status) {}

    public record AssignRoomRequest(List<Long> roomIds, Long roomId) {
        List<Long> effectiveRoomIds() {
            if (roomIds != null && !roomIds.isEmpty()) return roomIds;
            return roomId == null ? List.of() : List.of(roomId);
        }
    }

    public record MoveRequest(LocalDate checkInDate, LocalDate checkOutDate, List<Long> roomIds, Long roomId) {}

    @GetMapping
    public List<ReservationDto> list(@RequestParam(required = false) String status,
                                     @RequestParam(required = false) Long guestId,
                                     @RequestParam(required = false) LocalDate from,
                                     @RequestParam(required = false) LocalDate to) {
        var all = reservations.findByHotelId(context.currentHotelId());
        return all.stream()
                .filter(r -> status == null || r.getStatus().name().equalsIgnoreCase(status))
                .filter(r -> guestId == null || guestId.equals(r.getGuestId()))
                .filter(r -> from == null || !r.getCheckOutDate().isBefore(from))
                .filter(r -> to == null || !r.getCheckInDate().isAfter(to))
                .map(this::toDto).toList();
    }

    @GetMapping("/{id}")
    public ReservationDto get(@PathVariable Long id) {
        return toDto(reservation(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public ReservationDto create(@Valid @RequestBody ReservationRequest req) {
        guests.findById(req.guestId()).orElseThrow(() -> ApiException.notFound("Guest", req.guestId()));
        Reservation r = service.create(context.currentHotelId(), req.guestId(), req.roomIds(),
                req.checkInDate(), req.checkOutDate(),
                req.adults() == null ? 1 : req.adults(), req.children() == null ? 0 : req.children(),
                req.ratePerNight(), req.discount(), req.depositAmount(),
                req.bookingSource(), req.specialRequests(), req.internalNotes(), currentUser.username());
        if (req.status() != null) {
            try {
                r.setStatus(ReservationStatus.valueOf(req.status()));
                r = reservations.save(r);
            } catch (IllegalArgumentException ignored) { /* keep CONFIRMED */ }
        }
        return toDto(r);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public ReservationDto update(@PathVariable Long id, @Valid @RequestBody ReservationRequest req) {
        Reservation existing = reservation(id);
        service.updateDatesAndRooms(id, req.checkInDate(), req.checkOutDate(), req.roomIds(),
                req.discount(), req.ratePerNight());
        Reservation r = reservations.findById(id).orElseThrow();
        r.setAdults(req.adults() == null ? r.getAdults() : req.adults());
        r.setChildren(req.children() == null ? r.getChildren() : req.children());
        if (req.depositAmount() != null) r.setDepositAmount(req.depositAmount());
        if (req.bookingSource() != null) r.setBookingSource(req.bookingSource());
        if (req.specialRequests() != null) r.setSpecialRequests(req.specialRequests());
        if (req.internalNotes() != null) r.setInternalNotes(req.internalNotes());
        if (req.guestId() != null) r.setGuestId(req.guestId());
        if (req.status() != null) {
            try { r.setStatus(ReservationStatus.valueOf(req.status())); }
            catch (IllegalArgumentException ignored) { }
        }
        Reservation saved = reservations.save(r);
        audit.log("RESERVATION_MODIFIED", "Reservation", id, "full update");
        return toDto(saved);
    }

    /** Calendar drag/resize: move dates and/or room, validated transactionally. */
    @PutMapping("/{id}/move")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public ReservationDto move(@PathVariable Long id, @RequestBody MoveRequest req) {
        Reservation existing = reservation(id);
        LocalDate in = req.checkInDate() == null ? existing.getCheckInDate() : req.checkInDate();
        LocalDate out = req.checkOutDate() == null ? existing.getCheckOutDate() : req.checkOutDate();
        List<Long> roomIds = req.roomIds();
        if (roomIds == null && req.roomId() != null) roomIds = List.of(req.roomId());
        Reservation saved = service.updateDatesAndRooms(id, in, out, roomIds, null, null);
        return toDto(saved);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public ReservationDto cancel(@PathVariable Long id) {
        return toDto(service.cancel(id));
    }

    @PostMapping("/{id}/assign-room")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public ReservationDto assignRoom(@PathVariable Long id, @RequestBody AssignRoomRequest req) {
        Reservation saved = service.assignRooms(id, req.effectiveRoomIds());
        return toDto(saved);
    }

    @GetMapping("/{id}/availability")
    public Map<String, Object> availability(@PathVariable Long id) {
        Reservation r = reservation(id);
        return Map.of("reservationId", id, "paidAmount", service.paidAmount(id),
                "outstandingAmount", service.outstanding(r),
                "paymentStatus", service.derivedPaymentStatus(r).name());
    }

    private Reservation reservation(Long id) {
        return reservations.findById(id).orElseThrow(() -> ApiException.notFound("Reservation", id));
    }

    private ReservationDto toDto(Reservation r) {
        String guestName = guests.findById(r.getGuestId()).map(g -> g.getFirstName() + " " + g.getLastName()).orElse(null);
        List<Room> assigned = service.roomIdsOf(r.getId()).stream()
                .map(id -> rooms.findById(id).orElse(null)).filter(java.util.Objects::nonNull).toList();
        return ReservationDto.of(r, guestName, assigned, service.paidAmount(r.getId()),
                service.outstanding(r), service.derivedPaymentStatus(r).name());
    }
}
