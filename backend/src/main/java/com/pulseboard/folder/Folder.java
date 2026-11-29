package com.pulseboard.folder;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

/**
 * Pasta de quadros de UMA pessoa. A pasta {@code PERSONAL} leva o nome da própria pessoa e é criada
 * no cadastro; as demais ({@code PROJECT}) são criadas por ela para agrupar projetos.
 */
@Entity
@Table(name = "folder")
@Getter @Setter @NoArgsConstructor
public class Folder {
  @Id
  private String id;
  private String userId;
  private String name;
  private String kind;
  private String colorToken;
  private String position;
  private Instant createdAt;
}
