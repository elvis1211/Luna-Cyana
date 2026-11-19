package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.service.StaffAuctionDashboardService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Ticket scope: operational dashboard only exposes reads. */
@RestController
public class StaffAuctionDashboardController {
    private final StaffAuctionDashboardService service;
    private final StaffGroupMemberRepository members;

    public StaffAuctionDashboardController(StaffAuctionDashboardService service, StaffGroupMemberRepository members) {
        this.service = service;
        this.members = members;
    }

    @GetMapping("/api/v1/staff/auctions/dashboard")
    public Map<String, Object> dashboard(@RequestParam(defaultValue = "TODAY") String range, Authentication authentication) {
        boolean admin = authentication.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        boolean staff = authentication.getAuthorities().stream().anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
        AuthenticatedUser user = (AuthenticatedUser) authentication.getPrincipal();
        if (!admin && (!staff || !members.findGroupCodesByUserId(user.userId()).contains("AUCTION"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied");
        }
        return service.get(range);
    }
}
