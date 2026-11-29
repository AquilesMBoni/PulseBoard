package com.pulseboard.focus;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "focus_session")
@Getter @Setter @NoArgsConstructor
public class FocusSession {
  @Id
  private String id;
  private String userId;
  private String taskId;
  private String kind; // POMODORO | STOPWATCH
  private Integer plannedSeconds;
  private Instant startedAt;
  private Instant endedAt;
  private Integer durationSeconds;
}
