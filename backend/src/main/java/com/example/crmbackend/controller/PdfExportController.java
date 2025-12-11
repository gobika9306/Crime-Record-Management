package com.example.crmbackend.controller;

import com.example.crmbackend.model.Crime;
import com.example.crmbackend.service.CrimeService;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/export")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class PdfExportController {

    private final CrimeService crimeService;

    @Autowired
    public PdfExportController(CrimeService crimeService) {
        this.crimeService = crimeService;
    }

    @GetMapping(value = "/crime/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportCrimePdf(@PathVariable("id") String id) {
        Crime c = crimeService.find(id);
        if (c == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(null);

        try (ByteArrayOutputStream os = new ByteArrayOutputStream()) {
            String html = buildHtml(c);

            PdfRendererBuilder builder = new PdfRendererBuilder();
            // Provide base URI null (no external resources expected). Use UTF-8
            builder.withHtmlContent(html, null);
            builder.toStream(os);
            builder.run();

            byte[] pdfBytes = os.toByteArray();

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            String filename = "crime-" + (c.getId() != null ? c.getId() : String.valueOf(System.currentTimeMillis())) + ".pdf";
            headers.setContentDisposition(ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build());

            return new ResponseEntity<>(pdfBytes, headers, HttpStatus.OK);
        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(null);
        }
    }

    private String buildHtml(Crime rec) {
        StringBuilder victims = new StringBuilder();
        if (rec.getVictim() == null) {
            victims.append("<div><em>No victims recorded</em></div>");
        } else if (rec.getVictim() instanceof java.util.List) {
            java.util.List<?> list = (java.util.List<?>) rec.getVictim();
            for (Object o : list) {
                if (o instanceof java.util.Map) {
                    @SuppressWarnings("unchecked")
                    java.util.Map<String, Object> vm = (java.util.Map<String, Object>) o;
                    victims.append("<div>");
                    victims.append("<div><strong>" + escapeHtml(vm.getOrDefault("name", "").toString()) + "</strong> " + (vm.get("age") != null ? "(" + escapeHtml(vm.get("age").toString()) + ")" : "") + " " + (vm.get("gender") != null ? "- " + escapeHtml(vm.get("gender").toString()) : "") + "</div>");
                    if (vm.get("contact") != null) victims.append("<div>Contact: " + escapeHtml(vm.get("contact").toString()) + "</div>");
                    victims.append("</div>");
                } else {
                    victims.append("<div>");
                    victims.append(escapeHtml(o == null ? "" : o.toString()));
                    victims.append("</div>");
                }
            }
        } else if (rec.getVictim() instanceof java.util.Map) {
            @SuppressWarnings("unchecked")
            java.util.Map<String, Object> vm = (java.util.Map<String, Object>) rec.getVictim();
            victims.append("<div>");
            victims.append("<div><strong>" + escapeHtml(vm.getOrDefault("name", "").toString()) + "</strong> " + (vm.get("age") != null ? "(" + escapeHtml(vm.get("age").toString()) + ")" : "") + " " + (vm.get("gender") != null ? "- " + escapeHtml(vm.get("gender").toString()) : "") + "</div>");
            if (vm.get("contact") != null) victims.append("<div>Contact: " + escapeHtml(vm.get("contact").toString()) + "</div>");
            victims.append("</div>");
        } else {
            victims.append("<div>").append(escapeHtml(rec.getVictim().toString())).append("</div>");
        }

        StringBuilder evidence = new StringBuilder();
        if (rec.getEvidence() == null || rec.getEvidence().isEmpty()) {
            evidence.append("<div><em>No evidence attached</em></div>");
        } else {
            for (int i = 0; i < rec.getEvidence().size(); i++) {
                Object ev = rec.getEvidence().get(i);
                if (ev == null) continue;
                // try to extract type and dataUrl if map-like
                String dataUrl = null;
                String name = "file-" + (i+1);
                try {
                    if (ev instanceof java.util.Map) {
                        @SuppressWarnings("unchecked")
                        java.util.Map<String, Object> m = (java.util.Map<String, Object>) ev;
                        Object d = m.get("dataUrl");
                        Object n = m.get("name");
                        if (d != null) dataUrl = d.toString();
                        if (n != null) name = n.toString();
                    } else {
                        // fallback: toString may contain data
                        dataUrl = ev.toString();
                    }
                } catch (Exception ignore) {}

                if (dataUrl != null && dataUrl.startsWith("data:image")) {
                    evidence.append("<div style=\"margin:8px 0\"><img src=\"").append(dataUrl).append("\" style=\"max-width:540px;display:block;border:1px solid #ddd;padding:4px;background:#fff\"></div>");
                } else if (dataUrl != null && dataUrl.startsWith("data:audio")) {
                    evidence.append("<div style=\"margin:8px 0\"><audio controls src=\"").append(dataUrl).append("\"></audio></div>");
                } else if (dataUrl != null) {
                    // include as link
                    evidence.append("<div style=\"margin:8px 0\"><a href=\"").append(dataUrl).append("\" download=\"").append(escapeHtml(name)).append("\">Download attachment</a></div>");
                } else {
                    evidence.append("<div>").append(escapeHtml(name)).append("</div>");
                }
            }
        }

        String html = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Crime record " + escapeHtml(rec.getId() == null ? "" : rec.getId()) + "</title>"
                + "<style>body{font-family:Arial,Helvetica,sans-serif;margin:20px;color:#222}h1{font-size:20px} .small{color:#666;font-size:0.95em}.section{margin-top:12px}.key{font-weight:600}</style>"
                + "</head><body>"
                + "<h1>Crime Record " + escapeHtml(rec.getId() == null ? "" : rec.getId()) + "</h1>"
                + "<div class=\"meta small\">Reported by: " + escapeHtml(rec.getCreatedBy() == null ? "" : rec.getCreatedBy()) + " · Date: " + escapeHtml(rec.getDate() == null ? "" : rec.getDate()) + " · Time: " + escapeHtml(rec.getTime() == null ? "" : rec.getTime()) + "</div>"
                + "<div class=\"section\"><div class=\"key\">Type:</div><div>" + escapeHtml(rec.getType() == null ? "" : rec.getType()) + "</div></div>"
                + "<div class=\"section\"><div class=\"key\">Location:</div><div>" + escapeHtml(rec.getLocation() == null ? "" : rec.getLocation()) + "</div></div>"
                + "<div class=\"section\"><div class=\"key\">Description:</div><div>" + escapeHtml(rec.getDesc() == null ? "" : rec.getDesc()) + "</div></div>"
                + "<div class=\"section\"><div class=\"key\">Victim(s):</div>" + victims.toString() + "</div>"
                + "<div class=\"section\"><div class=\"key\">Evidence:</div>" + evidence.toString() + "</div>"
                + "<hr><div class=\"small\">Exported: " + java.time.ZonedDateTime.now().toString() + "</div>"
                + "</body></html>";

        return html;
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }
}
