package com.pulseboard.task;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "label")
@Getter @Setter @NoArgsConstructor
public class Label {
  @Id
  private String id;
  private String boardId;
  private String name;
  private String colorToken;
}
