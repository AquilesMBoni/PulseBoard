package com.pulseboard.team;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Quem está com o quadro aberto agora. O navegador envia um "batimento" a cada ~15 s;
 * quem não bate há mais de {@link #ONLINE_WINDOW} é considerado fora. Fica em memória
 * (com várias instâncias da API, troque por Redis). Classe Java pura.
 */
public final class PresenceRegistry {
  public static final Duration ONLINE_WINDOW = Duration.ofSeconds(40);
  private final Map<String, Map<String, Instant>> byBoard = new ConcurrentHashMap<>();

  public void beat(String boardId, String userId, Instant now) {
    byBoard.computeIfAbsent(boardId, k -> new ConcurrentHashMap<>()).put(userId, now);
  }

  public void leave(String boardId, String userId) {
    Map<String, Instant> m = byBoard.get(boardId);
    if (m != null) m.remove(userId);
  }

  public List<String> online(String boardId, Instant now) {
    Map<String, Instant> m = byBoard.get(boardId);
    if (m == null) return List.of();
    m.entrySet().removeIf(e -> e.getValue().isBefore(now.minus(ONLINE_WINDOW)));
    return m.keySet().stream().sorted().toList();
  }

  public Instant lastSeen(String boardId, String userId) {
    Map<String, Instant> m = byBoard.get(boardId);
    return m == null ? null : m.get(userId);
  }
}
