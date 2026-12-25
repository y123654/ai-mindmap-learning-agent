package com.example.aimindmap.modelsettings;

import static org.assertj.core.api.Assertions.*;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class ModelUsageServiceTest {
    @Test void pricesArePerMillionTokens(){assertThat(ModelUsageService.cost(1_000_000L,500_000L,new BigDecimal("2"),new BigDecimal("8"))).isEqualByComparingTo("6");}
    @Test void absentUsageOrPricesAreUnknownRatherThanFree(){
        assertThat(ModelUsageService.cost(null,0L,BigDecimal.ZERO,BigDecimal.ZERO)).isNull();
        assertThat(ModelUsageService.cost(100L,20L,null,BigDecimal.ONE)).isNull();
    }
    @Test void smallUsageRetainsPrecision(){assertThat(ModelUsageService.cost(1L,1L,BigDecimal.ONE,BigDecimal.ONE)).isEqualByComparingTo("0.000002");}
}
