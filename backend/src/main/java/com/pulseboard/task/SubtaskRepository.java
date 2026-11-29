package com.pulseboard.task;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubtaskRepository extends JpaRepository<Subtask, String> {
  List<Subtask> findByTaskIdOrderByPositionAsc(String taskId);
  List<Subtask> findByTaskIdInOrderByPositionAsc(List<String> taskIds);
  void deleteByTaskId(String taskId);
}
