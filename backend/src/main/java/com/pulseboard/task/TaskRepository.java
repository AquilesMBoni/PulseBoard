package com.pulseboard.task;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<Task, String> {
  List<Task> findByDeletedAtBefore(java.time.Instant before);
  List<Task> findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(String boardId);
  List<Task> findByBoardIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(String boardId);
  List<Task> findByColumnIdAndDeletedAtIsNull(String columnId);
  List<Task> findByColumnId(String columnId);
  Optional<Task> findByIdAndDeletedAtIsNull(String id);
  Optional<Task> findFirstByColumnIdAndDeletedAtIsNullOrderByPositionDesc(String columnId);
  List<Task> findByBoardIdAndAssigneeId(String boardId, String assigneeId);
}
