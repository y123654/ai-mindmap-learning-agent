package com.example.aimindmap.modelsettings;

import com.example.aimindmap.common.error.ApiException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Standard AES-256-GCM; the master key stays outside the database. */
@Component
public class ModelKeyCipher {
    private final SecretKeySpec key;
    private final SecureRandom random = new SecureRandom();
    public ModelKeyCipher(@Value("${app.model-settings.encryption-key:}") String encodedKey) {
        if (encodedKey == null || encodedKey.isBlank()) { key = null; return; }
        try {
            byte[] bytes = Base64.getDecoder().decode(encodedKey.trim());
            if (bytes.length != 32) throw new IllegalArgumentException();
            key = new SecretKeySpec(bytes, "AES");
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("MODEL_SETTINGS_ENCRYPTION_KEY 必须是 Base64 编码的 32 字节密钥");
        }
    }
    public boolean ready() { return key != null; }
    public String encrypt(long userId, String secret) {
        requireKey();
        try {
            byte[] nonce = new byte[12]; random.nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
            cipher.updateAAD(Long.toString(userId).getBytes(StandardCharsets.UTF_8));
            byte[] ciphertext = cipher.doFinal(secret.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(nonce.length + ciphertext.length).put(nonce).put(ciphertext).array());
        } catch (Exception e) { throw new IllegalStateException("模型密钥加密失败"); }
    }
    public String decrypt(long userId, String encrypted) {
        requireKey();
        try {
            ByteBuffer buffer = ByteBuffer.wrap(Base64.getDecoder().decode(encrypted));
            byte[] nonce = new byte[12]; buffer.get(nonce);
            byte[] ciphertext = new byte[buffer.remaining()]; buffer.get(ciphertext);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, nonce));
            cipher.updateAAD(Long.toString(userId).getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception e) { throw ApiException.badRequest("MODEL_KEY_UNAVAILABLE", "无法读取已保存的密钥，请联系管理员检查加密配置，或重新填写 API Key"); }
    }
    private void requireKey() {
        if (key == null) throw ApiException.badRequest("MODEL_ENCRYPTION_NOT_CONFIGURED", "管理员尚未配置模型密钥加密，请设置 MODEL_SETTINGS_ENCRYPTION_KEY 后重启后端");
    }
}
