package com.example.crmbackend.service;

import com.example.crmbackend.model.AuditEntry;
import com.example.crmbackend.repository.AuditRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AuditService {

    private final AuditRepository auditRepository;

    @Autowired
    public AuditService(AuditRepository auditRepository) {
        this.auditRepository = auditRepository;
    }

    public AuditEntry log(String action, String actor, String targetType, String targetId, String details) {
        AuditEntry a = new AuditEntry();
        a.setAction(action);
        a.setActor(actor == null ? "system" : actor);
        a.setTargetType(targetType);
        a.setTargetId(targetId);
        a.setDetails(details);
        return auditRepository.save(a);
    }

    public List<AuditEntry> recent(int limit) {
        if (limit <= 0) limit = 100;
        return auditRepository.findAllByOrderByTimestampDesc(PageRequest.of(0, Math.min(limit, 1000)));
    }
}
