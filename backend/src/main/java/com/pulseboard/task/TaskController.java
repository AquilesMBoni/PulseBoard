package com.pulseboard.task;

import com.pulseboard.board.*;
import com.pulseboard.common.FractionalIndex;
import com.pulseboard.focus.FocusSessionRepository;
import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.NotificationService;
import com.pulseboard.team.Role;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Tasks", description = "CRUD de cartões, movimentação acessível/DnD, lixeira, restauração e histórico")
public class TaskController {
  public record CreateTask(
          String id,
          @NotBlank String columnId,
          @NotBlank @Size(max = 200) String title,
          String descriptionMd,
          String priority,
          String dueDate,
          Integer estimateMinutes,
          List<String> labelIds,
          String assigneeId
  ) {}

  public record UpdateTask(
          @Size(max = 200) String title,
          String descriptionMd,
          String priority,
          String dueDate,
          Boolean clearDueDate,
          Integer estimateMinutes,
          Boolean clearEstimate,
          List<String> labelIds,
          String assigneeId,
          Boolean clearAssignee,
          Long version
  ) {}

  public record MoveTask(@NotBlank String columnId, String afterId, String beforeId, Long version) {}

  private final TaskRepository tasks;
  private final BoardRepository boards;
  private final BoardColumnRepository columns;
  private final LabelRepository labels;
  private final SubtaskRepository subtasks;
  private final FocusSessionRepository focus;
  private final ActivityLogRepository log;
  private final BoardAccess access;
  private final NotificationService notifications;
  private final com.pulseboard.auth.UserRepository users;

  TaskController(
          TaskRepository t, BoardRepository b, BoardColumnRepository c,
          LabelRepository l, SubtaskRepository s, FocusSessionRepository f, ActivityLogRepository al,
          BoardAccess access, NotificationService notifications, com.pulseboard.auth.UserRepository users) {
    this.access = access;
    this.notifications = notifications;
    this.users = users;
    tasks = t;
    boards = b;
    columns = c;
    labels = l;
    subtasks = s;
    focus = f;
    log = al;
  }

  @PostMapping("/boards/{boardId}/tasks")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Criar novo cartão no quadro (idempotente se UUID enviado pelo cliente)")
  public TaskView create(@AuthenticationPrincipal String uid, @PathVariable String boardId, @Valid @RequestBody CreateTask req) {
    Board b = access.require(boardId, uid, Role.MEMBER);

    // Idempotência: repetir o POST com o mesmo id (retry, duplo clique) devolve o cartão existente.
    if (req.id() != null) {
      Optional<Task> existing = tasks.findById(req.id());
      if (existing.isPresent()) {
        if (!existing.get().getBoardId().equals(boardId)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Identificador já utilizado");
        return toView(existing.get());
      }
    }
    BoardColumn col = column(req.columnId(), boardId);

    Task t = new Task();
    t.setId(req.id() != null && !req.id().isBlank() ? req.id() : UUID.randomUUID().toString());
    t.setBoardId(boardId);
    t.setColumnId(col.getId());
    t.setTitle(req.title().trim());
    t.setDescriptionMd(req.descriptionMd() != null ? req.descriptionMd() : "");
    t.setPriority(validPriority(req.priority(), "MEDIUM"));
    t.setDueDate(req.dueDate() != null && !req.dueDate().isBlank() ? req.dueDate() : null);
    t.setEstimateMinutes(req.estimateMinutes() != null && req.estimateMinutes() > 0 ? req.estimateMinutes() : null);
    t.setNumber(b.getNextTaskNumber());
    b.setNextTaskNumber(b.getNextTaskNumber() + 1);

    String lastPos = tasks.findFirstByColumnIdAndDeletedAtIsNullOrderByPositionDesc(col.getId())
            .map(Task::getPosition).orElse(null);
    t.setPosition(FractionalIndex.between(lastPos, null));

    Instant now = Instant.now();
    t.setCreatedAt(now);
    t.setUpdatedAt(now);
    applyCategory(t, col, now);

    if (req.labelIds() != null && !req.labelIds().isEmpty()) {
      t.setLabels(resolveLabels(boardId, req.labelIds()));
    }
    if (req.assigneeId() != null && !req.assigneeId().isBlank()) {
      t.setAssigneeId(validAssignee(boardId, req.assigneeId()));
    }

    boards.save(b);
    tasks.save(t);
    audit(b.getId(), t, uid, "CREATED", "{\"column\":\"" + json(col.getName()) + "\"}");
    notifyAssigned(b, t, uid);
    return TaskView.from(t, List.of(), 0);
  }

  @PatchMapping("/tasks/{id}")
  @Transactional
  @Operation(summary = "Editar cartão (título, descrição Markdown, prioridade, prazo, estimativa e etiquetas)")
  public TaskView update(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateTask req) {
    Task t = activeTask(id, uid, Role.MEMBER);
    checkVersion(t, req.version());
    String previousAssignee = t.getAssigneeId();

    if (req.title() != null && !req.title().isBlank()) {
      t.setTitle(req.title().trim());
    }
    if (req.descriptionMd() != null) {
      t.setDescriptionMd(req.descriptionMd());
    }
    if (req.priority() != null) {
      t.setPriority(validPriority(req.priority(), t.getPriority()));
    }
    if (Boolean.TRUE.equals(req.clearDueDate())) {
      t.setDueDate(null);
    } else if (req.dueDate() != null) {
      t.setDueDate(req.dueDate().isBlank() ? null : req.dueDate());
    }
    if (Boolean.TRUE.equals(req.clearEstimate())) {
      t.setEstimateMinutes(null);
    } else if (req.estimateMinutes() != null) {
      t.setEstimateMinutes(req.estimateMinutes() <= 0 ? null : req.estimateMinutes());
    }
    if (req.labelIds() != null) {
      t.setLabels(resolveLabels(t.getBoardId(), req.labelIds()));
    }
    if (Boolean.TRUE.equals(req.clearAssignee())) {
      t.setAssigneeId(null);
    } else if (req.assigneeId() != null && !req.assigneeId().isBlank()) {
      t.setAssigneeId(validAssignee(t.getBoardId(), req.assigneeId()));
    }

    t.setUpdatedAt(Instant.now());
    tasks.saveAndFlush(t); // flush antes de montar a resposta: a version devolvida já é a nova
    audit(t.getBoardId(), t, uid, "UPDATED", "{\"title\":\"" + json(t.getTitle()) + "\"}");
    if (t.getAssigneeId() != null && !t.getAssigneeId().equals(previousAssignee)) {
      boards.findById(t.getBoardId()).ifPresent(board -> notifyAssigned(board, t, uid));
    }
    return toView(t);
  }

  @PostMapping("/tasks/{id}/move")
  @Transactional
  @Operation(summary = "Mover ou reordenar cartão por vizinhos via Fractional Indexing")
  public TaskView move(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody MoveTask req) {
    Task t = activeTask(id, uid, Role.MEMBER);
    checkVersion(t, req.version());
    BoardColumn to = column(req.columnId(), t.getBoardId());
    boolean wasDone = t.getCompletedAt() != null;

    String a = req.afterId() == null ? null : neighbour(req.afterId(), to, t).getPosition();
    String b = req.beforeId() == null ? null : neighbour(req.beforeId(), to, t).getPosition();
    if (a == null && b == null) {
      a = tasks.findFirstByColumnIdAndDeletedAtIsNullOrderByPositionDesc(to.getId())
              .filter(x -> !x.getId().equals(id))
              .map(Task::getPosition).orElse(null);
    }
    if (a != null && b != null && a.compareTo(b) >= 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Vizinhos fora de ordem; recarregue o quadro");
    }

    String fromColumn = t.getColumnId();
    t.setColumnId(to.getId());
    t.setPosition(FractionalIndex.between(a, b));
    t.setUpdatedAt(Instant.now());
    applyCategory(t, to, t.getUpdatedAt());
    tasks.saveAndFlush(t); // flush antes de montar a resposta: a version devolvida já é a nova

    if (!fromColumn.equals(to.getId())) {
      audit(t.getBoardId(), t, uid, "MOVED", "{\"from\":\"" + fromColumn + "\",\"to\":\"" + to.getId() + "\"}");
    }
    if (!wasDone && t.getCompletedAt() != null && t.getAssigneeId() != null) {
      boards.findById(t.getBoardId()).ifPresent(board -> notifications.notify(t.getAssigneeId(), board.getId(), t.getId(), uid,
              "TASK_DONE", actorName(uid) + " concluiu " + board.getKey() + "-" + t.getNumber() + " — " + t.getTitle() + "."));
    }
    return toView(t);
  }

  @DeleteMapping("/tasks/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Mover cartão para a lixeira (Soft Delete)")
  public void softDelete(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Task t = activeTask(id, uid, Role.MEMBER);
    Instant now = Instant.now();
    t.setDeletedAt(now);
    t.setUpdatedAt(now);
    tasks.save(t);
    audit(t.getBoardId(), t, uid, "DELETED", "{}");
  }

  @GetMapping("/boards/{boardId}/tasks/trash")
  @Operation(summary = "Listar cartões na lixeira do quadro")
  public List<TaskView> trash(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    access.require(boardId, uid, Role.VIEWER);
    return tasks.findByBoardIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(boardId).stream()
            .map(this::toView)
            .toList();
  }

  @PostMapping("/tasks/{id}/restore")
  @Transactional
  @Operation(summary = "Restaurar cartão da lixeira")
  public TaskView restore(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Task t = tasks.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.MEMBER);

    // Se a coluna original também foi excluída, move o cartão para a primeira coluna ativa
    BoardColumn targetCol = columns.findById(t.getColumnId())
            .filter(c -> c.getDeletedAt() == null)
            .orElseGet(() -> columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(t.getBoardId()).stream()
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Nenhuma coluna ativa disponível")));

    t.setColumnId(targetCol.getId());
    t.setDeletedAt(null);
    String lastPos = tasks.findFirstByColumnIdAndDeletedAtIsNullOrderByPositionDesc(targetCol.getId())
            .map(Task::getPosition).orElse(null);
    t.setPosition(FractionalIndex.between(lastPos, null));
    t.setUpdatedAt(Instant.now());
    tasks.save(t);
    audit(t.getBoardId(), t, uid, "RESTORED", "{\"column\":\"" + json(targetCol.getName()) + "\"}");
    return toView(t);
  }

  @DeleteMapping("/tasks/{id}/permanent")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Excluir cartão definitivamente da lixeira")
  public void permanentDelete(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Task t = tasks.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.ADMIN); // excluir de vez é irreversível: só administradores
    t.getLabels().clear();
    tasks.save(t);
    subtasks.deleteByTaskId(id);
    focus.deleteByTaskId(id);
    tasks.delete(t);
  }

  @GetMapping("/tasks/{id}/activities")
  @Operation(summary = "Listar histórico de atividades (Audit Log) do cartão")
  public List<ActivityLog> activities(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Task t = tasks.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.VIEWER);
    return log.findByTaskIdOrderByCreatedAtDesc(id);
  }

  /** Versão enviada pelo cliente diferente da atual = edição sobre dado antigo -> 409 (ApiExceptionHandler). */
  private void checkVersion(Task t, Long clientVersion) {
    if (clientVersion != null && !clientVersion.equals(t.getVersion())) {
      throw new ObjectOptimisticLockingFailureException(Task.class, t.getId());
    }
  }

  @GetMapping("/tasks/{id}")
  @Operation(summary = "Obter um cartão (com subtarefas, etiquetas e minutos focados)")
  public TaskView get(@AuthenticationPrincipal String uid, @PathVariable String id) {
    return toView(activeTask(id, uid, Role.VIEWER));
  }

  @GetMapping("/boards/{boardId}/activity")
  @Operation(summary = "Feed de atividades do quadro, mais recentes primeiro; use before (epoch ms) para paginar")
  public List<ActivityLog> boardActivity(@AuthenticationPrincipal String uid, @PathVariable String boardId,
                                         @RequestParam(required = false) Long before, @RequestParam(defaultValue = "30") int limit) {
    access.require(boardId, uid, Role.VIEWER);
    Instant cursor = before == null ? Instant.now().plusSeconds(1) : Instant.ofEpochMilli(before);
    return log.findByBoardIdAndCreatedAtBeforeOrderByCreatedAtDesc(boardId, cursor, PageRequest.of(0, Math.clamp(limit, 1, 100)));
  }

  @GetMapping("/tasks/{id}/focus-sessions")
  @Operation(summary = "Histórico de sessões de foco do cartão")
  public List<com.pulseboard.focus.FocusSession> focusSessions(@AuthenticationPrincipal String uid, @PathVariable String id) {
    activeTask(id, uid, Role.VIEWER);
    return focus.findByTaskId(id).stream()
            .sorted(Comparator.comparing(com.pulseboard.focus.FocusSession::getStartedAt).reversed()).toList();
  }

  private Task activeTask(String id, String uid, Role min) {
    Task t = tasks.findByIdAndDeletedAtIsNull(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, min);
    return t;
  }

  /** O responsável precisa ser membro do quadro que pode editar (Membro ou acima). */
  private String validAssignee(String boardId, String userId) {
    Role r = access.roleOf(boardId, userId);
    if (r == null || !r.atLeast(Role.MEMBER)) {
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "O responsável precisa ser membro do quadro (Membro ou acima).");
    }
    return userId;
  }

  private void notifyAssigned(Board b, Task t, String actorId) {
    if (t.getAssigneeId() == null) return;
    notifications.notify(t.getAssigneeId(), b.getId(), t.getId(), actorId, "TASK_ASSIGNED",
            actorName(actorId) + " atribuiu " + b.getKey() + "-" + t.getNumber() + " — " + t.getTitle() + " a você.");
  }

  private String actorName(String uid) {
    return users.findById(uid).map(com.pulseboard.auth.User::getDisplayName).orElse("Alguém");
  }

  /** Escapa texto do usuário antes de montar o JSON do histórico (antes, aspas e barras quebravam o payload). */
  private static String json(String s) {
    return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
  }

  private TaskView toView(Task t) {
    List<Subtask> subs = subtasks.findByTaskIdOrderByPositionAsc(t.getId());
    int focusedSec = focus.findByTaskId(t.getId()).stream()
            .mapToInt(fs -> fs.getDurationSeconds() == null ? 0 : fs.getDurationSeconds())
            .sum();
    return TaskView.from(t, subs, Math.round(focusedSec / 60f));
  }

  private List<Label> resolveLabels(String boardId, List<String> labelIds) {
    List<Label> resolved = new ArrayList<>();
    for (String lid : labelIds) {
      labels.findByIdAndBoardId(lid, boardId).ifPresent(resolved::add);
    }
    return resolved;
  }

  private BoardColumn column(String columnId, String boardId) {
    return columns.findById(columnId)
            .filter(c -> c.getBoardId().equals(boardId) && c.getDeletedAt() == null)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Coluna inválida"));
  }

  private Task neighbour(String id, BoardColumn col, Task moving) {
    return tasks.findByIdAndDeletedAtIsNull(id)
            .filter(n -> n.getColumnId().equals(col.getId()) && !n.getId().equals(moving.getId()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Vizinho inválido"));
  }

  private void applyCategory(Task t, BoardColumn col, Instant now) {
    if (col.getCategory() == BoardColumn.Category.DOING && t.getStartedAt() == null) t.setStartedAt(now);
    // Pular DOING (TODO -> DONE) também inicia o cartão, para entrar no Cycle Time.
    if (col.getCategory() == BoardColumn.Category.DONE && t.getStartedAt() == null) t.setStartedAt(now);
    t.setCompletedAt(col.getCategory() == BoardColumn.Category.DONE ? now : null);
  }

  private String validPriority(String raw, String fallback) {
    if (raw == null || raw.isBlank()) return fallback;
    String up = raw.toUpperCase();
    return List.of("LOW", "MEDIUM", "HIGH", "URGENT").contains(up) ? up : fallback;
  }

  private void audit(String boardId, Task t, String uid, String type, String payload) {
    ActivityLog l = new ActivityLog();
    l.setId(UUID.randomUUID().toString());
    l.setBoardId(boardId);
    l.setTaskId(t.getId());
    l.setActorId(uid);
    l.setType(type);
    l.setPayloadJson(payload);
    l.setCreatedAt(Instant.now());
    log.save(l);
  }
}