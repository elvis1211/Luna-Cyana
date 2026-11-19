package com.nexus.backend.reputation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record ReputationResponse(List<Score> scores, List<History> history, PaginationResponse pagination) {
    public record Score(ReputationRole role, @JsonProperty("initial_score") BigDecimal initialScore,
                        BigDecimal score, @JsonProperty("updated_at") OffsetDateTime updatedAt) {}

    public record History(@JsonProperty("history_id") String historyId, ReputationRole role, int delta, String reason,
                          @JsonProperty("reference_type") String referenceType, @JsonProperty("reference_id") String referenceId,
                          @JsonProperty("score_before") BigDecimal scoreBefore, @JsonProperty("score_after") BigDecimal scoreAfter,
                          @JsonProperty("created_at") OffsetDateTime createdAt) {}
}
