package com.hotel;

import com.hotel.desktop.DesktopSettings;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DesktopSettingsTest {

    @Test
    void preferencesPersistAcrossReads() {
        DesktopSettings.serverPort(19091);
        DesktopSettings.minimizeToTray(false);
        DesktopSettings.theme("dark");
        DesktopSettings.saveWindow(11, 22, 1024, 700);

        assertThat(DesktopSettings.serverPort()).isEqualTo(19091);
        assertThat(DesktopSettings.minimizeToTray()).isFalse();
        assertThat(DesktopSettings.theme()).isEqualTo("dark");
        assertThat(DesktopSettings.windowWidth()).isEqualTo(1024);
        assertThat(DesktopSettings.windowHeight()).isEqualTo(700);
        assertThat(DesktopSettings.windowX()).isEqualTo(11);
    }
}
