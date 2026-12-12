package com.hotel.modules.users;

import com.hotel.common.audit.AuditService;
import com.hotel.common.enums.Role;
import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.HotelContextService;
import com.hotel.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class UserController {

    private final AppUserRepository users;
    private final RoleRepository roles;
    private final RolePermissionRepository permissions;
    private final PasswordEncoder passwordEncoder;
    private final HotelContextService context;
    private final AuditService audit;
    private final CurrentUser currentUser;

    public record UserDto(Long id, String username, String email, String displayName, String role, boolean enabled, String startupPage) {
        static UserDto of(AppUser u) {
            return new UserDto(u.getId(), u.getUsername(), u.getEmail(), u.getDisplayName(), u.getRole().name(), u.isEnabled(),
                    StartupPages.resolve(u.getStartupPage()));
        }
    }

    public record UserRequest(@NotBlank String username, String password, String email,
                              String displayName, String role, Boolean enabled, String startupPage) {}

    @GetMapping
    public List<UserDto> list() {
        return users.findAll().stream().map(UserDto::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserDto create(@Valid @RequestBody UserRequest req) {
        if (users.existsByUsername(req.username())) throw ApiException.conflict("Username already exists");
        if (req.password() == null || req.password().isBlank()) throw ApiException.badRequest("password is required");
        AppUser u = new AppUser();
        u.setHotelId(context.currentHotelId());
        u.setUsername(req.username());
        u.setPasswordHash(passwordEncoder.encode(req.password()));
        u.setEmail(req.email());
        u.setDisplayName(req.displayName());
        u.setRole(parseRole(req.role()));
        u.setEnabled(req.enabled() == null || req.enabled());
        u.setStartupPage(StartupPages.validate(req.startupPage()));
        AppUser saved = users.save(u);
        audit.log("USER_CREATED", "User", saved.getId(), saved.getUsername() + " role=" + saved.getRole());
        return UserDto.of(saved);
    }

    @PutMapping("/{id}")
    public UserDto update(@PathVariable Long id, @RequestBody UserRequest req) {
        AppUser u = user(id);
        if (req.email() != null) u.setEmail(req.email());
        if (req.displayName() != null) u.setDisplayName(req.displayName());
        if (req.role() != null) u.setRole(parseRole(req.role()));
        if (req.enabled() != null) u.setEnabled(req.enabled());
        if (req.startupPage() != null) u.setStartupPage(StartupPages.validate(req.startupPage()));
        if (req.password() != null && !req.password().isBlank()) {
            u.setPasswordHash(passwordEncoder.encode(req.password()));
        }
        AppUser saved = users.save(u);
        audit.log("USER_UPDATED", "User", saved.getId(), saved.getUsername());
        return UserDto.of(saved);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        AppUser u = user(id);
        if (u.getUsername().equals(currentUser.username())) {
            throw ApiException.badRequest("You cannot delete your own account");
        }
        users.delete(u);
        audit.log("USER_DELETED", "User", id, u.getUsername());
        return Map.of("deleted", true);
    }

    @GetMapping("/roles")
    public Map<String, Object> roles() {
        return Map.of("roles", roles.findAll().stream().map(r -> Map.of("name", r.getName(),
                        "description", r.getDescription() == null ? "" : r.getDescription())).toList(),
                "permissions", permissions.findAll().stream()
                        .map(p -> Map.of("role", p.getRoleName(), "module", p.getModule(), "permission", p.getPermission()))
                        .toList());
    }

    private Role parseRole(String role) {
        if (role == null) return Role.RECEPTIONIST;
        try { return Role.valueOf(role.toUpperCase()); }
        catch (IllegalArgumentException e) { throw ApiException.badRequest("Unknown role: " + role); }
    }

    private AppUser user(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User", id));
    }
}
