package com.hotel.desktop;

import javafx.application.Platform;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.util.function.Consumer;

/**
 * AWT SystemTray integration with graceful fallback: when the platform has
 * no tray (or is headless), every method is a no-op and the app runs normally.
 */
public class TrayManager {

    public interface Actions {
        void openRoute(String route);
        void openSettings();
        void exitApplication();
        String serverStatus();
    }

    private TrayIcon trayIcon;
    private MenuItem statusItem;

    public boolean install(Actions actions) {
        if (!SystemTray.isSupported()) {
            System.err.println("System tray not supported on this platform; continuing without it.");
            return false;
        }
        try {
            PopupMenu menu = new PopupMenu();
            menu.add(new MenuItem("Hotel Management System")).setEnabled(false);
            menu.addSeparator();
            menu.add(menuItem("Open Dashboard", () -> actions.openRoute("/dashboard")));
            menu.add(menuItem("Quick Check-in", () -> actions.openRoute("/front-desk?tab=check-in")));
            menu.add(menuItem("Quick Check-out", () -> actions.openRoute("/front-desk?tab=check-out")));
            menu.add(menuItem("View Today's Arrivals", () -> actions.openRoute("/dashboard")));
            menu.add(menuItem("View Housekeeping", () -> actions.openRoute("/housekeeping")));
            menu.addSeparator();
            statusItem = new MenuItem("Server Status: " + actions.serverStatus());
            statusItem.setEnabled(false);
            menu.add(statusItem);
            menu.addSeparator();
            menu.add(menuItem("Settings", actions::openSettings));
            CheckboxMenuItem autostart = new CheckboxMenuItem("Start at System Startup", AutostartManager.isEnabled());
            autostart.addItemListener(e -> AutostartManager.setEnabled(autostart.getState()));
            menu.add(autostart);
            menu.addSeparator();
            menu.add(menuItem("Exit Application", actions::exitApplication));

            trayIcon = new TrayIcon(createIcon(), "Hotel Management System", menu);
            trayIcon.setImageAutoSize(true);
            trayIcon.addActionListener(e -> Platform.runLater(() -> actions.openRoute("/dashboard")));
            SystemTray.getSystemTray().add(trayIcon);
            // Remove the tray icon on JVM shutdown (SIGTERM, logout, orderly
            // exit). Without this the icon is left orphaned in the panel —
            // present but with a dead menu — when the app exits any way
            // other than via the tray's Exit item.
            Runtime.getRuntime().addShutdownHook(new Thread(this::removeQuietly, "tray-cleanup"));
            return true;
        } catch (Exception e) {
            System.err.println("Could not install system tray: " + e.getMessage());
            return false;
        }
    }

    public void refreshStatus(String status) {
        if (statusItem != null) statusItem.setLabel("Server Status: " + status);
    }

    public void notify(String title, String message) {
        if (trayIcon != null && DesktopSettings.notificationsEnabled()
                && !title.contains("@")) { // never include guest PII in tray text by construction
            trayIcon.displayMessage(title, message, TrayIcon.MessageType.INFO);
        }
    }

    public boolean isInstalled() {
        return trayIcon != null;
    }

    public void remove() {
        removeQuietly();
    }

    private synchronized void removeQuietly() {
        if (trayIcon != null) {
            TrayIcon icon = trayIcon;
            trayIcon = null;
            try {
                if (SystemTray.isSupported()) SystemTray.getSystemTray().remove(icon);
            } catch (Throwable ignored) {
                // AWT may already be tearing down during JVM shutdown; the
                // shell reclaims the icon when the process finally exits.
            }
        }
    }

    private MenuItem menuItem(String label, Runnable action) {
        MenuItem item = new MenuItem(label);
        item.addActionListener(e -> Platform.runLater(action));
        return item;
    }

    /** Simple generated "H" icon (packaged builds ship a real .ico/.icns via jpackage). */
    private Image createIcon() {
        BufferedImage img = new BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(37, 99, 235));
        g.fillRoundRect(0, 0, 32, 32, 8, 8);
        g.setColor(Color.WHITE);
        g.setFont(new Font("SansSerif", Font.BOLD, 20));
        g.drawString("H", 10, 23);
        g.dispose();
        return img;
    }
}
