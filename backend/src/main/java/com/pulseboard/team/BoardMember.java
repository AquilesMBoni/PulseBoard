package com.pulseboard.team;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

/** Participação de um usuário em um quadro: papel (permissões), cargo (texto livre) e preferências pessoais. */
@Entity
@Table(name = "board_member")
@Getter @Setter @NoArgsConstructor
public class BoardMember {
  @Id
  private String id;
  private String boardId;
  private String userId;
  private String role;
  private String title;
  private boolean favorite;
  private Instant chatReadAt;
  private Instant joinedAt;
  /** Pasta em que ESTA pessoa guardou o quadro (pessoal, como o favorito). */
  private String folderId;
}
