package com.example.crmbackend.controller;

import com.example.crmbackend.service.AuditService;
import com.example.crmbackend.service.CaseService;
import com.example.crmbackend.service.CrimeService;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/stats")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class AdminStatsController {

    private final UserService userService;
    private final CrimeService crimeService;
    private final CaseService caseService;
    private final AuditService auditService;

    @Autowired
    public AdminStatsController(UserService userService, CrimeService crimeService, CaseService caseService, AuditService auditService) {
        this.userService = userService;
        this.crimeService = crimeService;
        this.caseService = caseService;
        this.auditService = auditService;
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
    public ResponseEntity<?> stats(HttpSession session) {
        ResponseEntity<?> err = requireAdmin(session);
        if (err != null) return err;
        Map<String, Object> out = new HashMap<>();
        try {
            var users = userService.findAll();
            var crimes = crimeService.listAll();
            var cases = caseService.listAll();
            // audit recent returns list
            var audits = auditService.recent(100);
            out.put("totalUsers", users == null ? 0 : users.size());
            out.put("activeUsers", users == null ? 0 : (int) users.stream().filter(u -> u.isEnabled()).count());
            out.put("totalCrimes", crimes == null ? 0 : crimes.size());
            out.put("totalCases", cases == null ? 0 : cases.size());
            out.put("auditEntries", audits == null ? 0 : audits.size());
            return ResponseEntity.ok(out);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "internal_error"));
        }
    }
}
