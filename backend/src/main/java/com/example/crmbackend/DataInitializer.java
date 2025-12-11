package com.example.crmbackend;

import com.example.crmbackend.service.UserService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserService userService;

    public DataInitializer(UserService userService) {
        this.userService = userService;
    }

    @Override
    public void run(String... args) throws Exception {
        // create seeded admin and officer users if not present
        try {
            String adminUser = "admin";
            String adminPw = "AdminPass1";
            userService.register(adminUser, adminPw, "ROLE_ADMIN");
            System.out.println("Seeded admin user: " + adminUser + " / " + adminPw);
        } catch (Exception ex) {
            // ignore if exists
        }
        try {
            String officerUser = "officer";
            String officerPw = "OfficerPass1";
            userService.register(officerUser, officerPw, "ROLE_OFFICER");
            System.out.println("Seeded officer user: " + officerUser + " / " + officerPw);
        } catch (Exception ex) {
            // ignore if exists
        }
    }
}
