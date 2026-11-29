package com.pulseboard.team;

import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {
  private final NotificationRepository repo;

  NotificationService(NotificationRepository repo) { this.repo = repo; }

  /** Cria a notificação; quem fez a ação não notifica a si mesmo. */
  public void notify(String userId, String boardId, String taskId, String actorId, String type, String text) {
    if (userId == null || userId.equals(actorId)) return;
    Notification n = new Notification();
    n.setId(UUID.randomUUID().toString());
    n.setUserId(userId);
    n.setBoardId(boardId);
    n.setTaskId(taskId);
    n.setActorId(actorId);
    n.setType(type);
    n.setText(text.length() > 300 ? text.substring(0, 299) + "…" : text);
    n.setCreatedAt(Instant.now());
    repo.save(n);
  }
}
