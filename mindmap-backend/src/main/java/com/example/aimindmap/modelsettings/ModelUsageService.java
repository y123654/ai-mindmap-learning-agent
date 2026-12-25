package com.example.aimindmap.modelsettings;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.*;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import static com.example.aimindmap.modelsettings.ModelSettingsDtos.*;

@Service
public class ModelUsageService {
    private final JdbcTemplate jdbc;
    public ModelUsageService(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void record(long userId, String model, String operation, boolean success, Long input, Long output,
            long elapsed, BigDecimal inputPrice, BigDecimal outputPrice) {
        BigDecimal cost=cost(input,output,inputPrice,outputPrice);
        jdbc.update("INSERT INTO model_usage_events(user_id,model_name,operation,outcome,input_tokens,output_tokens,elapsed_ms,estimated_cost) VALUES(?,?,?,?,?,?,?,?)",
                userId,model,operation,success?"SUCCESS":"FAILURE",input,output,Math.max(0,elapsed),cost);
    }
    public static BigDecimal cost(Long input, Long output, BigDecimal inputPrice, BigDecimal outputPrice) {
        if(input==null || output==null || inputPrice==null || outputPrice==null) return null;
        return inputPrice.multiply(BigDecimal.valueOf(input)).add(outputPrice.multiply(BigDecimal.valueOf(output))).divide(BigDecimal.valueOf(1_000_000),8,RoundingMode.HALF_UP);
    }
    @Transactional(readOnly=true)
    public UsageResponse get(long userId, int days) {
        int range=Math.max(1,Math.min(90,days));
        // Calendar days in UTC, explicitly displayed by the UI.
        Instant since=LocalDate.now(ZoneOffset.UTC).minusDays(range-1).atStartOfDay(ZoneOffset.UTC).toInstant();
        UsageTotals totals=jdbc.queryForObject("""
          SELECT COUNT(*) calls, COUNT(*) FILTER(WHERE outcome='SUCCESS') successes,
          COUNT(*) FILTER(WHERE outcome='FAILURE') failures, COALESCE(SUM(input_tokens),0) inputs,
          COALESCE(SUM(output_tokens),0) outputs, COUNT(*) FILTER(WHERE input_tokens IS NULL OR output_tokens IS NULL) unknowns,
          COALESCE(SUM(estimated_cost),0) cost, COUNT(*) FILTER(WHERE estimated_cost IS NULL) unpriced,
          COALESCE(ROUND(AVG(elapsed_ms)),0) latency FROM model_usage_events WHERE user_id=? AND created_at>=?
          """,(rs,n)->new UsageTotals(rs.getLong("calls"),rs.getLong("successes"),rs.getLong("failures"),rs.getLong("inputs"),rs.getLong("outputs"),rs.getLong("unknowns"),rs.getBigDecimal("cost"),rs.getLong("unpriced"),rs.getLong("latency")),userId,Timestamp.from(since));
        List<UsageDay> daily=jdbc.query("SELECT (created_at AT TIME ZONE 'UTC')::date usage_day, COUNT(*) calls, COALESCE(SUM(COALESCE(input_tokens,0)+COALESCE(output_tokens,0)),0) tokens FROM model_usage_events WHERE user_id=? AND created_at>=? GROUP BY usage_day ORDER BY usage_day",
                (rs,n)->new UsageDay(rs.getString("usage_day"),rs.getLong("calls"),rs.getLong("tokens")),userId,Timestamp.from(since));
        List<UsageRow> recent=jdbc.query("SELECT * FROM model_usage_events WHERE user_id=? AND created_at>=? ORDER BY created_at DESC,id DESC LIMIT 50",
                (rs,n)->new UsageRow(rs.getLong("id"),rs.getString("model_name"),rs.getString("operation"),rs.getString("outcome"),rs.getObject("input_tokens",Long.class),rs.getObject("output_tokens",Long.class),rs.getLong("elapsed_ms"),rs.getBigDecimal("estimated_cost"),rs.getTimestamp("created_at").toInstant()),userId,Timestamp.from(since));
        return new UsageResponse(range,totals,daily,recent);
    }
}
