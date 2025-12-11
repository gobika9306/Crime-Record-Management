package com.example.crmbackend.dto;

public class AdminUserDto {
    public Long id;
    public String username;
    public String password; // plain-text for creation/update
    public String roles; // comma-separated roles, e.g., ROLE_ADMIN,ROLE_OFFICER
    public Boolean enabled;

    public AdminUserDto() {}
}
