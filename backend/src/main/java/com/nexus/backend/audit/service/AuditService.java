package com.nexus.backend.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ghi nhật ký audit.audit_log (S-02, SCRUM-514). Chủ file: S-02.
 *
 * BẢN TẠM do S-01 tạo để chốt chữ ký: chỉ ghi log ứng dụng, chưa ghi DB. S-02 thay phần thân bằng INSERT vào
 * audit.audit_log (V24), GIỮ NGUYÊN chữ ký và package để nơi gọi không phải sửa.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    /**
     * Ghi một dòng audit trong transaction của người gọi (MANDATORY: không có transaction thì lỗi,
     * để thay đổi dữ liệu và audit luôn cùng commit hoặc cùng rollback).
     *
     * @param actorId    user thực hiện (null nếu do hệ thống)
     * @param action     mã hành động, vd STAFF_GROUPS_CHANGED, PRODUCT_REJECTED (xem API_LIST_FULL_v0.6.md, Admin Audit Log)
     * @param targetType loại đối tượng, vd USER, PRODUCT, AUCTION, TASK
     * @param targetId   mã công khai của đối tượng, vd USR-007
     * @param reason     lý do (có thể null)
     * @param evidence   dữ liệu chứng cứ, lưu JSONB (có thể null)
     * @param beforeData trạng thái trước, lưu JSONB (có thể null)
     * @param afterData  trạng thái sau, lưu JSONB (có thể null)
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void log(Long actorId, String action, String targetType, String targetId, String reason,
                    Object evidence, Object beforeData, Object afterData) {
        // TODO(S-02, SCRUM-514): INSERT vào audit.audit_log.
        log.info("AUDIT (tạm, chưa lưu DB) actor={} action={} target={}:{} reason={} before={} after={}",
                actorId, action, targetType, targetId, reason, beforeData, afterData);
    }
}
