package com.krikbuzz.krikbuzz_live_backend.repository;

import com.krikbuzz.krikbuzz_live_backend.entity.Player;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PlayerRepository extends JpaRepository<Player, Long> {

    /** Playing XI only, in batting order. The simulator uses this. */
    @Query("select p from Player p where p.team = :team and p.inXi = true order by p.id")
    List<Player> findByTeamOrderByIdAsc(@Param("team") String team);

    List<Player> findByTeamInOrderByTeamAscIdAsc(Collection<String> teams);

    List<Player> findAllByOrderByTeamAscIdAsc();
}