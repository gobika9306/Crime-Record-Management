package com.example.crmbackend.util;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class PasswordUtil {

    private final PasswordEncoder encoder;

    @Autowired
    public PasswordUtil(PasswordEncoder encoder) {
        this.encoder = encoder;
    }

    /**
     * Hash a raw password using the application's PasswordEncoder.
     */
    public String hash(String rawPassword) {
        if (rawPassword == null) return null;
        return encoder.encode(rawPassword);
    }

    /**
     * Verify a raw password against a stored hash.
     */
    public boolean matches(String rawPassword, String storedHash) {
        if (rawPassword == null || storedHash == null) return false;
        return encoder.matches(rawPassword, storedHash);
    }
}
