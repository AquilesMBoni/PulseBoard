package com.pulseboard.auth;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "app_user")
@Getter @Setter @NoArgsConstructor
public class User {
  @Id
  private String id;
  private String email;
  private String passwordHash;
  private String displayName;
  private String timezone;
  private String themePref;
  private Instant createdAt;
  /** Foto de perfil como data URL (JPEG/PNG/WebP, até ~150 KB, já reduzida no navegador). */
  private String avatar;
  /** HMAC do cookie da conta demo deste navegador (cada navegador tem a sua demo). */
  private String demoToken;
}
