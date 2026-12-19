package com.urticket.common;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.urticket.config.AppProperties;

/**
 * Counts attempts per key (an IP address, or an email + IP address) in a fixed time window.
 * Kept in memory: it resets on restart, and with several servers each one counts separately.
 */
@Component
public class RateLimiter {

    private record Window(long endsAt, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final boolean enabled;

    public RateLimiter(AppProperties props) {
        this.enabled = props.rateLimit() == null || props.rateLimit().enabled();
    }

    /** Counts one attempt. Throws 429 (Too Many Requests) if there have already been `max`. */
    public void acquire(String key, int max, Duration per) {
        if (!enabled) return;
        long now = System.currentTimeMillis();
        Window w = windows.compute(key, (k, old) -> old == null || now >= old.endsAt()
                ? new Window(now + per.toMillis(), 1)
                : new Window(old.endsAt(), Math.min(old.count(), max) + 1));
        if (w.count() > max) {
            long minutes = Math.max(1, (w.endsAt() - now + 59_999) / 60_000);
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many attempts. Try again in " + minutes + " minute" + (minutes == 1 ? "" : "s") + ".");
        }
    }

    /** Takes back one attempt that turned out to be fine, so only failures add up. */
    public void release(String key) {
        windows.computeIfPresent(key, (k, w) -> w.count() <= 1 ? null : new Window(w.endsAt(), w.count() - 1));
    }

    public void reset(String key) {
        windows.remove(key);
    }

    @Scheduled(fixedDelay = 60_000)
    void forgetOld() {
        long now = System.currentTimeMillis();
        windows.values().removeIf(w -> now >= w.endsAt());
    }
}
