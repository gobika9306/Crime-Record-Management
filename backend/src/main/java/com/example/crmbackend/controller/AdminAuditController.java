package com.example.crmbackend.controller;

import com.example.crmbackend.model.AuditEntry;
import com.example.crmbackend.service.AuditService;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpSession;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/audit")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class AdminAuditController {

    private final AuditService auditService;
    private final UserService userService;

    @Autowired
    public AdminAuditController(AuditService auditService, UserService userService) {
        this.auditService = auditService;
        this.userService = userService;
    }

    private ResponseEntity<?> requireAdmin(HttpSession session) {
        Object uid = session.getAttribute("userId");
        if (uid == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
        try {
            Long id = Long.parseLong(String.valueOf(uid));
            var uopt = userService.findById(id);
            if (uopt.isEmpty()) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
            var u = uopt.get();
            if (u.getRoles() == null || !u.getRoles().contains("ROLE_ADMIN")) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
            return null;
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "forbidden"));
        }
    }

    @GetMapping
    public ResponseEntity<?> recent(@RequestParam(required = false, defaultValue = "200") int limit, HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        List<AuditEntry> entries = auditService.recent(limit);
        return ResponseEntity.ok(entries);
    }
}
