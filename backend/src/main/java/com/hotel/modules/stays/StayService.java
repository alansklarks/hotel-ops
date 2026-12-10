package com.hotel.modules.stays;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.*;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.housekeeping.HousekeepingService;
import com.hotel.modules.notifications.NotificationRepository;
import com.hotel.modules.notifications.AppNotification;
import com.hotel.modules.payments.Invoice;
import com.hotel.modules.payments.InvoiceService;
import com.hotel.modules.payments.PaymentService;
import com.hotel.modules.reservations.Reservation;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.rooms.RoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;

@Service
@RequiredArgsConstructor
public class StayService {

    private final StayRepository stays;
    private final ReservationRepository reservations;
    private final ReservationService reservationService;
    private final RoomRepository rooms;
    private final RoomService roomService;
    private final HousekeepingService housekeeping;
    private final PaymentService paymentService;
    private final InvoiceService invoiceService;
    private final NotificationRepository notifications;
    private final AuditService audit;
    private final PlatformTransactionManager txManager;
    private final Object checkInLock = new Object();

    static BigDecimal money(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_UP);
    }

    public Stay checkIn(Long reservationId, Long roomId, Integer occupants, String createdBy) {
        synchronized (checkInLock) {
            return new TransactionTemplate(txManager).execute(status ->
                    checkInInternal(reservationId, roomId, occupants, createdBy));
        }
    }

    private Stay checkInInternal(Long reservationId, Long roomId, Integer occupants, String createdBy) {
        Reservation res = reservations.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation", reservationId));
        if (res.getStatus() != ReservationStatus.CONFIRMED && res.getStatus() != ReservationStatus.PENDING) {
            throw ApiException.badRequest("Only CONFIRMED/PENDING reservations can be checked in (current: "
                    + res.getStatus() + ")");
        }
        var assigned = reservationService.roomIdsOf(reservationId);
        Long effectiveRoomId = roomId;
        if (effectiveRoomId == null) {
            if (assigned.isEmpty()) {
                throw ApiException.badRequest("Reservation has no assigned room; assign a room before check-in");
            }
            effectiveRoomId = assigned.get(0);
        }
        Long roomIdForError = effectiveRoomId;
        Room room = rooms.findById(effectiveRoomId).orElseThrow(() -> ApiException.notFound("Room", roomIdForError));
        if (!assigned.contains(effectiveRoomId)) {
            // Explicit room choice at check-in must still respect conflicts.
            reservationService.assertRoomAvailable(effectiveRoomId, res.getCheckInDate(), res.getCheckOutDate(), reservationId);
        }
        if (!roomService.isReadyForCheckIn(room)) {
            throw ApiException.conflict("Room " + room.getRoomNumber() + " is not ready for check-in (effective status: "
                    + roomService.effectiveStatus(room).name() + "). Complete housekeeping/inspection first.");
        }
        if (stays.findByRoomIdAndStatus(effectiveRoomId, StayStatus.ACTIVE).stream()
                .anyMatch(s -> !s.getId().equals(-1L))) {
            throw ApiException.conflict("Room " + room.getRoomNumber() + " already has an active stay");
        }

        Stay stay = new Stay();
        stay.setReservationId(reservationId);
        stay.setGuestId(res.getGuestId());
        stay.setRoomId(effectiveRoomId);
        stay.setActualCheckIn(Instant.now());
        stay.setExpectedCheckOut(res.getCheckOutDate());
        stay.setOccupants(occupants == null ? res.getAdults() + res.getChildren() : occupants);
        stay.setStatus(StayStatus.ACTIVE);
        Stay saved = stays.save(stay);

        res.setStatus(ReservationStatus.CHECKED_IN);
        reservations.save(res);
        room.setStatus(RoomStatus.OCCUPIED);
        rooms.save(room);
        audit.log("GUEST_CHECKED_IN", "Stay", saved.getId(), "room " + room.getRoomNumber());
        notify("CHECK_IN", "Guest checked in", "Room " + room.getRoomNumber() + " is now occupied.");
        return saved;
    }

    /** Walk-in: create a reservation for today and immediately check in. */
    @Transactional
    public Stay walkIn(Long hotelId, Long guestId, Long roomId, LocalDate checkIn, LocalDate checkOut,
                       int adults, int children, String createdBy) {
        Reservation res = reservationService.create(hotelId, guestId, roomId == null ? java.util.List.of() : java.util.List.of(roomId),
                checkIn, checkOut, adults, children, null, null, null, "WALK_IN", null, null, createdBy);
        return checkIn(res.getId(), roomId, adults + children, createdBy);
    }

    public record CheckOutResult(Stay stay, Invoice invoice, BigDecimal finalAmount,
                                 BigDecimal paidBefore, BigDecimal outstandingAfter) {}

    @Transactional
    public CheckOutResult checkOut(Long stayId, BigDecimal extraCharges, String extraDescription,
                                   BigDecimal finalPaymentAmount, PaymentMethod finalPaymentMethod,
                                   String reference, String createdBy) {
        Stay stay = stays.findById(stayId).orElseThrow(() -> ApiException.notFound("Stay", stayId));
        if (stay.getStatus() != StayStatus.ACTIVE) {
            throw ApiException.badRequest("Only ACTIVE stays can be checked out (current: " + stay.getStatus() + ")");
        }
        Reservation res = stay.getReservationId() == null ? null
                : reservations.findById(stay.getReservationId()).orElse(null);
        BigDecimal extra = money(extraCharges);
        stay.setExtraCharges(money(stay.getExtraCharges()).add(extra));

        BigDecimal baseTotal = res == null ? BigDecimal.ZERO : money(res.getTotalAmount());
        BigDecimal finalAmount = money(baseTotal.add(stay.getExtraCharges()));
        BigDecimal paidBefore = res == null ? BigDecimal.ZERO : paymentService.paidForReservation(res.getId());

        if (finalPaymentAmount != null && finalPaymentAmount.compareTo(BigDecimal.ZERO) > 0) {
            paymentService.record(res == null ? null : res.getId(), stay.getId(), stay.getGuestId(),
                    finalPaymentAmount, res == null ? "USD" : res.getCurrency(),
                    finalPaymentMethod, PaymentType.PAYMENT, reference, createdBy);
        }
        BigDecimal paidAfter = res == null ? paidBefore : paymentService.paidForReservation(res.getId());
        BigDecimal outstanding = money(finalAmount.subtract(paidAfter));

        Invoice invoice = res == null ? null : invoiceService.generate(res, stay, extra, extraDescription);

        stay.setActualCheckOut(Instant.now());
        stay.setFinalAmount(finalAmount);
        stay.setOutstandingBalance(outstanding);
        stay.setStatus(StayStatus.COMPLETED);
        Stay saved = stays.save(stay);

        if (res != null) {
            res.setStatus(ReservationStatus.CHECKED_OUT);
            reservations.save(res);
        }
        Room room = rooms.findById(stay.getRoomId()).orElseThrow(() -> ApiException.notFound("Room", stay.getRoomId()));
        room.setStatus(RoomStatus.DIRTY);
        room.setHousekeepingStatus(HousekeepingStatus.PENDING);
        rooms.save(room);

        housekeeping.autoCreateAfterCheckout(room.getHotelId(), room.getId(), saved.getId());
        audit.log("GUEST_CHECKED_OUT", "Stay", saved.getId(), "room " + room.getRoomNumber()
                + " outstanding=" + outstanding);
        notify("CHECK_OUT", "Guest checked out", "Room " + room.getRoomNumber() + " needs cleaning.");
        return new CheckOutResult(saved, invoice, finalAmount, paidBefore, outstanding);
    }

    @Transactional
    public Stay changeRoom(Long stayId, Long newRoomId) {
        Stay stay = stays.findById(stayId).orElseThrow(() -> ApiException.notFound("Stay", stayId));
        if (stay.getStatus() != StayStatus.ACTIVE) throw ApiException.badRequest("Stay is not active");
        Room newRoom = rooms.findById(newRoomId).orElseThrow(() -> ApiException.notFound("Room", newRoomId));
        if (!roomService.isReadyForCheckIn(newRoom)) {
            throw ApiException.conflict("New room " + newRoom.getRoomNumber() + " is not ready");
        }
        Long oldRoomId = stay.getRoomId();
        stay.setRoomId(newRoomId);
        Stay saved = stays.save(stay);
        if (stay.getReservationId() != null) {
            // Keep assignment history consistent for the remaining nights.
            try {
                Reservation res = reservations.findById(stay.getReservationId()).orElse(null);
                if (res != null) {
                    reservationService.updateDatesAndRooms(res.getId(), res.getCheckInDate(), res.getCheckOutDate(),
                            java.util.List.of(newRoomId), null, null);
                }
            } catch (ApiException ignored) {
                // Stay room is authoritative for occupancy; assignment sync is best-effort here.
            }
        }
        housekeeping.autoCreateAfterCheckout(newRoom.getHotelId(), oldRoomId, saved.getId());
        audit.log("STAY_ROOM_CHANGED", "Stay", stayId, oldRoomId + " → " + newRoomId);
        return saved;
    }

    private void notify(String type, String title, String message) {
        AppNotification n = new AppNotification();
        n.setType(type);
        n.setTitle(title);
        n.setMessage(message);
        notifications.save(n);
    }
}
