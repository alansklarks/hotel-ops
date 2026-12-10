package com.hotel.desktop;

/**
 * Plain (non-Application) launcher required for JavaFX launched from a fat
 * jar / jpackage image: if the main class itself extends
 * {@code javafx.application.Application}, the JavaFX runtime refuses to
 * start from the classpath with "runtime components are missing".
 * jpackage is configured with this class as its main class.
 */
public final class DesktopLauncher {

    private DesktopLauncher() {}

    public static void main(String[] args) {
        DesktopApplication.main(args);
    }
}
