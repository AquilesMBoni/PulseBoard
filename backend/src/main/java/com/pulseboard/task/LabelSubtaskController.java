package com.pulseboard.task;

import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.Role;
import com.pulseboard.board.BoardRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Labels & Subtasks", description = "Gerenciamento de etiquetas do quadro e subtarefas dos cartões")
public class LabelSubtaskController {
  public record LabelReq(@NotBlank @Size(max = 32) String name, @NotBlank String colorToken) {}
  public record UpdateLabel(@Size(min = 1, max = 32) String name, String colorToken) {}
  public record MoveSubtask(@Min(0) int position) {}
  public record CreateSubtask(@NotBlank @Size(max = 160) String title) {}
  public record UpdateSubtask(@Size(max = 160) String title, Boolean done, Integer position) {}

  private final BoardRepository boards;
  private final TaskRepository tasks;
  private final LabelRepository labels;
  private final SubtaskRepository subtasks;

  private final BoardAccess access;

  LabelSubtaskController(BoardRepository b, TaskRepository t, LabelRepository l, SubtaskRepository s, BoardAccess access) {
    this.access = access;
    boards = b;
    tasks = t;
    labels = l;
    subtasks = s;
  }

  // --- LABELS ---
  @GetMapping("/boards/{boardId}/labels")
  @Operation(summary = "Listar etiquetas do quadro")
  public List<Label> listLabels(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    access.require(boardId, uid, Role.VIEWER);
    return labels.findByBoardIdOrderByNameAsc(boardId);
  }

  @PostMapping("/boards/{boardId}/labels")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Criar etiqueta no quadro")
  public Label createLabel(@AuthenticationPrincipal String uid, @PathVariable String boardId, @Valid @RequestBody LabelReq req) {
    access.require(boardId, uid, Role.MEMBER);
    Label l = new Label();
    l.setId(UUID.randomUUID().toString());
    l.setBoardId(boardId);
    l.setName(req.name().trim());
    l.setColorToken(req.colorToken().trim().toLowerCase());
    return labels.save(l);
  }

  @PatchMapping("/labels/{id}")
  @Transactional
  @Operation(summary = "Renomear ou trocar a cor de uma etiqueta")
  public Label updateLabel(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateLabel req) {
    Label l = labels.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(l.getBoardId(), uid, Role.MEMBER);
    if (req.name() != null && !req.name().isBlank()) l.setName(req.name().trim());
    if (req.colorToken() != null && !req.colorToken().isBlank()) l.setColorToken(req.colorToken().trim().toLowerCase());
    return labels.save(l);
  }

  @DeleteMapping("/labels/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Excluir etiqueta do quadro")
  public void deleteLabel(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Label l = labels.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(l.getBoardId(), uid, Role.ADMIN);
    for (Task t : tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(l.getBoardId())) {
      if (t.getLabels().removeIf(x -> x.getId().equals(id))) {
        tasks.save(t);
      }
    }
    labels.delete(l);
  }

  // --- SUBTASKS ---
  @PostMapping("/tasks/{taskId}/subtasks")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Adicionar subtarefa a um cartão")
  public Subtask createSubtask(@AuthenticationPrincipal String uid, @PathVariable String taskId, @Valid @RequestBody CreateSubtask req) {
    Task t = tasks.findByIdAndDeletedAtIsNull(taskId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.MEMBER);

    List<Subtask> existing = subtasks.findByTaskIdOrderByPositionAsc(taskId);
    Subtask s = new Subtask();
    s.setId(UUID.randomUUID().toString());
    s.setTaskId(taskId);
    s.setTitle(req.title().trim());
    s.setDone(false);
    s.setPosition(existing.size());
    return subtasks.save(s);
  }

  @PatchMapping("/subtasks/{id}")
  @Transactional
  @Operation(summary = "Atualizar status concluído ou título da subtarefa")
  public Subtask updateSubtask(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateSubtask req) {
    Subtask s = subtasks.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    Task t = tasks.findById(s.getTaskId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.MEMBER);

    if (req.title() != null && !req.title().isBlank()) s.setTitle(req.title().trim());
    if (req.done() != null) s.setDone(req.done());
    subtasks.save(s);
    if (req.position() != null) reorder(s, req.position()); // renumera a lista inteira (sem posições duplicadas)
    return s;
  }

  @PostMapping("/subtasks/{id}/move")
  @Transactional
  @Operation(summary = "Reordenar subtarefa: position é o índice de destino (0 = primeira); devolve a lista já ordenada")
  public List<Subtask> moveSubtask(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody MoveSubtask req) {
    Subtask s = subtasks.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    Task t = tasks.findById(s.getTaskId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.MEMBER);
    return reorder(s, req.position());
  }

  private List<Subtask> reorder(Subtask moving, int target) {
    List<Subtask> list = new java.util.ArrayList<>(subtasks.findByTaskIdOrderByPositionAsc(moving.getTaskId()));
    list.removeIf(x -> x.getId().equals(moving.getId()));
    list.add(Math.min(Math.max(target, 0), list.size()), moving);
    for (int i = 0; i < list.size(); i++) list.get(i).setPosition(i);
    return subtasks.saveAll(list);
  }

  @DeleteMapping("/subtasks/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Remover subtarefa")
  public void deleteSubtask(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Subtask s = subtasks.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    Task t = tasks.findById(s.getTaskId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(t.getBoardId(), uid, Role.MEMBER);
    subtasks.delete(s);
  }
}
