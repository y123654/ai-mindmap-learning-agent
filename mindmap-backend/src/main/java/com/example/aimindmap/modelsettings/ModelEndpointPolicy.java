package com.example.aimindmap.modelsettings;

import com.example.aimindmap.common.error.ApiException;
import java.net.InetAddress;
import java.net.URI;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class ModelEndpointPolicy {
    private final boolean allowPrivate;
    public ModelEndpointPolicy(@Value("${app.model-settings.allow-private-network:false}") boolean allowPrivate) { this.allowPrivate = allowPrivate; }
    public String normalize(String value) {
        try {
            URI uri = URI.create(value.trim());
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if ((!"https".equals(scheme) && !(allowPrivate && "http".equals(scheme))) || uri.getHost() == null
                    || uri.getUserInfo() != null || uri.getRawQuery() != null || uri.getFragment() != null
                    || (uri.getPort() != -1 && (uri.getPort() < 1 || uri.getPort() > 65535))) throw new IllegalArgumentException();
            String path = uri.getPath() == null ? "" : uri.getPath().replaceAll("/+$", "");
            if (path.contains("..") || path.contains("%") || !path.equals(uri.getRawPath() == null ? "" : uri.getRawPath().replaceAll("/+$", ""))) throw new IllegalArgumentException();
            if (path.endsWith("/chat/completions")) path = path.substring(0, path.length() - 17);
            if (path.isEmpty()) path = "/v1";
            return new URI(scheme, null, uri.getHost().toLowerCase(Locale.ROOT), uri.getPort(), path, null, null).toString();
        } catch (Exception e) { throw ApiException.badRequest("INVALID_MODEL_URL", "请输入 HTTPS API 根地址，例如 https://api.openai.com/v1；地址不能包含账号、查询参数或片段"); }
    }
    public String validate(String value) {
        String normalized = normalize(value);
        if (allowPrivate) return normalized;
        try {
            String host = URI.create(normalized).getHost();
            for (InetAddress address : InetAddress.getAllByName(host)) {
                byte[] bytes = address.getAddress();
                boolean reservedV4 = bytes.length == 4 && ((bytes[0] & 255) == 0 || (bytes[0] & 255) >= 224
                    || ((bytes[0] & 255) == 100 && (bytes[1] & 255) >= 64 && (bytes[1] & 255) <= 127)
                    || ((bytes[0] & 255) == 198 && ((bytes[1] & 255) == 18 || (bytes[1] & 255) == 19)));
                boolean reservedV6 = bytes.length == 16 && ((bytes[0] & 0xfe) == 0xfc || (bytes[0] & 255) != 0x20 && (bytes[0] & 255) != 0x30);
                if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                    || address.isSiteLocalAddress() || address.isMulticastAddress() || reservedV4 || reservedV6) throw new IllegalArgumentException();
            }
            return normalized;
        } catch (Exception e) { throw ApiException.badRequest("MODEL_HOST_NOT_ALLOWED", "API 地址无法解析或指向内网。默认仅允许公网 HTTPS 服务；本地模型需由管理员开启内网访问"); }
    }
}
