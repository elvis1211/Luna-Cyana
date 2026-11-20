package com.nexus.backend.staffops.common;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.ZoneOffset;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.jdbc.core.ColumnMapRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;

/**
 * JdbcTemplate riêng của các module Staff mới: queryForList / queryForMap trả cột timestamptz dưới dạng OffsetDateTime (UTC)
 * thay vì java.sql.Timestamp, để JSON ra chuỗi ISO giống các API khác. Dùng chung DataSource nên tham gia đúng transaction
 * của Spring. Không đăng ký thành bean JdbcTemplate để không đổi hành vi của code khác.
 */
@Component
public class OpsJdbc {

    private final JdbcTemplate template;

    public OpsJdbc(DataSource dataSource) {
        this.template = new JdbcTemplate(dataSource) {
            @Override
            protected RowMapper<Map<String, Object>> getColumnMapRowMapper() {
                return new ColumnMapRowMapper() {
                    @Override
                    protected Object getColumnValue(ResultSet rs, int index) throws SQLException {
                        Object value = super.getColumnValue(rs, index);
                        return value instanceof Timestamp ts ? ts.toInstant().atOffset(ZoneOffset.UTC) : value;
                    }
                };
            }
        };
    }

    public JdbcTemplate template() {
        return template;
    }
}
