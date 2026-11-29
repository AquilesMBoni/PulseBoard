package com.pulseboard.team;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

/** Notificação pessoal (convite aceito, atribuição, menção no chat, cartão concluído...). */
@Entity
@Table(name = "notification")
@Getter @Setter @NoArgsConstructor
public class Notification {
  @Id
  private String id;
  private String userId;
  private String boardId;
  private String taskId;
  private String actorId;
  private String type;
  private String text;
  private Instant createdAt;
  private Instant readAt;
}
