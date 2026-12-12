package com.hotel.desktop;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** The tray Settings "Open logs/backup directory" actions must launch the
 *  platform file manager via a detached opener process (never AWT Desktop
 *  on the JavaFX thread, which deadlocks/freezes the app on Linux), prefer
 *  {@code gio open} on Ubuntu/GNOME so the window is presented/raised
 *  instead of iconified behind the app, and inherit a session-bus address
 *  derived from XDG_RUNTIME_DIR when the launch env lacks one. */
class SettingsWindowOpenerTest {

    private static final Path DIR = Path.of("/data/hotel-management/logs");

    @Test
    void linuxPrefersGioThenXdgOpenThenNautilus() {
        assertThat(SettingsWindow.openerCommands("Linux", DIR)).containsExactly(
                java.util.List.of("gio", "open", DIR.toString()),
                java.util.List.of("xdg-open", DIR.toString()),
                java.util.List.of("nautilus", DIR.toString()));
    }

    @Test
    void macosUsesOpen() {
        assertThat(SettingsWindow.openerCommands("Mac OS X", DIR))
                .containsExactly(java.util.List.of("open", DIR.toString()));
    }

    @Test
    void windowsUsesExplorer() {
        assertThat(SettingsWindow.openerCommands("Windows 11", DIR))
                .containsExactly(java.util.List.of("explorer.exe", DIR.toString()));
    }

    @Test
    void enrichSessionEnvDerivesBusAddressFromRuntimeDir() throws Exception {
        Path runtime = Files.createTempDirectory("xdg-runtime-test");
        Files.createFile(runtime.resolve("bus"));

        Map<String, String> env = new HashMap<>();
        env.put("XDG_RUNTIME_DIR", runtime.toString());
        SettingsWindow.enrichSessionEnv(env);

        assertThat(env.get("DBUS_SESSION_BUS_ADDRESS"))
                .isEqualTo("unix:path=" + runtime.resolve("bus"));
    }

    @Test
    void enrichSessionEnvKeepsExistingBusAddress() throws Exception {
        Path runtime = Files.createTempDirectory("xdg-runtime-test");
        Files.createFile(runtime.resolve("bus"));

        Map<String, String> env = new HashMap<>();
        env.put("XDG_RUNTIME_DIR", runtime.toString());
        env.put("DBUS_SESSION_BUS_ADDRESS", "unix:path=/already/set/bus");
        SettingsWindow.enrichSessionEnv(env);

        assertThat(env.get("DBUS_SESSION_BUS_ADDRESS")).isEqualTo("unix:path=/already/set/bus");
    }

    @Test
    void enrichSessionEnvIsNoOpWithoutRuntimeDirOrBus() throws Exception {
        Map<String, String> env = new HashMap<>();
        SettingsWindow.enrichSessionEnv(env);
        assertThat(env).doesNotContainKey("DBUS_SESSION_BUS_ADDRESS");

        Path runtime = Files.createTempDirectory("xdg-runtime-test");
        env.put("XDG_RUNTIME_DIR", runtime.toString());
        SettingsWindow.enrichSessionEnv(env);
        assertThat(env).doesNotContainKey("DBUS_SESSION_BUS_ADDRESS");
    }

    @Test
    void windowsDetection() {
        assertThat(SettingsWindow.isWindows("Windows 11")).isTrue();
        assertThat(SettingsWindow.isWindows("Linux")).isFalse();
        assertThat(SettingsWindow.isWindows("Mac OS X")).isFalse();
    }
}
