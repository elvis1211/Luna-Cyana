package com.nexus.backend.common.search;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.BiPredicate;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Tìm kiếm toàn văn trong bộ nhớ: xếp hạng BM25F (BM25 có trọng số theo trường) + khớp mờ (fuzzy).
 *
 * <p>Dấu tiếng Việt: từ khoá gõ KHÔNG dấu ("dong ho") khớp mọi cách bỏ dấu như nhau. Từ khoá gõ CÓ dấu thì dấu được
 * tôn trọng: khớp đúng dấu được đủ điểm, chỉ giống nhau khi bỏ dấu ("cổ"/"cơ", "điển"/"điện", "hồ"/"học") chỉ được
 * {@value #ACCENT_MISMATCH_FACTOR} lần điểm.
 *
 * <p>Cách khớp một từ khoá với từ trong tài liệu (viết thường; so trên chữ có dấu và chữ đã bỏ dấu):
 * <ul>
 *   <li>trùng khớp: trọng số 1.0</li>
 *   <li>tiền tố ("rol" → "rolex", gõ tới đâu ra tới đó): {@value #PREFIX_WEIGHT}</li>
 *   <li>chuỗi con ("lex" → "rolex", giữ hành vi LIKE cũ): {@value #INFIX_WEIGHT}</li>
 *   <li>gõ sai (khoảng cách Damerau–Levenshtein; "rolx", "rloex" → "rolex"): 1 lỗi {@value #FUZZY1_WEIGHT},
 *       2 lỗi {@value #FUZZY2_WEIGHT}. Từ 3 ký tự (âm tiết tiếng Việt như "đồg" → "đồng") chỉ được THIẾU 1 chữ, trọng số
 *       {@value #FUZZY_SHORT_WEIGHT} (không cho thay chữ: "mai" ≠ "màu", "bat" ≠ "bản"); từ 4–7 ký tự sai 1, từ ≥ 8 ký tự sai 2. Từ ≤ 2 ký tự hoặc có chữ số (năm, mã)
 *       không sửa lỗi để tránh "1971" khớp "1970".</li>
 * </ul>
 * Điểm của một từ khoá trên tài liệu = max(trọng số khớp × BM25F của từ được khớp). Tài liệu phải khớp đủ số từ khoá
 * tối thiểu ({@link #minimumShouldMatch}); điểm tài liệu = tổng điểm các từ khoá × (mức phủ từ khoá)², mức phủ = trung bình
 * trọng số khớp của từng từ khoá (khớp lỏng như sai dấu chỉ tính một phần), nhân thêm
 * nếu cả cụm xuất hiện liền trong trường đầu tiên (thường là tên). Kết quả dưới {@value #MIN_RELATIVE_SCORE} lần điểm
 * cao nhất bị bỏ (khớp lỏng lẻo kiểu "trang" ở "Trắng" khi tìm "gốm Bát Tràng").
 */
public final class TextSearch {

    /** Tham số BM25 chuẩn. */
    static final double K1 = 1.2;
    static final double B = 0.75;

    static final double PREFIX_WEIGHT = 0.8;
    static final double INFIX_WEIGHT = 0.5;
    static final double FUZZY1_WEIGHT = 0.6;
    /** Sai 1 ký tự ở từ chỉ 3 ký tự: dễ trùng nhầm hơn nên điểm thấp hơn. */
    static final double FUZZY_SHORT_WEIGHT = 0.5;
    static final double FUZZY2_WEIGHT = 0.4;
    /** Điểm cộng khi từ khoá là mã của tài liệu (VD mã lot AUC-007). */
    static final double ID_MATCH_SCORE = 50.0;
    /** Từ khoá có dấu mà chỉ khớp sau khi bỏ dấu (VD "điển" ~ "điện"): nhân điểm khớp với hệ số này. */
    static final double ACCENT_MISMATCH_FACTOR = 0.3;
    /**
     * Trọng số khớp tối thiểu để một từ khoá được tính là "đã khớp" (cho {@link #minimumShouldMatch}).
     * Khớp chỉ nhờ bỏ dấu (≤ {@value #ACCENT_MISMATCH_FACTOR}) không đạt: gõ "đồng hồ cổ điển" thì máy ảnh "cổ điển"
     * có "hoạt động" không được tính là khớp "đồng hồ".
     */
    static final double STRONG_MATCH = 0.35;
    /** Từ đầu câu (thường là danh từ chính) được nhân thêm tới mức này. */
    static final double HEAD_BOOST = 0.5;
    /** Bỏ kết quả có điểm thấp hơn tỉ lệ này so với kết quả cao nhất. */
    static final double MIN_RELATIVE_SCORE = 0.3;
    /** Hệ số nhân khi cả cụm từ khoá xuất hiện liền trong trường đầu tiên. */
    static final double PHRASE_BOOST = 1.3;

    public static final int MAX_TERMS = 8;

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

    private TextSearch() {
    }

    /** Một trường để tìm: cách lấy chữ từ tài liệu + trọng số (tên nên cao hơn mô tả). */
    public record Field<T>(Function<T, String> text, double weight) {
    }

    /** Tài liệu khớp kèm điểm liên quan (càng cao càng liên quan). */
    public record Hit<T>(T item, double score) {
    }

    /**
     * Lọc và chấm điểm {@code items} theo {@code query}.
     *
     * @param idMatcher tuỳ chọn: (từ khoá gốc viết thường, tài liệu) → true nếu từ khoá là mã của tài liệu; null = bỏ qua
     * @return các tài liệu khớp, GIỮ NGUYÊN thứ tự đầu vào (dùng {@link #byScore} để sắp theo độ liên quan)
     */
    public static <T> List<Hit<T>> search(String query, Collection<T> items, List<Field<T>> fields,
                                          BiPredicate<String, T> idMatcher) {
        List<Clause> clauses = parse(query);
        if (clauses.isEmpty() || items.isEmpty()) {
            return List.of();
        }
        Index<T> index = new Index<>(items, fields);
        String phrase = String.join(" ", clauses.stream().flatMap(c -> c.tokens().stream()).toList());
        boolean multiWord = phrase.indexOf(' ') > 0;
        // Gõ có dấu thì so cụm trên chữ có dấu; gõ không dấu thì so trên chữ đã bỏ dấu
        boolean accentedQuery = !phrase.equals(normalize(phrase));
        String phraseKey = accentedQuery ? phrase : normalize(phrase);

        // Mỗi token của từ khoá → các từ trong kho từ vựng khớp với nó (kèm trọng số khớp)
        Map<String, Map<String, Double>> expansions = new HashMap<>();
        Map<String, Double> blendedIdf = new HashMap<>();
        for (Clause c : clauses) {
            for (String t : c.tokens()) {
                expansions.computeIfAbsent(t, k -> {
                    Map<String, Double> e = index.expand(k);
                    blendedIdf.put(k, index.blendedIdf(e));
                    return e;
                });
            }
        }

        int n = index.docs.size();
        double[] scores = new double[n];
        int[] matchedCount = new int[n];
        boolean[] headMatched = new boolean[n];
        for (int d = 0; d < n; d++) {
            T doc = index.docs.get(d);
            double total = 0;
            int matched = 0;
            double strength = 0; // tổng mức khớp của các từ khoá: khớp đúng = 1, khớp lỏng (sai dấu, sai chữ) < 1
            for (int ci = 0; ci < clauses.size(); ci++) {
                Clause c = clauses.get(ci);
                double clauseScore = 0;
                double clauseStrength = 1;
                boolean ok = !c.tokens().isEmpty();
                for (String t : c.tokens()) {
                    double s = index.bestScore(expansions.get(t), blendedIdf.get(t), d);
                    if (s <= 0) {
                        ok = false;
                        break;
                    }
                    clauseScore += s;
                    clauseStrength = Math.min(clauseStrength, index.bestWeight(expansions.get(t), d));
                }
                if (idMatcher != null && idMatcher.test(c.raw(), doc)) {
                    ok = true;
                    clauseScore += ID_MATCH_SCORE;
                    clauseStrength = 1;
                }
                if (ok) {
                    // Khớp lỏng (chỉ giống khi bỏ dấu) vẫn cộng điểm nhưng không tính là "đã khớp" từ khoá này
                    if (clauseStrength >= STRONG_MATCH) {
                        matched++;
                        headMatched[d] |= ci == 0;
                    }
                    strength += clauseStrength;
                    total += clauseScore * headWeight(ci, clauses.size());
                }
            }
            matchedCount[d] = matched;
            // Phủ từ khoá: khớp đủ & đúng mọi từ = 1; thiếu từ hoặc chỉ khớp lỏng thì giảm mạnh (bình phương)
            double coverage = strength / clauses.size();
            total *= coverage * coverage;
            if (multiWord && index.firstFieldText(d, accentedQuery).contains(phraseKey)) {
                total *= PHRASE_BOOST;
            }
            scores[d] = total;
        }

        // Lượt 1: đủ số từ khoá tối thiểu. Không ra gì thì lượt 2 (câu ≥ 3 từ): khớp một nửa số từ nhưng BẮT BUỘC
        // khớp từ đầu tiên (danh từ chính: "đồng hồ cổ điển" → vẫn ra đồng hồ, không ra máy ảnh "cổ điển").
        List<Hit<T>> hits = collect(index.docs, scores, matchedCount, headMatched, minimumShouldMatch(clauses.size()), false);
        if (hits.isEmpty() && clauses.size() >= 3) {
            hits = collect(index.docs, scores, matchedCount, headMatched, (clauses.size() + 1) / 2, true);
        }
        double best = hits.stream().mapToDouble(Hit::score).max().orElse(0);
        hits.removeIf(h -> h.score() < best * MIN_RELATIVE_SCORE);
        return hits;
    }

    private static <T> List<Hit<T>> collect(List<T> docs, double[] scores, int[] matched, boolean[] headMatched,
                                            int required, boolean headRequired) {
        List<Hit<T>> hits = new ArrayList<>();
        for (int d = 0; d < docs.size(); d++) {
            if (matched[d] >= required && (!headRequired || headMatched[d])) {
                hits.add(new Hit<>(docs.get(d), scores[d]));
            }
        }
        return hits;
    }

    /**
     * Tiếng Việt đặt danh từ chính trước bổ ngữ ("đồng hồ cổ điển", "giày nike", "túi da"): từ đầu câu nặng
     * 1 + {@value #HEAD_BOOST}, giảm đều tới 1.0 ở từ cuối. Nhờ vậy đồng hồ không "cổ điển" vẫn đứng trên đàn "cổ điển".
     */
    static double headWeight(int index, int clauses) {
        return clauses <= 1 ? 1.0 : 1.0 + HEAD_BOOST * (clauses - 1 - index) / (clauses - 1);
    }

    /** Sắp các kết quả theo điểm giảm dần; điểm bằng nhau giữ thứ tự cũ. */
    public static <T> List<Hit<T>> byScore(List<Hit<T>> hits) {
        List<Hit<T>> sorted = new ArrayList<>(hits);
        sorted.sort((a, b) -> Double.compare(b.score(), a.score()));
        return sorted;
    }

    /** Có ít nhất một từ khoá để tìm hay không (chuỗi chỉ toàn ký tự đặc biệt = không tìm). */
    public static boolean hasTerms(String query) {
        return !parse(query).isEmpty();
    }

    /**
     * 1–2 từ: phải khớp tất cả; từ 3 từ: được thiếu 1/3 số từ (3 → 2, 4 → 3, 6 → 4), để một từ gõ sai nặng
     * hoặc thừa ("Đồg hồ rolex", "đồng hồ rolex xanh") vẫn ra kết quả. Tài liệu khớp nhiều từ hơn vẫn được điểm cao hơn.
     */
    static int minimumShouldMatch(int clauses) {
        return clauses <= 2 ? clauses : clauses - clauses / 3;
    }

    /** Bỏ dấu tiếng Việt, đ → d, viết thường. */
    public static String normalize(String s) {
        if (s == null || s.isEmpty()) {
            return "";
        }
        String noMarks = MARKS.matcher(Normalizer.normalize(s, Normalizer.Form.NFD)).replaceAll("");
        return noMarks.replace('đ', 'd').replace('Đ', 'D').toLowerCase(Locale.ROOT);
    }

    /** Tách từ, GIỮ dấu (viết thường, dạng NFC): "Đồng hồ" → [đồng, hồ]. */
    static List<String> tokenize(String s) {
        if (s == null || s.isBlank()) {
            return List.of();
        }
        String n = Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        return Arrays.stream(NON_WORD.split(n)).filter(t -> !t.isEmpty()).toList();
    }

    /** Một cụm từ khoá tách theo khoảng trắng: giữ chuỗi gốc (để so mã) và các token sau chuẩn hoá. */
    private record Clause(String raw, List<String> tokens) {
    }

    private static List<Clause> parse(String query) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        Set<String> seen = new LinkedHashSet<>();
        List<Clause> out = new ArrayList<>();
        for (String raw : query.strip().toLowerCase(Locale.ROOT).split("\\s+")) {
            List<String> tokens = tokenize(raw);
            if (tokens.isEmpty() || !seen.add(normalize(String.join(" ", tokens)))) {
                continue;
            }
            out.add(new Clause(raw, tokens));
            if (out.size() == MAX_TERMS) {
                break;
            }
        }
        return out;
    }

    // ───────────────────────── chỉ mục ─────────────────────────

    private static final class Index<T> {
        final List<T> docs;
        final double[] weights;
        final int[][] lengths;          // [doc][field]
        final double[] avgLength;       // [field]
        final String[] firstField;      // tên (có dấu, viết thường), token nối bằng dấu cách
        /** từ có dấu → (doc → tần suất theo từng trường) */
        final Map<String, Map<Integer, int[]>> postings = new HashMap<>();
        /** từ có dấu → dạng bỏ dấu */
        final Map<String, String> stripped = new HashMap<>();

        Index(Collection<T> items, List<Field<T>> fields) {
            this.docs = new ArrayList<>(items);
            int f = fields.size();
            this.weights = fields.stream().mapToDouble(Field::weight).toArray();
            this.lengths = new int[docs.size()][f];
            this.avgLength = new double[f];
            this.firstField = new String[docs.size()];
            for (int d = 0; d < docs.size(); d++) {
                for (int i = 0; i < f; i++) {
                    List<String> tokens = tokenize(fields.get(i).text().apply(docs.get(d)));
                    lengths[d][i] = tokens.size();
                    avgLength[i] += tokens.size();
                    if (i == 0) {
                        firstField[d] = String.join(" ", tokens);
                    }
                    for (String t : tokens) {
                        postings.computeIfAbsent(t, k -> new HashMap<>()).computeIfAbsent(d, k -> new int[f])[i]++;
                        stripped.computeIfAbsent(t, TextSearch::normalize);
                    }
                }
            }
            for (int i = 0; i < f; i++) {
                avgLength[i] = docs.isEmpty() ? 0 : avgLength[i] / docs.size();
            }
        }

        String firstFieldText(int d, boolean accented) {
            String text = firstField[d] == null ? "" : firstField[d];
            return accented ? text : normalize(text);
        }

        /**
         * Các từ trong kho từ vựng khớp token {@code q} (có dấu như người dùng gõ) và trọng số khớp tốt nhất.
         * So trên dạng bỏ dấu; nếu {@code q} có dấu thì so thêm trên dạng có dấu và phạt khi chỉ khớp được sau khi bỏ dấu.
         */
        Map<String, Double> expand(String q) {
            String qs = normalize(q);
            boolean hasMarks = !qs.equals(q);
            Map<String, Double> out = new HashMap<>();
            for (String v : postings.keySet()) {
                String vs = stripped.get(v);
                double w = matchWeight(qs, vs);
                if (w > 0 && hasMarks) {
                    // Giống hệt khi bỏ dấu mà khác dấu ("đồng"/"động", "hồ"/"hổ") là từ khác, không phải gõ sai chữ
                    double accented = qs.equals(vs) ? (q.equals(v) ? 1.0 : 0) : matchWeight(q, v);
                    w = Math.max(accented, w * ACCENT_MISMATCH_FACTOR);
                }
                if (w > 0) {
                    out.put(v, w);
                }
            }
            return out;
        }

        /** Trọng số khớp token {@code q} với từ {@code v}: trùng / tiền tố / chuỗi con / gõ sai; 0 = không khớp. */
        private static double matchWeight(String q, String v) {
            if (v.equals(q)) {
                return 1.0;
            }
            if (q.length() >= 2 && v.startsWith(q)) {
                return PREFIX_WEIGHT;
            }
            if (q.length() >= 3 && v.contains(q)) {
                return INFIX_WEIGHT;
            }
            // Gõ sai hiếm khi ở chữ cái đầu: sửa lỗi phải giữ nguyên chữ đầu ("biển" không phải lỗi gõ của "điển")
            if (q.length() < 3 || q.chars().anyMatch(Character::isDigit) || v.isEmpty() || q.charAt(0) != v.charAt(0)) {
                return 0;
            }
            if (q.length() == 3) {
                return v.length() == 4 && isOneInsertion(q, v) ? FUZZY_SHORT_WEIGHT : 0;
            }
            int maxEdits = q.length() >= 8 ? 2 : 1;
            if (Math.abs(v.length() - q.length()) > maxEdits) {
                return 0;
            }
            int dist = editDistance(q, v, maxEdits); // > maxEdits = không khớp
            return dist == 1 ? FUZZY1_WEIGHT : dist == 2 && maxEdits >= 2 ? FUZZY2_WEIGHT : 0;
        }

        /**
         * IDF dùng chung cho mọi từ khớp của một token = IDF của từ khớp phổ biến nhất (như "blended" của Lucene).
         * Nếu không, từ hiếm khớp gần đúng (VD "ho" → tiền tố của "hoat") có IDF cao hơn và thắng cả từ khớp đúng ("ho").
         */
        double blendedIdf(Map<String, Double> matches) {
            int maxDf = 0;
            for (String term : matches.keySet()) {
                maxDf = Math.max(maxDf, postings.get(term).size());
            }
            return Math.log(1 + (docs.size() - maxDf + 0.5) / (maxDf + 0.5));
        }

        /** Trọng số khớp tốt nhất (1 = đúng hệt) của token trong tài liệu {@code d}; 0 = không khớp. */
        double bestWeight(Map<String, Double> matches, int d) {
            double best = 0;
            for (Map.Entry<String, Double> m : matches.entrySet()) {
                if (m.getValue() > best && postings.get(m.getKey()).containsKey(d)) {
                    best = m.getValue();
                }
            }
            return best;
        }

        /** max(trọng số khớp × BM25F) trên các từ khớp có trong tài liệu {@code d}; 0 = không khớp. */
        double bestScore(Map<String, Double> matches, double idf, int d) {
            double best = 0;
            for (Map.Entry<String, Double> m : matches.entrySet()) {
                int[] tf = postings.get(m.getKey()).get(d);
                if (tf == null) {
                    continue;
                }
                double s = m.getValue() * bm25f(idf, tf, d);
                if (s > best) {
                    best = s;
                }
            }
            return best;
        }

        /**
         * BM25F: tần suất hiệu dụng = Σ trọng_số_trường × tf / (1 − b + b × độ_dài_trường / độ_dài_TB),
         * điểm = IDF × tf' × (k1 + 1) / (k1 + tf').
         */
        private double bm25f(double idf, int[] tf, int d) {
            double tfTilde = 0;
            for (int i = 0; i < tf.length; i++) {
                if (tf[i] == 0) {
                    continue;
                }
                double norm = avgLength[i] > 0 ? 1 - B + B * lengths[d][i] / avgLength[i] : 1;
                tfTilde += weights[i] * tf[i] / norm;
            }
            return idf * tfTilde * (K1 + 1) / (K1 + tfTilde);
        }
    }

    /** {@code longer} = {@code shorter} chèn thêm đúng 1 ký tự (VD "dog" → "dong"). */
    static boolean isOneInsertion(String shorter, String longer) {
        if (longer.length() != shorter.length() + 1) {
            return false;
        }
        int i = 0;
        while (i < shorter.length() && shorter.charAt(i) == longer.charAt(i)) {
            i++;
        }
        return shorter.regionMatches(i, longer, i + 1, shorter.length() - i);
    }

    /**
     * Khoảng cách Damerau–Levenshtein (bản OSA: thêm / xoá / thay / đổi chỗ 2 ký tự liền nhau).
     * Trả {@code max + 1} ngay khi chắc chắn vượt {@code max}.
     */
    static int editDistance(String a, String b, int max) {
        int n = a.length();
        int m = b.length();
        if (Math.abs(n - m) > max) {
            return max + 1;
        }
        int[] prev2 = new int[m + 1];
        int[] prev = new int[m + 1];
        int[] cur = new int[m + 1];
        for (int j = 0; j <= m; j++) {
            prev[j] = j;
        }
        for (int i = 1; i <= n; i++) {
            cur[0] = i;
            int rowMin = cur[0];
            for (int j = 1; j <= m; j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                int v = Math.min(Math.min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + cost);
                if (i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) {
                    v = Math.min(v, prev2[j - 2] + 1);
                }
                cur[j] = v;
                rowMin = Math.min(rowMin, v);
            }
            if (rowMin > max) {
                return max + 1;
            }
            int[] tmp = prev2;
            prev2 = prev;
            prev = cur;
            cur = tmp;
        }
        return prev[m];
    }
}
