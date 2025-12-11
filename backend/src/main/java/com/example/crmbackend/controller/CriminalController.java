package com.example.crmbackend.controller;

import com.example.crmbackend.model.Criminal;
import com.example.crmbackend.service.CriminalService;
import com.example.crmbackend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.MediaType;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/criminals")
@CrossOrigin(origins = {"http://127.0.0.1:5500", "http://localhost:5500"})
public class CriminalController {

    private final CriminalService criminalService;
    private final UserService userService;

    @Autowired
    public CriminalController(CriminalService criminalService, UserService userService) {
        this.criminalService = criminalService;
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
    public List<Criminal> list() {
        return criminalService.listAll();
    }

    @PostMapping
    public ResponseEntity<Criminal> create(@RequestBody Criminal c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        Criminal created = criminalService.create(c);
        return ResponseEntity.created(URI.create("/api/criminals/" + created.getId())).body(created);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Criminal> get(@PathVariable String id) {
        Criminal found = criminalService.find(id);
        if (found == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(found);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Criminal> update(@PathVariable String id, @RequestBody Criminal c, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        Criminal updated = criminalService.update(id, c);
        if (updated == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        boolean ok = criminalService.delete(id);
        if (!ok) return ResponseEntity.notFound().build();
        return ResponseEntity.noContent().build();
    }

    // Upload photo for a criminal (multipart/form-data, param name: file)
    @PostMapping(path = "/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadPhoto(@PathVariable String id, @RequestParam("file") MultipartFile file, javax.servlet.http.HttpSession session) {
        if (!isOfficer(session)) return ResponseEntity.status(403).build();
        var existing = criminalService.find(id);
        if (existing == null) return ResponseEntity.notFound().build();
        if (file == null || file.isEmpty()) return ResponseEntity.badRequest().body(java.util.Map.of("error","empty_file"));
        // Accept only images
        String contentType = file.getContentType() == null ? "" : file.getContentType();
        if (!contentType.startsWith("image/")) return ResponseEntity.status(415).body(java.util.Map.of("error","unsupported_media_type"));

        try {
            Path uploadsRoot = Paths.get(System.getProperty("user.dir"), "uploads");
            Path thumbsRoot = uploadsRoot.resolve("thumbs");
            Files.createDirectories(uploadsRoot);
            Files.createDirectories(thumbsRoot);

            String ext = ".jpg";
            try {
                String original = file.getOriginalFilename();
                if (original != null && original.contains(".")) ext = original.substring(original.lastIndexOf('.'));
            } catch (Exception e) {}
            String baseName = id + "-" + System.currentTimeMillis();
            String filename = baseName + ext;
            Path target = uploadsRoot.resolve(filename);
            file.transferTo(target.toFile());

            // generate thumbnail (max width 240px, preserve aspect)
            BufferedImage img = ImageIO.read(target.toFile());
            if (img == null) {
                // not an image after all
                Files.deleteIfExists(target);
                return ResponseEntity.status(415).body(java.util.Map.of("error","invalid_image"));
            }
            int maxW = 240; int maxH = 180;
            int w = img.getWidth(); int h = img.getHeight();
            double scale = Math.min(1.0, Math.min((double)maxW / w, (double)maxH / h));
            int tw = Math.max(1, (int)Math.round(w * scale));
            int th = Math.max(1, (int)Math.round(h * scale));
            BufferedImage thumb = new BufferedImage(tw, th, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = thumb.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(img, 0, 0, tw, th, null);
            g.dispose();
            String thumbName = baseName + "-thumb" + ".jpg";
            Path thumbPath = thumbsRoot.resolve(thumbName);
            ImageIO.write(thumb, "jpg", thumbPath.toFile());

            // set paths relative to controller so frontend can request via this controller
            String photoRel = "/api/criminals/uploads/" + filename;
            String thumbRel = "/api/criminals/uploads/thumbs/" + thumbName;
            criminalService.setPhotoPaths(id, photoRel, thumbRel);
            return ResponseEntity.ok(java.util.Map.of("photoPath", photoRel, "thumbnailPath", thumbRel));
        } catch (IOException ex) {
            ex.printStackTrace();
            return ResponseEntity.status(500).body(java.util.Map.of("error","io_error","message", ex.getMessage()));
        }
    }

    // Serve uploaded files from the uploads directory
    @GetMapping(path = "/uploads/{fileName:.+}")
    public ResponseEntity<Resource> serveUpload(@PathVariable String fileName) {
        try {
            Path uploadsRoot = Paths.get(System.getProperty("user.dir"), "uploads");
            Path file = uploadsRoot.resolve(fileName).normalize();
            if (!Files.exists(file)) return ResponseEntity.notFound().build();
            Resource resource = new UrlResource(file.toUri());
            String contentType = Files.probeContentType(file);
            if (contentType == null) contentType = "application/octet-stream";
            return ResponseEntity.ok().contentType(MediaType.parseMediaType(contentType)).body(resource);
        } catch (MalformedURLException e) {
            return ResponseEntity.status(500).build();
        } catch (IOException e) {
            return ResponseEntity.status(500).build();
        }
    }

    // Serve thumbnails in uploads/thumbs
    @GetMapping(path = "/uploads/thumbs/{fileName:.+}")
    public ResponseEntity<Resource> serveThumb(@PathVariable String fileName) {
        try {
            Path uploadsRoot = Paths.get(System.getProperty("user.dir"), "uploads", "thumbs");
            Path file = uploadsRoot.resolve(fileName).normalize();
            if (!Files.exists(file)) return ResponseEntity.notFound().build();
            Resource resource = new UrlResource(file.toUri());
            String contentType = Files.probeContentType(file);
            if (contentType == null) contentType = "application/octet-stream";
            return ResponseEntity.ok().contentType(MediaType.parseMediaType(contentType)).body(resource);
        } catch (MalformedURLException e) {
            return ResponseEntity.status(500).build();
        } catch (IOException e) {
            return ResponseEntity.status(500).build();
        }
    }
}
