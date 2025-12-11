package com.example.crmbackend.controller;

import com.example.crmbackend.dto.AdminUserDto;
import com.example.crmbackend.model.User;
import com.example.crmbackend.service.UserService;
import com.example.crmbackend.service.AuditService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpSession;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin/users")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class AdminUserController {

    private final UserService userService;
    private final AuditService auditService;

    @Autowired
    public AdminUserController(UserService userService, AuditService auditService) {
        this.userService = userService;
        this.auditService = auditService;
    }

    private ResponseEntity<?> requireAdmin(HttpSession session) {
        Object uid = session.getAttribute("userId");
        if (uid == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
        try {
            Long id = Long.parseLong(String.valueOf(uid));
            var uopt = userService.findById(id);
            if (uopt.isEmpty()) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
            User u = uopt.get();
            if (u.getRoles() == null || !u.getRoles().contains("ROLE_ADMIN")) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
            return null; // ok
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
        }
    }

    private AdminUserDto toDto(User u) {
        AdminUserDto d = new AdminUserDto();
        d.id = u.getId();
        d.username = u.getUsername();
        d.roles = u.getRoles();
        d.enabled = u.isEnabled();
        return d;
    }

    @GetMapping
    public ResponseEntity<?> list(HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        List<User> users = userService.findAll();
        var out = users.stream().map(this::toDto).collect(Collectors.toList());
        return ResponseEntity.ok(out);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getOne(@PathVariable Long id, HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        var opt = userService.findById(id);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "not_found"));
        return ResponseEntity.ok(toDto(opt.get()));
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody AdminUserDto dto, HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        if (dto.username == null || dto.username.isBlank() || dto.password == null || dto.password.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "username_and_password_required"));
        }
        try {
            String roles = dto.roles == null ? "ROLE_OFFICER" : dto.roles;
            User u = userService.register(dto.username, dto.password, roles);
            // audit: who performed this action
            try {
                Object sUid = session.getAttribute("userId");
                String actor = "system";
                if (sUid != null) {
                    var aopt = userService.findById(Long.parseLong(String.valueOf(sUid)));
                    if (aopt.isPresent()) actor = aopt.get().getUsername();
                }
                auditService.log("user.create", actor, "User", String.valueOf(u.getId()), "Created user " + u.getUsername());
            } catch (Exception ex) { /* ignore audit failures */ }
            return ResponseEntity.status(HttpStatus.CREATED).body(toDto(u));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody AdminUserDto dto, HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        try {
            User u = userService.updateUser(id, dto.username, dto.password, dto.roles, dto.enabled);
            try {
                Object sUid = session.getAttribute("userId");
                String actor = "system";
                if (sUid != null) {
                    var aopt = userService.findById(Long.parseLong(String.valueOf(sUid)));
                    if (aopt.isPresent()) actor = aopt.get().getUsername();
                }
                auditService.log("user.update", actor, "User", String.valueOf(u.getId()), "Updated user " + u.getUsername());
            } catch (Exception ex) { /* ignore audit failures */ }
            return ResponseEntity.ok(toDto(u));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", ex.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id, HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        // find username for audit before delete
        String targetName = String.valueOf(id);
        try { var t = userService.findById(id); if (t.isPresent()) targetName = t.get().getUsername(); } catch(Exception e) {}
        userService.deleteUser(id);
        try {
            Object sUid = session.getAttribute("userId");
            String actor = "system";
            if (sUid != null) {
                var aopt = userService.findById(Long.parseLong(String.valueOf(sUid)));
                if (aopt.isPresent()) actor = aopt.get().getUsername();
            }
            auditService.log("user.delete", actor, "User", String.valueOf(id), "Deleted user " + targetName);
        } catch (Exception ex) { /* ignore audit failures */ }
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }
}
