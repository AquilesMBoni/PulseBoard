package com.pulseboard.auth;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Auth", description = "Autenticação JWT + Refresh Token em cookie httpOnly (senhas com Argon2id)")
public class AuthController {
  public record Credentials(
      @Email @NotBlank @Size(max = 254) String email,
      @NotBlank @Size(min = PasswordPolicy.MIN, max = PasswordPolicy.MAX) String password,
      @Size(max = 80) String displayName) {}
  public record LoginRequest(@Email @NotBlank @Size(max = 254) String email, @NotBlank @Size(max = PasswordPolicy.MAX) String password) {}
  public record TokenResponse(String accessToken, String userId, String displayName) {}

  /** Login bloqueado temporariamente por excesso de tentativas (tratado em ApiExceptionHandler com Retry-After). */
  public static class TooManyAttemptsException extends RuntimeException {
    private final Duration retryAfter;
    public TooManyAttemptsException(Duration retryAfter) {
      super("Muitas tentativas de login. Aguarde " + humanize(retryAfter) + " e tente de novo.");
      this.retryAfter = retryAfter;
    }
    public Duration retryAfter() { return retryAfter; }
    private static String humanize(Duration d) {
      long s = Math.max(1, d.toSeconds());
      return s < 60 ? s + " s" : ((s + 59) / 60) + " min";
    }
  }

  private final UserRepository users;
  private final PasswordEncoder enc;
  private final JwtService jwt;
  private final LoginAttemptLimiter limiter;
  private final com.pulseboard.team.TeamService team;
  private final com.pulseboard.folder.FolderService folders;
  /** Hash descartável: com e-mail inexistente o servidor faz o mesmo trabalho, sem revelar quem tem conta. */
  private final String dummyHash;

  AuthController(UserRepository u, PasswordEncoder e, JwtService j, LoginAttemptLimiter l,
                 com.pulseboard.team.TeamService t, com.pulseboard.folder.FolderService f) {
    team = t;
    folders = f;
    users = u;
    enc = e;
    jwt = j;
    limiter = l;
    dummyHash = e.encode(UUID.randomUUID().toString());
  }

  static String normalizeEmail(String email) {
    return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Cadastrar novo usuário (senha com Argon2id) e emitir tokens")
  public TokenResponse register(@Valid @RequestBody Credentials c, HttpServletResponse res) {
    String email = normalizeEmail(c.email());
    PasswordPolicy.problem(c.password(), email).ifPresent(msg -> {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
    });
    if (users.findByEmail(email).isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "E-mail já cadastrado");
    }
    User u = new User();
    u.setId(UUID.randomUUID().toString());
    u.setEmail(email);
    u.setPasswordHash(enc.encode(c.password()));
    u.setDisplayName(c.displayName() == null || c.displayName().isBlank() ? email.split("@")[0] : c.displayName().trim());
    u.setTimezone("America/Sao_Paulo");
    u.setThemePref("AUTO");
    u.setCreatedAt(Instant.now());
    users.save(u);
    folders.personalFolder(u); // toda pessoa começa com uma pasta que leva o nome dela
    team.acceptInvites(u);     // convites feitos antes do cadastro viram participação nos quadros

    res.addHeader(HttpHeaders.SET_COOKIE, jwt.issueRefreshCookie(u.getId()).toString());
    return new TokenResponse(jwt.issue(u.getId()), u.getId(), u.getDisplayName());
  }

  @PostMapping("/login")
  @Operation(summary = "Autenticar (com limite de tentativas) e emitir accessToken + cookie httpOnly de refresh")
  public TokenResponse login(@Valid @RequestBody LoginRequest c, HttpServletResponse res) {
    String email = normalizeEmail(c.email());
    String key = "email:" + email;
    limiter.lockRemaining(key).ifPresent(wait -> { throw new TooManyAttemptsException(wait); });

    User u = users.findByEmail(email).orElse(null);
    boolean ok = enc.matches(c.password(), u != null ? u.getPasswordHash() : dummyHash) && u != null;
    if (!ok) {
      limiter.recordFailure(key);
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "E-mail ou senha inválidos.");
    }
    limiter.recordSuccess(key);

    // Migração transparente: hashes antigos (BCrypt) viram Argon2id assim que a senha é conferida
    if (enc.upgradeEncoding(u.getPasswordHash())) {
      u.setPasswordHash(enc.encode(c.password()));
      users.save(u);
    }

    res.addHeader(HttpHeaders.SET_COOKIE, jwt.issueRefreshCookie(u.getId()).toString());
    return new TokenResponse(jwt.issue(u.getId()), u.getId(), u.getDisplayName());
  }

  @PostMapping("/refresh")
  @Operation(summary = "Renovar accessToken usando o refresh token do cookie httpOnly (com rotação e detecção de reuso)")
  public TokenResponse refresh(
      @CookieValue(name = JwtService.REFRESH_COOKIE, required = false) String refreshToken,
      HttpServletResponse res) {
    String userId = jwt.rotateRefreshToken(refreshToken);
    if (userId == null) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sessão expirada. Faça login novamente.");
    }
    User u = users.findById(userId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuário não encontrado"));
    res.addHeader(HttpHeaders.SET_COOKIE, jwt.issueRefreshCookie(u.getId()).toString());
    return new TokenResponse(jwt.issue(u.getId()), u.getId(), u.getDisplayName());
  }

  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Revogar refresh token e limpar cookie httpOnly")
  public void logout(
      @CookieValue(name = JwtService.REFRESH_COOKIE, required = false) String refreshToken,
      HttpServletResponse res) {
    res.addHeader(HttpHeaders.SET_COOKIE, jwt.revokeAndClearCookie(refreshToken).toString());
  }
}
