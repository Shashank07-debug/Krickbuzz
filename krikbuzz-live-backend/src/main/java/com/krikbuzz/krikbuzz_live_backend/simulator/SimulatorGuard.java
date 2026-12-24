package com.krikbuzz.krikbuzz_live_backend.simulator;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import javax.sql.DataSource;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Only the instance that holds this Postgres lock may bowl balls. The lock goes away if the instance dies. */
@Component
public class SimulatorGuard {

    private static final Logger log = LoggerFactory.getLogger(SimulatorGuard.class);
    private static final long LOCK_KEY = 7_302_026_000_001L;
    private static final Duration RETRY_EVERY = Duration.ofSeconds(15);

    private final DataSource dataSource;
    private Connection lockConnection;
    private Instant nextAttempt = Instant.MIN;

    public SimulatorGuard(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public synchronized boolean isActive() {
        if (lockConnection != null) {
            try {
                if (lockConnection.isValid(1)) return true;
            } catch (SQLException ignored) {
                // fall through
            }
            log.error("Lost the simulator lock connection");
            closeQuietly();
        }
        Instant now = Instant.now();
        if (now.isBefore(nextAttempt)) return false;
        nextAttempt = now.plus(RETRY_EVERY);
        return tryTakeLock();
    }

    @PreDestroy
    public synchronized void release() {
        if (lockConnection == null) return;
        try (PreparedStatement ps = lockConnection.prepareStatement("select pg_advisory_unlock(?)")) {
            ps.setLong(1, LOCK_KEY);
            ps.execute();
        } catch (SQLException e) {
            log.warn("Could not release the simulator lock cleanly: {}", e.getMessage());
        }
        closeQuietly();
    }

    private boolean tryTakeLock() {
        Connection connection = null;
        boolean acquired = false;
        try {
            connection = dataSource.getConnection();
            try (PreparedStatement ps = connection.prepareStatement("select pg_try_advisory_lock(?)")) {
                ps.setLong(1, LOCK_KEY);
                try (ResultSet rs = ps.executeQuery()) {
                    acquired = rs.next() && rs.getBoolean(1);
                }
            }
            if (acquired) {
                lockConnection = connection;
                log.info("This instance now runs the simulator (lock taken)");
            } else {
                log.info("Another instance holds the simulator lock, so this one stays passive");
            }
        } catch (SQLException e) {
            log.warn("Could not check the simulator lock: {}", e.getMessage());
        } finally {
            if (!acquired && connection != null) {
                try {
                    connection.close();
                } catch (SQLException ignored) {
                    // nothing to do
                }
            }
        }
        return acquired;
    }

    private void closeQuietly() {
        try {
            lockConnection.close();
        } catch (SQLException ignored) {
            // the lock goes away with the session
        } finally {
            lockConnection = null;
        }
    }
}