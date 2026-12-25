package com.example.aimindmap.modelsettings;

import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ModelSettingsDtos {
    private ModelSettingsDtos() {}
    public record SaveRequest(
            @NotBlank @Size(max=80) String displayName,
            @NotBlank @Pattern(regexp="OPENAI_COMPATIBLE") String protocol,
            @NotBlank @Size(max=512) String baseUrl,
            @NotBlank @Size(max=128) String model,
            @Size(max=4096) @JsonProperty(access=JsonProperty.Access.WRITE_ONLY) String apiKey,
            boolean enabled,
            @DecimalMin("0") @DecimalMax("1000000") @Digits(integer=7, fraction=6) BigDecimal inputPrice,
            @DecimalMin("0") @DecimalMax("1000000") @Digits(integer=7, fraction=6) BigDecimal outputPrice,
            @Min(0) long version) {
        @Override public String toString() { return "SaveRequest[credentials redacted]"; }
    }
    public record SettingsResponse(boolean configured, String displayName, String protocol, String baseUrl,
            String model, String maskedApiKey, boolean enabled, BigDecimal inputPrice, BigDecimal outputPrice,
            long version, Instant updatedAt, boolean encryptionReady, String systemModel, String embeddingModel) {}
    public record TestResult(boolean success, String message, long elapsedMs) {}
    public record UsageTotals(long calls, long successes, long failures, long inputTokens, long outputTokens,
            long unknownUsageCalls, BigDecimal estimatedCost, long unpricedCalls, long averageLatencyMs) {}
    public record UsageDay(String date, long calls, long tokens) {}
    public record UsageRow(long id, String model, String operation, String outcome, Long inputTokens,
            Long outputTokens, long elapsedMs, BigDecimal estimatedCost, Instant createdAt) {}
    public record UsageResponse(int days, UsageTotals totals, List<UsageDay> daily, List<UsageRow> recent) {}
}
