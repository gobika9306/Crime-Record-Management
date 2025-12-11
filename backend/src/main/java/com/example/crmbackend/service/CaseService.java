package com.example.crmbackend.service;

import com.example.crmbackend.model.CaseRecord;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class CaseService {
    private final ConcurrentHashMap<String, CaseRecord> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(System.currentTimeMillis() % 100000);

    public List<CaseRecord> listAll() {
        return new ArrayList<>(store.values());
    }

    public CaseRecord create(CaseRecord c) {
        if (c.getId() == null || c.getId().isEmpty()) {
            c.setId("CASE-" + seq.incrementAndGet());
        }
        store.put(c.getId(), c);
        return c;
    }

    public CaseRecord update(String id, CaseRecord c) {
        if (!store.containsKey(id)) return null;
        c.setId(id);
        store.put(id, c);
        return c;
    }

    public boolean delete(String id) {
        return store.remove(id) != null;
    }

    public CaseRecord find(String id) {
        return store.get(id);
    }
}
