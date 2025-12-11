package com.example.crmbackend.controller;

import com.example.crmbackend.model.User;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpSession;
import java.time.LocalDateTime;
import java.util.Map;
import javax.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class AuthController {

    private final UserService userService;

    @Autowired
    public AuthController(UserService userService) {
        this.userService = userService;
    }

    public static class LoginRequest {
        public String username;
        public String password;
    }

    public static class RegisterRequest {
        public String username;
        public String password;
        public String role;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest req) {
        try {
            // Normalize role input: only allow Admin or Officer. Default to Officer.
            String roleStr = "ROLE_OFFICER";
            if (req.role != null && !req.role.isBlank()) {
                String r = req.role.trim();
                if (!r.startsWith("ROLE_")) r = "ROLE_" + r.toUpperCase();
                // allow only these two roles
                if ("ROLE_ADMIN".equals(r) || "ROLE_OFFICER".equals(r)) roleStr = r;
            }
            User u = userService.register(req.username, req.password, roleStr);
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", u.getId(), "username", u.getUsername(), "roles", u.getRoles()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest req, HttpSession session) {
        // find user to check lockedUntil reason (so we can return 423 when locked)
        var maybe = userService.findByUsername(req.username);
        if (maybe.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "invalid_credentials"));
        User u = maybe.get();
        if (u.getLockedUntil() != null && u.getLockedUntil().isAfter(LocalDateTime.now())) {
            return ResponseEntity.status(423).body(Map.of("error", "locked", "until", u.getLockedUntil().toString()));
        }

        var auth = userService.authenticate(req.username, req.password);
        if (auth.isPresent()) {
            User succes = auth.get();
            // set a simple session attribute to mark logged in
            session.setAttribute("userId", succes.getId());
            return ResponseEntity.ok(Map.of("username", succes.getUsername(), "roles", succes.getRoles()));
        } else {
            // possibly locked now
            var nowOpt = userService.findByUsername(req.username);
            if (nowOpt.isPresent() && nowOpt.get().getLockedUntil() != null && nowOpt.get().getLockedUntil().isAfter(LocalDateTime.now())) {
                return ResponseEntity.status(423).body(Map.of("error", "locked", "until", nowOpt.get().getLockedUntil().toString()));
            }
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "invalid_credentials"));
        }
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpSession session) {
        Object uid = session.getAttribute("userId");
        if (uid == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "not_authenticated"));
        try {
            Long id = Long.parseLong(String.valueOf(uid));
            var uopt = userService.findById(id);
            if (uopt.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "not_authenticated"));
            var u = uopt.get();
            return ResponseEntity.ok(Map.of("username", u.getUsername(), "roles", u.getRoles()));
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "not_authenticated"));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpServletRequest request) {
        try {
            HttpSession s = request.getSession(false);
            if (s != null) s.invalidate();
        } catch (Exception ex) {
            // ignore
        }
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
