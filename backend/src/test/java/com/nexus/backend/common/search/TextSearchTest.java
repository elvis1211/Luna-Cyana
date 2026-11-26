package com.nexus.backend.common.search;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

class TextSearchTest {

    record Item(long id, String name, String brand, String category, String description) {
    }

    private static final List<TextSearch.Field<Item>> FIELDS = List.of(
            new TextSearch.Field<>(Item::name, 3.0),
            new TextSearch.Field<>(Item::brand, 2.0),
            new TextSearch.Field<>(Item::category, 1.0),
            new TextSearch.Field<>(Item::description, 0.8));

    private static final List<Item> ITEMS = List.of(
            new Item(1, "Đồng hồ Rolex Submariner 1971", "Rolex", "Đồng hồ", "Máy cơ, vỏ thép"),
            new Item(2, "Bình gốm men lam thời Lê", null, "Gốm sứ", "Bình cổ, có vết rạn nhẹ"),
            new Item(3, "Đồng hồ Omega Seamaster", "Omega", "Đồng hồ", "Kèm hộp, giấy tờ; tương tự Rolex"),
            new Item(4, "Tranh sơn mài phong cảnh", null, "Tranh", "Khung gỗ"),
            new Item(5, "Nhẫn vàng 18K", null, "Trang sức", "Vàng 18K, đính đá"));

    private static List<Long> ids(String query) {
        return TextSearch.byScore(TextSearch.search(query, ITEMS, FIELDS, null)).stream()
                .map(h -> h.item().id()).toList();
    }

    @Test
    void bm25RanksNameAndBrandMatchesAboveDescriptionOnlyMatch() {
        // "rolex" có trong tên + hãng của #1, chỉ có trong mô tả của #3
        assertEquals(List.of(1L, 3L), ids("rolex"));
    }

    @Test
    void ignoresVietnameseDiacritics() {
        assertEquals(List.of(2L), ids("binh gom"));
        assertEquals(List.of(2L), ids("BÌNH GỐM"));
        assertTrue(ids("dong ho").containsAll(List.of(1L, 3L)));
    }

    @Test
    void toleratesTypos() {
        assertEquals(1L, ids("rolx").get(0));         // thiếu 1 ký tự
        assertEquals(1L, ids("rloex").get(0));        // đảo 2 ký tự
        assertEquals(List.of(1L), ids("submarinre"));  // từ dài: chịu 2 lỗi
        assertEquals(List.of(3L), ids("omgea"));
    }

    @Test
    void toleratesTypoInShortVietnameseSyllable() {
        // "Đồg" -> "dog": âm tiết 3 ký tự thiếu 1 chữ vẫn khớp "đồng"
        assertEquals(1L, ids("Đồg hồ rolex").get(0));
        assertEquals(List.of(1L, 3L), ids("đồg hồ").stream().sorted().toList());
    }

    @Test
    void shortSyllableOnlyToleratesMissingLetterNotSubstitution() {
        assertTrue(TextSearch.isOneInsertion("dog", "dong"));
        assertTrue(TextSearch.isOneInsertion("ong", "dong"));
        assertFalse(TextSearch.isOneInsertion("mai", "mau"));
        // "vag" thiếu chữ của "vàng" -> ra nhẫn vàng; "vat" (thay chữ) thì không
        assertEquals(List.of(5L), ids("nhẫn vag"));
        assertTrue(ids("nhẫn vat").isEmpty());
    }

    @Test
    void weakPartialMatchesAreDroppedRelativeToBestHit() {
        // Chỉ #2 khớp cả "bình" lẫn "gốm"; tài liệu khớp lỏng 1 từ không được lọt vào
        assertEquals(List.of(2L), ids("bình gốm rạn"));
    }

    @Test
    void threeWordQueryToleratesOneUnmatchedWord() {
        // "xyzw" không khớp gì, 2/3 từ còn lại vẫn đủ
        assertEquals(1L, ids("rolex submariner xyzw").get(0));
    }

    @Test
    void matchesWhileTyping() {
        assertEquals(List.of(1L), ids("subma"));
        assertEquals(List.of(4L), ids("son ma"));
    }

    @Test
    void numbersAreNotFuzzyMatched() {
        assertEquals(List.of(1L), ids("1971"));
        assertTrue(ids("1970").isEmpty());
    }

    @Test
    void allTermsRequiredForShortQueries() {
        assertEquals(List.of(1L), ids("rolex 1971"));
        assertTrue(ids("rolex gốm").isEmpty());
    }

    @Test
    void longQueriesTolerateOneUnmatchedTerm() {
        // 4 từ, "xanh" không có ở đâu -> vẫn ra #1 (cần khớp 3/4)
        assertEquals(List.of(1L), ids("đồng hồ rolex xanh").subList(0, 1));
    }

    @Test
    void phraseInNameIsBoosted() {
        assertEquals(1L, ids("dong ho rolex").get(0));
    }

    @Test
    void rarePrefixMatchDoesNotOutrankCommonExactMatch() {
        // "ho" khớp đúng "hồ" ở nhiều đồng hồ (IDF thấp) và khớp tiền tố "hoạt" chỉ ở máy ảnh (IDF cao)
        var items = List.of(
                new Item(10, "Máy ảnh Leica M6", "Leica", "Máy ảnh", "Đo sáng hoạt động tốt, kèm ống kính"),
                new Item(11, "Đồng hồ Rolex Submariner", "Rolex", "Đồng hồ", "Fullbox"),
                new Item(12, "Đồng hồ Omega Seamaster", "Omega", "Đồng hồ", "Máy Co-Axial"),
                new Item(13, "Đồng hồ Seiko 5", "Seiko", "Đồng hồ", "Máy cơ"),
                new Item(14, "Túi Hermès Birkin", "Hermès", "Túi xách", "Da Togo"));
        var ranked = TextSearch.byScore(TextSearch.search("dong ho", items, FIELDS, null)).stream()
                .map(h -> h.item().id()).toList();
        assertEquals(List.of(11L, 12L, 13L), ranked.subList(0, 3).stream().sorted().toList());
        assertTrue(!ranked.contains(10L) || ranked.indexOf(10L) == ranked.size() - 1);
    }

    @Test
    void accentedQueryRespectsVietnameseDiacritics() {
        // Tình huống thật: "đồng hồ cổ điển" — đàn chỉ có "cổ điển" + "học"; Seiko chỉ có "cơ"/"biển"; iPhone có "Điện"/"động"
        var items = List.of(
                new Item(20, "Đàn guitar Yamaha C40 cổ điển", "Yamaha", "Nhạc cụ", "Guitar classic cho người mới học"),
                new Item(21, "Đồng hồ Orient Bambino cổ điển mặt kem", "Orient", "Đồng hồ", "Phong cách dress watch"),
                new Item(22, "Đồng hồ Seiko 5 Sports lặn biển", "Seiko", "Đồng hồ", "Máy cơ tự động"),
                new Item(23, "Đồng hồ Casio G-Shock đen nhám", "Casio", "Đồng hồ", "Vỏ carbon siêu nhẹ"),
                new Item(24, "Điện thoại iPhone 13", "Apple", "Điện thoại", "Pin hoạt động tốt"),
                // Sản phẩm không liên quan để IDF giống kho thật (không phải nửa kho đều là đồng hồ)
                new Item(30, "Túi xách da bò", "Coach", "Túi xách", "Da thật"),
                new Item(31, "Giày Nike Air Jordan", "Nike", "Sneakers", "Size 42"),
                new Item(32, "Bình gốm Bát Tràng", null, "Đồ cổ", "Men rạn"),
                new Item(33, "Laptop Dell XPS", "Dell", "Laptop", "Core i7"),
                new Item(34, "Nước hoa Dior", "Dior", "Nước hoa", "Nguyên seal"),
                new Item(35, "Mô hình Gundam", "Bandai", "Figure", "Chưa lắp"));
        var ranked = TextSearch.byScore(TextSearch.search("đồng hồ cổ điển", items, FIELDS, null)).stream()
                .map(h -> h.item().id()).toList();
        assertEquals(21L, ranked.get(0));
        // Mọi đồng hồ (khớp đúng dấu "đồng hồ") đứng trên đàn guitar; iPhone (chỉ giống khi bỏ dấu) không lọt vào
        assertTrue(ranked.indexOf(20L) == -1 || ranked.indexOf(20L) > ranked.indexOf(23L));
        assertFalse(ranked.contains(24L));
        // Gõ không dấu vẫn tìm được như cũ
        assertEquals(21L, TextSearch.byScore(TextSearch.search("dong ho co dien", items, FIELDS, null)).get(0).item().id());
    }

    @Test
    void idMatcherFindsDocumentByCode() {
        var hits = TextSearch.search("auc-004", ITEMS, FIELDS, (raw, item) -> raw.equals("auc-00" + item.id()));
        assertEquals(List.of(4L), hits.stream().map(h -> h.item().id()).toList());
    }

    @Test
    void keepsInputOrderUntilSortedByScore() {
        var hits = TextSearch.search("rolex", ITEMS, FIELDS, null);
        assertEquals(List.of(1L, 3L), hits.stream().map(h -> h.item().id()).toList());
        var reversed = TextSearch.search("rolex", List.of(ITEMS.get(2), ITEMS.get(0)), FIELDS, null);
        assertEquals(List.of(3L, 1L), reversed.stream().map(h -> h.item().id()).toList());
    }

    @Test
    void blankOrSymbolOnlyQueryHasNoTerms() {
        assertFalse(TextSearch.hasTerms("   "));
        assertFalse(TextSearch.hasTerms("!!! ---"));
        assertTrue(TextSearch.search("!!!", ITEMS, FIELDS, null).isEmpty());
    }

    @Test
    void editDistanceCountsTransposition() {
        assertEquals(1, TextSearch.editDistance("rolex", "rloex", 2));
        assertEquals(1, TextSearch.editDistance("rolex", "rolx", 2));
        assertEquals(3, TextSearch.editDistance("abc", "xyz", 2)); // vượt max -> max + 1
    }
}
