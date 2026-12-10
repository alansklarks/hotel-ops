package com.hotel.common.audit;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/audit-logs")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
public class AuditController {

    private final AuditLogRepository repository;

    public record AuditDto(Long id, String username, String action, String entityType, Long entityId,
                           String details, Instant createdAt) {
        static AuditDto of(AuditLog a) {
            return new AuditDto(a.getId(), a.getUsername(), a.getAction(), a.getEntityType(),
                    a.getEntityId(), a.getDetails(), a.getCreatedAt());
        }
    }

    @GetMapping
    public List<AuditDto> list(@RequestParam(defaultValue = "100") int limit) {
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .limit(Math.max(1, Math.min(limit, 500))).map(AuditDto::of).toList();
    }
}
