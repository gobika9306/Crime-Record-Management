package com.example.crmbackend.controller;

import com.example.crmbackend.model.CaseRecord;
import com.example.crmbackend.model.Crime;
import com.example.crmbackend.service.CaseService;
import com.example.crmbackend.service.CrimeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/report")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class ReportController {

    private final CaseService caseService;
    private final CrimeService crimeService;

    @Autowired
    public ReportController(CaseService caseService, CrimeService crimeService) {
        this.caseService = caseService;
        this.crimeService = crimeService;
    }

    @GetMapping(value = "/cases/csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportCasesCsv(@RequestParam(name = "q", required = false) String q,
                                                 @RequestParam(name = "status", required = false) String status,
                                                 @RequestParam(name = "priority", required = false) String priority,
                                                 @RequestParam(name = "officer", required = false) String officer,
                                                 @RequestParam(name = "dateFrom", required = false) String dateFrom,
                                                 @RequestParam(name = "dateTo", required = false) String dateTo,
                                                 HttpSession session
    ) {
        if (!isOfficer(session)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden".getBytes(StandardCharsets.UTF_8));
        }

        final String qq = q == null ? "" : q.toLowerCase();
        final String st = status == null ? "" : status.toLowerCase();
        final String pr = priority == null ? "" : priority.toLowerCase();
        final String of = officer == null ? "" : officer.toLowerCase();

        final LocalDate df = parseLocalDateOrNull(dateFrom);
        final LocalDate dt = parseLocalDateOrNull(dateTo);

        List<CaseRecord> filtered = caseService.listAll().stream().filter(c -> {
            boolean matchQ = qq.isEmpty() || (c.getTitle() != null && c.getTitle().toLowerCase().contains(qq)) || (c.getNotes() != null && c.getNotes().toLowerCase().contains(qq)) || (c.getId() != null && c.getId().toLowerCase().contains(qq));
            boolean matchStatus = st.isEmpty() || (c.getStatus() != null && c.getStatus().toLowerCase().equals(st));
            boolean matchPriority = pr.isEmpty() || (c.getPriority() != null && c.getPriority().toLowerCase().equals(pr));
            boolean matchOfficer = of.isEmpty() || (c.getOfficer() != null && c.getOfficer().toLowerCase().contains(of));
            boolean matchDate = true;
            if (df != null || dt != null) {
                try {
                    if (c.getReportDate() == null || c.getReportDate().isBlank()) matchDate = false;
                    else {
                        LocalDate rd = LocalDate.parse(c.getReportDate());
                        if (df != null && rd.isBefore(df)) matchDate = false;
                        if (dt != null && rd.isAfter(dt)) matchDate = false;
                    }
                } catch (Exception e) { matchDate = false; }
            }
            return matchQ && matchStatus && matchPriority && matchOfficer && matchDate;
        }).collect(Collectors.toList());

        String csv = casesToCsv(filtered);
        byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType("text/csv; charset=UTF-8"));
        headers.setContentDisposition(ContentDisposition.attachment().filename("cases_report.csv", StandardCharsets.UTF_8).build());
        return ResponseEntity.ok().headers(headers).body(bytes);
    }

    @GetMapping(value = "/crimes/csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportCrimesCsv(@RequestParam(name = "q", required = false) String q,
                                                  @RequestParam(name = "officer", required = false) String officer,
                                                  @RequestParam(name = "dateFrom", required = false) String dateFrom,
                                                  @RequestParam(name = "dateTo", required = false) String dateTo,
                                                  @RequestParam(name = "location", required = false) String location,
                                                  @RequestParam(name = "crimeType", required = false) String crimeType,
                                                  HttpSession session
    ) {
        if (!isOfficer(session)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden".getBytes(StandardCharsets.UTF_8));
        }

        final String qq = q == null ? "" : q.toLowerCase();
        final String of = officer == null ? "" : officer.toLowerCase();
        final String loc = location == null ? "" : location.toLowerCase();
        final String ct = crimeType == null ? "" : crimeType.toLowerCase();

        final LocalDate df = parseLocalDateOrNull(dateFrom);
        final LocalDate dt = parseLocalDateOrNull(dateTo);

        List<Crime> filtered = crimeService.listAll().stream().filter(c -> {
            boolean matchQ = qq.isEmpty() || (c.getType() != null && c.getType().toLowerCase().contains(qq)) || (c.getLocation() != null && c.getLocation().toLowerCase().contains(qq)) || (c.getDesc() != null && c.getDesc().toLowerCase().contains(qq)) || (c.getId() != null && c.getId().toLowerCase().contains(qq));
            boolean matchOfficer = of.isEmpty() || (c.getCreatedBy() != null && c.getCreatedBy().toLowerCase().contains(of));
            boolean matchLocation = loc.isEmpty() || (c.getLocation() != null && c.getLocation().toLowerCase().contains(loc));
            boolean matchType = ct.isEmpty() || (c.getType() != null && c.getType().toLowerCase().contains(ct));
            boolean matchDate = true;
            if (df != null || dt != null) {
                try {
                    if (c.getDate() == null || c.getDate().isBlank()) matchDate = false;
                    else {
                        LocalDate rd = LocalDate.parse(c.getDate());
                        if (df != null && rd.isBefore(df)) matchDate = false;
                        if (dt != null && rd.isAfter(dt)) matchDate = false;
                    }
                } catch (Exception e) { matchDate = false; }
            }
            return matchQ && matchOfficer && matchLocation && matchType && matchDate;
        }).collect(Collectors.toList());

        StringBuilder sb = new StringBuilder();
        String[] headers = new String[]{"id","date","time","type","location","desc","lat","lon","createdBy"};
        sb.append(String.join(",", headers)).append("\r\n");
        for (Crime c : filtered) {
            String id = escapeCsv(c.getId());
            String date = escapeCsv(c.getDate());
            String time = escapeCsv(c.getTime());
            String type = escapeCsv(c.getType());
            String locVal = escapeCsv(c.getLocation());
            String desc = escapeCsv(c.getDesc());
            String lat = c.getLat() == null ? "" : String.valueOf(c.getLat());
            String lon = c.getLon() == null ? "" : String.valueOf(c.getLon());
            String cb = escapeCsv(c.getCreatedBy());
            sb.append(String.join(",", id, date, time, type, locVal, desc, lat, lon, cb)).append("\r\n");
        }

        byte[] bytes = sb.toString().getBytes(StandardCharsets.UTF_8);
        HttpHeaders headersOut = new HttpHeaders();
        headersOut.setContentType(MediaType.parseMediaType("text/csv; charset=UTF-8"));
        headersOut.setContentDisposition(ContentDisposition.attachment().filename("crimes_report.csv", StandardCharsets.UTF_8).build());
        return ResponseEntity.ok().headers(headersOut).body(bytes);
    }

    private String casesToCsv(List<CaseRecord> casesArr) {
        // Note: CaseRecord currently exposes only a subset of fields (no createdAt/updatedBy/updatedAt getters),
        // so produce a CSV with the fields that exist on the model.
        String[] headers = new String[]{"id","title","officer","status","priority","related","notes","reportDate","investigationStart","expectedResolution","createdBy"};
        StringBuilder sb = new StringBuilder();
        sb.append(String.join(",", headers)).append("\r\n");
        for (CaseRecord c : casesArr) {
            String[] vals = new String[]{
                    escapeCsv(c.getId()), escapeCsv(c.getTitle()), escapeCsv(c.getOfficer()), escapeCsv(c.getStatus()), escapeCsv(c.getPriority()), escapeCsv(c.getRelated()), escapeCsv(c.getNotes()), escapeCsv(c.getReportDate()), escapeCsv(c.getInvestigationStart()), escapeCsv(c.getExpectedResolution()), escapeCsv(c.getCreatedBy())
            };
            sb.append(String.join(",", vals)).append("\r\n");
        }
        return sb.toString();
    }

    private String escapeCsv(String v) {
        if (v == null) return "";
        String out = v.replace("\"", "\"\"");
        if (out.contains(",") || out.contains("\n") || out.contains("\r") || out.contains("\"")) {
            return "\"" + out + "\"";
        }
        return out;
    }

    // Reuse the same officer check pattern as other controllers.
    private boolean isOfficer(HttpSession session) {
        if (session == null) return false;
        Object role = session.getAttribute("role");
        if (role == null) return false;
        return "OFFICER".equals(role.toString());
    }

    private LocalDate parseLocalDateOrNull(String s) {
        if (s == null || s.isBlank()) return null;
        try {
            return LocalDate.parse(s);
        } catch (Exception ignore) {
            return null;
        }
    }
}
