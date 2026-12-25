package com.example.aimindmap.modelsettings;

import static org.assertj.core.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.util.Base64;

class ModelKeyCipherTest {
    private final ModelKeyCipher cipher=new ModelKeyCipher(Base64.getEncoder().encodeToString(new byte[32]));
    @Test void encryptsWithFreshNonceAndDecryptsForOwner(){
        String one=cipher.encrypt(1,"sk-private-test-value"),two=cipher.encrypt(1,"sk-private-test-value");
        assertThat(one).isNotEqualTo(two).doesNotContain("sk-private");
        assertThat(cipher.decrypt(1,one)).isEqualTo("sk-private-test-value");
    }
    @Test void ciphertextCannotBeReadUnderAnotherAccount(){
        String value=cipher.encrypt(1,"sk-secret");
        assertThatThrownBy(()->cipher.decrypt(2,value)).hasMessageContaining("无法读取");
    }
    @Test void refusesWritesWithoutMasterKey(){
        ModelKeyCipher missing=new ModelKeyCipher("");
        assertThat(missing.ready()).isFalse();
        assertThatThrownBy(()->missing.encrypt(1,"secret")).hasMessageContaining("加密");
    }
    @Test void rejectsMalformedMasterKey(){assertThatThrownBy(()->new ModelKeyCipher("bad")).isInstanceOf(IllegalStateException.class);}
}
