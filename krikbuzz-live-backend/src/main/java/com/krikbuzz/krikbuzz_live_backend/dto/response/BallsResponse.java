package com.krikbuzz.krikbuzz_live_backend.dto.response;

import com.krikbuzz.krikbuzz_live_backend.dto.ws.BallMessage;

import java.util.List;

public record BallsResponse(List<BallMessage> balls) {
}
