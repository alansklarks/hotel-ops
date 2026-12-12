package com.hotel.modules.users;

import com.hotel.common.exception.ApiException;

import java.util.Set;

/**
 * The pages a user can choose as their startup (landing) page after
 * login. Mirrors the sidebar routes in the frontend
 * ({@code frontend/src/lib/routes.ts}); keep the two lists in sync.
 * Detail routes (e.g. {@code /rooms/12}) are deliberately excluded —
 * a startup page must be a stable top-level page.
 */
public final class StartupPages {

    public static final String DEFAULT = "/dashboard";

    private static final Set<String> ALLOWED = Set.of(
            "/dashboard",
            "/reservations",
            "/front-desk",
            "/calendar",
            "/rooms",
            "/guests",
            "/housekeeping",
            "/maintenance",
            "/payments",
            "/reports",
            "/settings");

    private StartupPages() {
    }

    public static boolean isAllowed(String path) {
        return path != null && ALLOWED.contains(path.trim());
    }

    /**
     * Strict validation for writes: {@code null}/blank means "use the
     * default", anything else must be an allowed page.
     */
    public static String validate(String path) {
        if (path == null || path.isBlank()) {
            return DEFAULT;
        }
        String trimmed = path.trim();
        if (!ALLOWED.contains(trimmed)) {
            throw ApiException.badRequest("Unknown startup page: " + path);
        }
        return trimmed;
    }

    /**
     * Lenient resolution for reads (login / {@code /me}): a missing or
     * legacy/invalid stored value falls back to the default instead of
     * breaking login or stranding the user on an unknown route.
     */
    public static String resolve(String path) {
        return isAllowed(path) ? path.trim() : DEFAULT;
    }
}
