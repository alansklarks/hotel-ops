package com.hotel.desktop;

import com.hotel.modules.system.BackupService;
import javafx.geometry.Insets;
import javafx.scene.Scene;
import javafx.scene.control.*;
import javafx.scene.layout.GridPane;
import javafx.scene.layout.VBox;
import javafx.stage.Stage;

import javafx.application.Platform;

import java.awt.Desktop;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Native JavaFX settings window. Independent of the React frontend: it works
 * even if the embedded web server or WebView content fails to load.
 */
public class SettingsWindow {

    private final Supplier<BackupService> backupSupplier;
    private Stage stage;

    public SettingsWindow(Supplier<BackupService> backupSupplier) {
        this.backupSupplier = backupSupplier;
    }

    public void show() {
        if (stage != null && stage.isShowing()) {
            stage.toFront();
            return;
        }
        stage = new Stage();
        stage.setTitle("Hotel Management — Settings");

        TextField portField = new TextField(String.valueOf(DesktopSettings.serverPort()));
        TextField dataDirField = new TextField(DesktopSettings.dataDir().toString());
        dataDirField.setEditable(false);
        CheckBox minimizeTray = new CheckBox("Minimize to tray when window is closed");
        minimizeTray.setSelected(DesktopSettings.minimizeToTray());
        CheckBox startMinimized = new CheckBox("Start minimized");
        startMinimized.setSelected(DesktopSettings.startMinimized());
        CheckBox notifications = new CheckBox("Enable desktop notifications");
        notifications.setSelected(DesktopSettings.notificationsEnabled());
        CheckBox autostart = new CheckBox("Start at system startup");
        autostart.setSelected(AutostartManager.isEnabled());
        ComboBox<String> theme = new ComboBox<>();
        theme.getItems().addAll("system", "light", "dark");
        theme.setValue(DesktopSettings.theme());

        Label dbStatus = new Label(databaseInfo());
        Label version = new Label("Version 1.0.0 · Java " + System.getProperty("java.version")
                + " · SQLite (embedded)");

        Button save = new Button("Save");
        save.setOnAction(e -> {
            try {
                DesktopSettings.serverPort(Integer.parseInt(portField.getText().trim()));
            } catch (NumberFormatException ex) {
                new Alert(Alert.AlertType.WARNING, "Port must be a number (restart required).").showAndWait();
                return;
            }
            DesktopSettings.minimizeToTray(minimizeTray.isSelected());
            DesktopSettings.startMinimized(startMinimized.isSelected());
            DesktopSettings.notificationsEnabled(notifications.isSelected());
            DesktopSettings.theme(theme.getValue());
            AutostartManager.setEnabled(autostart.isSelected());
            new Alert(Alert.AlertType.INFORMATION,
                    "Settings saved. Changing the server port requires an application restart.").showAndWait();
        });

        Button backupNow = new Button("Manual backup now");
        backupNow.setOnAction(e -> {
            try {
                BackupService bs = backupSupplier.get();
                if (bs == null) throw new IllegalStateException("Backend not running yet");
                var file = bs.backup();
                dbStatus.setText(databaseInfo());
                new Alert(Alert.AlertType.INFORMATION, "Backup created:\n" + file).showAndWait();
            } catch (Exception ex) {
                new Alert(Alert.AlertType.ERROR, "Backup failed: " + ex.getMessage()).showAndWait();
            }
        });

        Button openLogs = new Button("Open logs directory");
        openLogs.setOnAction(e -> open(DesktopSettings.dataDir().resolve("logs")));

        Button openBackups = new Button("Open backup directory");
        openBackups.setOnAction(e -> open(DesktopSettings.dataDir().resolve("backups")));

        GridPane form = new GridPane();
        form.setHgap(10);
        form.setVgap(10);
        form.setPadding(new Insets(16));
        form.addRow(0, new Label("Server port (restart required)"), portField);
        form.addRow(1, new Label("Database location"), dataDirField);
        form.addRow(2, new Label("Theme"), theme);
        form.addRow(3, new Label("Database status"), dbStatus);
        form.addRow(4, new Label("About"), version);

        VBox root = new VBox(12, form, minimizeTray, startMinimized, notifications, autostart,
                new javafx.scene.layout.HBox(10, save, backupNow, openLogs, openBackups));
        root.setPadding(new Insets(8));
        stage.setScene(new Scene(root, 560, 420));
        stage.show();
    }

    private String databaseInfo() {
        try {
            BackupService bs = backupSupplier.get();
            Path db = DesktopSettings.dataDir().resolve("hotel.db");
            long size = Files.exists(db) ? Files.size(db) : 0;
            String lastBackup = "none";
            if (bs != null && !bs.list().isEmpty()) {
                lastBackup = bs.list().get(bs.list().size() - 1).getFileName().toString();
            }
            return String.format("OK · %.1f KB · last backup: %s", size / 1024.0, lastBackup);
        } catch (Exception e) {
            return "Unavailable: " + e.getMessage();
        }
    }

    /**
     * Opens a directory in the OS file manager without ever blocking or
     * throwing on the JavaFX Application Thread.
     *
     * The previous implementation called {@code Desktop.getDesktop().open()}
     * directly in the button handler and caught only {@code IOException}.
     * On Linux that deadlocks against GTK when called from the JavaFX thread
     * (AWT and JavaFX fight over the GTK/display locks), freezing the whole
     * app, and {@code Desktop.getDesktop()} can also throw unchecked
     * {@code HeadlessException}/{@code UnsupportedOperationException} on
     * headless or Wayland-only sessions. So: spawn the platform opener
     * process on a background daemon thread instead, fall back to AWT
     * Desktop (also off the FX thread), and report failures via an alert
     * that shows the path instead of letting the exception escape the handler.
     */
    private void open(Path dir) {
        try {
            Files.createDirectories(dir);
        } catch (Exception e) {
            showOpenError(dir, e.getMessage());
            return;
        }
        Thread t = new Thread(() -> openInBackground(dir), "open-directory");
        t.setDaemon(true);
        t.start();
    }

    private void openInBackground(Path dir) {
        String detail = null;
        try {
            if (trySystemOpener(dir)) return;
        } catch (Throwable e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            detail = e.getMessage();
        }
        try {
            if (Desktop.isDesktopSupported()) {
                Desktop.getDesktop().open(dir.toFile());
                return;
            }
        } catch (Throwable e) {
            detail = e.getMessage();
        }
        showOpenError(dir, detail);
    }

    private boolean trySystemOpener(Path dir) throws IOException, InterruptedException {
        Process process = new ProcessBuilder(openerCommand(System.getProperty("os.name", ""), dir))
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start();
        if (isWindows(System.getProperty("os.name", ""))) {
            // explorer.exe exits with code 1 even when it succeeds; don't wait on it.
            return true;
        }
        boolean finished = process.waitFor(5, TimeUnit.SECONDS);
        // Not finished after 5s = the opener is waiting on the file manager it launched.
        return !finished || process.exitValue() == 0;
    }

    private void showOpenError(Path dir, String detail) {
        String message = "Could not open " + dir + (detail == null || detail.isBlank() ? "" : ": " + detail)
                + "\nOpen this path manually in your file manager.";
        Runnable show = () -> new Alert(Alert.AlertType.ERROR, message).showAndWait();
        if (Platform.isFxApplicationThread()) show.run();
        else Platform.runLater(show);
    }

    static boolean isWindows(String osName) {
        return osName.toLowerCase(Locale.ROOT).contains("win");
    }

    /** Platform file-manager opener command for a directory (kept package-visible for tests). */
    static List<String> openerCommand(String osName, Path dir) {
        String os = osName.toLowerCase(Locale.ROOT);
        if (os.contains("win")) return List.of("explorer.exe", dir.toString());
        if (os.contains("mac")) return List.of("open", dir.toString());
        return List.of("xdg-open", dir.toString());
    }
}
