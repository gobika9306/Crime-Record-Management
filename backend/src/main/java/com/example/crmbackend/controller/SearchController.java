package com.example.crmbackend.controller;

import com.example.crmbackend.model.CaseRecord;
import com.example.crmbackend.model.Crime;
import com.example.crmbackend.service.CaseService;
import com.example.crmbackend.service.CrimeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/search")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class SearchController {

    private final CaseService caseService;
    private final CrimeService crimeService;

    @Autowired
    public SearchController(CaseService caseService, CrimeService crimeService) {
        this.caseService = caseService;
        this.crimeService = crimeService;
    }

    // Helper: parse ISO date or return null
    private static java.time.LocalDate parseLocalDateOrNull(String s) {
        if (s == null || s.isBlank()) return null;
        try { return java.time.LocalDate.parse(s); } catch (Exception e) { return null; }
    }

    @GetMapping
    public Map<String, Object> search(
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "type", required = false, defaultValue = "both") String type,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "priority", required = false) String priority,
            @RequestParam(name = "officer", required = false) String officer,
            @RequestParam(name = "dateFrom", required = false) String dateFrom,
            @RequestParam(name = "dateTo", required = false) String dateTo,
            @RequestParam(name = "location", required = false) String location,
            @RequestParam(name = "crimeType", required = false) String crimeType
    ) {
        final String qq = q == null ? "" : q.toLowerCase();
        final String st = status == null ? "" : status.toLowerCase();
        final String pr = priority == null ? "" : priority.toLowerCase();
        final String of = officer == null ? "" : officer.toLowerCase();
        final String loc = location == null ? "" : location.toLowerCase();
        final String ct = crimeType == null ? "" : crimeType.toLowerCase();

        final java.time.LocalDate df = parseLocalDateOrNull(dateFrom);
        final java.time.LocalDate dt = parseLocalDateOrNull(dateTo);

        Map<String, Object> out = new HashMap<>();

        if (type.equalsIgnoreCase("cases") || type.equalsIgnoreCase("both")) {
            List<CaseRecord> cases = caseService.listAll().stream().filter(c -> {
                boolean matchQ = qq.isEmpty() || (c.getTitle() != null && c.getTitle().toLowerCase().contains(qq)) || (c.getNotes() != null && c.getNotes().toLowerCase().contains(qq)) || (c.getId() != null && c.getId().toLowerCase().contains(qq));
                boolean matchStatus = st.isEmpty() || (c.getStatus() != null && c.getStatus().toLowerCase().equals(st));
                boolean matchPriority = pr.isEmpty() || (c.getPriority() != null && c.getPriority().toLowerCase().equals(pr));
                boolean matchOfficer = of.isEmpty() || (c.getOfficer() != null && c.getOfficer().toLowerCase().contains(of));
                boolean matchLocation = loc.isEmpty() || (c.getNotes() != null && c.getNotes().toLowerCase().contains(loc)) || (c.getTitle() != null && c.getTitle().toLowerCase().contains(loc));
                boolean matchDate = true;
                if (df != null || dt != null) {
                    try {
                        if (c.getReportDate() == null || c.getReportDate().isBlank()) matchDate = false;
                        else {
                            java.time.LocalDate rd = java.time.LocalDate.parse(c.getReportDate());
                            if (df != null && rd.isBefore(df)) matchDate = false;
                            if (dt != null && rd.isAfter(dt)) matchDate = false;
                        }
                    } catch (Exception e) { matchDate = false; }
                }
                return matchQ && matchStatus && matchPriority && matchOfficer && matchLocation && matchDate;
            }).collect(Collectors.toList());
            out.put("cases", cases);
        } else {
            out.put("cases", List.of());
        }

        if (type.equalsIgnoreCase("crimes") || type.equalsIgnoreCase("both")) {
            List<Crime> crimes = crimeService.listAll().stream().filter(c -> {
                boolean matchQ = qq.isEmpty() || (c.getType() != null && c.getType().toLowerCase().contains(qq)) || (c.getLocation() != null && c.getLocation().toLowerCase().contains(qq)) || (c.getDesc() != null && c.getDesc().toLowerCase().contains(qq)) || (c.getId() != null && c.getId().toLowerCase().contains(qq));
                boolean matchOfficer = of.isEmpty() || (c.getCreatedBy() != null && c.getCreatedBy().toLowerCase().contains(of));
                boolean matchLocation = loc.isEmpty() || (c.getLocation() != null && c.getLocation().toLowerCase().contains(loc));
                boolean matchType = ct.isEmpty() || (c.getType() != null && c.getType().toLowerCase().contains(ct));
                boolean matchDate = true;
                if (df != null || dt != null) {
                    try {
                        if (c.getDate() == null || c.getDate().isBlank()) matchDate = false;
                        else {
                            java.time.LocalDate rd = java.time.LocalDate.parse(c.getDate());
                            if (df != null && rd.isBefore(df)) matchDate = false;
                            if (dt != null && rd.isAfter(dt)) matchDate = false;
                        }
                    } catch (Exception e) { matchDate = false; }
                }
                return matchQ && matchOfficer && matchLocation && matchType && matchDate;
            }).collect(Collectors.toList());
            out.put("crimes", crimes);
        } else {
            out.put("crimes", List.of());
        }

        return out;
    }
}
