package com.example.crmbackend.controller;

import com.example.crmbackend.model.Crime;
import com.example.crmbackend.service.CrimeService;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/crimes")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class CrimeController {

    private final CrimeService crimeService;
    private final UserService userService;

    @Autowired
    public CrimeController(CrimeService crimeService, UserService userService) {
        this.crimeService = crimeService;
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
    public List<Crime> list() {
        return crimeService.listAll();
    }

    @GetMapping("/geo")
    public List<Crime> listGeo() {
        return crimeService.listGeo();
    }

    @PostMapping
    public ResponseEntity<Crime> create(@RequestBody Crime c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        Crime created = crimeService.create(c);
        return ResponseEntity.created(URI.create("/api/crimes/" + created.getId())).body(created);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Crime> get(@PathVariable String id) {
        Crime found = crimeService.find(id);
        if (found == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(found);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Crime> update(@PathVariable String id, @RequestBody Crime c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        Crime updated = crimeService.update(id, c);
        if (updated == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        boolean ok = crimeService.delete(id);
        if (!ok) return ResponseEntity.notFound().build();
        return ResponseEntity.noContent().build();
    }
}
