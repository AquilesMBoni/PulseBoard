package com.pulseboard.team;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

/** Convite para um e-mail que ainda não tem conta; vira membro automaticamente no cadastro. */
@Entity
@Table(name = "board_invite")
@Getter @Setter @NoArgsConstructor
public class BoardInvite {
  @Id
  private String id;
  private String boardId;
  private String email;
  private String role;
  private String title;
  private String invitedBy;
  private Instant createdAt;
}
