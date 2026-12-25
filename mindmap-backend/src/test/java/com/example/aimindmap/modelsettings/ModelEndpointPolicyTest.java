package com.example.aimindmap.modelsettings;

import static org.assertj.core.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ModelEndpointPolicyTest {
    private final ModelEndpointPolicy policy=new ModelEndpointPolicy(false);
    @Test void normalizesCommonProviderAddresses(){
        assertThat(policy.normalize("https://api.openai.com/")).isEqualTo("https://api.openai.com/v1");
        assertThat(policy.normalize("https://api.openai.com/v1/")).isEqualTo("https://api.openai.com/v1");
        assertThat(policy.normalize("https://example.com/compatible-mode/v1/chat/completions")).isEqualTo("https://example.com/compatible-mode/v1");
    }
    @Test void rejectsCredentialsQueryAndNonHttps(){
        for(String url:new String[]{"http://example.com","https://user:pass@example.com","https://example.com?key=secret","https://example.com/#part","file:///etc/passwd","https://example.com/../v1"})
            assertThatThrownBy(()->policy.normalize(url)).as(url).isInstanceOf(RuntimeException.class);
    }
    @Test void rejectsLoopbackAndMetadataAddressesByDefault(){
        for(String url:new String[]{"https://127.0.0.1","https://169.254.169.254","https://10.0.0.2","https://[::1]","https://100.64.0.1"})
            assertThatThrownBy(()->policy.validate(url)).as(url).isInstanceOf(RuntimeException.class);
    }
    @Test void privateModelsRequireExplicitServerOptIn(){assertThat(new ModelEndpointPolicy(true).validate("http://127.0.0.1:11434/v1")).isEqualTo("http://127.0.0.1:11434/v1");}
}
