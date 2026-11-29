package com.pulseboard.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Proteção contra força bruta no login (em memória, por e-mail e por IP).
 *
 * <p>Depois de {@code maxFailures} erros seguidos a chave fica bloqueada por um tempo que dobra a
 * cada novo bloqueio (1 min, 2 min, 4 min... até {@code maxLock}). Um login correto zera o contador.
 * Para várias instâncias da API, troque o mapa por um armazenamento compartilhado (ex.: Redis).
 * Classe Java pura (sem Spring) para ser testável isoladamente.
 */
public final class LoginAttemptLimiter {
  private static final class Entry {
    int failures;
    int lockouts;
    Instant lockedUntil = Instant.EPOCH;
    Instant lastFailure = Instant.EPOCH;
  }

  private final Map<String, Entry> entries = new ConcurrentHashMap<>();
  private final int maxFailures;
  private final Duration baseLock;
  private final Duration maxLock;
  private final Duration forgetAfter;
  private final Clock clock;

  public LoginAttemptLimiter(int maxFailures, Duration baseLock, Duration maxLock, Clock clock) {
    this.maxFailures = maxFailures;
    this.baseLock = baseLock;
    this.maxLock = maxLock;
    this.forgetAfter = maxLock.multipliedBy(4);
    this.clock = clock;
  }

  public static LoginAttemptLimiter defaults() {
    return new LoginAttemptLimiter(5, Duration.ofMinutes(1), Duration.ofMinutes(15), Clock.systemUTC());
  }

  /** Quanto tempo falta para a chave poder tentar de novo (vazio = liberada). */
  public Optional<Duration> lockRemaining(String key) {
    Entry e = entries.get(key);
    if (e == null) return Optional.empty();
    Instant now = clock.instant();
    return now.isBefore(e.lockedUntil) ? Optional.of(Duration.between(now, e.lockedUntil)) : Optional.empty();
  }

  public void recordFailure(String key) {
    Instant now = clock.instant();
    entries.compute(key, (k, e) -> {
      if (e == null || now.isAfter(e.lastFailure.plus(forgetAfter))) e = new Entry();
      e.failures++;
      e.lastFailure = now;
      if (e.failures >= maxFailures) {
        long factor = 1L << Math.min(e.lockouts, 20);
        Duration lock = baseLock.multipliedBy(factor);
        e.lockedUntil = now.plus(lock.compareTo(maxLock) > 0 ? maxLock : lock);
        e.lockouts++;
        e.failures = 0;
      }
      return e;
    });
    if (entries.size() > 50_000) cleanup(now); // evita crescimento sem limite sob ataque distribuído
  }

  public void recordSuccess(String key) {
    entries.remove(key);
  }

  private void cleanup(Instant now) {
    entries.entrySet().removeIf(en -> now.isAfter(en.getValue().lastFailure.plus(forgetAfter))
        && !now.isBefore(en.getValue().lockedUntil));
  }
}
