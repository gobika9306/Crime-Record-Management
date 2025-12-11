package com.example.crmbackend.controller;

import com.example.crmbackend.model.CaseRecord;
import com.example.crmbackend.service.CaseService;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/cases")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class CaseController {

    private final CaseService caseService;
    private final UserService userService;

    @Autowired
    public CaseController(CaseService caseService, UserService userService) {
        this.caseService = caseService;
        this.userService = userService;
    }

    private boolean isOfficer(javax.servlet.http.HttpSession session) {
        try {
            Object uid = session.getAttribute("userId");
            if (uid == null) return false;
            Long id = Long.parseLong(String.valueOf(uid));
            var uopt = userService.findById(id);
            if (uopt.isEmpty()) return false;
            String roles = uopt.get().getRoles();
            return roles != null && roles.contains("ROLE_OFFICER");
        } catch (Exception e) { return false; }
    }

    @GetMapping
    public List<CaseRecord> list() {
        return caseService.listAll();
    }

    @PostMapping
    public ResponseEntity<CaseRecord> create(@RequestBody CaseRecord c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        CaseRecord created = caseService.create(c);
        return ResponseEntity.created(URI.create("/api/cases/" + created.getId())).body(created);
    }

    @GetMapping("/{id}")
    public ResponseEntity<CaseRecord> get(@PathVariable String id) {
        CaseRecord found = caseService.find(id);
        if (found == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(found);
    }

    @PutMapping("/{id}")
    public ResponseEntity<CaseRecord> update(@PathVariable String id, @RequestBody CaseRecord c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        CaseRecord updated = caseService.update(id, c);
        if (updated == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        boolean ok = caseService.delete(id);
        if (!ok) return ResponseEntity.notFound().build();
        return ResponseEntity.noContent().build();
    }
}
