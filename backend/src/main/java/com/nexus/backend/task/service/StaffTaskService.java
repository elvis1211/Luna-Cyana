package com.nexus.backend.task.service;

import java.util.Collection;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hàng đợi task của Staff ops.staff_task (S-03, SCRUM-515). Chủ file: S-03.
 *
 * BẢN TẠM do S-01 tạo để chốt chữ ký: chưa có bảng task nên không thu hồi gì. S-03 thay phần thân,
 * GIỮ NGUYÊN chữ ký và package để nơi gọi không phải sửa.
 */
@Service
public class StaffTaskService {

    /**
     * Thu hồi về OPEN mọi task IN_PROGRESS đang giao cho assigneeId ở hàng đợi KHÔNG thuộc keepQueues
     * (hàng đợi = mã nhóm Staff). Gọi khi Admin đổi nhóm của Staff, trong transaction của người gọi.
     *
     * @param assigneeId user_id của Staff
     * @param keepQueues mã nhóm Staff vẫn giữ sau khi đổi; task ở các hàng này giữ nguyên
     * @return số task đã thu hồi
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int releaseByAssignee(Long assigneeId, Collection<String> keepQueues) {
        // TODO(S-03, SCRUM-515): UPDATE ops.staff_task -> OPEN, xoá assignee, ghi audit TASK_RELEASED.
        return 0;
    }
}
