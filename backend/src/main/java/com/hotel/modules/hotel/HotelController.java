package com.hotel.modules.hotel;

import com.hotel.common.audit.AuditService;
import com.hotel.common.exception.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequiredArgsConstructor
public class HotelController {

    private final HotelRepository hotels;
    private final FloorRepository floors;
    private final RoomTypeRepository roomTypes;
    private final HotelSettingRepository settings;
    private final HotelContextService context;
    private final AuditService audit;

    public record HotelDto(Long id, String name, String address, String phone, String email,
                           String timezone, String currency, BigDecimal taxRate) {
        static HotelDto of(Hotel h) {
            return new HotelDto(h.getId(), h.getName(), h.getAddress(), h.getPhone(), h.getEmail(),
                    h.getTimezone(), h.getCurrency(), h.getTaxRate());
        }
    }

    public record HotelRequest(@NotBlank String name, String address, String phone, String email,
                               String timezone, String currency, BigDecimal taxRate) {}

    public record FloorDto(Long id, Long hotelId, String name, int sortOrder) {
        static FloorDto of(Floor f) { return new FloorDto(f.getId(), f.getHotelId(), f.getName(), f.getSortOrder()); }
    }

    public record FloorRequest(@NotBlank String name, Integer sortOrder) {}

    public record RoomTypeDto(Long id, Long hotelId, String name, String code, String description,
                              int maxOccupancy, BigDecimal baseRate, String amenities) {
        static RoomTypeDto of(RoomType t) {
            return new RoomTypeDto(t.getId(), t.getHotelId(), t.getName(), t.getCode(), t.getDescription(),
                    t.getMaxOccupancy(), t.getBaseRate(), t.getAmenities());
        }
    }

    public record RoomTypeRequest(@NotBlank String name, String code, String description,
                                  Integer maxOccupancy, BigDecimal baseRate, String amenities) {}

    // ---- Hotel profile ----
    @GetMapping("/api/v1/hotel")
    public HotelDto hotel() {
        return HotelDto.of(context.currentHotel());
    }

    @PutMapping("/api/v1/hotel")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public HotelDto updateHotel(@Valid @RequestBody HotelRequest req) {
        Hotel h = context.currentHotel();
        h.setName(req.name());
        h.setAddress(req.address());
        h.setPhone(req.phone());
        h.setEmail(req.email());
        if (req.timezone() != null) h.setTimezone(req.timezone());
        if (req.currency() != null) h.setCurrency(req.currency());
        if (req.taxRate() != null) h.setTaxRate(req.taxRate());
        var saved = hotels.save(h);
        audit.log("HOTEL_UPDATED", "Hotel", saved.getId(), saved.getName());
        return HotelDto.of(saved);
    }

    // ---- Floors ----
    @GetMapping("/api/v1/floors")
    public List<FloorDto> floors() {
        return floorsRepo().stream().map(FloorDto::of).toList();
    }

    @PostMapping("/api/v1/floors")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public FloorDto createFloor(@Valid @RequestBody FloorRequest req) {
        Floor f = new Floor();
        f.setHotelId(context.currentHotelId());
        f.setName(req.name());
        f.setSortOrder(req.sortOrder() == null ? 0 : req.sortOrder());
        return FloorDto.of(floors.save(f));
    }

    @PutMapping("/api/v1/floors/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public FloorDto updateFloor(@PathVariable Long id, @Valid @RequestBody FloorRequest req) {
        Floor f = floors.findById(id).orElseThrow(() -> ApiException.notFound("Floor", id));
        f.setName(req.name());
        if (req.sortOrder() != null) f.setSortOrder(req.sortOrder());
        return FloorDto.of(floors.save(f));
    }

    @DeleteMapping("/api/v1/floors/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public void deleteFloor(@PathVariable Long id) {
        floors.deleteById(id);
    }

    // ---- Room types ----
    @GetMapping("/api/v1/room-types")
    public List<RoomTypeDto> roomTypes() {
        return roomTypes.findByHotelId(context.currentHotelId()).stream().map(RoomTypeDto::of).toList();
    }

    @PostMapping("/api/v1/room-types")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public RoomTypeDto createRoomType(@Valid @RequestBody RoomTypeRequest req) {
        RoomType t = new RoomType();
        applyType(t, req);
        t.setHotelId(context.currentHotelId());
        return RoomTypeDto.of(roomTypes.save(t));
    }

    @PutMapping("/api/v1/room-types/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public RoomTypeDto updateRoomType(@PathVariable Long id, @Valid @RequestBody RoomTypeRequest req) {
        RoomType t = roomTypes.findById(id).orElseThrow(() -> ApiException.notFound("RoomType", id));
        applyType(t, req);
        return RoomTypeDto.of(roomTypes.save(t));
    }

    @DeleteMapping("/api/v1/room-types/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public void deleteRoomType(@PathVariable Long id) {
        roomTypes.deleteById(id);
    }

    private void applyType(RoomType t, RoomTypeRequest req) {
        t.setName(req.name());
        t.setCode(req.code());
        t.setDescription(req.description());
        t.setMaxOccupancy(req.maxOccupancy() == null ? 2 : req.maxOccupancy());
        t.setBaseRate(req.baseRate() == null ? BigDecimal.ZERO : req.baseRate());
        t.setAmenities(req.amenities());
    }

    // ---- Hotel settings (key/value) ----
    @GetMapping("/api/v1/settings")
    public Map<String, String> getSettings() {
        return settings.findByHotelId(context.currentHotelId()).stream()
                .collect(Collectors.toMap(HotelSetting::getKey, s -> s.getValue() == null ? "" : s.getValue()));
    }

    @PutMapping("/api/v1/settings")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public Map<String, String> updateSettings(@RequestBody Map<String, String> body) {
        Long hotelId = context.currentHotelId();
        body.forEach((k, v) -> {
            HotelSetting s = settings.findByHotelIdAndKey(hotelId, k).orElseGet(() -> {
                HotelSetting n = new HotelSetting();
                n.setHotelId(hotelId);
                n.setKey(k);
                return n;
            });
            s.setValue(v);
            settings.save(s);
        });
        audit.log("SETTINGS_UPDATED", "HotelSettings", hotelId, body.keySet().toString());
        return getSettings();
    }

    private List<Floor> floorsRepo() {
        return floors.findByHotelIdOrderBySortOrderAsc(context.currentHotelId());
    }
}
