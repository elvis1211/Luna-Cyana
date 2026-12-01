package com.nexus.backend.admin;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import jakarta.mail.internet.MimeMessage;
import java.util.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class NotificationTemplateService {
    @io.swagger.v3.oas.annotations.media.Schema(name = "NotificationTemplateEmailContent")
    public record Email(String subject, String body, String cta_label) {
        public Email { cta_label = cta_label == null ? "" : cta_label; }
    }
    @JsonIgnoreProperties(ignoreUnknown = true)
    @io.swagger.v3.oas.annotations.media.Schema(name = "NotificationTemplateUpdate")
    public record Update(Email email, String short_text, String reason) {}
    private static final Logger log = LoggerFactory.getLogger(NotificationTemplateService.class);
    private static final Pattern VARIABLE = Pattern.compile("\\{\\{\\s*([a-zA-Z0-9_]+)\\s*}}");
    private static final List<String> BLOCKED_BRANDS = List.of("ebay", "sotheby's", "sothebys", "christie's", "christies",
            "shopee", "lazada", "tiki", "chợ tốt", "cho tot", "heritage auctions", "bluemoon", "luna system");
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final JavaMailSender sender;
    private final String from;
    private final String fromName;
    private final ObjectMapper json = new ObjectMapper();

    public NotificationTemplateService(OpsJdbc ops, AuditService audit, JavaMailSender sender,
            @Value("${app.mail.from}") String from, @Value("${app.mail.from-name:Luna Cyana}") String fromName) {
        this.jdbc = ops.template(); this.audit = audit; this.sender = sender; this.from = from; this.fromName = fromName;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list() {
        return Map.of("templates", jdbc.queryForList("select t.*, coalesce(u.user_name, 'System') as updated_by_name from ops.notification_template t left join identity.users u on u.user_id=t.updated_by order by template_key")
                .stream().map(this::response).toList());
    }

    @Transactional
    public Map<String, Object> publish(long adminId, String key, Update update) {
        Map<String, Object> row = row(key, true);
        Map<String, Object> before = response(row);
        if (update == null || update.reason() == null || update.reason().trim().length() < 10 || update.reason().length() > 2000) {
            throw Ops.badRequest("reason must contain 10 to 2000 characters");
        }
        Map<String, Object> document = document(row);
        validate(document, update);
        document.put("email", update.email());
        document.put("short_text", update.short_text());
        int revision = ((Number) row.get("revision")).intValue() + 1;
        String encoded = json.writeValueAsString(document);
        jdbc.update("update ops.notification_template set document=?::jsonb, revision=?, updated_by=?, updated_at=now() where template_key=?", encoded, revision, adminId, key);
        jdbc.update("insert into ops.notification_template_version(template_key,revision,document,updated_by,reason) values (?,?,?::jsonb,?,?)", key, revision, encoded, adminId, update.reason().trim());
        Map<String, Object> after = response(row(key, false));
        audit.record(adminId, "NOTIFICATION_TEMPLATE_PUBLISHED", "NOTIFICATION_TEMPLATE", key, update.reason(), null, before, after);
        return after;
    }

    @Transactional
    public Map<String, Object> sendTest(long adminId, String key, Update draft) {
        Map<String, Object> document = document(row(key, false));
        validate(document, draft);
        if (draft.email() == null) throw Ops.badRequest("Only email test delivery is supported");
        String recipient = jdbc.queryForObject("select user_mail from identity.users where user_id=? and is_verified=true", String.class, adminId);
        if (recipient == null || recipient.isBlank()) throw Ops.badRequest("A verified Admin email is required");
        Map<String, String> samples = new HashMap<>();
        for (Map<String, Object> variable : variables(document)) samples.put(variable.get("name").toString(), variable.get("sample").toString());
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(recipient);
            helper.setSubject("[TEST] " + render(draft.email().subject(), samples));
            helper.setText(plainText(render(draft.email().body(), samples)), false);
            sender.send(message);
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Test email could not be sent");
        }
        audit.record(adminId, "NOTIFICATION_TEMPLATE_TEST_SENT", "NOTIFICATION_TEMPLATE", key, null,
                Map.of("recipient", recipient, "channel", "EMAIL"), null, null);
        return Map.of("sent_to", List.of(recipient));
    }

    private Map<String, Object> row(String key, boolean lock) {
        var rows = jdbc.queryForList("select t.*, coalesce(u.user_name, 'System') as updated_by_name from ops.notification_template t left join identity.users u on u.user_id=t.updated_by where template_key=?" + (lock ? " for update of t" : ""), key);
        if (rows.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "Notification template not found");
        return rows.getFirst();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> document(Map<String, Object> row) {
        return new LinkedHashMap<>(json.readValue(row.get("document").toString(), Map.class));
    }

    private Map<String, Object> response(Map<String, Object> row) {
        var result = document(row);
        result.put("key", row.get("template_key"));
        result.put("version", "1." + row.get("revision"));
        result.put("updated_at", row.get("updated_at"));
        result.put("updated_by", row.get("updated_by_name"));
        return result;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> variables(Map<String, Object> document) {
        return (List<Map<String, Object>>) document.get("variables");
    }

    private void validate(Map<String, Object> document, Update update) {
        if (update == null) throw Ops.badRequest("Template content is required");
        var channels = (List<?>) document.get("channels");
        if (channels.contains("EMAIL") && (update.email() == null || blank(update.email().subject()) || blank(update.email().body()))) {
            throw Ops.badRequest("Email subject and body are required");
        }
        if (!channels.contains("EMAIL") && update.email() != null) throw Ops.badRequest("Template has no email channel");
        if ((channels.contains("SMS") || channels.contains("PUSH")) && blank(update.short_text())) throw Ops.badRequest("Short message is required");
        if (update.email() != null && (update.email().subject().length() > 120 || update.email().body().length() > 20000
                || (update.email().cta_label() != null && update.email().cta_label().length() > 120))) throw Ops.badRequest("Email content is too long");
        if (update.short_text() != null && update.short_text().length() > 2000) throw Ops.badRequest("Short message is too long");
        String all = (update.email() == null ? "" : update.email().subject() + "\n" + update.email().body() + "\n" + Objects.toString(update.email().cta_label(), ""))
                + "\n" + Objects.toString(update.short_text(), "");
        String lower = all.toLowerCase(Locale.ROOT);
        for (String brand : BLOCKED_BRANDS) if (lower.contains(brand)) throw Ops.badRequest("Unsupported brand in template: " + brand);
        Set<String> known = new HashSet<>();
        for (var variable : variables(document)) known.add(variable.get("name").toString());
        var matcher = VARIABLE.matcher(all);
        while (matcher.find()) if (!known.contains(matcher.group(1))) throw Ops.badRequest("Unknown template variable: " + matcher.group(1));
        if (VARIABLE.matcher(all).replaceAll("").contains("{{") || VARIABLE.matcher(all).replaceAll("").contains("}}")) {
            throw Ops.badRequest("Malformed template variable");
        }
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    /** Email đã điền dữ liệu thật từ mẫu Admin đang lưu: tiêu đề và nội dung văn bản thuần. */
    public record RenderedEmail(String subject, String body) {}

    /**
     * Nội dung email gửi thật theo mẫu Admin đang lưu (bản mới nhất). Biến không có giá trị thay bằng chuỗi rỗng.
     * Mẫu không có, tắt kênh Email hoặc hỏng thì trả rỗng để nơi gửi dùng nội dung mặc định, không làm mất email.
     */
    @Transactional(readOnly = true)
    public Optional<RenderedEmail> renderEmail(String key, Map<String, String> values) {
        try {
            var rows = jdbc.queryForList("select document::text as document from ops.notification_template where template_key=?", key);
            if (rows.isEmpty()) return Optional.empty();
            Map<String, Object> document = document(rows.getFirst());
            Object channels = document.get("channels");
            if (!(channels instanceof List<?> list) || !list.contains("EMAIL") || !(document.get("email") instanceof Map<?, ?> email)) {
                return Optional.empty();
            }
            String subject = Objects.toString(email.get("subject"), ""), body = Objects.toString(email.get("body"), "");
            if (subject.isBlank() || body.isBlank()) return Optional.empty();
            return Optional.of(new RenderedEmail(fill(subject, values).strip(), plainText(fill(body, values))));
        } catch (RuntimeException ex) {
            log.warn("Không dùng được mẫu thông báo {}: {}", key, ex.getMessage());
            return Optional.empty();
        }
    }

    private static String fill(String value, Map<String, String> values) {
        return VARIABLE.matcher(value).replaceAll(m -> java.util.regex.Matcher.quoteReplacement(Objects.toString(values.get(m.group(1)), "")));
    }

    /**
     * Markdown rút gọn của trình soạn mẫu sang văn bản thuần cho email: bỏ dấu **đậm** / *nghiêng*, liên kết thành "chữ (địa chỉ)",
     * bỏ dấu trích dẫn, khối nổi bật "!! " thụt vào, khung cảnh báo "!> " thành "Lưu ý: ". Danh sách "- " và "---" giữ nguyên.
     */
    static String plainText(String markdown) {
        StringBuilder out = new StringBuilder();
        for (String line : markdown.split("\r?\n", -1)) {
            String l = line;
            if (l.startsWith("!! ")) l = "    " + l.substring(3);
            else if (l.startsWith("!> ")) l = "Lưu ý: " + l.substring(3);
            else if (l.startsWith("> ")) l = l.substring(2);
            l = l.replaceAll("\\[([^\\]]+)]\\((https?://[^)\\s]+)\\)", "$1 ($2)")
                    .replaceAll("\\*\\*(.+?)\\*\\*", "$1")
                    .replaceAll("(?<![*\\w])\\*(?!\\s)(.+?)(?<!\\s)\\*(?![*\\w])", "$1");
            out.append(l).append('\n');
        }
        return out.toString().stripTrailing();
    }
    private static String render(String value, Map<String, String> samples) {
        return VARIABLE.matcher(value).replaceAll(m -> java.util.regex.Matcher.quoteReplacement(samples.get(m.group(1))));
    }
}
