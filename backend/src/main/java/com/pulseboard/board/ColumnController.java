package com.pulseboard.board;

import com.pulseboard.common.FractionalIndex;
import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.Role;
import com.pulseboard.task.Task;
import com.pulseboard.task.TaskRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Columns", description = "Gerenciamento de colunas, limite WIP, reordenação e lixeira de colunas")
public class ColumnController {
  public record CreateColumn(@NotBlank @Size(max = 60) String name, String category, Integer wipLimit) {}
  public record UpdateColumn(@Size(max = 60) String name, String category, Integer wipLimit, Boolean clearWipLimit) {}
  public record MoveColumn(String afterId, String beforeId) {}

  private final BoardRepository boards;
  private final BoardColumnRepository columns;
  private final TaskRepository tasks;

  private final BoardAccess access;

  ColumnController(BoardRepository b, BoardColumnRepository c, TaskRepository t, BoardAccess access) {
    this.access = access;
    boards = b;
    columns = c;
    tasks = t;
  }

  @PostMapping("/boards/{boardId}/columns")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Criar nova coluna no quadro")
  public BoardColumn create(@AuthenticationPrincipal String uid, @PathVariable String boardId, @Valid @RequestBody CreateColumn req) {
    access.require(boardId, uid, Role.ADMIN);
    String lastPos = columns.findFirstByBoardIdAndDeletedAtIsNullOrderByPositionDesc(boardId)
      .map(BoardColumn::getPosition).orElse(null);

    BoardColumn col = new BoardColumn();
    col.setId(UUID.randomUUID().toString());
    col.setBoardId(boardId);
    col.setName(req.name().trim());
    col.setCategory(parseCategory(req.category(), BoardColumn.Category.DOING));
    col.setWipLimit(req.wipLimit() != null && req.wipLimit() > 0 ? req.wipLimit() : null);
    col.setPosition(FractionalIndex.between(lastPos, null));
    return columns.save(col);
  }

  @PatchMapping("/columns/{id}")
  @Transactional
  @Operation(summary = "Renomear coluna, alterar categoria ou definir/limpar limite WIP")
  public BoardColumn update(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateColumn req) {
    BoardColumn col = ownedColumn(id, uid);
    if (req.name() != null && !req.name().isBlank()) {
      col.setName(req.name().trim());
    }
    if (req.category() != null) {
      col.setCategory(parseCategory(req.category(), col.getCategory()));
    }
    if (Boolean.TRUE.equals(req.clearWipLimit())) {
      col.setWipLimit(null);
    } else if (req.wipLimit() != null) {
      if (req.wipLimit() <= 0) {
        col.setWipLimit(null);
      } else {
        col.setWipLimit(req.wipLimit());
      }
    }
    return columns.save(col);
  }

  @PostMapping("/columns/{id}/move")
  @Transactional
  @Operation(summary = "Reordenar coluna entre vizinhas via Fractional Indexing")
  public BoardColumn move(@AuthenticationPrincipal String uid, @PathVariable String id, @RequestBody MoveColumn req) {
    BoardColumn col = ownedColumn(id, uid);
    String a = req.afterId() == null ? null : neighbourCol(req.afterId(), col.getBoardId(), id).getPosition();
    String b = req.beforeId() == null ? null : neighbourCol(req.beforeId(), col.getBoardId(), id).getPosition();
    if (a != null && b != null && a.compareTo(b) >= 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Vizinhos de coluna fora de ordem.");
    }
    col.setPosition(FractionalIndex.between(a, b));
    return columns.save(col);
  }

  @DeleteMapping("/columns/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Mover coluna (e seus cartões) para a lixeira")
  public void delete(@AuthenticationPrincipal String uid, @PathVariable String id) {
    BoardColumn col = ownedColumn(id, uid);
    List<BoardColumn> active = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(col.getBoardId());
    if (active.size() <= 1) {
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "O quadro precisa manter pelo menos uma coluna ativa.");
    }
    Instant now = Instant.now();
    col.setDeletedAt(now);
    columns.save(col);

    // Move também os cartões ativos dessa coluna para a lixeira para restaurarem juntos
    for (Task t : tasks.findByColumnIdAndDeletedAtIsNull(col.getId())) {
      t.setDeletedAt(now);
      tasks.save(t);
    }
  }

  @GetMapping("/boards/{boardId}/columns/trash")
  @Operation(summary = "Listar colunas excluídas na lixeira do quadro")
  public List<BoardColumn> trash(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    access.require(boardId, uid, Role.VIEWER);
    return columns.findByBoardIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(boardId);
  }

  @PostMapping("/columns/{id}/restore")
  @Transactional
  @Operation(summary = "Restaurar coluna excluída da lixeira")
  public BoardColumn restore(@AuthenticationPrincipal String uid, @PathVariable String id) {
    BoardColumn col = columns.findById(id)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(col.getBoardId(), uid, Role.ADMIN);
    Instant deletedTimestamp = col.getDeletedAt();
    col.setDeletedAt(null);
    String lastPos = columns.findFirstByBoardIdAndDeletedAtIsNullOrderByPositionDesc(col.getBoardId())
      .map(BoardColumn::getPosition).orElse(null);
    col.setPosition(FractionalIndex.between(lastPos, null));
    columns.save(col);

    // Restaura cartões que foram excluídos junto com a coluna
    if (deletedTimestamp != null) {
      for (Task t : tasks.findByColumnId(col.getId())) {
        if (deletedTimestamp.equals(t.getDeletedAt())) {
          t.setDeletedAt(null);
          tasks.save(t);
        }
      }
    }
    return col;
  }

  private BoardColumn ownedColumn(String columnId, String uid) {
    BoardColumn col = columns.findById(columnId)
      .filter(c -> c.getDeletedAt() == null)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    access.require(col.getBoardId(), uid, Role.ADMIN);
    return col;
  }

  private BoardColumn neighbourCol(String id, String boardId, String movingId) {
    return columns.findById(id)
      .filter(c -> c.getBoardId().equals(boardId) && c.getDeletedAt() == null && !c.getId().equals(movingId))
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Coluna vizinha inválida"));
  }

  private BoardColumn.Category parseCategory(String raw, BoardColumn.Category fallback) {
    if (raw == null || raw.isBlank()) return fallback;
    try {
      return BoardColumn.Category.valueOf(raw.toUpperCase());
    } catch (IllegalArgumentException e) {
      return fallback;
    }
  }
}
