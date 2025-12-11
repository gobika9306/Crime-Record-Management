package com.example.crmbackend.model;

import java.util.List;
import java.util.Map;

public class Crime {
    private String id;
    private String date;
    private String time;
    private String type;
    private String location;
    private String desc;
    private Double lat;
    private Double lon;
    // victim can be either an object or a list; keep flexible using Object
    private Object victim;
    private List<Map<String,Object>> evidence;
    private String createdBy;

    public Crime() {}

    // getters and setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }
    public String getTime() { return time; }
    public void setTime(String time) { this.time = time; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getDesc() { return desc; }
    public void setDesc(String desc) { this.desc = desc; }
    public Object getVictim() { return victim; }
    public void setVictim(Object victim) { this.victim = victim; }
    public List<Map<String, Object>> getEvidence() { return evidence; }
    public void setEvidence(List<Map<String, Object>> evidence) { this.evidence = evidence; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Double getLat() { return lat; }
    public void setLat(Double lat) { this.lat = lat; }
    public Double getLon() { return lon; }
    public void setLon(Double lon) { this.lon = lon; }
}
