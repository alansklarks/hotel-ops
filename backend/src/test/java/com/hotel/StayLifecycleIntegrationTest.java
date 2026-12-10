package com.hotel;

import com.hotel.common.enums.PaymentMethod;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.guests.Guest;
import com.hotel.modules.guests.GuestRepository;
import com.hotel.modules.housekeeping.HousekeepingService;
import com.hotel.modules.housekeeping.HousekeepingTaskRepository;
import com.hotel.modules.maintenance.MaintenanceService;
import com.hotel.modules.payments.PaymentService;
import com.hotel.modules.reservations.ReservationService;
import com.hotel.modules.rooms.Room;
import com.hotel.modules.rooms.RoomRepository;
import com.hotel.modules.rooms.RoomService;
import com.hotel.modules.stays.StayService;
import com.hotel.modules.system.BackupService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class StayLifecycleIntegrationTest {

    private static final String DATA_DIR = createTempDir();

    private static String createTempDir() {
        try {
            return Files.createTempDirectory("hotel-stay-test-").toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("hotel.data-dir", () -> DATA_DIR);
        registry.add("hotel.backup-dir", () -> DATA_DIR + "/backups");
    }

    @Autowired StayService stayService;
    @Autowired ReservationService reservationService;
    @Autowired HousekeepingService housekeepingService;
    @Autowired HousekeepingTaskRepository housekeeping;
    @Autowired MaintenanceService maintenanceService;
    @Autowired PaymentService paymentService;
    @Autowired BackupService backupService;
    @Autowired RoomRepository rooms;
    @Autowired GuestRepository guests;
    @Autowired RoomService roomService;

    @Value("${hotel.data-dir}")
    private String dataDir;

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
    void checkOutCreatesHousekeepingAndBlocksCheckInUntilInspected() {
        Room room101 = room("101");
        Guest g = guest("Marie", "Curie");
        LocalDate in = LocalDate.now().plusDays(5);
        LocalDate out = in.plusDays(2);

        var res = reservationService.create(1L, g.getId(), List.of(room101.getId()), in, out,
                2, 0, null, null, null, "DIRECT", null, null, "test");
        var stay = stayService.checkIn(res.getId(), null, null, "test");
        assertThat(roomService.effectiveStatus(room101).name()).isEqualTo("OCCUPIED");

        var result = stayService.checkOut(stay.getId(), new BigDecimal("10.00"), "Minibar",
                new BigDecimal("100.00"), PaymentMethod.CASH, null, "test");
        // 120*2 + 10% tax 24 = 264 base; +10 extra = 274 final; paid 100 -> 174 outstanding
        assertThat(result.finalAmount().doubleValue()).isEqualTo(274.00);
        assertThat(result.outstandingAfter().doubleValue()).isEqualTo(174.00);
        assertThat(result.invoice()).isNotNull();

        var tasks = housekeeping.findByRoomIdOrderByCreatedAtDesc(room101.getId());
        assertThat(tasks).isNotEmpty();
        assertThat(tasks.get(0).getStatus().name()).isEqualTo("PENDING");
        assertThat(roomService.effectiveStatus(room101).name()).isEqualTo("DIRTY");

        // A new reservation for the same room cannot be checked in while dirty.
        var res2 = reservationService.create(1L, g.getId(), List.of(room101.getId()),
                out.plusDays(10), out.plusDays(12), 1, 0, null, null, null, "DIRECT", null, null, "test");
        assertThatThrownBy(() -> stayService.checkIn(res2.getId(), null, null, "test"))
                .isInstanceOf(ApiException.class);

        // Clean + inspect -> room ready again.
        var task = tasks.get(0);
        housekeepingService.start(task.getId());
        housekeepingService.complete(task.getId());
        housekeepingService.inspect(task.getId(), "Passed");
        assertThat(roomService.effectiveStatus(room101).name()).isEqualTo("AVAILABLE");

        var stay2 = stayService.checkIn(res2.getId(), null, null, "test");
        assertThat(stay2.getStatus().name()).isEqualTo("ACTIVE");
    }

    @Test
    void paymentRefundRestoresOutstandingBalance() {
        Room room102 = room("102");
        Guest g = guest("Rosalind", "Franklin");
        LocalDate in = LocalDate.now().plusDays(20);
        var res = reservationService.create(1L, g.getId(), List.of(room102.getId()), in, in.plusDays(1),
                1, 0, null, null, null, "DIRECT", null, null, "test");

        var payment = paymentService.record(res.getId(), null, g.getId(),
                new BigDecimal("50.00"), "USD", PaymentMethod.CARD,
                com.hotel.common.enums.PaymentType.PAYMENT, null, "test");
        assertThat(paymentService.paidForReservation(res.getId()).doubleValue()).isEqualTo(50.00);

        paymentService.refund(payment.getId());
        assertThat(paymentService.paidForReservation(res.getId()).doubleValue()).isEqualTo(0.00);
    }

    @Test
    void maintenanceBlockPreventsReservation() {
        Room room201 = room("201");
        LocalDate in = LocalDate.now().plusDays(40);
        maintenanceService.create(1L, room201.getId(), null, null, "Roof repair", null, null,
                null, true, in, in.plusDays(3), false);

        Guest g = guest("Katherine", "Johnson");
        assertThatThrownBy(() -> reservationService.create(1L, g.getId(), List.of(room201.getId()),
                in.plusDays(1), in.plusDays(2), 1, 0, null, null, null, "DIRECT", null, null, "test"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void backupAndRestoreStaging() throws Exception {
        Path backup = backupService.backup();
        assertThat(Files.exists(backup)).isTrue();
        assertThat(backupService.list()).extracting(p -> p.getFileName().toString())
                .contains(backup.getFileName().toString());

        Path pending = backupService.stageRestore(backup.getFileName().toString());
        assertThat(Files.exists(pending)).isTrue();
        assertThat(pending.getFileName().toString()).isEqualTo("hotel.db.restore-pending");
        assertThat(Path.of(dataDir).resolve("hotel.db")).exists();
    }
}
