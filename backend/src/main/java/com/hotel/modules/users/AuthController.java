package com.hotel.modules.users;

import com.hotel.common.audit.AuditService;
import com.hotel.common.exception.ApiException;
import com.hotel.security.AuthTokenService;
import com.hotel.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuthTokenService tokens;
    private final AuditService audit;
    private final CurrentUser currentUser;

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest req) {
        AppUser user = users.findByUsername(req.username())
                .filter(AppUser::isEnabled)
                .filter(u -> passwordEncoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid username or password"));
        user.setLastLoginAt(Instant.now());
        users.save(user);
        String token = tokens.issue(user.getUsername(), user.getRole().name());
        audit.log("LOGIN", "User", user.getId(), user.getUsername());
        return Map.of("token", token, "username", user.getUsername(),
                "displayName", user.getDisplayName() == null ? user.getUsername() : user.getDisplayName(),
                "role", user.getRole().name());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout() {
        // Stateless bearer tokens: the client discards the token.
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        AppUser user = users.findByUsername(currentUser.username())
                .orElseThrow(() -> ApiException.notFound("User", currentUser.username()));
        return Map.of("id", user.getId(), "username", user.getUsername(),
                "displayName", user.getDisplayName() == null ? user.getUsername() : user.getDisplayName(),
                "email", user.getEmail() == null ? "" : user.getEmail(),
                "role", user.getRole().name());
    }
}
