package com.pulseboard.task;

import java.time.Instant;
import java.util.List;

/** DTO completo do cartão com etiquetas, subtarefas e minutos focados para o front-end. */
public record TaskView(
  String id,
  String boardId,
  String columnId,
  int number,
  String title,
  String descriptionMd,
  String priority,
  String dueDate,
  Integer estimateMinutes,
  String position,
  Instant startedAt,
  Instant completedAt,
  Instant deletedAt,
  Instant createdAt,
  Instant updatedAt,
  Long version,
  List<Label> labels,
  List<Subtask> subtasks,
  int focusedMinutes,
  String assigneeId
) {
  public static TaskView from(Task t, List<Subtask> subs, int focusedMinutes) {
    return new TaskView(
      t.getId(), t.getBoardId(), t.getColumnId(), t.getNumber(), t.getTitle(),
      t.getDescriptionMd() == null ? "" : t.getDescriptionMd(),
      t.getPriority(), t.getDueDate(), t.getEstimateMinutes(), t.getPosition(),
      t.getStartedAt(), t.getCompletedAt(), t.getDeletedAt(), t.getCreatedAt(),
      t.getUpdatedAt(), t.getVersion(),
      t.getLabels() == null ? List.of() : t.getLabels(),
      subs == null ? List.of() : subs,
      focusedMinutes,
      t.getAssigneeId()
    );
  }
}
