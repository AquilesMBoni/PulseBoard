package com.pulseboard.task;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "activity_log")
@Getter @Setter @NoArgsConstructor
public class ActivityLog {
  @Id
  private String id;
  private String boardId;
  private String taskId;
  private String actorId;
  private String type;
  private String payloadJson;
  private Instant createdAt;
}
