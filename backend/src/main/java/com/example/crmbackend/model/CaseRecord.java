package com.example.crmbackend.model;

public class CaseRecord {
    private String id;
    private String title;
    private String officer;
    private String status;
    private String priority;
    private String related;
    private String notes;
    private String reportDate;
    private String investigationStart;
    private String expectedResolution;
    private String createdBy;

    public CaseRecord() {}

    // getters and setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getOfficer() { return officer; }
    public void setOfficer(String officer) { this.officer = officer; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public String getRelated() { return related; }
    public void setRelated(String related) { this.related = related; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getReportDate() { return reportDate; }
    public void setReportDate(String reportDate) { this.reportDate = reportDate; }
    public String getInvestigationStart() { return investigationStart; }
    public void setInvestigationStart(String investigationStart) { this.investigationStart = investigationStart; }
    public String getExpectedResolution() { return expectedResolution; }
    public void setExpectedResolution(String expectedResolution) { this.expectedResolution = expectedResolution; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
}
