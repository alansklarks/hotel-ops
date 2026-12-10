package com.hotel.desktop;

import com.hotel.modules.system.BackupService;
import javafx.geometry.Insets;
import javafx.scene.Scene;
import javafx.scene.control.*;
import javafx.scene.layout.GridPane;
import javafx.scene.layout.VBox;
import javafx.stage.Stage;

import java.awt.Desktop;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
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

    private void open(Path dir) {
        try {
            Files.createDirectories(dir);
            if (Desktop.isDesktopSupported()) Desktop.getDesktop().open(dir.toFile());
        } catch (IOException e) {
            new Alert(Alert.AlertType.ERROR, "Could not open " + dir + ": " + e.getMessage()).showAndWait();
        }
    }
}
