package com.example.aimindmap.modelsettings;

import com.example.aimindmap.ai.*;
import com.fasterxml.jackson.databind.*;
import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;
import org.slf4j.*;
import org.springframework.ai.chat.model.*;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.chat.metadata.Usage;
import org.springframework.ai.openai.*;
import org.springframework.ai.openai.api.OpenAiApi;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;

@Service
public class ModelRoutingService {
    private static final Logger log=LoggerFactory.getLogger(ModelRoutingService.class);
    private final UserModelSettingsService settings;
    private final ModelUsageService usage;
    private final ObjectMapper mapper;
    private final AiProperties system;
    public ModelRoutingService(UserModelSettingsService settings,ModelUsageService usage,ObjectMapper mapper,AiProperties system) { this.settings=settings;this.usage=usage;this.mapper=mapper;this.system=system; }
    public String model(long userId,String fallback) { return settings.find(userId).filter(UserModelSettingsService.Stored::enabled).map(UserModelSettingsService.Stored::model).orElse(fallback); }
    public String provider(long userId,String fallback) { return settings.find(userId).filter(UserModelSettingsService.Stored::enabled).map(s->"openai-compatible").orElse(fallback); }
    public AiGateway gateway(long userId,AiGateway fallback,String operation) {
        var selected=settings.active(userId).orElse(null);
        return gateway(userId,fallback,selected,operation);
    }
    AiGateway gateway(long userId,AiGateway fallback,UserModelSettingsService.Connection selected,String operation) {
        return new AiGateway() {
            private final AtomicReference<JsonNode> tokens=new AtomicReference<>();
            private final AiGateway target=selected==null?fallback:new PersonalAiGateway(selected,mapper,tokens::set);
            public boolean configured(){return target.configured();}
            public String model(){return target.model();}
            public String provider(){return target.provider();}
            private <T>T invoke(Supplier<T> call){
                long started=System.nanoTime();tokens.set(null);boolean success=false;
                try {T result=call.get();success=true;return result;}
                finally {JsonNode u=tokens.get();record(userId,model(),operation,success,number(u,"prompt_tokens"),number(u,"completion_tokens"),(System.nanoTime()-started)/1_000_000,selected);}
            }
            public <T>T completeJson(AiJsonRequest request,Class<T> type){return completeJsonForResult(request,type).value();}
            public <T>AiJsonResult<T> completeJsonForResult(AiJsonRequest request,Class<T> type){return invoke(()->{
                var result=target.completeJsonForResult(request,type);
                if(selected==null&&result.usage()!=null&&result.usage().totalTokens()>0){var u=mapper.createObjectNode();u.put("prompt_tokens",result.usage().promptTokens());u.put("completion_tokens",result.usage().completionTokens());tokens.set(u);}
                return result;
            });}
            public String completeChat(AiChatRequest request){return invoke(()->target.completeChat(request));}
            public void streamChat(AiChatRequest request,java.util.function.Consumer<String> onDelta){invoke(()->{target.streamChat(request,onDelta);return null;});}
        };
    }
    public ChatModel chatModel(long userId,ChatModel fallback,String operation) {
        var selected=settings.active(userId).orElse(null);
        if(selected==null && !system.enabled()) throw AiGatewayException.notConfigured();
        ChatModel target=selected==null?fallback:OpenAiChatModel.builder().openAiApi(OpenAiApi.builder()
                .baseUrl(selected.baseUrl()).completionsPath("/chat/completions").apiKey(selected.apiKey())
                .restClientBuilder(org.springframework.web.client.RestClient.builder().requestFactory(new org.springframework.http.client.JdkClientHttpRequestFactory(
                    java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(10)).followRedirects(java.net.http.HttpClient.Redirect.NEVER).build())))
                .webClientBuilder(org.springframework.web.reactive.function.client.WebClient.builder().clientConnector(new org.springframework.http.client.reactive.JdkClientHttpConnector(
                    java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(10)).followRedirects(java.net.http.HttpClient.Redirect.NEVER).build())))
                .build())
                .defaultOptions(OpenAiChatOptions.builder().model(selected.model()).build()).build();
        String model=selected==null?system.getModel():selected.model();
        return new ChatModel(){
            public org.springframework.ai.chat.prompt.ChatOptions getDefaultOptions(){return target.getDefaultOptions();}
            private Prompt resolved(Prompt prompt){
                if(selected==null)return prompt;
                OpenAiChatOptions options=prompt.getOptions() instanceof OpenAiChatOptions existing?existing.copy():OpenAiChatOptions.builder().build();
                options.setModel(selected.model());
                return new Prompt(prompt.getInstructions(),options);
            }
            public ChatResponse call(Prompt prompt){
                long started=System.nanoTime();ChatResponse result=null;boolean success=false;
                try{result=target.call(resolved(prompt));success=true;return result;}
                catch(RuntimeException e){if(selected!=null)throw new AiGatewayException("AI_CALL_FAILED","个人模型请求失败，请检查接口、密钥、模型名称和额度");throw e;}
                finally{Usage u=result==null?null:result.getMetadata().getUsage();record(userId,model,operation,success,input(u),output(u),(System.nanoTime()-started)/1_000_000,selected);}
            }
            public Flux<ChatResponse> stream(Prompt prompt){return Flux.defer(()->{
                long started=System.nanoTime();AtomicReference<Usage> tokens=new AtomicReference<>();
                return target.stream(resolved(prompt)).doOnNext(r->{Usage u=r.getMetadata().getUsage();if(input(u)!=null)tokens.set(u);})
                    .onErrorMap(e->selected==null?e:new AiGatewayException("AI_CALL_FAILED","个人模型请求失败，请检查接口、密钥、模型名称和额度"))
                    .doFinally(signal->{Usage u=tokens.get();record(userId,model,operation,signal==reactor.core.publisher.SignalType.ON_COMPLETE,input(u),output(u),(System.nanoTime()-started)/1_000_000,selected);});
            });}
        };
    }
    public ModelSettingsDtos.TestResult test(long userId,ModelSettingsDtos.SaveRequest request){
        var connection=settings.forTest(userId,request);long started=System.nanoTime();
        AiGateway client=gateway(userId,null,connection,"connection_test");
        try{client.completeChat(new AiChatRequest("Reply with OK.",java.util.List.of(new AiChatMessage("user","ping")),128,0));return new ModelSettingsDtos.TestResult(true,"连接成功，模型已返回有效文本。测试消耗的用量已记录。",(System.nanoTime()-started)/1_000_000);}
        catch(AiGatewayException e){return new ModelSettingsDtos.TestResult(false,e.getMessage(),(System.nanoTime()-started)/1_000_000);}
    }
    private static Long number(JsonNode u,String key){return u!=null&&u.path(key).isIntegralNumber()&&u.path(key).canConvertToLong()&&u.path(key).asLong()>=0?u.path(key).asLong():null;}
    private static Long input(Usage u){return u==null||u.getPromptTokens()==null||u.getTotalTokens()==null||u.getTotalTokens()==0?null:Math.max(0,u.getPromptTokens().longValue());}
    private static Long output(Usage u){return input(u)==null||u.getCompletionTokens()==null?null:Math.max(0,u.getCompletionTokens().longValue());}
    private void record(long userId,String model,String operation,boolean success,Long input,Long output,long elapsed,UserModelSettingsService.Connection c){
        try{usage.record(userId,model,operation,success,input,output,elapsed,c==null?null:c.inputPrice(),c==null?null:c.outputPrice());}
        catch(Exception e){log.error("模型用量记录失败 userId={} operation={} errorType={}",userId,operation,e.getClass().getSimpleName());}
    }
}
