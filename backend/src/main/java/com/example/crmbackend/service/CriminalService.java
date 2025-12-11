package com.example.crmbackend.service;

import com.example.crmbackend.model.Criminal;
import com.example.crmbackend.repository.CriminalRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class CriminalService {

    private final CriminalRepository repository;

    public CriminalService(CriminalRepository repository) {
        this.repository = repository;
    }

    public List<Criminal> listAll() {
        return repository.findAll();
    }

    public Criminal create(Criminal c) {
        if (c.getId() == null || c.getId().isEmpty()) {
            c.setId("CRIM-" + UUID.randomUUID().toString());
        }
        try { c.setCreatedAt(LocalDateTime.now()); } catch (Exception e) {}
        return repository.save(c);
    }

    public Criminal update(String id, Criminal c) {
        Optional<Criminal> existing = repository.findById(id);
        if (existing.isEmpty()) return null;
        c.setId(id);
        // preserve createdAt if missing
        if (c.getCreatedAt() == null) c.setCreatedAt(existing.get().getCreatedAt());
        return repository.save(c);
    }

    public boolean delete(String id) {
        if (!repository.existsById(id)) return false;
        repository.deleteById(id);
        return true;
    }

    public Criminal find(String id) {
        return repository.findById(id).orElse(null);
    }

    public Criminal setPhotoPaths(String id, String photoPath, String thumbnailPath) {
        Optional<Criminal> existing = repository.findById(id);
        if (existing.isEmpty()) return null;
        Criminal c = existing.get();
        c.setPhotoPath(photoPath);
        c.setThumbnailPath(thumbnailPath);
        return repository.save(c);
    }
}
