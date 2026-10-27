package com.nexus.backend.payment.controller;

import com.nexus.backend.payment.service.GhnService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payments/ghn/locations")
public class GhnAddressController {
    private final GhnService ghn;
    public GhnAddressController(GhnService ghn) { this.ghn=ghn; }
    @GetMapping("/{level}")
    public List<GhnService.Location> locations(@PathVariable String level,@RequestParam(defaultValue="0") int parent) {
        return ghn.locations(level,parent);
    }
}
