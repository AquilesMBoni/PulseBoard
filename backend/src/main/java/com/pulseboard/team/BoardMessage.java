package com.pulseboard.team;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

/** Mensagem do chat da equipe de um quadro. Menções usam o formato @[Nome](userId). */
@Entity
@Table(name = "board_message")
@Getter @Setter @NoArgsConstructor
public class BoardMessage {
  @Id
  private String id;
  private String boardId;
  private String authorId;
  private String body;
  private Instant createdAt;
}
