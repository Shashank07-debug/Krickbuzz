package com.krikbuzz.krikbuzz_live_backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class KrikbuzzLiveBackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
