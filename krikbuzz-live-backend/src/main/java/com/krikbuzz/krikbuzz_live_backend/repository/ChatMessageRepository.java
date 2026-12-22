package com.krikbuzz.krikbuzz_live_backend.repository;


import com.krikbuzz.krikbuzz_live_backend.entity.ChatMessage;
import com.krikbuzz.krikbuzz_live_backend.enums.ModerationVerdict;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    /** Last 50 accepted messages, newest first. Reverse them in the service. */
    @EntityGraph(attributePaths = "user")
    List<ChatMessage> findTop50ByMatchIdAndVerdictOrderByIdDesc(String matchId, ModerationVerdict verdict);
}