package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.task.repository.StaffTaskRepository;
import java.util.List;

/** Số task theo từng hàng người gọi được xem. */
public record TaskSummaryResponse(@JsonProperty("queues") List<QueueSummary> queues) {

    public record QueueSummary(
            @JsonProperty("queue") String queue,
            @JsonProperty("open") long open,
            @JsonProperty("in_progress") long inProgress,
            @JsonProperty("mine") long mine,
            /** Task đang xử lý cần Admin để mắt: hết lease, hoặc không có thao tác quá app.task idle-alert-after */
            @JsonProperty("stale") long stale) {
    }

    public static TaskSummaryResponse of(List<StaffTaskRepository.QueueCount> counts) {
        return new TaskSummaryResponse(counts.stream()
                .map(c -> new QueueSummary(c.queue(), c.open(), c.inProgress(), c.mine(), c.stale()))
                .toList());
    }
}
