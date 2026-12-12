package com.hotel.modules.users;

import com.hotel.common.BaseEntity;
import com.hotel.common.enums.Role;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "users")
public class AppUser extends BaseEntity {

    @Column(name = "hotel_id")
    private Long hotelId;

    @Column(nullable = false, unique = true)
    private String username;

    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "display_name")
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role = Role.RECEPTIONIST;

    @Column(nullable = false)
    private boolean enabled = true;

    /** Landing page after login (see {@link StartupPages}); stored per user. */
    @Column(name = "startup_page", nullable = false)
    private String startupPage = StartupPages.DEFAULT;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;
}
