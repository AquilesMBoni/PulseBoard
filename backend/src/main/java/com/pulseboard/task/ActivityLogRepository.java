package com.pulseboard.task;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, String> {
  List<ActivityLog> findByTaskIdOrderByCreatedAtDesc(String taskId);
  List<ActivityLog> findByBoardIdAndCreatedAtBeforeOrderByCreatedAtDesc(String boardId, Instant before, Pageable page);
  List<ActivityLog> findTop30ByBoardIdOrderByCreatedAtDesc(String boardId);
}
