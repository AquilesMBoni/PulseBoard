package com.pulseboard.team;

import java.util.Locale;
import java.util.Optional;

/**
 * Papel de um membro no quadro (define permissões). Ordem crescente de poder.
 * <ul>
 *   <li>VIEWER — vê o quadro, conversa no chat e exporta CSV;</li>
 *   <li>MEMBER — cria, edita, move e atribui cartões; usa o timer;</li>
 *   <li>ADMIN — também gerencia colunas, importação, nome do quadro e membros (exceto administradores);</li>
 *   <li>OWNER — dono: único que concede/remove o papel de administrador; não pode ser removido.</li>
 * </ul>
 * Classe Java pura (sem Spring): as regras de equipe são testadas isoladamente.
 */
public enum Role {
  VIEWER("Observador"), MEMBER("Membro"), ADMIN("Administrador"), OWNER("Proprietário");

  public final String label;

  Role(String label) { this.label = label; }

  public boolean atLeast(Role other) { return ordinal() >= other.ordinal(); }

  public static Optional<Role> parse(String raw) {
    if (raw == null) return Optional.empty();
    try { return Optional.of(Role.valueOf(raw.trim().toUpperCase(Locale.ROOT))); }
    catch (IllegalArgumentException e) { return Optional.empty(); }
  }

  /** Quem pode convidar/adicionar alguém com o papel {@code newRole}. */
  public static boolean canGrant(Role actor, Role newRole) {
    if (newRole == OWNER) return false;
    if (newRole == ADMIN) return actor == OWNER;
    return actor.atLeast(ADMIN);
  }

  /** Quem pode mudar o papel de {@code target} para {@code newRole} (ou remover, com newRole = null). */
  public static boolean canManage(Role actor, Role target, Role newRole) {
    if (target == OWNER) return false;                 // o dono não é alterado nem removido
    if (target == ADMIN && actor != OWNER) return false; // só o dono mexe em administradores
    if (newRole != null && !canGrant(actor, newRole)) return false;
    return actor.atLeast(ADMIN);
  }
}
