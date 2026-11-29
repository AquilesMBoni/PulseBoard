package com.pulseboard.board;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "board")
@Getter @Setter @NoArgsConstructor
public class Board {
  @Id
  private String id;
  private String ownerId;
  private String name;
  private String key;
  private int nextTaskNumber;
  private boolean favorite;
  private Instant archivedAt;
  private Instant createdAt;
}
