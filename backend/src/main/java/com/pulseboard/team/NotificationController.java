package com.pulseboard.team;

import com.pulseboard.auth.User;
import com.pulseboard.auth.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "Notifications", description = "Central de notificações do usuário (só as próprias)")
public class NotificationController {
  public record NotificationView(String id, String type, String text, String boardId, String taskId,
                                 String actorId, String actorName, String actorAvatar, Instant createdAt, boolean read) {}

  private final NotificationRepository repo;
  private final UserRepository users;

  NotificationController(NotificationRepository repo, UserRepository users) {
    this.repo = repo;
    this.users = users;
  }

  @GetMapping
  @Operation(summary = "Últimas 40 notificações do usuário autenticado")
  public List<NotificationView> list(@AuthenticationPrincipal String uid) {
    List<Notification> list = repo.findByUserIdOrderByCreatedAtDesc(uid, PageRequest.of(0, 40));
    Map<String, User> actors = users.findAllById(list.stream().map(Notification::getActorId).filter(Objects::nonNull).distinct().toList())
        .stream().collect(Collectors.toMap(User::getId, Function.identity()));
    return list.stream().map(n -> {
      User a = n.getActorId() == null ? null : actors.get(n.getActorId());
      return new NotificationView(n.getId(), n.getType(), n.getText(), n.getBoardId(), n.getTaskId(), n.getActorId(),
          a == null ? null : a.getDisplayName(), a == null ? null : a.getAvatar(), n.getCreatedAt(), n.getReadAt() != null);
    }).toList();
  }

  @PostMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Marcar uma notificação como lida")
  public void read(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Notification n = repo.findByIdAndUserId(id, uid).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (n.getReadAt() == null) {
      n.setReadAt(Instant.now());
      repo.save(n);
    }
  }

  @PostMapping("/read-all")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Marcar todas as notificações como lidas")
  public void readAll(@AuthenticationPrincipal String uid) {
    Instant now = Instant.now();
    for (Notification n : repo.findByUserIdAndReadAtIsNull(uid)) {
      n.setReadAt(now);
      repo.save(n);
    }
  }
}
