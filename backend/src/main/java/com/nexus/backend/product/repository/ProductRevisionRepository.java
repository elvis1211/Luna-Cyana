package com.nexus.backend.product.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * SQL cho catalog.product_revision (V26): bản chỉnh sửa của sản phẩm đã duyệt (BR-MOD-02).
 * Chặn trùng bằng unique index uq_product_revision_one_pending (mỗi sản phẩm tối đa 1 bản đang chờ duyệt).
 */
@Repository
public class ProductRevisionRepository {

    /** Một bản sửa: payload JSON lưu các trường Seller gửi (categoryId, productName, price...). */
    public record RevisionRow(Long revisionId, Long productId, String status, String payloadJson,
                              OffsetDateTime submittedAt) {
    }

    private final JdbcTemplate jdbc;

    public ProductRevisionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Tạo bản sửa PENDING_REVIEW; rỗng nếu sản phẩm đã có một bản sửa đang chờ duyệt. */
    public Optional<Long> insertPending(Long productId, String payloadJson) {
        List<Long> ids = jdbc.query("""
                insert into catalog.product_revision (product_id, status, payload)
                values (?, 'PENDING_REVIEW', ?::jsonb)
                on conflict (product_id) where status = 'PENDING_REVIEW' do nothing
                returning revision_id
                """, (rs, i) -> rs.getLong(1), productId, payloadJson);
        return ids.stream().findFirst();
    }

    public Optional<RevisionRow> findById(Long revisionId) {
        return jdbc.query("""
                        select revision_id, product_id, status, payload::text, submitted_at
                        from catalog.product_revision where revision_id = ?""",
                (rs, i) -> new RevisionRow(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                        rs.getObject(5, OffsetDateTime.class)), revisionId)
                .stream().findFirst();
    }

    /** Staff duyệt bản sửa (S-05): đổi trạng thái, chỉ hiệu lực khi vẫn PENDING_REVIEW. */
    public int markApproved(Long revisionId) {
        return jdbc.update("update catalog.product_revision set status = 'APPROVED' where revision_id = ? and status = 'PENDING_REVIEW'", revisionId);
    }

    /** Staff từ chối bản sửa (S-05): bản đang bán giữ nguyên. */
    public int markRejected(Long revisionId) {
        return jdbc.update("update catalog.product_revision set status = 'REJECTED' where revision_id = ? and status = 'PENDING_REVIEW'", revisionId);
    }
}
