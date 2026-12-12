package com.hotel;

import com.hotel.common.exception.ApiException;
import com.hotel.modules.guests.Guest;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.security.AuthTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.file.Files;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class HotelApiIntegrationTest {

    private static final String DATA_DIR = createTempDir();

    private static String createTempDir() {
        try {
            return Files.createTempDirectory("hotel-api-test-").toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("hotel.data-dir", () -> DATA_DIR);
        registry.add("hotel.backup-dir", () -> DATA_DIR + "/backups");
    }

    @Autowired MockMvc mockMvc;
    @Autowired RoomRepository rooms;
    @Autowired GuestRepository guests;
    @Autowired ReservationService reservationService;
    @Autowired com.hotel.modules.users.AppUserRepository users;
    @Autowired AuthTokenService tokens;

    private String adminToken() { return token("admin"); }
    private String receptionistToken() { return token("receptionist"); }

    private String token(String username) {
        var u = users.findByUsername(username).orElseThrow();
        return tokens.issue(u.getUsername(), u.getRole().name());
    }

    private Room room(String number) {
        return rooms.findAll().stream().filter(r -> number.equals(r.getRoomNumber())).findFirst().orElseThrow();
    }

    private Guest guest(String first, String last) {
        Guest g = new Guest();
        g.setHotelId(1L);
        g.setFirstName(first);
        g.setLastName(last);
        return guests.save(g);
    }

    @Test
    void loginRejectsWrongPasswordAndAcceptsAdmin() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"admin123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").exists())
                .andExpect(jsonPath("$.role").value("ADMIN"));
    }

    @Test
    void unauthenticatedAndReceptionistAccessRules() throws Exception {
        mockMvc.perform(get("/api/v1/rooms")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/users").header("Authorization", "Bearer " + receptionistToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/users").header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/rooms").header("Authorization", "Bearer " + receptionistToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomNumber\":\"999\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void guestCrudAndSearch() throws Exception {
        mockMvc.perform(post("/api/v1/guests").header("Authorization", "Bearer " + adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Ada\",\"lastName\":\"Lovelace\",\"email\":\"ada@example.com\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.lastName").value("Lovelace"));
        mockMvc.perform(get("/api/v1/guests?q=lovelace").header("Authorization", "Bearer " + adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].firstName").value("Ada"));
    }

    @Test
    void reservationPricingOverlapBackToBackAndCancelFreesRoom() throws Exception {
        Room room101 = room("101");
        Guest g = guest("Grace", "Hopper");
        LocalDate in = LocalDate.now().plusDays(30);
        LocalDate out = in.plusDays(2);

        // 120/night * 2 nights = 240 + 10% tax = 264.00 (seeded hotel tax rate)
        var created = reservationService.create(1L, g.getId(), List.of(room101.getId()), in, out,
                2, 0, null, null, null, "DIRECT", null, null, "test");
        assertThat(created.getNights()).isEqualTo(2);
        assertThat(created.getTotalAmount().doubleValue()).isEqualTo(264.00);

        // Overlapping -> 409 through the API
        mockMvc.perform(post("/api/v1/reservations").header("Authorization", "Bearer " + adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"guestId\":" + g.getId() + ",\"roomIds\":[" + room101.getId() + "]"
                                + ",\"checkInDate\":\"" + in + "\",\"checkOutDate\":\"" + out + "\",\"adults\":1}"))
                .andExpect(status().isConflict());

        // Back-to-back (check-out day == next check-in day) is allowed (exclusive check-out)
        var backToBack = reservationService.create(1L, g.getId(), List.of(room101.getId()), out, out.plusDays(1),
                1, 0, null, null, null, "DIRECT", null, null, "test");
        assertThat(backToBack.getId()).isNotNull();

        // Cancel frees the room for the original window
        reservationService.cancel(created.getId());
        var rebooked = reservationService.create(1L, g.getId(), List.of(room101.getId()), in, out,
                1, 0, null, null, null, "DIRECT", null, null, "test");
        assertThat(rebooked.getId()).isNotNull();
    }

    @Test
    void concurrentReservationsExactlyOneWins() throws Exception {
        Room room103 = room("103");
        Guest g1 = guest("Alan", "Turing");
        Guest g2 = guest("Edsger", "Dijkstra");
        LocalDate in = LocalDate.now().plusDays(60);
        LocalDate out = in.plusDays(2);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        Callable<Object> attempt1 = () -> { start.await(); return reservationService.create(1L, g1.getId(), List.of(room103.getId()), in, out, 1, 0, null, null, null, "DIRECT", null, null, "t1"); };
        Callable<Object> attempt2 = () -> { start.await(); return reservationService.create(1L, g2.getId(), List.of(room103.getId()), in, out, 1, 0, null, null, null, "DIRECT", null, null, "t2"); };
        start.countDown();
        var f1 = pool.submit(attempt1);
        var f2 = pool.submit(attempt2);
        pool.shutdown();

        int successes = 0, conflicts = 0;
        for (var f : List.of(f1, f2)) {
            try {
                f.get(30, TimeUnit.SECONDS);
                successes++;
            } catch (ExecutionException e) {
                if (e.getCause() instanceof ApiException) conflicts++;
                else throw e;
            }
        }
        assertThat(successes).isEqualTo(1);
        assertThat(conflicts).isEqualTo(1);
    }

    @Test
    void calendarMoveValidatesConflicts() throws Exception {
        Room room101 = room("101");
        Room room102 = room("102");
        Guest g = guest("Move", "Tester");
        LocalDate in = LocalDate.now().plusDays(90);
        LocalDate out = in.plusDays(3);
        var res = reservationService.create(1L, g.getId(), List.of(room101.getId()), in, out,
                1, 0, null, null, null, "DIRECT", null, null, "test");
        // Occupier of room 102 for the target window
        reservationService.create(1L, g.getId(), List.of(room102.getId()), in.plusDays(1), in.plusDays(2),
                1, 0, null, null, null, "DIRECT", null, null, "test");

        // Drag onto occupied room 102 -> 409, reservation unchanged
        mockMvc.perform(put("/api/v1/reservations/" + res.getId() + "/move")
                        .header("Authorization", "Bearer " + adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"checkInDate\":\"" + in + "\",\"checkOutDate\":\"" + out
                                + "\",\"roomId\":" + room102.getId() + "}"))
                .andExpect(status().isConflict());

        // Drag to free dates in the same room -> 200 with new dates
        mockMvc.perform(put("/api/v1/reservations/" + res.getId() + "/move")
                        .header("Authorization", "Bearer " + adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"checkInDate\":\"" + in.plusDays(10) + "\",\"checkOutDate\":\"" + out.plusDays(10)
                                + "\",\"roomId\":" + room101.getId() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkInDate").value(in.plusDays(10).toString()));
    }

    @Test
    void userStartupPageDefaultsChangesAndIsReturnedAtLogin() throws Exception {
        String receptionist = receptionistToken();

        // Seeded users start on the dashboard.
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"receptionist\",\"password\":\"reception123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startupPage").value("/dashboard"));

        // Unauthenticated preference updates are rejected.
        mockMvc.perform(put("/api/v1/auth/me/preferences").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startupPage\":\"/calendar\"}"))
                .andExpect(status().isUnauthorized());

        // Any signed-in user can change their own startup page (not admin-only).
        mockMvc.perform(put("/api/v1/auth/me/preferences").header("Authorization", "Bearer " + receptionist)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startupPage\":\"/front-desk\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startupPage").value("/front-desk"));

        // ...and it is what login + /me report from then on.
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"receptionist\",\"password\":\"reception123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startupPage").value("/front-desk"));
        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + receptionist))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startupPage").value("/front-desk"));

        // Detail routes and unknown paths are not valid startup pages.
        mockMvc.perform(put("/api/v1/auth/me/preferences").header("Authorization", "Bearer " + receptionist)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startupPage\":\"/rooms/12\"}"))
                .andExpect(status().isBadRequest());

        // Admins can set another user's startup page via /users.
        var rec = users.findByUsername("receptionist").orElseThrow();
        mockMvc.perform(put("/api/v1/users/" + rec.getId()).header("Authorization", "Bearer " + adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"receptionist\",\"startupPage\":\"/housekeeping\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startupPage").value("/housekeeping"));

        // Restore the default so other tests see seeded state.
        mockMvc.perform(put("/api/v1/auth/me/preferences").header("Authorization", "Bearer " + receptionist)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startupPage\":\"/dashboard\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void systemHealthIsPublic() throws Exception {
        mockMvc.perform(get("/api/v1/system/health")).andExpect(status().isOk());
    }
}
