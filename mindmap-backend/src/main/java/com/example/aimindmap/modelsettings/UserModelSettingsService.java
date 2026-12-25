package com.example.aimindmap.modelsettings;

import com.example.aimindmap.ai.AiProperties;
import com.example.aimindmap.common.error.ApiException;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.example.aimindmap.modelsettings.ModelSettingsDtos.*;

@Service
public class UserModelSettingsService {
    public record Stored(long userId, String displayName, String protocol, String baseUrl, String model,
            String encryptedKey, boolean enabled, BigDecimal inputPrice, BigDecimal outputPrice, long version, Instant updatedAt) {
        @Override public String toString() { return "Stored[credentials redacted]"; }
    }
    public record Connection(String displayName, String baseUrl, String model, String apiKey, BigDecimal inputPrice, BigDecimal outputPrice) {
        @Override public String toString() { return "Connection[credentials redacted]"; }
    }
    private final JdbcTemplate jdbc;
    private final ModelKeyCipher cipher;
    private final ModelEndpointPolicy endpoints;
    private final AiProperties system;
    private final String embeddingModel;
    public UserModelSettingsService(JdbcTemplate jdbc, ModelKeyCipher cipher, ModelEndpointPolicy endpoints,
            AiProperties system, @Value("${app.qdrant.embedding-model:text-embedding-v3}") String embeddingModel) {
        this.jdbc=jdbc; this.cipher=cipher; this.endpoints=endpoints; this.system=system; this.embeddingModel=embeddingModel;
    }
    public Optional<Stored> find(long userId) {
        return jdbc.query("SELECT * FROM user_model_settings WHERE user_id = ?", (rs, n) -> map(rs), userId).stream().findFirst();
    }
    public SettingsResponse get(long userId) { return response(find(userId).orElse(null)); }
    @Transactional
    public SettingsResponse save(long userId, SaveRequest request) {
        Stored old=find(userId).orElse(null);
        if ((old == null ? 0 : old.version()) != request.version()) throw ApiException.conflict("模型设置已在其他页面更新，请重新加载后再保存");
        String url=endpoints.validate(request.baseUrl());
        if (!cipher.ready()) throw ApiException.badRequest("MODEL_ENCRYPTION_NOT_CONFIGURED", "请先配置 MODEL_SETTINGS_ENCRYPTION_KEY 后保存模型密钥");
        String encrypted;
        if (request.apiKey()==null || request.apiKey().isBlank()) {
            if (old==null) throw ApiException.badRequest("MODEL_KEY_REQUIRED", "首次保存请填写 API Key");
            if (!url.equals(old.baseUrl())) throw ApiException.badRequest("MODEL_KEY_REQUIRED", "API 地址已更改，请重新填写该服务的 API Key");
            encrypted=old.encryptedKey();
        } else {
            String key=validateKey(request.apiKey());
            encrypted=cipher.encrypt(userId, key);
        }
        int changed=jdbc.update("""
            INSERT INTO user_model_settings(user_id,display_name,protocol,base_url,model_name,encrypted_key,enabled,input_price,output_price)
            VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,
            protocol=EXCLUDED.protocol,base_url=EXCLUDED.base_url,model_name=EXCLUDED.model_name,encrypted_key=EXCLUDED.encrypted_key,
            enabled=EXCLUDED.enabled,input_price=EXCLUDED.input_price,output_price=EXCLUDED.output_price,
            version=user_model_settings.version+1,updated_at=NOW() WHERE user_model_settings.version=?
            """, userId, request.displayName().trim(), request.protocol(),url,request.model().trim(),encrypted,
                request.enabled(),request.inputPrice(),request.outputPrice(),request.version());
        if(changed!=1) throw ApiException.conflict("模型设置已更新，请重新加载");
        return get(userId);
    }
    @Transactional
    public void delete(long userId, long version) {
        if (jdbc.update("DELETE FROM user_model_settings WHERE user_id=? AND version=?",userId,version)!=1 && find(userId).isPresent())
            throw ApiException.conflict("模型设置已更新，请重新加载");
    }
    public Optional<Connection> active(long userId) {
        return find(userId).filter(Stored::enabled).map(s -> new Connection(s.displayName(),endpoints.validate(s.baseUrl()),s.model(),cipher.decrypt(userId,s.encryptedKey()),s.inputPrice(),s.outputPrice()));
    }
    public Connection forTest(long userId, SaveRequest request) {
        Stored old=find(userId).orElse(null);
        if (old!=null && old.version()!=request.version()) throw ApiException.conflict("模型设置已更新，请重新加载后再测试");
        String key=request.apiKey();
        if(key==null || key.isBlank()) {
            if(old==null) throw ApiException.badRequest("MODEL_KEY_REQUIRED","请先填写 API Key");
            String url=endpoints.normalize(request.baseUrl());
            if(!url.equals(old.baseUrl())) throw ApiException.badRequest("MODEL_KEY_REQUIRED","测试新地址时请重新填写对应的 API Key");
            key=cipher.decrypt(userId,old.encryptedKey());
        } else key=validateKey(key);
        return new Connection(request.displayName().trim(),endpoints.validate(request.baseUrl()),request.model().trim(),key,request.inputPrice(),request.outputPrice());
    }
    private String validateKey(String key) {
        String value=key.trim();
        if(value.matches("[*•]+") || value.chars().anyMatch(c -> c<32 || c==127)) throw ApiException.badRequest("INVALID_MODEL_KEY","请填写真实 API Key；保留原密钥时将输入框留空");
        return value;
    }
    private SettingsResponse response(Stored s) {
        if(s==null) return new SettingsResponse(false,"","OPENAI_COMPATIBLE","","","",false,null,null,0,null,cipher.ready(),system.getModel(),embeddingModel);
        return new SettingsResponse(true,s.displayName(),s.protocol(),s.baseUrl(),s.model(),"********",s.enabled(),s.inputPrice(),s.outputPrice(),s.version(),s.updatedAt(),cipher.ready(),system.getModel(),embeddingModel);
    }
    private Stored map(ResultSet rs) throws SQLException {
        return new Stored(rs.getLong("user_id"),rs.getString("display_name"),rs.getString("protocol"),rs.getString("base_url"),rs.getString("model_name"),rs.getString("encrypted_key"),rs.getBoolean("enabled"),rs.getBigDecimal("input_price"),rs.getBigDecimal("output_price"),rs.getLong("version"),rs.getTimestamp("updated_at").toInstant());
    }
}
