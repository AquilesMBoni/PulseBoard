package com.pulseboard.task;
import com.pulseboard.board.BoardColumnRepository;
import com.pulseboard.focus.FocusSessionRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Remove definitivamente itens na lixeira há mais de N dias (padrão 30). Roda todo dia às 03:30. */
@Component
public class TrashPurgeJob {
  private static final Logger LOG = LoggerFactory.getLogger(TrashPurgeJob.class);
  private final TaskRepository tasks; private final BoardColumnRepository columns;
  private final SubtaskRepository subtasks; private final FocusSessionRepository focus; private final long days;
  TrashPurgeJob(TaskRepository t, BoardColumnRepository c, SubtaskRepository s, FocusSessionRepository f,
                @Value("${app.trash.retention-days:30}") long days) { tasks = t; columns = c; subtasks = s; focus = f; this.days = days; }

  @Scheduled(cron = "0 30 3 * * *")
  @Transactional
  public int purge() {
    Instant limit = Instant.now().minus(days, ChronoUnit.DAYS);
    var oldTasks = tasks.findByDeletedAtBefore(limit);
    for (Task t : oldTasks) { subtasks.deleteByTaskId(t.getId()); focus.deleteByTaskId(t.getId()); tasks.delete(t); }
    tasks.flush();
    int cols = 0;
    for (var c : columns.findByDeletedAtBefore(limit)) {
      if (tasks.findByColumnId(c.getId()).isEmpty()) { columns.delete(c); cols++; } // só colunas sem cartões remanescentes
    }
    if (!oldTasks.isEmpty() || cols > 0) LOG.info("Lixeira: {} cartões e {} colunas removidos", oldTasks.size(), cols);
    return oldTasks.size() + cols;
  }
}
