package com.krikbuzz.krikbuzz_live_backend.dto.request;


import com.krikbuzz.krikbuzz_live_backend.enums.SimEvent;
import jakarta.validation.constraints.NotNull;

/** { "action": "START" }  { "action": "PAUSE" }  { "action": "INJECT", "event": "WICKET" } */
public record SimulateRequest(@NotNull Action action, SimEvent event) {

    public enum Action { START, PAUSE, INJECT }
}