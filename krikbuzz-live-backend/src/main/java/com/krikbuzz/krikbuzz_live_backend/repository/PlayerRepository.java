package com.krikbuzz.krikbuzz_live_backend.repository;


import com.krikbuzz.krikbuzz_live_backend.entity.Player;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlayerRepository extends JpaRepository<Player, Long> {
    List<Player> findByTeamOrderByIdAsc(String team);
    List<Player> findAllByOrderByTeamAscIdAsc();
}