package com.example.crmbackend.service;

import com.example.crmbackend.model.Crime;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class CrimeService {
    private final ConcurrentHashMap<String, Crime> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(System.currentTimeMillis() % 100000);

    public List<Crime> listAll() {
        return new ArrayList<>(store.values());
    }

    public List<Crime> listGeo() {
        return store.values().stream()
            .filter(c -> c.getLat() != null && c.getLon() != null)
            .collect(java.util.stream.Collectors.toList());
    }

    public Crime create(Crime c) {
        if (c.getId() == null || c.getId().isEmpty()) {
            c.setId("CR-" + seq.incrementAndGet());
        }
        store.put(c.getId(), c);
        return c;
    }

    public Crime update(String id, Crime c) {
        if (!store.containsKey(id)) return null;
        c.setId(id);
        store.put(id, c);
        return c;
    }

    public boolean delete(String id) {
        return store.remove(id) != null;
    }

    public Crime find(String id) {
        return store.get(id);
    }
}
