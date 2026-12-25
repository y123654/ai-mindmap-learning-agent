package com.example.aimindmap.modelsettings;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.example.aimindmap.ai.*;
import com.example.aimindmap.common.error.ApiException;
import com.fasterxml.jackson.databind.*;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.openai.OpenAiChatOptions;

@EnabledIfEnvironmentVariable(named="MODEL_SETTINGS_DB_TEST",matches="true")
class ModelSettingsDatabaseTest {
    static JdbcTemplate jdbc;
    static HttpServer server;
    static String endpoint;
    static ObjectMapper mapper=new ObjectMapper().findAndRegisterModules();
    static List<String> authorizations=new CopyOnWriteArrayList<>();
    static List<JsonNode> requests=new CopyOnWriteArrayList<>();
    static volatile int responseStatus=200;
    static volatile boolean omitUsage=false;
    long userId;
    UserModelSettingsService settings;
    ModelRoutingService routing;
    ModelUsageService usage;

    @BeforeAll static void initialize() throws Exception {
        String url=System.getenv().getOrDefault("MODEL_SETTINGS_TEST_DB_URL","jdbc:postgresql://127.0.0.1:35432/aimindmap");
        DataSource source=new DriverManagerDataSource(url,"aimindmap","aimindmap-ux-local-only");
        Flyway.configure().dataSource(source).schemas("modelsettings_it").defaultSchema("modelsettings_it").load().migrate();
        jdbc=new JdbcTemplate(new DriverManagerDataSource(url+"?currentSchema=modelsettings_it","aimindmap","aimindmap-ux-local-only"));
        server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/custom/v3/chat/completions",exchange->{
            authorizations.add(exchange.getRequestHeaders().getFirst("Authorization"));
            JsonNode request=mapper.readTree(exchange.getRequestBody());requests.add(request);
            String content="{\"choices\":[{\"index\":0,\"message\":{\"role\":\"assistant\",\"content\":\"OK\"},\"finish_reason\":\"stop\"}]"+(omitUsage?"":",\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":2,\"total_tokens\":12}")+"}";
            if(request.path("stream").asBoolean()) {
                exchange.getResponseHeaders().set("Content-Type","text/event-stream");
                content="data: {\"id\":\"test\",\"object\":\"chat.completion.chunk\",\"choices\":[{\"index\":0,\"delta\":{\"role\":\"assistant\",\"content\":\"OK\"},\"finish_reason\":null}]}\n\n"
                    +"data: {\"id\":\"test\",\"object\":\"chat.completion.chunk\",\"choices\":[],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":2,\"total_tokens\":12}}\n\ndata: [DONE]\n\n";
            } else exchange.getResponseHeaders().set("Content-Type","application/json");
            byte[] bytes=content.getBytes(StandardCharsets.UTF_8);exchange.sendResponseHeaders(responseStatus,bytes.length);exchange.getResponseBody().write(bytes);exchange.close();
        });server.start();endpoint="http://127.0.0.1:"+server.getAddress().getPort()+"/custom/v3";
    }
    @BeforeEach void fixture(){
        authorizations.clear();requests.clear();responseStatus=200;omitUsage=false;
        userId=jdbc.queryForObject("INSERT INTO users(username,password_hash,major) VALUES(?,?,?) RETURNING id",Long.class,"model-test-"+UUID.randomUUID(),"unused","test");
        settings=new UserModelSettingsService(jdbc,new ModelKeyCipher(Base64.getEncoder().encodeToString(new byte[32])),new ModelEndpointPolicy(true),new AiProperties(),"embedding-system");
        usage=new ModelUsageService(jdbc);routing=new ModelRoutingService(settings,usage,mapper,new AiProperties());
    }
    @AfterEach void cleanup(){jdbc.update("DELETE FROM users WHERE id=?",userId);}
    @AfterAll static void stop(){if(server!=null)server.stop(0);}
    ModelSettingsDtos.SaveRequest config(String key,long version){return new ModelSettingsDtos.SaveRequest("Local test","OPENAI_COMPATIBLE",endpoint,"personal-model",key,true,new BigDecimal("2"),new BigDecimal("4"),version);}

    @Test void encryptedSettingsKeepBlankKeyAndRejectStaleVersions() throws Exception {
        var saved=settings.save(userId,config("sk-owner",0));
        String raw=jdbc.queryForObject("SELECT encrypted_key FROM user_model_settings WHERE user_id=?",String.class,userId);
        assertThat(raw).doesNotContain("sk-owner");
        assertThat(mapper.writeValueAsString(saved)).doesNotContain("sk-owner").contains("********");
        settings.save(userId,config("",1));
        assertThat(settings.active(userId).orElseThrow().apiKey()).isEqualTo("sk-owner");
        assertThatThrownBy(()->settings.save(userId,config("sk-new",1))).isInstanceOf(ApiException.class);
        assertThat(settings.get(userId+1).configured()).isFalse();
    }
    @Test void changedEndpointRequiresFreshKeyEvenWhenCalledDirectly(){
        settings.save(userId,config("sk-owner",0));
        var other=new ModelSettingsDtos.SaveRequest("Other","OPENAI_COMPATIBLE",endpoint+"/other","personal-model","",true,null,null,1);
        assertThatThrownBy(()->settings.save(userId,other)).hasMessageContaining("地址");
        assertThatThrownBy(()->settings.forTest(userId,other)).hasMessageContaining("新地址");
    }
    @Test void personalizedGatewayUsesExactPathAndRecordsActualUsage(){
        settings.save(userId,config("sk-owner",0));
        AiGateway client=routing.gateway(userId,mock(AiGateway.class),"connection_test");
        assertThat(client.completeChat(new AiChatRequest("test",List.of(new AiChatMessage("user","hello")),128,0))).isEqualTo("OK");
        assertThat(authorizations).containsExactly("Bearer sk-owner");
        assertThat(requests.get(0).path("model").asText()).isEqualTo("personal-model");
        var stats=usage.get(userId,30);
        assertThat(stats.totals().calls()).isEqualTo(1);
        assertThat(stats.totals().inputTokens()).isEqualTo(10);
        assertThat(stats.totals().outputTokens()).isEqualTo(2);
        assertThat(stats.totals().estimatedCost()).isEqualByComparingTo("0.000028");
        assertThat(stats.daily()).hasSize(1);assertThat(stats.recent()).hasSize(1);
        assertThat(usage.get(userId+1,30).totals().calls()).isZero();
    }
    @Test void absentUsageIsRecordedAsUnknown(){
        omitUsage=true;settings.save(userId,config("sk-owner",0));
        routing.gateway(userId,mock(AiGateway.class),"connection_test").completeChat(new AiChatRequest("test",List.of(new AiChatMessage("user","hello")),128,0));
        assertThat(usage.get(userId,30).totals().unknownUsageCalls()).isEqualTo(1);
        assertThat(usage.get(userId,30).recent().get(0).estimatedCost()).isNull();
    }
    @Test void apiFailureRecordedWithoutExposingProviderResponse(){
        responseStatus=401;settings.save(userId,config("sk-owner",0));
        assertThatThrownBy(()->routing.gateway(userId,mock(AiGateway.class),"connection_test").completeChat(new AiChatRequest("test",List.of(new AiChatMessage("user","hello")),128,0))).hasMessageContaining("401").hasMessageNotContaining("sk-owner");
        assertThat(usage.get(userId,30).totals().failures()).isEqualTo(1);
    }
    @Test void streamOverridesSystemModelAndMetersProviderUsage(){
        settings.save(userId,config("sk-owner",0));
        var options=OpenAiChatOptions.builder().model("system-model-must-not-leak").streamUsage(true).build();
        var responses=routing.chatModel(userId,mock(ChatModel.class),"assistant").stream(new Prompt("hello",options)).collectList().block(java.time.Duration.ofSeconds(10));
        assertThat(responses).isNotEmpty();
        assertThat(requests.get(0).path("model").asText()).isEqualTo("personal-model");
        org.awaitility.Awaitility.await().untilAsserted(()->assertThat(usage.get(userId,30).totals().inputTokens()).isEqualTo(10));
    }
    @Test void removeOnlyAffectsCurrentAccountAndKeepsUsageHistory(){
        settings.save(userId,config("sk-owner",0));
        usage.record(userId,"model","test",true,10L,2L,20,null,null);
        settings.delete(userId+1,1);
        assertThat(settings.get(userId).configured()).isTrue();
        settings.delete(userId,1);
        assertThat(settings.get(userId).configured()).isFalse();
        assertThat(usage.get(userId,30).totals().calls()).isEqualTo(1);
    }
}
