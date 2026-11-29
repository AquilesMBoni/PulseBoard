package com.pulseboard.team;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Regras de equipe sem Spring: papéis, menções e presença. */
class TeamRulesTest {
  @Test void rolesFollowTheHierarchy() {
    assertTrue(Role.OWNER.atLeast(Role.ADMIN));
    assertTrue(Role.MEMBER.atLeast(Role.VIEWER));
    assertFalse(Role.VIEWER.atLeast(Role.MEMBER));
    assertEquals(Role.ADMIN, Role.parse(" admin ").orElseThrow());
    assertTrue(Role.parse("CHEFE").isEmpty());
  }

  @Test void onlyOwnerGrantsOrManagesAdmins() {
    assertFalse(Role.canGrant(Role.OWNER, Role.OWNER), "ninguém cria outro proprietário");
    assertTrue(Role.canGrant(Role.OWNER, Role.ADMIN));
    assertFalse(Role.canGrant(Role.ADMIN, Role.ADMIN));
    assertTrue(Role.canGrant(Role.ADMIN, Role.MEMBER));
    assertFalse(Role.canGrant(Role.MEMBER, Role.VIEWER));

    assertFalse(Role.canManage(Role.OWNER, Role.OWNER, null), "o dono não é removido");
    assertTrue(Role.canManage(Role.OWNER, Role.ADMIN, Role.MEMBER));
    assertFalse(Role.canManage(Role.ADMIN, Role.ADMIN, null));
    assertTrue(Role.canManage(Role.ADMIN, Role.VIEWER, Role.MEMBER));
    assertFalse(Role.canManage(Role.ADMIN, Role.VIEWER, Role.ADMIN));
    assertFalse(Role.canManage(Role.MEMBER, Role.VIEWER, null));
  }

  @Test void mentionsTrustOnlyTheIdAndRenderAsText() {
    String id = "123e4567-e89b-12d3-a456-426614174000";
    String body = "Oi @[Ana Souza](" + id + "), veja o APP-4 e @[Ana Souza](" + id + ") de novo";
    assertEquals(1, Mentions.userIds(body).size());
    assertTrue(Mentions.userIds(body).contains(id));
    assertEquals("Oi @Ana Souza, veja o APP-4 e @Ana Souza de novo", Mentions.plain(body));
    assertTrue(Mentions.userIds("e-mail@[x](javascript:alert)").isEmpty());
    assertEquals(10, Mentions.preview("a".repeat(50), 10).length());
  }

  @Test void presenceExpiresAfterTheWindow() {
    PresenceRegistry p = new PresenceRegistry();
    Instant t0 = Instant.parse("2026-01-01T00:00:00Z");
    p.beat("b1", "u1", t0);
    p.beat("b1", "u2", t0.plusSeconds(30));
    assertEquals(List.of("u1", "u2"), p.online("b1", t0.plusSeconds(35)));
    assertEquals(List.of("u2"), p.online("b1", t0.plusSeconds(45)));
    p.leave("b1", "u2");
    assertTrue(p.online("b1", t0.plusSeconds(46)).isEmpty());
    assertTrue(p.online("outro", t0).isEmpty());
  }
}
