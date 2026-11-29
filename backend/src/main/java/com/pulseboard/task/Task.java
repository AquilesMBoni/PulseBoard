package com.pulseboard.task;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.*;

@Entity
@Table(name = "task")
@Getter @Setter @NoArgsConstructor
public class Task {
  @Id
  private String id;
  private String boardId;
  private String columnId;
  private int number;
  private String title;
  @Column(name = "description_md")
  private String descriptionMd;
  private String priority;
  private String dueDate;
  private Integer estimateMinutes;
  private String position;
  private Instant startedAt;
  private Instant completedAt;
  private Instant deletedAt;
  private Instant createdAt;
  private Instant updatedAt;
  /** Responsável (membro do quadro), opcional. */
  private String assigneeId;
  @Version
  private Long version;

  @ManyToMany(fetch = FetchType.EAGER)
  @JoinTable(
    name = "task_label",
    joinColumns = @JoinColumn(name = "task_id"),
    inverseJoinColumns = @JoinColumn(name = "label_id")
  )
  private List<Label> labels = new ArrayList<>();
}
