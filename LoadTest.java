import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;

public class LoadTest {
    static final HttpClient HTTP = HttpClient.newHttpClient();
    static final Pattern SEQ = Pattern.compile("\"seq\":(\\d+)");

    static class Client implements WebSocket.Listener {
        final Map<Long, Long> seen = new ConcurrentHashMap<>();   // seq -> arrival ms
        final List<Long> order = Collections.synchronizedList(new ArrayList<>());
        final StringBuilder buf = new StringBuilder();
        volatile WebSocket ws;

        public CompletionStage<?> onText(WebSocket w, CharSequence data, boolean last) {
            buf.append(data);
            if (last) {
                String msg = buf.toString();
                buf.setLength(0);
                Matcher m = SEQ.matcher(msg);
                if (msg.contains("\"type\":\"ball\"") && m.find()) {
                    long seq = Long.parseLong(m.group(1));
                    seen.put(seq, System.currentTimeMillis());
                    order.add(seq);
                }
            }
            w.request(1);
            return null;
        }

        Client connect(String base, long since) {
            URI uri = URI.create(base.replaceFirst("^http", "ws") + "/ws?matchId=demo&since=" + since);
            ws = HTTP.newWebSocketBuilder().buildAsync(uri, this).join();
            return this;
        }
    }

    static long lastSeq(String base) throws Exception {
        String body = HTTP.send(HttpRequest.newBuilder(URI.create(base + "/api/matches/demo")).build(),
                HttpResponse.BodyHandlers.ofString()).body();
        Matcher m = Pattern.compile("\"lastSeq\":(\\d+)").matcher(body);
        if (!m.find()) throw new IllegalStateException("No lastSeq in: " + body);
        return Long.parseLong(m.group(1));
    }

    static boolean consecutive(List<Long> s) {
        synchronized (s) {
            for (int i = 1; i < s.size(); i++) if (s.get(i) != s.get(i - 1) + 1) return false;
            return !s.isEmpty();
        }
    }

    public static void main(String[] args) throws Exception {
        String base = args[0].replaceAll("/+$", "");
        long since = lastSeq(base);
        List<Client> clients = new ArrayList<>();
        for (int i = 0; i < 50; i++) clients.add(new Client().connect(base, since));
        long from = lastSeq(base) + 1;            // count only balls sent after everyone connected
        Thread.sleep(30_000);
        long to = lastSeq(base) - 1;              // skip a ball that may still be in flight

        long worst = 0, missing = 0;
        for (long seq = from; seq <= to; seq++) {
            long min = Long.MAX_VALUE, max = 0;
            for (Client c : clients) {
                Long t = c.seen.get(seq);
                if (t == null) { missing++; continue; }
                min = Math.min(min, t);
                max = Math.max(max, t);
            }
            if (max > 0) worst = Math.max(worst, max - min);
        }
        System.out.println("Balls checked: " + Math.max(0, to - from + 1) + ", missed deliveries: " + missing
                + ", worst spread between clients: " + worst + " ms");
        System.out.println("All clients in order with no gaps: "
                + clients.stream().allMatch(c -> consecutive(c.order)));

        Client first = clients.get(0);
        first.ws.abort();                         // simulate a lost network
        Thread.sleep(10_000);
        long resumeFrom = Collections.max(first.seen.keySet());
        Client again = new Client().connect(base, resumeFrom);
        Thread.sleep(8_000);
        boolean ok = consecutive(again.order) && again.order.get(0) == resumeFrom + 1;
        System.out.println("Reconnect: got " + again.order.size() + " balls after seq " + resumeFrom
                + ", complete and in order: " + ok);
        System.exit(0);
    }
}