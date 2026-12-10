package com.hotel;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Backend entry point. Runs independently of the JavaFX desktop shell so the
 * API can be used from a browser during development or a future remote mode.
 * The desktop shell ({@code com.hotel.desktop.DesktopApplication}) starts this
 * application programmatically, then opens the WebView.
 */
@SpringBootApplication
public class HotelApplication {

    public static void main(String[] args) {
        applyPendingRestore();
        SpringApplication.run(HotelApplication.class, args);
    }

    /**
     * If a restore was staged via POST /api/v1/system/restore, replace the
     * database file now — before Spring/Flyway/JPA open it.
     */
    static void applyPendingRestore() {
        try {
            String dataDir = System.getProperty("hotel.data-dir");
            if (dataDir == null) dataDir = System.getenv("HOTEL_DATA_DIR");
            if (dataDir == null) dataDir = "./data";
            java.nio.file.Path pending = java.nio.file.Paths.get(dataDir, "hotel.db.restore-pending");
            if (java.nio.file.Files.exists(pending)) {
                java.nio.file.Path db = java.nio.file.Paths.get(dataDir, "hotel.db");
                java.nio.file.Files.move(pending, db, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                System.out.println("Applied staged database restore: " + db.toAbsolutePath());
            }
        } catch (Exception e) {
            System.err.println("WARNING: could not apply staged database restore: " + e.getMessage());
        }
    }
}
