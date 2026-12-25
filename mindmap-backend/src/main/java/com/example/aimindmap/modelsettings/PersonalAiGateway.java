package com.example.aimindmap.modelsettings;

import com.example.aimindmap.ai.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.function.Consumer;

/** A request-scoped client: never mutate the system singleton or another user's credentials. */
final class PersonalAiGateway implements AiGateway {
    private final UserModelSettingsService.Connection connection;
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final Consumer<JsonNode> onUsage;
    PersonalAiGateway(UserModelSettingsService.Connection connection,ObjectMapper mapper, Consumer<JsonNode> onUsage) {
        this.connection=connection;this.mapper=mapper;this.onUsage=onUsage;
        this.http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NEVER).build();
    }
    public boolean configured() { return true; }
    public String provider() { return "openai-compatible"; }
    public String model() { return connection.model(); }
    public <T> T completeJson(AiJsonRequest request,Class<T> type) { return completeJsonForResult(request,type).value(); }
    public <T> AiJsonResult<T> completeJsonForResult(AiJsonRequest request,Class<T> type) {
        long start=System.nanoTime();
        JsonNode root=call(new AiChatRequest(request.systemPrompt(),List.of(new AiChatMessage("user",request.userPrompt())),request.maxOutputTokens(),request.temperature()),request.requireJson());
        try {
            String content=content(root);
            T result=mapper.readValue(AiJsonExtractor.extract(content),type);
            JsonNode u=root.path("usage");
            return new AiJsonResult<>(result,new AiUsage(u.path("prompt_tokens").asInt(0),u.path("completion_tokens").asInt(0),u.path("total_tokens").asInt(0)),(System.nanoTime()-start)/1_000_000);
        } catch(AiGatewayException e) { throw e; }
        catch(Exception e) { throw new AiGatewayException("AI_JSON_PARSE_FAILED","模型返回的 JSON 不符合预期，请更换模型或重试"); }
    }
    public String completeChat(AiChatRequest request) { return content(call(request,false)); }
    public void streamChat(AiChatRequest request,Consumer<String> onDelta) {
        // This legacy gateway method is not the assistant stream path; the latter uses the metered Spring AI ChatModel.
        onDelta.accept(completeChat(request));
    }
    private JsonNode call(AiChatRequest request,boolean json) {
        Map<String,Object> body=new LinkedHashMap<>();
        body.put("model",model());body.put("temperature",request.temperature());
        if(request.maxOutputTokens()>0)body.put("max_tokens",request.maxOutputTokens());
        List<Map<String,String>> messages=new ArrayList<>();
        if(request.systemPrompt()!=null&&!request.systemPrompt().isBlank())messages.add(Map.of("role","system","content",request.systemPrompt()));
        for(AiChatMessage m:request.messages())messages.add(Map.of("role",m.role(),"content",m.content()));
        body.put("messages",messages);
        if(json)body.put("response_format",Map.of("type","json_object"));
        try {
            HttpRequest outbound=HttpRequest.newBuilder(URI.create(connection.baseUrl()+"/chat/completions"))
                .timeout(Duration.ofSeconds(60)).header("Content-Type","application/json").header("Authorization","Bearer "+connection.apiKey())
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))).build();
            HttpResponse<String> response=http.send(outbound,HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()<200||response.statusCode()>=300)throw new AiGatewayException("AI_HTTP_"+response.statusCode(),"模型服务返回 HTTP "+response.statusCode()+"，请检查 API 地址、密钥、模型名称或额度");
            if(response.body().length()>2_000_000)throw new AiGatewayException("AI_RESPONSE_INVALID","模型响应过大");
            JsonNode root=mapper.readTree(response.body());
            onUsage.accept(root.path("usage"));
            if("length".equals(root.path("choices").path(0).path("finish_reason").asText()))throw new AiGatewayException("AI_OUTPUT_TRUNCATED","模型输出已被截断，请缩小任务后重试");
            return root;
        } catch(AiGatewayException e) { throw e; }
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new AiGatewayException("AI_CANCELLED","模型请求已取消");}
        catch(Exception e){throw new AiGatewayException("AI_CALL_FAILED","模型连接或响应异常，请检查配置后重试");}
    }
    private String content(JsonNode root) {
        JsonNode content=root.path("choices").path(0).path("message").path("content");
        if(!content.isTextual()||content.asText().isBlank())throw new AiGatewayException("AI_RESPONSE_EMPTY","模型没有返回有效文本");
        return content.asText();
    }
}
