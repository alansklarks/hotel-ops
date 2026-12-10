package com.hotel.common.audit;

import com.hotel.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository repository;
    private final CurrentUser currentUser;

    // REQUIRED (join the caller's transaction): with SQLite's single writer,
    // a REQUIRES_NEW audit insert blocks on the outer transaction's lock and
    // poisons it rollback-only. Joining flushes the audit row atomically.
    @Transactional(propagation = Propagation.REQUIRED)
    public void log(String action, String entityType, Long entityId, String details) {
        try {
            AuditLog log = new AuditLog();
            log.setUsername(currentUser.username());
            log.setAction(action);
            log.setEntityType(entityType);
            log.setEntityId(entityId);
            log.setDetails(details);
            repository.save(log);
        } catch (Exception ignored) {
            // Audit failures must never break the business transaction.
        }
    }
}
