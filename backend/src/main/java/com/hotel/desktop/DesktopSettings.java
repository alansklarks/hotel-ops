package com.hotel.desktop;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.prefs.Preferences;

/** Desktop-only preferences (window geometry, tray behaviour, port). Never business data. */
public final class DesktopSettings {

    private static final Preferences PREFS = Preferences.userNodeForPackage(DesktopSettings.class);

    private DesktopSettings() {}

    public static int serverPort() { return PREFS.getInt("serverPort", 18080); }
    public static void serverPort(int v) { PREFS.putInt("serverPort", v); }

    public static boolean minimizeToTray() { return PREFS.getBoolean("minimizeToTray", true); }
    public static void minimizeToTray(boolean v) { PREFS.putBoolean("minimizeToTray", v); }

    public static boolean startMinimized() { return PREFS.getBoolean("startMinimized", false); }
    public static void startMinimized(boolean v) { PREFS.putBoolean("startMinimized", v); }

    public static boolean notificationsEnabled() { return PREFS.getBoolean("notifications", true); }
    public static void notificationsEnabled(boolean v) { PREFS.putBoolean("notifications", v); }

    public static String theme() { return PREFS.get("theme", "system"); }
    public static void theme(String v) { PREFS.put("theme", v == null ? "system" : v); }

    public static double windowWidth() { return PREFS.getDouble("windowWidth", 1280); }
    public static double windowHeight() { return PREFS.getDouble("windowHeight", 800); }
    public static double windowX() { return PREFS.getDouble("windowX", -1); }
    public static double windowY() { return PREFS.getDouble("windowY", -1); }

    public static void saveWindow(double x, double y, double w, double h) {
        PREFS.putDouble("windowX", x);
        PREFS.putDouble("windowY", y);
        PREFS.putDouble("windowWidth", Math.max(w, 900));
        PREFS.putDouble("windowHeight", Math.max(h, 600));
    }

    /** OS application-data directory (database/backups/logs/config live here, not in install dir). */
    public static Path dataDir() {
        String os = System.getProperty("os.name", "").toLowerCase(java.util.Locale.ROOT);
        String home = System.getProperty("user.home", ".");
        if (os.contains("win")) {
            String appData = System.getenv("APPDATA");
            return appData == null ? Paths.get(home, "AppData", "Roaming", "HotelManagement")
                    : Paths.get(appData, "HotelManagement");
        }
        if (os.contains("mac")) {
            return Paths.get(home, "Library", "Application Support", "HotelManagement");
        }
        return Paths.get(home, ".local", "share", "hotel-management");
    }
}
