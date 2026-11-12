package com.nexus.backend.cart;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.repository.CartRepository.HeldDeposit;
import com.nexus.backend.cart.repository.CartRepository.Item;
import com.nexus.backend.cart.repository.CartRepository.Lot;
import com.nexus.backend.cart.repository.CartRepository.WalletHold;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;

/** User story "Buyer removes lots from cart": AC-02 (forfeit only for payable won lots), AC-03 (totals), AC-04 (errors). */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("CartService - remove one / remove selected")
class CartServiceRemoveTest {

    private static final long USER = 7L;
    private static final BigDecimal PRICE = new BigDecimal("150000");
    private static final BigDecimal DEPOSIT = new BigDecimal("15000");

    @Mock
    private CartRepository repository;
    private CartService service;
    private final List<Item> cart = new ArrayList<>();

    @BeforeEach
    void setUp() {
        service = new CartService(repository, 24);
        when(repository.lockBuyer(USER)).thenReturn(true);
        when(repository.isBuyer(USER)).thenReturn(true);
        when(repository.items(USER)).thenAnswer(inv -> List.copyOf(cart));
        when(repository.productAvailable(anyLong())).thenReturn(true);
        when(repository.productApproved(anyLong())).thenReturn(true);
        when(repository.ordered(anyLong())).thenReturn(false);
        when(repository.paymentPending(anyLong())).thenReturn(false);
        when(repository.forfeited(anyLong(), anyLong())).thenReturn(false);
        when(repository.walletForUpdate(USER)).thenReturn(Optional.of(new WalletHold(70L, new BigDecimal("100000"))));
        when(repository.delete(eq(USER), anyLong())).thenAnswer(inv -> {
            long id = inv.getArgument(1);
            return cart.removeIf(i -> i.id() == id) ? 1 : 0;
        });
    }

    /** A won lot. endedHoursAgo < 24 -> still payable (AVAILABLE); > 24 -> EXPIRED. Deposit is HELD for auction id*100. */
    private void lot(long id, long endedHoursAgo, boolean selected) {
        OffsetDateTime end = OffsetDateTime.now(ZoneOffset.UTC).minusHours(endedHoursAgo);
        when(repository.latestLot(id * 10)).thenReturn(Optional.of(new Lot(id * 100, id * 10, "ENDED", end, USER, PRICE)));
        when(repository.deposit(USER, id * 100)).thenReturn(Optional.of(new HeldDeposit(id * 1000, DEPOSIT, "HELD")));
        cart.add(new Item(id, id * 10, id * 100, "Lot " + id, "Mint", "ACTIVE", "img", "Vault", 1, PRICE, selected));
    }

    /** Cart price no longer matches the hammer price -> UNAVAILABLE. */
    private void mismatchedLot(long id, boolean selected) {
        OffsetDateTime end = OffsetDateTime.now(ZoneOffset.UTC).minusHours(1);
        when(repository.latestLot(id * 10)).thenReturn(Optional.of(new Lot(id * 100, id * 10, "ENDED", end, USER, PRICE.add(BigDecimal.ONE))));
        when(repository.deposit(USER, id * 100)).thenReturn(Optional.of(new HeldDeposit(id * 1000, DEPOSIT, "HELD")));
        cart.add(new Item(id, id * 10, id * 100, "Lot " + id, "Mint", "ACTIVE", "img", "Vault", 1, PRICE, selected));
    }

    private static ApiException thrown(Runnable r) {
        return assertThrows(ApiException.class, r::run);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> summary(Map<String, Object> result) {
        return (Map<String, Object>) result.get("summary");
    }

    // ---------------------------------------------------------------- AC-02 / AC-03: single remove

    @Test
    @DisplayName("remove a won lot within the payment window: deposit forfeited, row deleted, totals updated")
    void removeWonLotForfeitsDeposit() {
        lot(1, 2, true);  // AVAILABLE, selected
        lot(2, 3, true);  // AVAILABLE, selected
        Map<String, Object> result = service.remove(USER, "CP-1");

        verify(repository).forfeit(any(WalletHold.class), eq(new HeldDeposit(1000L, DEPOSIT, "HELD")));
        verify(repository).delete(USER, 1L);
        assertEquals("Removed from cart", result.get("message"));
        assertEquals(1, result.get("removed_count"));
        assertEquals(DEPOSIT, result.get("forfeited_amount"));
        assertEquals(1, result.get("total_items"));
        assertEquals(1L, result.get("selected_count"));
        assertEquals(PRICE, summary(result).get("subtotal"));                       // only lot 2 is left in the totals
        assertEquals(new BigDecimal("15000"), summary(result).get("tax_amount"));   // VAT 10%
        assertEquals(new BigDecimal("165000"), summary(result).get("total_amount"));
    }

    @Test
    @DisplayName("remove an EXPIRED lot: row deleted, deposit untouched")
    void removeExpiredKeepsDeposit() {
        lot(1, 30, false);
        Map<String, Object> result = service.remove(USER, "CP-1");
        verify(repository).delete(USER, 1L);
        verify(repository, never()).forfeit(any(), any());
        verify(repository, never()).deposit(anyLong(), anyLong());
        assertEquals(0, ((BigDecimal) result.get("forfeited_amount")).signum());
        assertEquals(0, result.get("total_items"));
    }

    @Test
    @DisplayName("remove an UNAVAILABLE lot: row deleted, deposit untouched")
    void removeUnavailableKeepsDeposit() {
        mismatchedLot(1, false);
        service.remove(USER, "CP-1");
        verify(repository).delete(USER, 1L);
        verify(repository, never()).forfeit(any(), any());
    }

    @Test
    @DisplayName("remove a won lot that has no held deposit: just removed, nothing to forfeit")
    void removeWonLotWithoutDeposit() {
        lot(1, 2, true);
        when(repository.deposit(USER, 100L)).thenReturn(Optional.empty());
        Map<String, Object> result = service.remove(USER, "CP-1");
        verify(repository).delete(USER, 1L);
        verify(repository, never()).forfeit(any(), any());
        assertEquals(0, ((BigDecimal) result.get("forfeited_amount")).signum());
    }

    @Test
    @DisplayName("remove: an already refunded/cleared deposit is never forfeited")
    void removeWonLotWithSettledDeposit() {
        lot(1, 2, true);
        when(repository.deposit(USER, 100L)).thenReturn(Optional.of(new HeldDeposit(1000L, DEPOSIT, "REFUNDED")));
        service.remove(USER, "CP-1");
        verify(repository, never()).forfeit(any(), any());
        verify(repository).delete(USER, 1L);
    }

    // ---------------------------------------------------------------- AC-04: errors

    @Test
    @DisplayName("AC-04: another buyer's or unknown item -> 404 \"Cart item not found\"")
    void removeNotFound() {
        lot(1, 30, false);
        ApiException e = thrown(() -> service.remove(USER, "CP-999"));
        assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
        assertEquals("Cart item not found", e.getMessage());
        assertEquals(HttpStatus.BAD_REQUEST, thrown(() -> service.remove(USER, "nope")).getStatus());
        verify(repository, never()).delete(anyLong(), anyLong());
    }

    @Test
    @DisplayName("AC-04: lot in a checkout with payment PENDING -> 409 \"This lot is being paid...\", nothing changes")
    void removeLotBeingPaid() {
        // Mirrors a real VNPay checkout: the cart row stays, and the lot already reads UNAVAILABLE (it has an order).
        lot(1, 2, true);
        when(repository.ordered(10L)).thenReturn(true);
        when(repository.paymentPending(10L)).thenReturn(true);
        ApiException e = thrown(() -> service.remove(USER, "CP-1"));
        assertEquals(HttpStatus.CONFLICT, e.getStatus());
        assertEquals("This lot is being paid and cannot be removed", e.getMessage());
        verify(repository, never()).delete(anyLong(), anyLong());
        verify(repository, never()).forfeit(any(), any());
    }

    @Test
    @DisplayName("held balance lower than the deposit -> 409, nothing forfeited and nothing removed")
    void removeInconsistentHeldBalance() {
        lot(1, 2, true);
        when(repository.walletForUpdate(USER)).thenReturn(Optional.of(new WalletHold(70L, BigDecimal.ONE)));
        ApiException e = thrown(() -> service.remove(USER, "CP-1"));
        assertEquals(HttpStatus.CONFLICT, e.getStatus());
        verify(repository, never()).forfeit(any(), any());
        verify(repository, never()).delete(anyLong(), anyLong());
    }

    // ---------------------------------------------------------------- AC-01 / AC-03: remove selected

    @Test
    @DisplayName("remove selected: nothing selected -> 400")
    void removeSelectedNone() {
        lot(1, 2, false);
        assertEquals(HttpStatus.BAD_REQUEST, thrown(() -> service.removeSelected(USER)).getStatus());
    }

    @Test
    @DisplayName("remove selected: every selected won lot is declined (deposits forfeited); unselected lots stay; totals recomputed")
    void removeSelectedForfeitsEachSelectedLot() {
        lot(1, 2, true);
        lot(2, 3, true);
        lot(3, 4, false);   // AVAILABLE but not selected -> stays
        lot(4, 40, false);  // EXPIRED -> stays
        Map<String, Object> result = service.removeSelected(USER);

        verify(repository).forfeit(any(WalletHold.class), eq(new HeldDeposit(1000L, DEPOSIT, "HELD")));
        verify(repository).forfeit(any(WalletHold.class), eq(new HeldDeposit(2000L, DEPOSIT, "HELD")));
        verify(repository, times(2)).forfeit(any(), any());
        verify(repository).delete(USER, 1L);
        verify(repository).delete(USER, 2L);
        verify(repository, never()).delete(USER, 3L);
        verify(repository, never()).delete(USER, 4L);
        assertEquals("Removed from cart", result.get("message"));
        assertEquals(2, result.get("removed_count"));
        assertEquals(DEPOSIT.multiply(BigDecimal.valueOf(2)), result.get("forfeited_amount"));
        assertEquals(2, result.get("total_items"));
        assertEquals(0L, result.get("selected_count"));
        assertEquals(0, ((BigDecimal) summary(result).get("subtotal")).signum());
        assertEquals(0, ((BigDecimal) summary(result).get("total_amount")).signum());
    }

    @Test
    @DisplayName("remove selected is all-or-nothing: one lot being paid -> 409 and no deposit is forfeited")
    void removeSelectedAbortsWhenOneIsBeingPaid() {
        lot(1, 2, true);
        lot(2, 3, true);
        when(repository.paymentPending(20L)).thenReturn(true);
        ApiException e = thrown(() -> service.removeSelected(USER));
        assertEquals(HttpStatus.CONFLICT, e.getStatus());
        assertEquals("This lot is being paid and cannot be removed", e.getMessage());
        verify(repository, never()).forfeit(any(), any());
        verify(repository, never()).delete(anyLong(), anyLong());
    }

    // ---------------------------------------------------------------- a declined lot cannot come back

    @Test
    @DisplayName("after declining, the lot cannot be added back to the cart")
    void declinedLotCannotBeReAdded() {
        OffsetDateTime end = OffsetDateTime.now(ZoneOffset.UTC).minusHours(2);
        when(repository.latestLot(10L)).thenReturn(Optional.of(new Lot(100L, 10L, "ENDED", end, USER, PRICE)));
        when(repository.forfeited(USER, 100L)).thenReturn(true);
        ApiException e = thrown(() -> service.add(USER, "PRD-10", 1));
        assertEquals(HttpStatus.CONFLICT, e.getStatus());
        verify(repository, never()).add(anyLong(), any());
    }
}
