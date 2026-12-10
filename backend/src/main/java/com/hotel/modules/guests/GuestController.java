package com.hotel.modules.guests;

import com.hotel.common.audit.AuditService;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.modules.payments.PaymentRepository;
import com.hotel.modules.reservations.ReservationRepository;
import com.hotel.modules.stays.StayRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/guests")
@RequiredArgsConstructor
public class GuestController {

    private final GuestRepository guests;
    private final HotelContextService context;
    private final ReservationRepository reservations;
    private final StayRepository stays;
    private final PaymentRepository payments;
    private final AuditService audit;

    public record GuestDto(Long id, String firstName, String lastName, String email, String phone,
                           String country, String address, String idDocumentType, String idDocumentNumber,
                           LocalDate dateOfBirth, String notes, String preferences,
                           long reservationCount, boolean returningGuest) {
        static GuestDto of(Guest g, long reservationCount) {
            return new GuestDto(g.getId(), g.getFirstName(), g.getLastName(), g.getEmail(), g.getPhone(),
                    g.getCountry(), g.getAddress(), g.getIdDocumentType(), g.getIdDocumentNumber(),
                    g.getDateOfBirth(), g.getNotes(), g.getPreferences(), reservationCount, reservationCount > 1);
        }
    }

    public record GuestRequest(@NotBlank String firstName, @NotBlank String lastName, String email,
                               String phone, String country, String address, String idDocumentType,
                               String idDocumentNumber, LocalDate dateOfBirth, String notes,
                               String preferences) {}

    @GetMapping
    public List<GuestDto> list(@RequestParam(required = false) String q) {
        Long hotelId = context.currentHotelId();
        List<Guest> result;
        if (q == null || q.isBlank()) {
            result = guests.findByHotelId(hotelId);
        } else {
            var byLast = guests.findByHotelIdAndLastNameContainingIgnoreCase(hotelId, q);
            var byFirst = guests.findByHotelIdAndFirstNameContainingIgnoreCase(hotelId, q);
            var byEmail = guests.findByHotelIdAndEmailContainingIgnoreCase(hotelId, q);
            java.util.LinkedHashSet<Guest> set = new java.util.LinkedHashSet<>();
            set.addAll(byLast); set.addAll(byFirst); set.addAll(byEmail);
            result = List.copyOf(set);
        }
        return result.stream().map(g -> GuestDto.of(g, reservations.findByGuestId(g.getId()).size())).toList();
    }

    @GetMapping("/{id}")
    public GuestDto get(@PathVariable Long id) {
        Guest g = guest(id);
        return GuestDto.of(g, reservations.findByGuestId(id).size());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public GuestDto create(@Valid @RequestBody GuestRequest req) {
        Guest g = new Guest();
        g.setHotelId(context.currentHotelId());
        apply(g, req);
        Guest saved = guests.save(g);
        audit.log("GUEST_CREATED", "Guest", saved.getId(), saved.getLastName());
        return GuestDto.of(saved, 0);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','RECEPTIONIST')")
    public GuestDto update(@PathVariable Long id, @Valid @RequestBody GuestRequest req) {
        Guest g = guest(id);
        apply(g, req);
        Guest saved = guests.save(g);
        audit.log("GUEST_UPDATED", "Guest", saved.getId(), saved.getLastName());
        return GuestDto.of(saved, reservations.findByGuestId(id).size());
    }

    @GetMapping("/{id}/history")
    public Map<String, Object> history(@PathVariable Long id) {
        Guest g = guest(id);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("guest", GuestDto.of(g, reservations.findByGuestId(id).size()));
        m.put("reservations", reservations.findByGuestId(id));
        m.put("stays", stays.findByGuestId(id));
        m.put("payments", payments.findByGuestId(id));
        return m;
    }

    private Guest guest(Long id) {
        return guests.findById(id).orElseThrow(() -> ApiException.notFound("Guest", id));
    }

    private void apply(Guest g, GuestRequest req) {
        g.setFirstName(req.firstName());
        g.setLastName(req.lastName());
        g.setEmail(req.email());
        g.setPhone(req.phone());
        g.setCountry(req.country());
        g.setAddress(req.address());
        g.setIdDocumentType(req.idDocumentType());
        g.setIdDocumentNumber(req.idDocumentNumber());
        g.setDateOfBirth(req.dateOfBirth());
        g.setNotes(req.notes());
        g.setPreferences(req.preferences());
    }
}
