package com.pulseboard.focus;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FocusSessionRepository extends JpaRepository<FocusSession, String> {
  Optional<FocusSession> findByUserIdAndEndedAtIsNull(String userId);
  List<FocusSession> findByTaskIdInAndEndedAtIsNotNull(List<String> taskIds);
  List<FocusSession> findByTaskId(String taskId);
  void deleteByTaskId(String taskId);
}
