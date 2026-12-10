package com.hotel;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Backend entry point. Runs independently of the JavaFX desktop shell so the
 * API can be used from a browser during development or a future remote mode.
 * The desktop shell ({@code com.hotel.desktop.DesktopApplication}) starts this
 * application programmatically, then opens the WebView.
 */
@SpringBootApplication
public class HotelApplication {

    public static void main(String[] args) {
        SpringApplication.run(HotelApplication.class, args);
    }
}
