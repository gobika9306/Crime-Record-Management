package com.example.crmbackend.model;

import javax.persistence.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "criminals")
public class Criminal {
    @Id
    private String id;

    private String fullName;

    @ElementCollection
    @CollectionTable(name = "criminal_aliases", joinColumns = @JoinColumn(name = "criminal_id"))
    @Column(name = "alias")
    private List<String> aliases = new ArrayList<>();

    private String dob; // ISO date string
    private String gender;
    private String nationality;

    @ElementCollection
    @CollectionTable(name = "criminal_addresses", joinColumns = @JoinColumn(name = "criminal_id"))
    @Column(name = "address")
    private List<String> addresses = new ArrayList<>();

    // identifiers stored as JSON string for simplicity
    @Lob
    @Column(name = "identifiers", columnDefinition = "CLOB")
    private String identifiersJson;

    @ElementCollection
    @CollectionTable(name = "criminal_linked_cases", joinColumns = @JoinColumn(name = "criminal_id"))
    @Column(name = "case_id")
    private List<String> linkedCases = new ArrayList<>();

    @Lob
    private String notes;

    @Lob
    @Column(columnDefinition = "CLOB")
    private String photoDataUrl;

    // Server-side stored photo path (relative to static /uploads) and generated thumbnail
    private String photoPath;
    private String thumbnailPath;

    private String createdBy;

    private LocalDateTime createdAt;

    public Criminal() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public List<String> getAliases() { return aliases; }
    public void setAliases(List<String> aliases) { this.aliases = aliases; }
    public String getDob() { return dob; }
    public void setDob(String dob) { this.dob = dob; }
    public String getGender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }
    public String getNationality() { return nationality; }
    public void setNationality(String nationality) { this.nationality = nationality; }
    public List<String> getAddresses() { return addresses; }
    public void setAddresses(List<String> addresses) { this.addresses = addresses; }
    public String getIdentifiersJson() { return identifiersJson; }
    public void setIdentifiersJson(String identifiersJson) { this.identifiersJson = identifiersJson; }
    public List<String> getLinkedCases() { return linkedCases; }
    public void setLinkedCases(List<String> linkedCases) { this.linkedCases = linkedCases; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    @Transient
    public String getPhotoDataUrl() { return photoDataUrl; }
    public void setPhotoDataUrl(String photoDataUrl) { this.photoDataUrl = photoDataUrl; }
    public String getPhotoPath() { return photoPath; }
    public void setPhotoPath(String photoPath) { this.photoPath = photoPath; }
    public String getThumbnailPath() { return thumbnailPath; }
    public void setThumbnailPath(String thumbnailPath) { this.thumbnailPath = thumbnailPath; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
