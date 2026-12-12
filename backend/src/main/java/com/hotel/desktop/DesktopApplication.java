package com.hotel.desktop;

import com.hotel.HotelApplication;
import com.hotel.modules.system.BackupService;
import javafx.application.Application;
import javafx.application.Platform;
import javafx.concurrent.Worker;
import javafx.scene.Scene;
import javafx.scene.control.Label;
import javafx.scene.layout.BorderPane;
import javafx.scene.layout.StackPane;
import javafx.scene.web.WebEngine;
import javafx.scene.web.WebView;
import javafx.stage.Stage;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.file.Files;
import java.util.concurrent.Executors;

/**
 * JavaFX desktop shell. Responsibilities are lifecycle-only (window, tray,
 * settings, WebView host); all hotel business logic lives in Spring Boot and
 * the React UI talks to it over the local REST API.
 *
 * Closing the window minimizes to the tray by default; exiting from the tray
 * (or when tray is unavailable) shuts Spring Boot down cleanly.
 */
public class DesktopApplication extends Application {

    private ConfigurableApplicationContext springContext;
    private Stage stage;
    private WebView webView;
    private final TrayManager tray = new TrayManager();
    private SettingsWindow settingsWindow;
    private volatile boolean exiting = false;
    private volatile boolean serverReady = false;

    public static void main(String[] args) {
        // Never let an uncaught exception on any thread (e.g. the JavaFX
        // Application Thread) silently kill/freeze the desktop shell: log it
        // and keep the tray/window alive. The tray icon becoming an orphan
        // with a dead menu after a crash is the symptom this prevents.
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            System.err.println("Uncaught exception in thread " + t.getName() + ": " + e);
            e.printStackTrace();
        });
        if (args.length > 0 && "--server-only".equals(args[0])) {
            HotelApplication.main(new String[0]);
            return;
        }
        launch(args);
    }

    @Override
    public void start(Stage primaryStage) {
        Platform.setImplicitExit(false);
        stage = primaryStage;

        PathInit.init();
        settingsWindow = new SettingsWindow(() ->
                springContext == null ? null : springContext.getBean(BackupService.class));

        Label loading = new Label("Starting Hotel Management System…");
        StackPane placeholder = new StackPane(loading);
        webView = new WebView();
        // Never load arbitrary external URLs into the privileged WebView.
        webView.getEngine().setOnAlert(e -> { /* alerts from local app only */ });
        webView.getEngine().getLoadWorker().stateProperty().addListener((obs, o, n) -> {
            if (n == Worker.State.FAILED) {
                System.err.println("WebView load failed: " + webView.getEngine().getLoadWorker().getException());
            }
        });

        BorderPane root = new BorderPane(webView);
        root.setCenter(placeholder);
        Scene scene = new Scene(root, DesktopSettings.windowWidth(), DesktopSettings.windowHeight());
        stage.setTitle("Hotel Management System");
        stage.setMinWidth(900);
        stage.setMinHeight(600);
        stage.setScene(scene);
        if (DesktopSettings.windowX() >= 0) {
            stage.setX(DesktopSettings.windowX());
            stage.setY(DesktopSettings.windowY());
        }

        stage.setOnCloseRequest(e -> {
            e.consume();
            persistWindow();
            if (!exiting && DesktopSettings.minimizeToTray() && tray.isInstalled()) {
                stage.hide();
                tray.notify("Hotel Management System", "Running in the background. Use the tray icon to reopen.");
            } else {
                exitApplication();
            }
        });

        boolean trayInstalled = tray.install(new TrayManager.Actions() {
            @Override public void openRoute(String route) { showWindow(route); }
            @Override public void openSettings() { Platform.runLater(() -> settingsWindow.show()); }
            @Override public void exitApplication() { DesktopApplication.this.exitApplication(); }
            @Override public String serverStatus() { return serverReady ? "Running" : "Starting…"; }
        });

        Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "spring-boot");
            t.setDaemon(true);
            return t;
        }).submit(this::startSpringAndLoadUi);

        if (!DesktopSettings.startMinimized() || !trayInstalled) {
            stage.show();
            // Center placeholder replaces webview until loaded (BorderPane swaps below).
            root.setCenter(placeholder);
        }
    }

    private void startSpringAndLoadUi() {
        try {
            springContext = SpringApplication.run(HotelApplication.class, new String[0]);
            int port = DesktopSettings.serverPort();
            String base = "http://127.0.0.1:" + port;
            waitForHealth(base, 60);
            serverReady = true;
            tray.refreshStatus("Running");
            Platform.runLater(() -> {
                webView.getEngine().load(base + "/");
                if (stage.getScene() != null && stage.getScene().getRoot() instanceof BorderPane bp) {
                    bp.setCenter(webView);
                }
            });
        } catch (Exception e) {
            Platform.runLater(() -> {
                if (stage.getScene() != null && stage.getScene().getRoot() instanceof BorderPane bp) {
                    bp.setCenter(new Label("Failed to start local server.\n" + e.getMessage()
                            + "\n\nOpen Settings from the tray, or check logs in " + DesktopSettings.dataDir() + "/logs"));
                }
            });
        }
    }

    private void waitForHealth(String base, int timeoutSec) throws InterruptedException {
        long deadline = System.currentTimeMillis() + timeoutSec * 1000L;
        while (System.currentTimeMillis() < deadline) {
            try {
                HttpURLConnection conn = (HttpURLConnection) URI.create(base + "/api/v1/system/health").toURL().openConnection();
                conn.setConnectTimeout(1000);
                conn.setReadTimeout(1000);
                if (conn.getResponseCode() == 200) return;
            } catch (IOException ignored) { }
            Thread.sleep(500);
        }
        throw new IllegalStateException("Local server did not become ready within " + timeoutSec + "s");
    }

    void showWindow(String route) {
        if (!stage.isShowing()) stage.show();
        stage.toFront();
        if (route != null && !route.isBlank() && !"/dashboard".equals(route)) {
            Platform.runLater(() -> exec("window.location.href = '" + route.replace("'", "") + "'"));
        } else if (route != null) {
            Platform.runLater(() -> exec("window.location.href = '/dashboard'"));
        }
    }

    private void exec(String script) {
        try {
            WebEngine engine = webView.getEngine();
            if (engine.getLocation() != null) engine.executeScript(script);
        } catch (Exception ignored) { }
    }

    public void exitApplication() {
        exiting = true;
        persistWindow();
        tray.remove();
        try {
            if (springContext != null) springContext.close();
        } catch (Exception ignored) { }
        Platform.exit();
        System.exit(0);
    }

    private void persistWindow() {
        if (stage != null) {
            DesktopSettings.saveWindow(stage.getX(), stage.getY(), stage.getWidth(), stage.getHeight());
        }
    }

    @Override
    public void stop() {
        persistWindow();
        tray.remove();
    }

    /** Ensures OS data directories exist and points Spring at them before startup. */
    static final class PathInit {
        static void init() {
            try {
                var data = DesktopSettings.dataDir();
                Files.createDirectories(data.resolve("backups"));
                Files.createDirectories(data.resolve("logs"));
                System.setProperty("hotel.data-dir", data.toString());
                System.setProperty("hotel.backup-dir", data.resolve("backups").toString());
                System.setProperty("server.port", String.valueOf(DesktopSettings.serverPort()));
                System.setProperty("logging.file.name", data.resolve("logs/hotel.log").toString());
            } catch (IOException e) {
                System.err.println("Could not create data directories: " + e.getMessage());
            }
        }
    }
}
