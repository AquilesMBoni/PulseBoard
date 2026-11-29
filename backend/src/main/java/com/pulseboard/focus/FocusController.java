package com.pulseboard.focus;

import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.Role;
import com.pulseboard.board.BoardRepository;
import com.pulseboard.task.ActivityLog;
import com.pulseboard.task.ActivityLogRepository;
import com.pulseboard.task.Task;
import com.pulseboard.task.TaskRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/focus")
@Tag(name = "Focus Timer", description = "Sessões Pomodoro e Cronômetro vinculadas aos cartões")
public class FocusController {
  public record StartFocus(@NotBlank String taskId, String kind, Integer plannedSeconds) {}

  private final FocusSessionRepository sessions;
  private final TaskRepository tasks;
  private final BoardRepository boards;
  private final ActivityLogRepository logs;

  private final BoardAccess access;

  FocusController(FocusSessionRepository s, TaskRepository t, BoardRepository b, ActivityLogRepository l, BoardAccess access) {
    this.access = access;
    sessions = s;
    tasks = t;
    boards = b;
    logs = l;
  }

  @GetMapping("/active")
  @Operation(summary = "Obter sessão de foco ativa do usuário")
  public FocusSession active(@AuthenticationPrincipal String uid) {
    return sessions.findByUserIdAndEndedAtIsNull(uid).orElse(null);
  }

  @PostMapping("/start")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Iniciar sessão de foco (encerra automaticamente eventual sessão anterior ativa)")
  public FocusSession start(@AuthenticationPrincipal String uid, @Valid @RequestBody StartFocus req) {
    Task t = tasks.findByIdAndDeletedAtIsNull(req.taskId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cartão não encontrado"));
    access.require(t.getBoardId(), uid, Role.MEMBER);

    Instant now = Instant.now();
    // Garante respeito ao índice único ux_focus_active(user_id) WHERE ended_at IS NULL
    sessions.findByUserIdAndEndedAtIsNull(uid).ifPresent(existing -> closeSession(existing, now, uid));

    String kind = "STOPWATCH".equalsIgnoreCase(req.kind()) ? "STOPWATCH" : "POMODORO";
    Integer planned = "POMODORO".equals(kind) ? (req.plannedSeconds() != null && req.plannedSeconds() > 0 ? req.plannedSeconds() : 1500) : null;

    FocusSession fs = new FocusSession();
    fs.setId(UUID.randomUUID().toString());
    fs.setUserId(uid);
    fs.setTaskId(t.getId());
    fs.setKind(kind);
    fs.setPlannedSeconds(planned);
    fs.setStartedAt(now);
    return sessions.save(fs);
  }

  @PostMapping("/stop")
  @Transactional
  @Operation(summary = "Encerrar e salvar duração da sessão de foco ativa")
  public FocusSession stop(@AuthenticationPrincipal String uid) {
    FocusSession active = sessions.findByUserIdAndEndedAtIsNull(uid)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nenhuma sessão de foco ativa"));
    return closeSession(active, Instant.now(), uid);
  }

  private FocusSession closeSession(FocusSession fs, Instant now, String uid) {
    int sec = (int) Math.max(1, Duration.between(fs.getStartedAt(), now).getSeconds());
    fs.setEndedAt(now);
    fs.setDurationSeconds(sec);
    sessions.save(fs);

    tasks.findById(fs.getTaskId()).ifPresent(t -> {
      ActivityLog log = new ActivityLog();
      log.setId(UUID.randomUUID().toString());
      log.setBoardId(t.getBoardId());
      log.setTaskId(t.getId());
      log.setActorId(uid);
      log.setType("FOCUS_COMPLETED");
      log.setPayloadJson("{\"kind\":\"" + fs.getKind() + "\",\"seconds\":" + sec + "}");
      log.setCreatedAt(now);
      logs.save(log);
    });
    return fs;
  }
}