package com.hotel.modules.notifications;

import com.hotel.common.exception.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notifications;

    public record NotificationDto(Long id, String type, String title, String message, boolean read, Instant createdAt) {
        static NotificationDto of(AppNotification n) {
            return new NotificationDto(n.getId(), n.getType(), n.getTitle(), n.getMessage(), n.isRead(), n.getCreatedAt());
        }
    }

    @GetMapping
    public List<NotificationDto> list(@RequestParam(defaultValue = "false") boolean unreadOnly) {
        var all = notifications.findAllByOrderByCreatedAtDesc();
        return all.stream().filter(n -> !unreadOnly || !n.isRead()).map(NotificationDto::of).toList();
    }

    @PostMapping("/{id}/read")
    public NotificationDto markRead(@PathVariable Long id) {
        AppNotification n = notifications.findById(id).orElseThrow(() -> ApiException.notFound("Notification", id));
        n.setRead(true);
        return NotificationDto.of(notifications.save(n));
    }

    @PostMapping("/read-all")
    public Map<String, Object> markAllRead() {
        notifications.findAllByOrderByCreatedAtDesc().stream()
                .filter(n -> !n.isRead())
                .forEach(n -> { n.setRead(true); notifications.save(n); });
        return Map.of("ok", true);
    }
}
