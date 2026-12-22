package com.krikbuzz.krikbuzz_live_backend;

import org.springframework.boot.SpringApplication;

public class TestKrikbuzzLiveBackendApplication {

	public static void main(String[] args) {
		SpringApplication.from(KrikbuzzLiveBackendApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
