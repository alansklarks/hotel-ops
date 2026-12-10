package com.hotel.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;

/**
 * Minimal HMAC-signed bearer token (no external JWT dependency needed for a
 * single-machine desktop app). Format: base64url(payload).base64url(mac),
 * payload = username|ROLE|expiryEpochSeconds.
 */
@Service
public class AuthTokenService {

    private final String secret;
    private final long validSeconds;

    public AuthTokenService(@Value("${hotel.auth.secret}") String secret,
                            @Value("${hotel.auth.token-valid-hours:12}") long validHours) {
        this.secret = secret;
        this.validSeconds = validHours * 3600;
    }

    public record Parsed(String username, String role, long expiresAt) {}

    public String issue(String username, String role) {
        long exp = Instant.now().getEpochSecond() + validSeconds;
        String payload = username + "|" + role + "|" + exp;
        String p = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return p + "." + sign(p);
    }

    public Parsed parse(String token) {
        try {
            String[] parts = token.split("\\.", 2);
            if (parts.length != 2) return null;
            if (!MessageDigest.isEqual(sign(parts[0]).getBytes(StandardCharsets.UTF_8),
                    parts[1].getBytes(StandardCharsets.UTF_8))) return null;
            String payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            String[] f = payload.split("\\|", -1);
            if (f.length != 3) return null;
            long exp = Long.parseLong(f[2]);
            if (exp < Instant.now().getEpochSecond()) return null;
            return new Parsed(f[0], f[1], exp);
        } catch (Exception e) {
            return null;
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Token signing failed", e);
        }
    }
}
