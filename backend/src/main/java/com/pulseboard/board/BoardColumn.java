package com.pulseboard.board;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "board_column")
@Getter @Setter @NoArgsConstructor
public class BoardColumn {
  @Id
  private String id;
  private String boardId;
  private String name;
  private String position;
  @Enumerated(EnumType.STRING)
  private Category category;
  private Integer wipLimit;
  private Instant deletedAt;
  @Version
  private Long version;

  public enum Category { TODO, DOING, DONE }
}
