package com.pulseboard.board;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseboard.common.FractionalIndex;
import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.BoardMember;
import com.pulseboard.team.BoardMemberRepository;
import com.pulseboard.team.Role;
import com.pulseboard.team.TeamService;
import com.pulseboard.focus.FocusSession;
import com.pulseboard.focus.FocusSessionRepository;
import com.pulseboard.task.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import org.springframework.format.annotation.DateTimeFormat;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/boards")
@Tag(name = "Boards", description = "Quadros, snapshot único, exportação/importação JSON & CSV e Analytics")
public class BoardController {
  public record CreateBoard(@NotBlank @Size(max = 80) String name, @Size(min = 2, max = 5) String key, String template,
                            String folderId) {}
  /** Quadro do ponto de vista de quem pergunta: favorito e papel são pessoais. */
  public record BoardItem(String id, String name, String key, int nextTaskNumber, boolean favorite,
                          String role, String ownerId, long memberCount, Instant archivedAt, String folderId) {}

  public record Snapshot(
          BoardItem board,
          List<BoardColumn> columns,
          List<TaskView> tasks,
          List<Label> labels,
          FocusSession activeFocus,
          String myRole
  ) {}

  public record AnalyticsResponse(
          int totalTasks,
          int doneTasks,
          int overdueTasks,
          double completionRate,
          Double avgCycleTimeHours,
          Double avgLeadTimeHours,
          int totalFocusedMinutes,
          List<ColumnMetric> byColumn,
          List<PriorityMetric> byPriority,
          String from,
          String to,
          List<WeeklyPoint> weekly
  ) {}
  /** Um ponto da série semanal (semana ISO, começa na segunda, no fuso do usuário). */
  public record WeeklyPoint(String weekStart, int completed, int created, Double avgCycleHours, int focusedMinutes) {}
  private static final class WeekAcc { int completed, created, focusSeconds; final List<Double> cycle = new ArrayList<>(); }
  public record ColumnMetric(String columnId, String name, String category, int count, Integer wipLimit) {}
  public record PriorityMetric(String priority, int count) {}

  // Estruturas para Export/Import JSON
  public record ExportBundle(
          String schemaVersion,
          Instant exportedAt,
          String boardName,
          String boardKey,
          List<ExportColumn> columns,
          List<ExportLabel> labels,
          List<ExportTask> tasks,
          /** HMAC-SHA256 do backup sem este campo (ver BackupSigner). Ausente em backups anteriores à v4. */
          String integrity
  ) {
    ExportBundle withoutIntegrity() {
      return new ExportBundle(schemaVersion, exportedAt, boardName, boardKey, columns, labels, tasks, null);
    }
  }
  public record ExportColumn(String id, String name, String category, Integer wipLimit) {}
  public record ExportLabel(String id, String name, String colorToken) {}
  public record ExportTask(
          String title,
          String descriptionMd,
          String priority,
          String dueDate,
          Integer estimateMinutes,
          String columnName,
          List<String> labelNames,
          List<ExportSubtask> subtasks
  ) {}
  public record ExportSubtask(String title, boolean done) {}

  private final BoardRepository boards;
  private final BoardColumnRepository columns;
  private final TaskRepository tasks;
  private final LabelRepository labels;
  private final SubtaskRepository subtasks;
  private final FocusSessionRepository focus;
  private final com.pulseboard.auth.UserRepository users;
  private final BackupSigner signer;
  private final ObjectMapper mapper;
  private final BoardAccess access;
  private final BoardMemberRepository members;
  private final TeamService team;
  private final com.pulseboard.folder.FolderRepository foldersRepo;
  private final com.pulseboard.folder.FolderService folderService;

  BoardController(
          BoardRepository b, BoardColumnRepository c, TaskRepository t,
          LabelRepository l, SubtaskRepository s, FocusSessionRepository f,
          com.pulseboard.auth.UserRepository u, BackupSigner signer, ObjectMapper mapper,
          BoardAccess access, BoardMemberRepository members, TeamService team,
          com.pulseboard.folder.FolderRepository foldersRepo, com.pulseboard.folder.FolderService folderService) {
    this.foldersRepo = foldersRepo;
    this.folderService = folderService;
    users = u;
    this.access = access;
    this.members = members;
    this.team = team;
    this.signer = signer;
    this.mapper = mapper;
    boards = b;
    columns = c;
    tasks = t;
    labels = l;
    subtasks = s;
    focus = f;
  }

  private BoardItem item(Board b, BoardMember m) {
    return new BoardItem(b.getId(), b.getName(), b.getKey(), b.getNextTaskNumber(), m != null && m.isFavorite(),
            m == null ? null : m.getRole(), b.getOwnerId(), members.countByBoardId(b.getId()), b.getArchivedAt(),
            m == null ? null : m.getFolderId());
  }

  /** A pasta precisa ser da própria pessoa; "" ou null deixa o quadro sem pasta. */
  private String ownFolder(String uid, String folderId) {
    if (folderId == null || folderId.isBlank()) return null;
    return foldersRepo.findByIdAndUserId(folderId, uid)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Pasta não encontrada."))
            .getId();
  }

  @GetMapping
  @Operation(summary = "Quadros de que o usuário participa (próprios e compartilhados); archived=true lista os arquivados")
  public List<BoardItem> list(@AuthenticationPrincipal String uid, @RequestParam(defaultValue = "false") boolean archived) {
    Map<String, BoardMember> mine = members.findByUserId(uid).stream()
            .collect(Collectors.toMap(BoardMember::getBoardId, m -> m, (a, b2) -> a));
    return boards.findAllById(mine.keySet()).stream()
            .filter(b -> archived == (b.getArchivedAt() != null))
            .sorted(Comparator.comparing(Board::getCreatedAt))
            .map(b -> item(b, mine.get(b.getId())))
            .toList();
  }

  public record UpdateBoard(@Size(min = 1, max = 80) String name, Boolean favorite, Boolean archived,
                            String folderId, Boolean clearFolder) {}

  @PatchMapping("/{id}")
  @Transactional
  @Operation(summary = "Renomear, favoritar ou arquivar/desarquivar o quadro")
  public BoardItem update(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateBoard req) {
    boolean structural = (req.name() != null && !req.name().isBlank()) || req.archived() != null;
    Board b = access.require(id, uid, structural ? Role.ADMIN : Role.VIEWER); // favoritar é pessoal: qualquer membro
    BoardMember me = access.membership(id, uid);
    if (req.name() != null && !req.name().isBlank()) b.setName(req.name().trim());
    if (req.favorite() != null) me.setFavorite(req.favorite());
    if (Boolean.TRUE.equals(req.clearFolder())) me.setFolderId(null);
    else if (req.folderId() != null) me.setFolderId(ownFolder(uid, req.folderId()));
    if (req.favorite() != null || req.folderId() != null || req.clearFolder() != null) members.save(me);
    if (req.archived() != null) b.setArchivedAt(req.archived() ? Instant.now() : null);
    return item(boards.save(b), me);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Criar novo quadro (com suporte a templates)")
  public BoardItem create(@AuthenticationPrincipal String uid, @Valid @RequestBody CreateBoard req) {
    Board b = new Board();
    b.setId(UUID.randomUUID().toString());
    b.setOwnerId(uid);
    b.setName(req.name().trim());

    String rawKey = req.key() != null && !req.key().isBlank()
            ? req.key().replaceAll("[^A-Za-z]", "").toUpperCase()
            : req.name().replaceAll("[^A-Za-z]", "").toUpperCase();
    rawKey = (rawKey + "PBXX").substring(0, Math.clamp(req.key() != null ? req.key().length() : 3, 2, 4));
    b.setKey(rawKey);
    b.setNextTaskNumber(1);
    b.setCreatedAt(Instant.now());
    boards.save(b);
    BoardMember owner = team.addMember(b.getId(), uid, Role.OWNER, null);
    // sem pasta indicada, o quadro novo entra na pasta pessoal (a que tem o nome da pessoa)
    String folderId = req.folderId() != null ? ownFolder(uid, req.folderId())
            : users.findById(uid).map(u -> folderService.personalFolder(u).getId()).orElse(null);
    owner.setFolderId(folderId);
    members.save(owner);

    Object[][] cols = defaultColumnsForTemplate(req.template());
    String pos = null;
    for (Object[] c : cols) {
      BoardColumn col = new BoardColumn();
      col.setId(UUID.randomUUID().toString());
      col.setBoardId(b.getId());
      col.setName((String) c[0]);
      col.setCategory((BoardColumn.Category) c[1]);
      col.setWipLimit((Integer) c[2]);
      pos = FractionalIndex.between(pos, null);
      col.setPosition(pos);
      columns.save(col);
    }

    String[][] defaultLabels = {
            {"Front-end", "indigo"},
            {"Back-end", "emerald"},
            {"UX / A11y", "sky"},
            {"Urgente", "rose"}
    };
    for (String[] dl : defaultLabels) {
      Label lb = new Label();
      lb.setId(UUID.randomUUID().toString());
      lb.setBoardId(b.getId());
      lb.setName(dl[0]);
      lb.setColorToken(dl[1]);
      labels.save(lb);
    }
    return item(b, owner);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Snapshot completo do quadro (colunas, cartões com etiquetas/subtarefas, etiquetas e foco ativo)")
  public Snapshot snapshot(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Board b = access.require(id, uid, Role.VIEWER);
    BoardMember me = access.membership(id, uid);
    List<BoardColumn> cols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    List<Task> activeTasks = tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    List<Label> boardLabels = labels.findByBoardIdOrderByNameAsc(id);

    List<String> taskIds = activeTasks.stream().map(Task::getId).toList();
    Map<String, List<Subtask>> subsByTask = taskIds.isEmpty()
            ? Map.of()
            : subtasks.findByTaskIdInOrderByPositionAsc(taskIds).stream()
            .collect(Collectors.groupingBy(Subtask::getTaskId));

    Map<String, Integer> focusSecByTask = taskIds.isEmpty()
            ? Map.of()
            : focus.findByTaskIdInAndEndedAtIsNotNull(taskIds).stream()
            .collect(Collectors.groupingBy(
                    FocusSession::getTaskId,
                    Collectors.summingInt(fs -> fs.getDurationSeconds() == null ? 0 : fs.getDurationSeconds())
            ));

    List<TaskView> views = activeTasks.stream()
            .map(t -> TaskView.from(
                    t,
                    subsByTask.getOrDefault(t.getId(), List.of()),
                    Math.round(focusSecByTask.getOrDefault(t.getId(), 0) / 60f)
            ))
            .toList();

    FocusSession activeFs = focus.findByUserIdAndEndedAtIsNull(uid).orElse(null);
    return new Snapshot(item(b, me), cols, views, boardLabels, activeFs, me.getRole());
  }

  @GetMapping("/{id}/analytics")
  @Operation(summary = "Métricas de fluxo. from/to (yyyy-MM-dd, fuso do usuário) filtram concluídas, Cycle/Lead Time e foco; weekly traz a série semanal")
  public AnalyticsResponse analytics(
          @AuthenticationPrincipal String uid, @PathVariable String id,
          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    access.require(id, uid, Role.VIEWER);
    if (from != null && to != null && from.isAfter(to)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "from deve ser anterior ou igual a to");
    }
    ZoneId zone = zoneOf(uid);
    Instant lo = from == null ? null : from.atStartOfDay(zone).toInstant();
    Instant hi = to == null ? null : to.plusDays(1).atStartOfDay(zone).toInstant(); // limite superior exclusivo
    java.util.function.Predicate<Instant> inPeriod = i -> i != null && (lo == null || !i.isBefore(lo)) && (hi == null || i.isBefore(hi));
    java.util.function.Function<Instant, LocalDate> weekOf = i -> i.atZone(zone).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

    List<BoardColumn> cols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    List<Task> activeTasks = tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    String today = LocalDate.now(zone).toString();

    int total = activeTasks.size();
    int done = 0;
    int overdue = 0;
    List<Double> cycleHours = new ArrayList<>();
    List<Double> leadHours = new ArrayList<>();

    for (Task t : activeTasks) {
      if (t.getCompletedAt() != null) {
        if (inPeriod.test(t.getCompletedAt())) { // conta só o que foi concluído dentro do período
          done++;
          if (t.getStartedAt() != null) cycleHours.add(Duration.between(t.getStartedAt(), t.getCompletedAt()).toMinutes() / 60.0);
          if (t.getCreatedAt() != null) leadHours.add(Duration.between(t.getCreatedAt(), t.getCompletedAt()).toMinutes() / 60.0);
        }
      } else if (t.getDueDate() != null && t.getDueDate().compareTo(today) < 0) {
        overdue++; // estado atual, não depende do período
      }
    }

    List<String> taskIds = activeTasks.stream().map(Task::getId).toList();
    List<FocusSession> sessions = taskIds.isEmpty() ? List.of() : focus.findByTaskIdInAndEndedAtIsNotNull(taskIds);
    int totalFocusMin = Math.round(sessions.stream()
            .filter(fs -> inPeriod.test(fs.getEndedAt()))
            .mapToInt(fs -> fs.getDurationSeconds() == null ? 0 : fs.getDurationSeconds()).sum() / 60f);

    Map<String, Long> countByCol = activeTasks.stream().collect(Collectors.groupingBy(Task::getColumnId, Collectors.counting()));
    List<ColumnMetric> colMetrics = cols.stream()
            .map(c -> new ColumnMetric(c.getId(), c.getName(), c.getCategory().name(), countByCol.getOrDefault(c.getId(), 0L).intValue(), c.getWipLimit()))
            .toList();
    Map<String, Long> countByPriority = activeTasks.stream().collect(Collectors.groupingBy(Task::getPriority, Collectors.counting()));
    List<PriorityMetric> priorityMetrics = Stream.of("URGENT", "HIGH", "MEDIUM", "LOW")
            .map(p -> new PriorityMetric(p, countByPriority.getOrDefault(p, 0L).intValue())).toList();

    // ---- série semanal: sem from/to, as últimas 8 semanas; no máximo 53 semanas
    LocalDate end = to != null ? to : LocalDate.now(zone);
    LocalDate start = from != null ? from : end.minusWeeks(7);
    LocalDate lastWeek = end.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    LocalDate firstWeek = start.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    if (ChronoUnit.WEEKS.between(firstWeek, lastWeek) > 52) firstWeek = lastWeek.minusWeeks(52);
    Map<LocalDate, WeekAcc> weeks = new java.util.LinkedHashMap<>();
    for (LocalDate w = firstWeek; !w.isAfter(lastWeek); w = w.plusWeeks(1)) weeks.put(w, new WeekAcc());
    for (Task t : activeTasks) {
      WeekAcc c = t.getCompletedAt() == null ? null : weeks.get(weekOf.apply(t.getCompletedAt()));
      if (c != null) {
        c.completed++;
        if (t.getStartedAt() != null) c.cycle.add(Duration.between(t.getStartedAt(), t.getCompletedAt()).toMinutes() / 60.0);
      }
      WeekAcc cr = t.getCreatedAt() == null ? null : weeks.get(weekOf.apply(t.getCreatedAt()));
      if (cr != null) cr.created++;
    }
    for (FocusSession fs : sessions) {
      WeekAcc a = fs.getEndedAt() == null ? null : weeks.get(weekOf.apply(fs.getEndedAt()));
      if (a != null && fs.getDurationSeconds() != null) a.focusSeconds += fs.getDurationSeconds();
    }
    List<WeeklyPoint> weekly = weeks.entrySet().stream()
            .map(e -> new WeeklyPoint(e.getKey().toString(), e.getValue().completed, e.getValue().created,
                    avgHours(e.getValue().cycle), Math.round(e.getValue().focusSeconds / 60f)))
            .toList();

    double rate = total == 0 ? 0.0 : Math.round((done * 1000.0) / total) / 10.0;
    return new AnalyticsResponse(total, done, overdue, rate, avgHours(cycleHours), avgHours(leadHours), totalFocusMin,
            colMetrics, priorityMetrics, from == null ? null : from.toString(), to == null ? null : to.toString(), weekly);
  }

  private static Double avgHours(List<Double> hours) {
    return hours.isEmpty() ? null : Math.round(hours.stream().mapToDouble(d -> d).average().orElse(0) * 10.0) / 10.0;
  }

  private ZoneId zoneOf(String uid) {
    try { return users.findById(uid).map(u -> ZoneId.of(u.getTimezone())).orElse(ZoneId.of("America/Sao_Paulo")); }
    catch (RuntimeException e) { return ZoneId.of("America/Sao_Paulo"); }
  }

  @GetMapping("/{id}/export/json")
  @Operation(summary = "Exportar backup estruturado do quadro em JSON")
  public ExportBundle exportJson(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Board b = access.require(id, uid, Role.MEMBER);
    List<BoardColumn> cols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    Map<String, String> colNames = cols.stream().collect(Collectors.toMap(BoardColumn::getId, BoardColumn::getName));
    List<Label> boardLabels = labels.findByBoardIdOrderByNameAsc(id);
    List<Task> activeTasks = tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);

    List<String> taskIds = activeTasks.stream().map(Task::getId).toList();
    Map<String, List<Subtask>> subsByTask = taskIds.isEmpty()
            ? Map.of()
            : subtasks.findByTaskIdInOrderByPositionAsc(taskIds).stream()
            .collect(Collectors.groupingBy(Subtask::getTaskId));

    List<ExportTask> expTasks = activeTasks.stream().map(t -> new ExportTask(
            t.getTitle(),
            t.getDescriptionMd(),
            t.getPriority(),
            t.getDueDate(),
            t.getEstimateMinutes(),
            colNames.getOrDefault(t.getColumnId(), cols.isEmpty() ? "A fazer" : cols.getFirst().getName()),
            t.getLabels().stream().map(Label::getName).toList(),
            subsByTask.getOrDefault(t.getId(), List.of()).stream()
                    .map(s -> new ExportSubtask(s.getTitle(), s.isDone()))
                    .toList()
    )).toList();

    ExportBundle unsigned = new ExportBundle(
            "2.1",
            Instant.now(),
            b.getName(),
            b.getKey(),
            cols.stream().map(c -> new ExportColumn(c.getId(), c.getName(), c.getCategory().name(), c.getWipLimit())).toList(),
            boardLabels.stream().map(l -> new ExportLabel(l.getId(), l.getName(), l.getColorToken())).toList(),
            expTasks,
            null
    );
    String integrity = signer.sign(canonical(unsigned));
    return new ExportBundle(unsigned.schemaVersion(), unsigned.exportedAt(), unsigned.boardName(), unsigned.boardKey(),
            unsigned.columns(), unsigned.labels(), unsigned.tasks(), integrity);
  }

  private static final Set<String> LABEL_TOKENS = Set.of("slate", "blue", "indigo", "violet", "cyan", "teal", "green",
          "amber", "orange", "rose", "emerald", "sky");

  private static String validDate(String iso) {
    if (iso == null || iso.isBlank()) return null;
    try { return LocalDate.parse(iso.trim()).toString(); } catch (RuntimeException e) { return null; }
  }

  /** Forma canônica assinada: o JSON do backup sem o campo integrity. */
  private byte[] canonical(ExportBundle bundle) {
    try {
      return mapper.writeValueAsBytes(bundle.withoutIntegrity());
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Falha ao serializar o backup", e);
    }
  }

  @GetMapping(value = "/{id}/export/csv", produces = "text/csv; charset=UTF-8")
  @Operation(summary = "Exportar relatório tabular do quadro em CSV (UTF-8 com BOM)")
  public ResponseEntity<byte[]> exportCsv(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Board b = access.require(id, uid, Role.VIEWER);
    List<BoardColumn> cols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    Map<String, BoardColumn> colMap = cols.stream().collect(Collectors.toMap(BoardColumn::getId, c -> c));
    List<Task> activeTasks = tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    List<String> taskIds = activeTasks.stream().map(Task::getId).toList();
    Map<String, List<Subtask>> subsByTask = taskIds.isEmpty()
            ? Map.of()
            : subtasks.findByTaskIdInOrderByPositionAsc(taskIds).stream()
            .collect(Collectors.groupingBy(Subtask::getTaskId));

    StringBuilder sb = new StringBuilder("\uFEFF");
    sb.append("Codigo,Titulo,Coluna,Categoria,Prioridade,Prazo,EstimativaMin,SubtarefasConcluidas,TotalSubtarefas,Etiquetas\n");

    for (Task t : activeTasks) {
      BoardColumn col = colMap.get(t.getColumnId());
      List<Subtask> subs = subsByTask.getOrDefault(t.getId(), List.of());
      long doneSubs = subs.stream().filter(Subtask::isDone).count();
      String formattedLabels = t.getLabels().stream().map(Label::getName).collect(Collectors.joining("; "));

      sb.append(csvCell(b.getKey() + "-" + t.getNumber())).append(',')
              .append(csvCell(t.getTitle())).append(',')
              .append(csvCell(col != null ? col.getName() : "")).append(',')
              .append(csvCell(col != null ? col.getCategory().name() : "")).append(',')
              .append(csvCell(t.getPriority())).append(',')
              .append(csvCell(t.getDueDate() != null ? t.getDueDate() : "")).append(',')
              .append(t.getEstimateMinutes() != null ? t.getEstimateMinutes() : "").append(',')
              .append(doneSubs).append(',')
              .append(subs.size()).append(',')
              .append(csvCell(formattedLabels)).append('\n');
    }

    String filename = "pulseboard-" + b.getKey().toLowerCase() + ".csv";
    return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
            .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
            .body(sb.toString().getBytes(StandardCharsets.UTF_8));
  }

  @PostMapping("/{id}/import/json")
  @Transactional
  @Operation(summary = "Importar colunas, etiquetas, cartões e subtarefas a partir de um backup JSON")
  public ResponseEntity<Snapshot> importJson(@AuthenticationPrincipal String uid, @PathVariable String id, @RequestBody ExportBundle bundle) {
    Board b = access.require(id, uid, Role.ADMIN);
    if (bundle == null || bundle.tasks() == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Arquivo JSON inválido ou sem cartões.");
    }
    if (bundle.tasks().size() > 5_000) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O backup tem cartões demais (máximo de 5.000).");
    }
    BackupSigner.Result integrity = signer.verify(canonical(bundle), bundle.integrity());
    if (integrity == BackupSigner.Result.INVALID) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
              "O backup foi alterado ou está corrompido: a assinatura HMAC-SHA256 não confere.");
    }

    List<BoardColumn> existingCols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(id);
    Map<String, BoardColumn> colByName = new HashMap<>();
    String lastColPos = existingCols.isEmpty() ? null : existingCols.getLast().getPosition();
    for (BoardColumn c : existingCols) {
      colByName.put(c.getName().toLowerCase(), c);
    }

    if (bundle.columns() != null) {
      for (ExportColumn ec : bundle.columns()) {
        if (ec.name() == null || ec.name().isBlank()) continue;
        String key = ec.name().trim().toLowerCase();
        if (!colByName.containsKey(key)) {
          BoardColumn nc = new BoardColumn();
          nc.setId(UUID.randomUUID().toString());
          nc.setBoardId(id);
          nc.setName(ec.name().trim());
          BoardColumn.Category cat = BoardColumn.Category.TODO;
          try { if (ec.category() != null) cat = BoardColumn.Category.valueOf(ec.category()); } catch (Exception ignored) {}
          nc.setCategory(cat);
          nc.setWipLimit(ec.wipLimit() != null && ec.wipLimit() > 0 ? ec.wipLimit() : null);
          lastColPos = FractionalIndex.between(lastColPos, null);
          nc.setPosition(lastColPos);
          columns.save(nc);
          colByName.put(key, nc);
          existingCols.add(nc);
        }
      }
    }

    Map<String, Label> labelByName = new HashMap<>();
    for (Label l : labels.findByBoardIdOrderByNameAsc(id)) {
      labelByName.put(l.getName().toLowerCase(), l);
    }
    if (bundle.labels() != null) {
      for (ExportLabel el : bundle.labels()) {
        if (el.name() == null || el.name().isBlank()) continue;
        String key = el.name().trim().toLowerCase();
        if (!labelByName.containsKey(key)) {
          Label nl = new Label();
          nl.setId(UUID.randomUUID().toString());
          nl.setBoardId(id);
          nl.setName(el.name().trim());
          nl.setColorToken(LABEL_TOKENS.contains(el.colorToken()) ? el.colorToken() : "indigo");
          labels.save(nl);
          labelByName.put(key, nl);
        }
      }
    }

    if (existingCols.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Crie ao menos uma coluna antes de importar cartões.");
    }
    BoardColumn fallbackCol = existingCols.getFirst();
    Instant now = Instant.now();
    for (ExportTask et : bundle.tasks()) {
      if (et.title() == null || et.title().isBlank()) continue;
      BoardColumn targetCol = et.columnName() != null
              ? colByName.getOrDefault(et.columnName().trim().toLowerCase(), fallbackCol)
              : fallbackCol;

      Task t = new Task();
      t.setId(UUID.randomUUID().toString());
      t.setBoardId(id);
      t.setColumnId(targetCol.getId());
      t.setNumber(b.getNextTaskNumber());
      b.setNextTaskNumber(b.getNextTaskNumber() + 1);
      t.setTitle(et.title().trim());
      t.setDescriptionMd(et.descriptionMd() != null ? et.descriptionMd() : "");
      String priority = List.of("LOW", "MEDIUM", "HIGH", "URGENT").contains(et.priority()) ? et.priority() : "MEDIUM";
      t.setPriority(priority);
      t.setDueDate(validDate(et.dueDate()));
      t.setEstimateMinutes(et.estimateMinutes());

      String lastTaskPos = tasks.findFirstByColumnIdAndDeletedAtIsNullOrderByPositionDesc(targetCol.getId())
              .map(Task::getPosition).orElse(null);
      t.setPosition(FractionalIndex.between(lastTaskPos, null));
      t.setCreatedAt(now);
      t.setUpdatedAt(now);
      if (targetCol.getCategory() == BoardColumn.Category.DOING) t.setStartedAt(now);
      if (targetCol.getCategory() == BoardColumn.Category.DONE) {
        t.setStartedAt(now);
        t.setCompletedAt(now);
      }

      if (et.labelNames() != null) {
        List<Label> attached = new ArrayList<>();
        for (String ln : et.labelNames()) {
          Label found = labelByName.get(ln.trim().toLowerCase());
          if (found != null) attached.add(found);
        }
        t.setLabels(attached);
      }
      tasks.save(t);

      if (et.subtasks() != null) {
        int idx = 0;
        for (ExportSubtask es : et.subtasks()) {
          if (es.title() == null || es.title().isBlank()) continue;
          Subtask st = new Subtask();
          st.setId(UUID.randomUUID().toString());
          st.setTaskId(t.getId());
          st.setTitle(es.title().trim());
          st.setDone(es.done());
          st.setPosition(idx++);
          subtasks.save(st);
        }
      }
    }
    boards.save(b);
    return ResponseEntity.ok()
            .header("X-Backup-Integrity", integrity == BackupSigner.Result.VERIFIED ? "verified" : "unsigned")
            .header(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Backup-Integrity")
            .body(snapshot(uid, id));
  }

  private Object[][] defaultColumnsForTemplate(String template) {
    String tpl = template == null ? "DEFAULT" : template.toUpperCase();
    return switch (tpl) {
      case "SPRINT" -> new Object[][]{
              {"Backlog", BoardColumn.Category.TODO, null},
              {"Em desenvolvimento", BoardColumn.Category.DOING, 3},
              {"Code Review", BoardColumn.Category.DOING, 2},
              {"Concluído", BoardColumn.Category.DONE, null}
      };
      case "STUDY" -> new Object[][]{
              {"Temas a estudar", BoardColumn.Category.TODO, null},
              {"Praticando", BoardColumn.Category.DOING, 2},
              {"Revisado", BoardColumn.Category.DONE, null}
      };
      default -> new Object[][]{
              {"A fazer", BoardColumn.Category.TODO, null},
              {"Em andamento", BoardColumn.Category.DOING, null},
              {"Concluído", BoardColumn.Category.DONE, null}
      };
    };
  }

  private String csvCell(String val) {
    if (val == null) return "";
    return "\"" + val.replace("\"", "\"\"") + "\"";
  }
}