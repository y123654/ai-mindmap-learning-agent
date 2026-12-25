package com.example.aimindmap.modelsettings;

import com.example.aimindmap.auth.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import static com.example.aimindmap.modelsettings.ModelSettingsDtos.*;

@RestController
@Validated
@RequestMapping("/api/model-settings")
public class ModelSettingsController {
    private final UserModelSettingsService settings;
    private final ModelRoutingService routing;
    private final ModelUsageService usage;
    public ModelSettingsController(UserModelSettingsService settings,ModelRoutingService routing,ModelUsageService usage){this.settings=settings;this.routing=routing;this.usage=usage;}
    @GetMapping public SettingsResponse get(@AuthenticationPrincipal AuthUser user){return settings.get(user.userId());}
    @PutMapping public SettingsResponse save(@AuthenticationPrincipal AuthUser user,@Valid @RequestBody SaveRequest request){return settings.save(user.userId(),request);}
    @PostMapping("/test") public TestResult test(@AuthenticationPrincipal AuthUser user,@Valid @RequestBody SaveRequest request){return routing.test(user.userId(),request);}
    @DeleteMapping @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@AuthenticationPrincipal AuthUser user,@RequestParam @Min(0) long version){settings.delete(user.userId(),version);}
    @GetMapping("/usage") public UsageResponse usage(@AuthenticationPrincipal AuthUser user,@RequestParam(defaultValue="30") @Min(1) @Max(90) int days){return usage.get(user.userId(),days);}
}
