package com.hotel.desktop;

import org.junit.jupiter.api.Test;

import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/** The tray Settings "Open logs/backup directory" actions must launch the
 *  platform file manager via a detached opener process (never AWT Desktop
 *  on the JavaFX thread, which deadlocks/freezes the app on Linux). */
class SettingsWindowOpenerTest {

    private static final Path DIR = Path.of("/data/hotel-management/logs");

    @Test
    void linuxUsesXdgOpen() {
        assertThat(SettingsWindow.openerCommand("Linux", DIR))
                .containsExactly("xdg-open", DIR.toString());
    }

    @Test
    void macosUsesOpen() {
        assertThat(SettingsWindow.openerCommand("Mac OS X", DIR))
                .containsExactly("open", DIR.toString());
    }

    @Test
    void windowsUsesExplorer() {
        assertThat(SettingsWindow.openerCommand("Windows 11", DIR))
                .containsExactly("explorer.exe", DIR.toString());
    }

    @Test
    void unknownOsFallsBackToXdgOpen() {
        assertThat(SettingsWindow.openerCommand("", DIR))
                .containsExactly("xdg-open", DIR.toString());
    }

    @Test
    void windowsDetection() {
        assertThat(SettingsWindow.isWindows("Windows 11")).isTrue();
        assertThat(SettingsWindow.isWindows("Linux")).isFalse();
        assertThat(SettingsWindow.isWindows("Mac OS X")).isFalse();
    }
}
