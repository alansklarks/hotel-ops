package com.hotel.modules.stays;

import com.hotel.common.enums.PaymentMethod;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/stays")
@RequiredArgsConstructor
public class StayController {

    private final StayRepository stays;
    private final StayService service;
    private final HotelContextService context;
    private final GuestRepository guests;
    private final RoomRepository rooms;
    private final CurrentUser currentUser;

    public record StayDto(Long id, Long reservationId, Long guestId, String guestName, Long roomId,
                          String roomNumber, Instant actualCheckIn, LocalDate expectedCheckOut,
                          Instant actualCheckOut, int occupants, BigDecimal extraCharges,
                          BigDecimal finalAmount, BigDecimal outstandingBalance, String status) {
        static StayDto of(Stay s, String guestName, String roomNumber) {
            return new StayDto(s.getId(), s.getReservationId(), s.getGuestId(), guestName, s.getRoomId(),
                    roomNumber, s.getActualCheckIn(), s.getExpectedCheckOut(), s.getActualCheckOut(),
                    s.getOccupants(), s.getExtraCharges(), s.getFinalAmount(), s.getOutstandingBalance(),
                    s.getStatus().name());
        }
    }

    public record CheckInRequest(@NotNull Long reservationId, Long roomId, Integer occupants) {}

    public record WalkInRequest(@NotNull Long guestId, @NotNull Long roomId,
                                @NotNull LocalDate checkInDate, @NotNull LocalDate checkOutDate,
                                Integer adults, Integer children) {}

    public record CheckOutRequest(BigDecimal extraCharges, String extraDescription,
                                  BigDecimal finalPaymentAmount, String finalPaymentMethod, String reference) {}

    public record ChangeRoomRequest(@NotNull Long newRoomId) {}

    public record CheckOutResponse(StayDto stay, String invoiceNumber, BigDecimal finalAmount,
                                   BigDecimal outstandingBalance) {}

    @GetMapping
    public List<StayDto> list(@RequestParam(required = false) String status) {
        var all = status == null ? stays.findAll()
                : stays.findByStatus(com.hotel.common.enums.StayStatus.valueOf(status));
        return all.stream().map(this::toDto).toList();
    }

    @GetMapping("/{id}")
    public StayDto get(@PathVariable Long id) {
        return toDto(stay(id));
    }

    @PostMapping("/check-in")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public StayDto checkIn(@Valid @RequestBody CheckInRequest req) {
        return toDto(service.checkIn(req.reservationId(), req.roomId(), req.occupants(), currentUser.username()));
    }

    @PostMapping("/walk-in")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public StayDto walkIn(@Valid @RequestBody WalkInRequest req) {
        var stay = service.walkIn(context.currentHotelId(), req.guestId(), req.roomId(),
                req.checkInDate(), req.checkOutDate(),
                req.adults() == null ? 1 : req.adults(), req.children() == null ? 0 : req.children(),
                currentUser.username());
        return toDto(stay);
    }

    @PostMapping("/{id}/check-out")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public CheckOutResponse checkOut(@PathVariable Long id, @RequestBody(required = false) CheckOutRequest req) {
        var r = (req == null)
                ? service.checkOut(id, null, null, null, null, null, currentUser.username())
                : service.checkOut(id, req.extraCharges(), req.extraDescription(), req.finalPaymentAmount(),
                        req.finalPaymentMethod() == null ? null : PaymentMethod.valueOf(req.finalPaymentMethod()),
                        req.reference(), currentUser.username());
        return new CheckOutResponse(toDto(r.stay()), r.invoice() == null ? null : r.invoice().getInvoiceNumber(),
                r.finalAmount(), r.outstandingAfter());
    }

    @PostMapping("/{id}/change-room")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public StayDto changeRoom(@PathVariable Long id, @Valid @RequestBody ChangeRoomRequest req) {
        return toDto(service.changeRoom(id, req.newRoomId()));
    }

    private Stay stay(Long id) {
        return stays.findById(id).orElseThrow(() -> ApiException.notFound("Stay", id));
    }

    private StayDto toDto(Stay s) {
        String guestName = guests.findById(s.getGuestId())
                .map(g -> g.getFirstName() + " " + g.getLastName()).orElse(null);
        String roomNumber = rooms.findById(s.getRoomId()).map(r -> r.getRoomNumber()).orElse(null);
        return StayDto.of(s, guestName, roomNumber);
    }
}
