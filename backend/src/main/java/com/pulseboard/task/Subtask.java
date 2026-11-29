package com.pulseboard.task;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "subtask")
@Getter @Setter @NoArgsConstructor
public class Subtask {
  @Id
  private String id;
  private String taskId;
  private String title;
  private boolean done;
  private int position;
}
