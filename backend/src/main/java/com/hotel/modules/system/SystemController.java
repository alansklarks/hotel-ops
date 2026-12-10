package com.hotel.modules.system;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/system")
@RequiredArgsConstructor
public class SystemController {

    private final BackupService backupService;

    @Value("${hotel.backup-dir:./data/backups}")
    private String backupDir;

    @Value("${hotel.data-dir:./data}")
    private String dataDir;

    public record RestoreRequest(String fileName) {}

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "UP", "timestamp", Instant.now().toString());
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("status", "UP", "version", version(),
                "javaVersion", System.getProperty("java.version"),
                "databaseSizeBytes", backupService.databaseSize(),
                "databaseFile", backupService.databaseFile().toString(),
                "backupDir", backupDir, "timestamp", Instant.now().toString());
    }

    @GetMapping("/version")
    public Map<String, Object> versionInfo() {
        return Map.of("application", "Hotel Management System", "version", version(),
                "javaVersion", System.getProperty("java.version"),
                "os", System.getProperty("os.name") + " " + System.getProperty("os.version"));
    }

    private String version() {
        return "1.0.0";
    }

    @PostMapping("/backup")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> backup() {
        var file = backupService.backup();
        return Map.of("fileName", file.getFileName().toString(), "path", file.toString(),
                "createdAt", Instant.now().toString());
    }

    @GetMapping("/backups")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> backups() {
        return backupService.list().stream()
                .map(p -> Map.<String, Object>of("fileName", p.getFileName().toString(), "path", p.toString()))
                .toList();
    }

    @PostMapping("/restore")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> restore(@RequestBody RestoreRequest req) {
        var pending = backupService.stageRestore(req.fileName());
        return Map.of("stagedFile", pending.toString(),
                "message", "Restore staged. Restart the application to apply it; the current database stays untouched until then.");
    }
}
