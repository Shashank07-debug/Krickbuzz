package com.krikbuzz.krikbuzz_live_backend.load;

import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;

public class WsLoadTest {
    static final Pattern BALL = Pattern.compile("\"type\":\"ball\",\"seq\":(\\d+)");
    static final HttpClient HTTP = HttpClient.newHttpClient();

    static class Client implements WebSocket.Listener {
        final List<Long> seqs = new CopyOnWriteArrayList<>();
        final Map<Long, Long> at = new ConcurrentHashMap<>();
        final StringBuilder buf = new StringBuilder();
        WebSocket ws;

        public CompletionStage<?> onText(WebSocket w, CharSequence data, boolean last) {
            buf.append(data);
            if (last) {
                Matcher m = BALL.matcher(buf);
                if (m.find()) {
                    long seq = Long.parseLong(m.group(1));
                    seqs.add(seq);
                    at.put(seq, System.nanoTime());
                }
                buf.setLength(0);
            }
            w.request(1);
            return null;
        }
    }

    static Client connect(String base, long since) {
        Client c = new Client();
        String url = base.replaceFirst("^http", "ws") + "/ws?matchId=demo&since=" + since;
        c.ws = HTTP.newWebSocketBuilder().buildAsync(URI.create(url), c).join();
        return c;
    }

    static boolean inOrder(List<Long> seqs, long since) {
        for (int i = 0; i < seqs.size(); i++) {
            if (seqs.get(i) != since + 1 + i) return false;
        }
        return !seqs.isEmpty();
    }

    public static void main(String[] args) throws Exception {
        String base = args.length > 0 ? args[0] : "http://localhost:8087";
        var request = HttpRequest.newBuilder(URI.create(base + "/api/matches/demo")).build();
        String match = HTTP.send(request, HttpResponse.BodyHandlers.ofString()).body();
        Matcher m = Pattern.compile("\"lastSeq\":(\\d+)").matcher(match);
        if (!m.find()) throw new IllegalStateException("No lastSeq: " + match);
        long since = Long.parseLong(m.group(1));

        List<Client> clients = new ArrayList<>();
        for (int i = 0; i < 50; i++) clients.add(connect(base, since));
        Client flaky = connect(base, since);
        System.out.println("Connected, running for 30 seconds...");

        Thread.sleep(10_000);
        flaky.ws.abort();
        Thread.sleep(500);
        List<Long> combined = new ArrayList<>(flaky.seqs);
        long resume = combined.isEmpty() ? since : combined.get(combined.size() - 1);
        Thread.sleep(10_000);
        Client again = connect(base, resume);
        Thread.sleep(10_000);
        combined.addAll(again.seqs);

        boolean ordered = clients.stream().allMatch(c -> inOrder(c.seqs, since));
        int fewest = clients.stream().mapToInt(c -> c.seqs.size()).min().orElse(0);
        double worst = 0;
        for (long seq : clients.get(0).seqs) {
            if (seq <= since + 2) continue;
            var times = clients.stream().map(c -> c.at.get(seq)).filter(Objects::nonNull).toList();
            if (times.size() < 50) continue;
            long spread = Collections.max(times) - Collections.min(times);
            worst = Math.max(worst, spread / 1_000_000.0);
        }

        System.out.println("All 50 in order, no gaps: " + ordered);
        System.out.println("Fewest balls on one client: " + fewest + " (expect about 14)");
        System.out.printf("Worst gap between first and last client: %.0f ms%n", worst);
        System.out.println("Reconnect replay correct: " + inOrder(combined, since));
        System.exit(0);
    }
}