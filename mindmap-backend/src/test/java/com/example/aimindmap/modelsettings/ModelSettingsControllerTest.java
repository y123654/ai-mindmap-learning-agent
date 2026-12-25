package com.example.aimindmap.modelsettings;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.example.aimindmap.auth.*;
import com.example.aimindmap.common.error.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import static com.example.aimindmap.modelsettings.ModelSettingsDtos.*;

@WebMvcTest(ModelSettingsController.class)
@TestPropertySource(properties="spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration")
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class,GlobalExceptionHandler.class})
class ModelSettingsControllerTest {
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @MockBean UserModelSettingsService settings;
    @MockBean ModelRoutingService routing;
    @MockBean ModelUsageService usage;
    String token(){UserEntity user=new UserEntity();ReflectionTestUtils.setField(user,"id",7L);user.setUsername("test");return "Bearer "+jwt.issue(user);}
    @Test void unauthenticatedUsersCannotReadSettings() throws Exception {mvc.perform(get("/api/model-settings")).andExpect(status().isUnauthorized());verifyNoInteractions(settings);}
    @Test void authenticatedReadUsesPrincipalOwnerAndOnlyReturnsMask() throws Exception {
        when(settings.get(7L)).thenReturn(new SettingsResponse(true,"test","OPENAI_COMPATIBLE","https://example.com/v1","model","********",true,null,null,1,null,true,"system","embedding"));
        mvc.perform(get("/api/model-settings").header("Authorization",token())).andExpect(status().isOk()).andExpect(jsonPath("$.maskedApiKey").value("********")).andExpect(jsonPath("$.apiKey").doesNotExist()).andExpect(jsonPath("$.encryptedKey").doesNotExist());
        verify(settings).get(7L);
    }
    @Test void rejectsUnsupportedProtocolBeforeSaving() throws Exception {
        mvc.perform(put("/api/model-settings").header("Authorization",token()).contentType("application/json").content("{\"displayName\":\"test\",\"protocol\":\"ANTHROPIC\",\"baseUrl\":\"https://example.com\",\"model\":\"m\",\"apiKey\":\"secret\",\"enabled\":true,\"version\":0}"))
            .andExpect(status().isBadRequest());verifyNoInteractions(settings);
    }
    @Test void rejectsInvalidUsageRangeAsBadRequest() throws Exception {
        mvc.perform(get("/api/model-settings/usage?days=0").header("Authorization",token())).andExpect(status().isBadRequest());verifyNoInteractions(usage);
    }
}
