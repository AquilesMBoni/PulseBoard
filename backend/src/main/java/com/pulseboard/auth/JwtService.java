package com.pulseboard.auth;

import com.pulseboard.common.KeyedHash;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JwtService {
  public static final String REFRESH_COOKIE = "pb_refresh";
  private static final long REUSE_GRACE_SECONDS = 20;
  private final SecretKey key;
  private final long ttlMinutes;
  private final long refreshTtlDays;
  private final RefreshTokenRepository refreshRepo;
  private final KeyedHash tokenHasher;
  private final boolean secureCookie;
  private final SecureRandom random = new SecureRandom();

  JwtService(
      @Value("${app.jwt.secret}") String secret,
      @Value("${app.jwt.ttl-minutes:15}") long ttl,
      @Value("${app.jwt.refresh-ttl-days:7}") long refreshDays,
      @Value("${app.security.secure-cookie:false}") boolean secureCookie,
      RefreshTokenRepository refreshRepo,
      KeyedHash tokenHasher) {
    this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    this.ttlMinutes = ttl;
    this.refreshTtlDays = refreshDays;
    this.secureCookie = secureCookie;
    this.refreshRepo = refreshRepo;
    this.tokenHasher = tokenHasher;
  }

  public String issue(String userId) {
    Instant now = Instant.now();
    return Jwts.builder()
      .subject(userId)
      .issuedAt(Date.from(now))
      .expiration(Date.from(now.plusSeconds(ttlMinutes * 60)))
      .signWith(key)
      .compact();
  }

  public String parse(String token) {
    try {
      return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload().getSubject();
    } catch (JwtException | IllegalArgumentException e) {
      return null;
    }
  }

  @Transactional
  public ResponseCookie issueRefreshCookie(String userId) {
    byte[] raw = new byte[32];
    random.nextBytes(raw);
    String plain = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    Instant now = Instant.now();

    RefreshToken rt = new RefreshToken();
    rt.setId(UUID.randomUUID().toString());
    rt.setUserId(userId);
    rt.setTokenHash(tokenHasher.hex(plain)); // o banco guarda só o HMAC; o valor real vive apenas no cookie
    rt.setCreatedAt(now);
    rt.setExpiresAt(now.plus(refreshTtlDays, ChronoUnit.DAYS));
    refreshRepo.save(rt);

    return ResponseCookie.from(REFRESH_COOKIE, plain)
      .httpOnly(true)
      .secure(secureCookie)
      .sameSite("Lax")
      .path("/api/v1/auth")
      .maxAge(refreshTtlDays * 86400L)
      .build();
  }

  /**
   * Troca o refresh token por um novo (rotação). Se um token JÁ revogado for apresentado de novo,
   * alguém guardou uma cópia dele (roubo de cookie): todas as sessões do usuário são encerradas.
   */
  @Transactional
  public String rotateRefreshToken(String plainToken) {
    if (plainToken == null || plainToken.isBlank()) return null;
    RefreshToken existing = find(plainToken).orElse(null);
    if (existing == null) return null;
    if (existing.getRevokedAt() != null) {
      // tolerância de alguns segundos: duas abas renovando ao mesmo tempo não é roubo
      if (existing.getRevokedAt().isBefore(Instant.now().minusSeconds(REUSE_GRACE_SECONDS))) {
        revokeAll(existing.getUserId());
      }
      return null;
    }
    if (existing.getExpiresAt().isBefore(Instant.now())) return null;
    existing.setRevokedAt(Instant.now());
    refreshRepo.save(existing);
    return existing.getUserId();
  }

  /** Encerra todas as sessões (refresh tokens ativos) do usuário. */
  @Transactional
  public void revokeAll(String userId) {
    Instant now = Instant.now();
    for (RefreshToken rt : refreshRepo.findByUserIdAndRevokedAtIsNull(userId)) {
      rt.setRevokedAt(now);
      refreshRepo.save(rt);
    }
  }

  /** Procura pelo HMAC e, para não derrubar sessões abertas antes da v4, também pelo SHA-256 antigo. */
  private Optional<RefreshToken> find(String plainToken) {
    Optional<RefreshToken> current = refreshRepo.findByTokenHash(tokenHasher.hex(plainToken));
    return current.isPresent() ? current : refreshRepo.findByTokenHash(KeyedHash.legacySha256(plainToken));
  }

  @Transactional
  public ResponseCookie revokeAndClearCookie(String plainToken) {
    if (plainToken != null && !plainToken.isBlank()) {
      find(plainToken).ifPresent(rt -> {
        rt.setRevokedAt(Instant.now());
        refreshRepo.save(rt);
      });
    }
    return ResponseCookie.from(REFRESH_COOKIE, "")
      .httpOnly(true)
      .secure(secureCookie)
      .sameSite("Lax")
      .path("/api/v1/auth")
      .maxAge(0)
      .build();
  }
}
