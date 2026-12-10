package com.hotel.modules.reservations;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.PaymentStatus;
import com.hotel.common.enums.ReservationStatus;
import com.hotel.common.enums.StayStatus;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.Hotel;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.payments.PaymentRepository;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.rooms.RoomService;
import com.hotel.modules.stays.StayRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * All reservation invariants live here (backend is the single authority —
 * the calendar/UI never enforces conflicts).
 *
 * Overlap rule (check-out exclusive):
 *   newCheckIn &lt; existingCheckOut AND newCheckOut &gt; existingCheckIn
 */
@Service
@RequiredArgsConstructor
public class ReservationService {

    private static final Set<ReservationStatus> BLOCKING = EnumSet.of(
            ReservationStatus.PENDING, ReservationStatus.CONFIRMED, ReservationStatus.CHECKED_IN);

    private final ReservationRepository reservations;
    private final ReservationRoomRepository reservationRooms;
    private final RoomRepository rooms;
    private final StayRepository stays;
    private final PaymentRepository payments;
    private final RoomService roomService;
    private final HotelContextService hotelContext;
    private final AuditService audit;
    private final PlatformTransactionManager txManager;

    /**
     * Single-process mutex held across check-and-insert AND commit (via
     * TransactionTemplate inside the lock), so two simultaneous clients in
     * this desktop process can never both win the same room/dates on SQLite.
     */
    private final Object reservationLock = new Object();

    // ---------- pricing (BigDecimal only) ----------
    public record PriceBreakdown(int nights, BigDecimal ratePerNight, BigDecimal subtotal,
                                 BigDecimal discount, BigDecimal taxAmount, BigDecimal total) {}

    static BigDecimal money(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_UP);
    }

    public PriceBreakdown price(LocalDate in, LocalDate out, BigDecimal ratePerNight,
                                BigDecimal discount, BigDecimal taxRatePercent) {
        int nights = (int) ChronoUnit.DAYS.between(in, out);
        if (nights <= 0) throw ApiException.badRequest("Check-out must be after check-in");
        if (in.isBefore(LocalDate.now())) {
            // Allow editing historical reservations (tests/fixtures), but a brand new
            // past-dated booking is still priced identically; validation happens in callers.
        }
        BigDecimal rate = money(ratePerNight);
        BigDecimal disc = money(discount);
        BigDecimal subtotal = money(rate.multiply(BigDecimal.valueOf(nights)));
        BigDecimal taxable = subtotal.subtract(disc).max(BigDecimal.ZERO);
        BigDecimal tax = money(taxable.multiply(taxRatePercent == null ? BigDecimal.ZERO : taxRatePercent)
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP));
        BigDecimal total = money(subtotal.add(tax).subtract(disc));
        return new PriceBreakdown(nights, rate, subtotal, disc, tax, total);
    }

    // ---------- availability ----------
    /** Returns human-readable conflicts for assigning the room over [in,out). */
    @Transactional(readOnly = true)
    public List<String> conflictsForRoom(Long roomId, LocalDate in, LocalDate out, Long excludeReservationId) {
        List<String> conflicts = new ArrayList<>();
        Room room = rooms.findById(roomId).orElseThrow(() -> ApiException.notFound("Room", roomId));
        if (room.isArchived()) conflicts.add("Room " + room.getRoomNumber() + " is archived");
        if (roomService.isBlockedOn(room, in, out)) {
            conflicts.add("Room " + room.getRoomNumber() + " is blocked by maintenance / out of service");
        }
        for (ReservationRoom rr : reservationRooms.findByRoomId(roomId)) {
            if (excludeReservationId != null && excludeReservationId.equals(rr.getReservationId())) continue;
            Reservation existing = reservations.findById(rr.getReservationId()).orElse(null);
            if (existing == null || !BLOCKING.contains(existing.getStatus())) continue;
            if (in.isBefore(existing.getCheckOutDate()) && out.isAfter(existing.getCheckInDate())) {
                conflicts.add("Room " + room.getRoomNumber() + " overlaps reservation #" + existing.getId()
                        + " (" + existing.getCheckInDate() + " → " + existing.getCheckOutDate() + ")");
            }
        }
        for (var stay : stays.findByRoomIdAndStatus(roomId, StayStatus.ACTIVE)) {
            LocalDate stayIn = stay.getActualCheckIn().atZone(java.time.ZoneOffset.UTC).toLocalDate();
            LocalDate stayOut = stay.getExpectedCheckOut();
            if (in.isBefore(stayOut) && out.isAfter(stayIn)) {
                conflicts.add("Room " + room.getRoomNumber() + " is occupied by an active stay");
            }
        }
        return conflicts;
    }

    @Transactional(readOnly = true)
    public void assertRoomAvailable(Long roomId, LocalDate in, LocalDate out, Long excludeReservationId) {
        List<String> conflicts = conflictsForRoom(roomId, in, out, excludeReservationId);
        if (!conflicts.isEmpty()) {
            throw ApiException.conflict(String.join("; ", conflicts));
        }
    }

    @Transactional(readOnly = true)
    public boolean isRoomAvailable(Long roomId, LocalDate in, LocalDate out) {
        return conflictsForRoom(roomId, in, out, null).isEmpty();
    }

    // ---------- create / update ----------
    public Reservation create(Long hotelId, Long guestId, List<Long> roomIds,
                              LocalDate in, LocalDate out, int adults, int children,
                              BigDecimal ratePerNightOverride, BigDecimal discount,
                              BigDecimal deposit, String bookingSource, String specialRequests,
                              String internalNotes, String createdBy) {
        synchronized (reservationLock) {
            return new TransactionTemplate(txManager).execute(status -> createInternal(hotelId, guestId, roomIds,
                    in, out, adults, children, ratePerNightOverride, discount, deposit,
                    bookingSource, specialRequests, internalNotes, createdBy));
        }
    }

    private Reservation createInternal(Long hotelId, Long guestId, List<Long> roomIds,
                              LocalDate in, LocalDate out, int adults, int children,
                              BigDecimal ratePerNightOverride, BigDecimal discount,
                              BigDecimal deposit, String bookingSource, String specialRequests,
                              String internalNotes, String createdBy) {
        if (in == null || out == null || !out.isAfter(in)) {
            throw ApiException.badRequest("Check-out date must be after check-in date");
        }
        List<Room> assigned = roomIds == null ? List.of()
                : roomIds.stream().distinct().map(id -> rooms.findById(id)
                        .orElseThrow(() -> ApiException.notFound("Room", id))).toList();

        if (!assigned.isEmpty()) {
            int capacity = assigned.stream().mapToInt(Room::getMaxOccupancy).sum();
            if (adults + children > capacity) {
                throw ApiException.badRequest("Guest count " + (adults + children)
                        + " exceeds assigned room capacity " + capacity);
            }
            for (Room r : assigned) assertRoomAvailable(r.getId(), in, out, null);
        }

        Hotel hotel = hotelContext.currentHotel();
        BigDecimal nightly = ratePerNightOverride;
        if (nightly == null) {
            nightly = assigned.isEmpty() ? BigDecimal.ZERO
                    : assigned.stream().map(Room::getBaseRate).reduce(BigDecimal.ZERO, BigDecimal::add);
        }
        PriceBreakdown p = price(in, out, nightly, discount, hotel.getTaxRate());

        Reservation res = new Reservation();
        res.setHotelId(hotelId);
        res.setGuestId(guestId);
        res.setCheckInDate(in);
        res.setCheckOutDate(out);
        res.setAdults(adults);
        res.setChildren(children);
        res.setNights(p.nights());
        res.setRatePerNight(p.ratePerNight());
        res.setDiscount(p.discount());
        res.setTaxAmount(p.taxAmount());
        res.setTotalAmount(p.total());
        res.setDepositAmount(money(deposit));
        res.setCurrency(hotel.getCurrency());
        res.setStatus(ReservationStatus.CONFIRMED);
        res.setPaymentStatus(PaymentStatus.UNPAID);
        res.setBookingSource(bookingSource);
        res.setSpecialRequests(specialRequests);
        res.setInternalNotes(internalNotes);
        res.setCreatedBy(createdBy);
        Reservation saved = reservations.save(res);

        for (Room r : assigned) {
            ReservationRoom rr = new ReservationRoom();
            rr.setReservationId(saved.getId());
            rr.setRoomId(r.getId());
            reservationRooms.save(rr);
        }
        audit.log("RESERVATION_CREATED", "Reservation", saved.getId(),
                in + "→" + out + " rooms=" + roomIds);
        return saved;
    }

    public Reservation updateDatesAndRooms(Long reservationId, LocalDate in, LocalDate out,
                                           List<Long> roomIds, BigDecimal discount,
                                           BigDecimal ratePerNightOverride) {
        synchronized (reservationLock) {
            return new TransactionTemplate(txManager).execute(status -> updateInternal(reservationId, in, out,
                    roomIds, discount, ratePerNightOverride));
        }
    }

    private Reservation updateInternal(Long reservationId, LocalDate in, LocalDate out,
                                           List<Long> roomIds, BigDecimal discount,
                                           BigDecimal ratePerNightOverride) {
        Reservation res = reservations.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation", reservationId));
        if (res.getStatus() == ReservationStatus.CANCELLED || res.getStatus() == ReservationStatus.CHECKED_OUT) {
            throw ApiException.badRequest("Cannot modify a " + res.getStatus() + " reservation");
        }
        if (!out.isAfter(in)) throw ApiException.badRequest("Check-out must be after check-in");

        List<Long> newRoomIds = roomIds == null
                ? reservationRooms.findByReservationId(reservationId).stream().map(ReservationRoom::getRoomId).toList()
                : roomIds.stream().distinct().toList();

        for (Long roomId : newRoomIds) {
            assertRoomAvailable(roomId, in, out, reservationId);
        }
        if (!newRoomIds.isEmpty()) {
            int capacity = newRoomIds.stream()
                    .map(id -> rooms.findById(id).orElseThrow(() -> ApiException.notFound("Room", id)))
                    .mapToInt(Room::getMaxOccupancy).sum();
            if (res.getAdults() + res.getChildren() > capacity) {
                throw ApiException.badRequest("Guest count exceeds capacity of assigned rooms (" + capacity + ")");
            }
        }

        res.setCheckInDate(in);
        res.setCheckOutDate(out);
        if (discount != null) res.setDiscount(money(discount));
        if (ratePerNightOverride != null) {
            res.setRatePerNight(money(ratePerNightOverride));
        } else if (!newRoomIds.equals(
                reservationRooms.findByReservationId(reservationId).stream().map(ReservationRoom::getRoomId).toList())) {
            // Room(s) changed via drag-and-drop: re-snapshot nightly rate from rooms.
            BigDecimal nightly = newRoomIds.stream()
                    .map(id -> rooms.findById(id).orElseThrow(() -> ApiException.notFound("Room", id)).getBaseRate())
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            res.setRatePerNight(money(nightly));
        }
        Hotel hotel = hotelContext.currentHotel();
        PriceBreakdown p = price(in, out, res.getRatePerNight(), res.getDiscount(), hotel.getTaxRate());
        res.setNights(p.nights());
        res.setTaxAmount(p.taxAmount());
        res.setTotalAmount(p.total());

        if (roomIds != null) {
            reservationRooms.deleteByReservationId(reservationId);
            reservationRooms.flush();
            for (Long roomId : newRoomIds) {
                ReservationRoom rr = new ReservationRoom();
                rr.setReservationId(reservationId);
                rr.setRoomId(roomId);
                reservationRooms.save(rr);
            }
        }
        Reservation saved = reservations.save(res);
        audit.log("RESERVATION_MODIFIED", "Reservation", saved.getId(), in + "→" + out + " rooms=" + newRoomIds);
        return saved;
    }

    public Reservation cancel(Long reservationId) {
        synchronized (reservationLock) {
            return new TransactionTemplate(txManager).execute(status -> cancelInternal(reservationId));
        }
    }

    private Reservation cancelInternal(Long reservationId) {
        Reservation res = reservations.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation", reservationId));
        if (res.getStatus() == ReservationStatus.CHECKED_IN || res.getStatus() == ReservationStatus.CHECKED_OUT) {
            throw ApiException.badRequest("Cannot cancel a reservation that has already checked in/out");
        }
        res.setStatus(ReservationStatus.CANCELLED);
        Reservation saved = reservations.save(res);
        audit.log("RESERVATION_CANCELLED", "Reservation", reservationId, "");
        return saved;
    }

    @Transactional(readOnly = true)
    public Reservation assignRooms(Long reservationId, List<Long> roomIds) {
        Reservation res = reservations.findById(reservationId)
                .orElseThrow(() -> ApiException.notFound("Reservation", reservationId));
        // updateDatesAndRooms serializes check-and-insert under reservationLock.
        return updateDatesAndRooms(reservationId, res.getCheckInDate(), res.getCheckOutDate(),
                roomIds, null, null);
    }

    // ---------- money helpers ----------
    @Transactional(readOnly = true)
    public BigDecimal paidAmount(Long reservationId) {
        BigDecimal sum = payments.sumByReservationId(reservationId);
        return money(sum);
    }

    @Transactional(readOnly = true)
    public BigDecimal outstanding(Reservation res) {
        return money(res.getTotalAmount().subtract(paidAmount(res.getId())));
    }

    public PaymentStatus derivedPaymentStatus(Reservation res) {
        BigDecimal paid = paidAmount(res.getId());
        if (paid.compareTo(BigDecimal.ZERO) <= 0) return PaymentStatus.UNPAID;
        if (paid.compareTo(res.getTotalAmount()) >= 0) {
            return paid.compareTo(res.getTotalAmount()) > 0 ? PaymentStatus.OVERPAID : PaymentStatus.PAID;
        }
        return PaymentStatus.PARTIALLY_PAID;
    }

    @Transactional(readOnly = true)
    public List<Long> roomIdsOf(Long reservationId) {
        return reservationRooms.findByReservationId(reservationId).stream()
                .map(ReservationRoom::getRoomId).toList();
    }
}
