package com.nexus.backend.auction;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.nexus.backend.auction.event.AuctionApprovedEvent;
import com.nexus.backend.auction.event.AuctionApprovedListener;
import com.nexus.backend.auth.service.MailService;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

/** Listener chạy sau commit: commit thì gửi mail, rollback thì không gửi gì. */
class AuctionApprovedAfterCommitTest {

    /** Transaction manager giả (không có tài nguyên), đủ để bật đồng bộ hoá cho @TransactionalEventListener. */
    static class NoopTransactionManager extends AbstractPlatformTransactionManager {
        @Override
        protected Object doGetTransaction() {
            return new Object();
        }

        @Override
        protected void doBegin(Object transaction, org.springframework.transaction.TransactionDefinition definition) {
        }

        @Override
        protected void doCommit(DefaultTransactionStatus status) {
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status) {
        }
    }

    @Configuration
    @EnableTransactionManagement
    static class Config {
        @Bean
        PlatformTransactionManager transactionManager() {
            return new NoopTransactionManager();
        }

        @Bean
        MailService mailService() {
            return mock(MailService.class);
        }

        @Bean
        AuctionApprovedListener listener(MailService mailService) {
            return new AuctionApprovedListener(mailService);
        }
    }

    private AnnotationConfigApplicationContext context;
    private MailService mail;
    private TransactionTemplate tx;

    @BeforeEach
    void setUp() {
        context = new AnnotationConfigApplicationContext(Config.class);
        mail = context.getBean(MailService.class);
        tx = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
    }

    @AfterEach
    void tearDown() {
        context.close();
    }

    private void publish() {
        ApplicationEventPublisher publisher = context;
        publisher.publishEvent(new AuctionApprovedEvent(10L, 9L, OffsetDateTime.now(), "Rolex",
                OffsetDateTime.now().plusDays(1), 5L, "shop", "shop@example.com"));
    }

    @Test
    @DisplayName("Commit: gửi mail sau khi commit")
    void sentAfterCommit() {
        tx.executeWithoutResult(status -> {
            publish();
            verify(mail, never()).sendAuctionApproved(anyString(), any(), any(), any());
        });
        verify(mail).sendAuctionApproved(anyString(), any(), any(), any());
    }

    @Test
    @DisplayName("Rollback: không gửi gì")
    void nothingSentOnRollback() {
        tx.executeWithoutResult(status -> {
            publish();
            status.setRollbackOnly();
        });
        verify(mail, never()).sendAuctionApproved(anyString(), any(), any(), any());
    }
}
