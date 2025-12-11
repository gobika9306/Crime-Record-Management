package com.example.crmbackend.service;

import com.example.crmbackend.model.User;
import com.example.crmbackend.repository.UserRepository;
import com.example.crmbackend.util.PasswordUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordUtil passwordUtil;

    // lockout policy
    private static final int MAX_FAILED = 5;
    private static final int LOCK_MINUTES = 15;

    @Autowired
    public UserService(UserRepository userRepository, PasswordUtil passwordUtil) {
        this.userRepository = userRepository;
        this.passwordUtil = passwordUtil;
    }

    @Transactional
    public User register(String username, String rawPassword, String roles) {
        if (userRepository.existsByUsername(username)) throw new IllegalArgumentException("username_taken");
        User u = new User();
        u.setUsername(username);
        u.setPasswordHash(passwordUtil.hash(rawPassword));
        u.setRoles(roles == null ? "ROLE_OFFICER" : roles);
        u.setEnabled(true);
        return userRepository.save(u);
    }

    public Optional<User> findByUsername(String username) {
        return userRepository.findByUsername(username);
    }

    public Optional<User> findById(Long id) {
        return userRepository.findById(id);
    }

    public java.util.List<User> findAll() {
        return userRepository.findAll();
    }

    @Transactional
    public User updateUser(Long id, String username, String rawPassword, String roles, Boolean enabled) {
        var opt = userRepository.findById(id);
        if (opt.isEmpty()) throw new IllegalArgumentException("not_found");
        User u = opt.get();
        if (username != null && !username.isBlank() && !username.equals(u.getUsername())) {
            if (userRepository.existsByUsername(username)) throw new IllegalArgumentException("username_taken");
            u.setUsername(username);
        }
        if (rawPassword != null && !rawPassword.isBlank()) {
            u.setPasswordHash(passwordUtil.hash(rawPassword));
        }
        if (roles != null) u.setRoles(roles);
        if (enabled != null) u.setEnabled(enabled);
        return userRepository.save(u);
    }

    @Transactional
    public void deleteUser(Long id) {
        userRepository.deleteById(id);
    }

    @Transactional
    public Optional<User> authenticate(String username, String rawPassword) {
        Optional<User> o = userRepository.findByUsername(username);
        if (o.isEmpty()) return Optional.empty();
        User u = o.get();

        // check lockout
        if (u.getLockedUntil() != null && u.getLockedUntil().isAfter(LocalDateTime.now())) {
            return Optional.empty();
        }

        boolean matched = passwordUtil.matches(rawPassword, u.getPasswordHash());
        if (matched) {
            // reset attempts
            u.setFailedAttempts(0);
            u.setLockedUntil(null);
            userRepository.save(u);
            return Optional.of(u);
        } else {
            // increment attempts
            int attempts = u.getFailedAttempts() + 1;
            u.setFailedAttempts(attempts);
            if (attempts >= MAX_FAILED) {
                u.setLockedUntil(LocalDateTime.now().plusMinutes(LOCK_MINUTES));
            }
            userRepository.save(u);
            return Optional.empty();
        }
    }
}
