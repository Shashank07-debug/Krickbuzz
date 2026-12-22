package com.krikbuzz.krikbuzz_live_backend.mapper;


import com.krikbuzz.krikbuzz_live_backend.dto.response.ScoreDto;
import com.krikbuzz.krikbuzz_live_backend.dto.ws.BallMessage;
import com.krikbuzz.krikbuzz_live_backend.entity.Ball;

public final class BallMapper {

    private BallMapper() {
    }

    public static BallMessage toMessage(Ball b) {
        return new BallMessage(
                BallMessage.TYPE,
                b.getSeq(),
                b.getMatchId(),
                b.getInnings(),
                b.getOverNo(),
                b.getBallInOver(),
                b.isLegal(),
                b.getRunsBat(),
                b.getExtras(),
                b.getExtraType() == null ? null : b.getExtraType().name(),
                b.isWicket(),
                b.getBatter(),
                b.getBowler(),
                ScoreDto.from(b.getScoreAfter()),
                b.getCommentary(),
                b.getCreatedAt());
    }
}
