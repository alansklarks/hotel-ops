package com.hotel.config;

import com.hotel.common.enums.Role;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.hotel.*;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.users.AppUser;
import com.hotel.modules.users.AppUserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/**
 * Seeds a default single hotel, sample inventory and the two built-in
 * accounts on first run. Change the passwords after first login
 * (admin / receptionist are documented defaults for local desktop use).
 */
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final HotelRepository hotels;
    private final FloorRepository floors;
    private final RoomTypeRepository roomTypes;
    private final RoomRepository rooms;
    private final GuestRepository guests;
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        Hotel hotel;
        if (hotels.count() == 0) {
            hotel = new Hotel();
            hotel.setName("Grand Hotel");
            hotel.setAddress("1 Main Street");
            hotel.setTimezone("UTC");
            hotel.setCurrency("USD");
            hotel.setTaxRate(new BigDecimal("10.00"));
            hotel = hotels.save(hotel);

            Floor ground = floor(hotel, "Ground Floor", 0);
            Floor first = floor(hotel, "First Floor", 1);

            RoomType single = type(hotel, "Single", "SGL", 1, "80.00");
            RoomType dbl = type(hotel, "Double", "DBL", 2, "120.00");
            RoomType deluxe = type(hotel, "Deluxe", "DLX", 2, "180.00");
            RoomType suite = type(hotel, "Suite", "STE", 4, "350.00");

            room(hotel, ground, dbl, "101", new BigDecimal("120.00"));
            room(hotel, ground, single, "102", new BigDecimal("80.00"));
            room(hotel, first, deluxe, "103", new BigDecimal("180.00"));
            room(hotel, first, suite, "201", new BigDecimal("350.00"));
        } else {
            hotel = hotels.findAll().get(0);
        }

        if (!users.existsByUsername("admin")) {
            users.save(user(hotel, "admin", "Administrator", "admin123", Role.ADMIN));
        }
        if (!users.existsByUsername("receptionist")) {
            users.save(user(hotel, "receptionist", "Front Desk", "reception123", Role.RECEPTIONIST));
        }
    }

    private Floor floor(Hotel hotel, String name, int order) {
        Floor f = new Floor();
        f.setHotelId(hotel.getId());
        f.setName(name);
        f.setSortOrder(order);
        return floors.save(f);
    }

    private RoomType type(Hotel hotel, String name, String code, int occ, String rate) {
        RoomType t = new RoomType();
        t.setHotelId(hotel.getId());
        t.setName(name);
        t.setCode(code);
        t.setMaxOccupancy(occ);
        t.setBaseRate(new BigDecimal(rate));
        return roomTypes.save(t);
    }

    private void room(Hotel hotel, Floor floor, RoomType type, String number, BigDecimal rate) {
        Room r = new Room();
        r.setHotelId(hotel.getId());
        r.setFloorId(floor.getId());
        r.setRoomTypeId(type.getId());
        r.setRoomNumber(number);
        r.setMaxOccupancy(type.getMaxOccupancy());
        r.setBaseRate(rate);
        rooms.save(r);
    }

    private AppUser user(Hotel hotel, String username, String display, String password, Role role) {
        AppUser u = new AppUser();
        u.setHotelId(hotel.getId());
        u.setUsername(username);
        u.setDisplayName(display);
        u.setPasswordHash(passwordEncoder.encode(password));
        u.setRole(role);
        u.setEnabled(true);
        return u;
    }
}
