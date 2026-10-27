package com.nexus.backend.payment.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
public class VnpayReconciliationScheduler {
    private final JdbcTemplate jdbc;
    private final VnpayGateway gateway;
    private final CheckoutService checkout;
    private final com.nexus.backend.wallet.service.WalletTopupService topups;
    public VnpayReconciliationScheduler(JdbcTemplate jdbc, VnpayGateway gateway, CheckoutService checkout,com.nexus.backend.wallet.service.WalletTopupService topups) {
        this.jdbc=jdbc; this.gateway=gateway; this.checkout=checkout; this.topups=topups;
    }
    @Scheduled(fixedDelay=60000,initialDelay=30000)
    public void reconcile() {
        if (!gateway.enabled()) return;
        var refs=jdbc.queryForList("""
            update commerce.vnpay_attempt set next_query_at=now()+interval '5 minutes'
            where reference in (select reference from commerce.vnpay_attempt where state='PENDING'
                and next_query_at<=now() order by next_query_at limit 10 for update skip locked)
            returning reference
            """,String.class);
        for (String ref:refs) try { checkout.reconcile(ref); }
        catch (Exception e) { log.warn("VNPay reconciliation will retry for reference {}",ref); }
        for (String ref:topups.due()) try { topups.reconcile(ref); }
        catch (Exception e) { log.warn("Wallet top-up reconciliation will retry for reference {}",ref); }
    }
}
