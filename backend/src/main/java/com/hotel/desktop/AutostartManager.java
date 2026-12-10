package com.hotel.desktop;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Best-effort "start at system startup" per OS. Failures are non-fatal:
 * the app must keep working when autostart registration is unavailable.
 */
public final class AutostartManager {

    private AutostartManager() {}

    public static boolean isEnabled() {
        return Files.exists(autostartFile());
    }

    public static boolean setEnabled(boolean enabled) {
        try {
            Path file = autostartFile();
            if (enabled) {
                Files.createDirectories(file.getParent());
                Files.writeString(file, autostartContent());
            } else {
                Files.deleteIfExists(file);
            }
            return isEnabled() == enabled;
        } catch (Exception e) {
            return false;
        }
    }

    private static Path autostartFile() {
        String os = System.getProperty("os.name", "").toLowerCase(java.util.Locale.ROOT);
        String home = System.getProperty("user.home", ".");
        if (os.contains("win")) {
            String appData = System.getenv("APPDATA");
            Path base = appData == null ? Paths.get(home, "AppData", "Roaming") : Paths.get(appData);
            return base.resolve(Paths.get("Microsoft", "Windows", "Start Menu", "Programs", "Startup", "HotelManagement.bat"));
        }
        if (os.contains("mac")) {
            return Paths.get(home, "Library", "LaunchAgents", "com.hotel.management.plist");
        }
        return Paths.get(home, ".config", "autostart", "hotel-management.desktop");
    }

    private static String autostartContent() throws IOException {
        String os = System.getProperty("os.name", "").toLowerCase(java.util.Locale.ROOT);
        String exe = executablePath();
        if (os.contains("win")) {
            return "@echo off\r\nstart \"\" \"" + exe + "\"\r\n";
        }
        if (os.contains("mac")) {
            return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
                    + "<plist version=\"1.0\"><dict><key>Label</key><string>com.hotel.management</string>"
                    + "<key>ProgramArguments</key><array><string>" + exe + "</string></array>"
                    + "<key>RunAtLoad</key><true/></dict></plist>\n";
        }
        return "[Desktop Entry]\nType=Application\nName=Hotel Management System\n"
                + "Exec=\"" + exe + "\"\nX-GNOME-Autostart-enabled=true\n";
    }

    private static String executablePath() {
        // java.home/../bin/java with the desktop main class is the packed-app fallback;
        // jpackage installs register their own launcher name in production builds.
        String javaBin = Paths.get(System.getProperty("java.home", "."), "bin", "java").toString();
        String os = System.getProperty("os.name", "").toLowerCase(java.util.Locale.ROOT);
        if (os.contains("win")) javaBin += ".exe";
        String appPath = System.getProperty("jpackage.app-path");
        if (appPath != null && !appPath.isBlank()) return appPath;
        return javaBin + " -jar hotel-management.jar";
    }
}
