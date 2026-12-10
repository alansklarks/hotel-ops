package com.hotel.modules.system;

import com.hotel.common.audit.AuditService;
import com.hotel.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.file.*;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Stream;

/**
 * SQLite-consistent backups use {@code VACUUM INTO} (a transactional copy),
 * never a blind file copy while the database is being written.
 * Restore stages a pending file that {@code HotelApplication.main} applies
 * on the next startup, before the datasource opens.
 */
@Service
@RequiredArgsConstructor
public class BackupService {

    private final DataSource dataSource;
    private final AuditService audit;

    @Value("${hotel.backup-dir:./data/backups}")
    private String backupDir;

    @Value("${hotel.data-dir:./data}")
    private String dataDir;

    public Path backup() {
        try {
            Path dir = Paths.get(backupDir);
            Files.createDirectories(dir);
            String name = "hotel-backup-" + LocalDateTime.now()
                    .format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss")) + ".db";
            Path target = dir.resolve(name);
            String literal = target.toAbsolutePath().toString().replace("'", "''");
            try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
                st.execute("VACUUM INTO '" + literal + "'");
            }
            audit.log("DATABASE_BACKUP", "Database", null, name);
            return target;
        } catch (Exception e) {
            throw ApiException.badRequest("Backup failed: " + e.getMessage());
        }
    }

    public List<Path> list() {
        try {
            Path dir = Paths.get(backupDir);
            if (!Files.exists(dir)) return List.of();
            try (Stream<Path> s = Files.list(dir)) {
                return s.filter(p -> p.getFileName().toString().endsWith(".db")).sorted().toList();
            }
        } catch (IOException e) {
            return List.of();
        }
    }

    /** Stages the chosen backup as hotel.db.restore-pending for the next startup. */
    public Path stageRestore(String fileName) {
        if (fileName == null || fileName.contains("/") || fileName.contains("\\") || fileName.contains("..")) {
            throw ApiException.badRequest("Invalid backup file name");
        }
        Path source = Paths.get(backupDir).resolve(fileName);
        if (!Files.exists(source)) throw ApiException.notFound("Backup", fileName);
        try {
            Path dbDir = Paths.get(dataDir);
            Files.createDirectories(dbDir);
            Path pending = dbDir.resolve("hotel.db.restore-pending");
            Files.copy(source, pending, StandardCopyOption.REPLACE_EXISTING);
            audit.log("DATABASE_RESTORE_STAGED", "Database", null, fileName);
            return pending;
        } catch (IOException e) {
            throw ApiException.badRequest("Restore staging failed: " + e.getMessage());
        }
    }

    public Path databaseFile() {
        return Paths.get(dataDir).resolve("hotel.db");
    }

    public long databaseSize() {
        try {
            Path f = databaseFile();
            return Files.exists(f) ? Files.size(f) : 0L;
        } catch (IOException e) {
            return 0L;
        }
    }
}
