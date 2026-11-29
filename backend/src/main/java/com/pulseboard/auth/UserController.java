package com.pulseboard.auth;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.DateTimeException;
import java.time.ZoneId;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/users")
@Tag(name = "Users", description = "Perfil e preferências do usuário autenticado")
public class UserController {
  public record Me(String id, String email, String displayName, String timezone, String themePref, String avatar) {}
  /** avatar: data URL da foto já reduzida no navegador; string vazia remove a foto. */
  public record UpdateMe(@Size(min = 1, max = 80) String displayName, String timezone,
                         @Pattern(regexp = "LIGHT|DARK|AUTO") String themePref,
                         @Size(max = AVATAR_MAX) String avatar) {}
  static final int AVATAR_MAX = 200_000;
  private static final java.util.regex.Pattern AVATAR = java.util.regex.Pattern.compile("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$");
  public record ChangePassword(@NotBlank @Size(max = PasswordPolicy.MAX) String currentPassword,
                               @NotBlank @Size(min = PasswordPolicy.MIN, max = PasswordPolicy.MAX) String newPassword) {}
  private final UserRepository users;
  private final PasswordEncoder enc;
  private final JwtService jwt;
  UserController(UserRepository u, PasswordEncoder e, JwtService j) { users = u; enc = e; jwt = j; }

  @GetMapping("/me")
  @Operation(summary = "Dados do usuário autenticado")
  public Me me(@AuthenticationPrincipal String uid) { return view(find(uid)); }

  @PatchMapping("/me")
  @Transactional
  @Operation(summary = "Atualizar nome, fuso horário (IANA) e tema (LIGHT, DARK ou AUTO)")
  public Me update(@AuthenticationPrincipal String uid, @Valid @RequestBody UpdateMe req) {
    User u = find(uid);
    if (req.displayName() != null && !req.displayName().isBlank()) u.setDisplayName(req.displayName().trim());
    if (req.timezone() != null) {
      try { ZoneId.of(req.timezone()); } catch (DateTimeException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fuso horário inválido"); }
      u.setTimezone(req.timezone());
    }
    if (req.themePref() != null) u.setThemePref(req.themePref());
    if (req.avatar() != null) {
      if (req.avatar().isEmpty()) u.setAvatar(null);
      else if (AVATAR.matcher(req.avatar()).matches()) u.setAvatar(req.avatar());
      else throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Foto inválida: envie PNG, JPEG ou WebP.");
    }
    return view(users.save(u));
  }
  @PostMapping("/me/password")
  @Transactional
  @Operation(summary = "Trocar a senha (confere a atual, grava em Argon2id e encerra as outras sessões)")
  public AuthController.TokenResponse changePassword(@AuthenticationPrincipal String uid,
                                                     @Valid @RequestBody ChangePassword req,
                                                     HttpServletResponse res) {
    User u = find(uid);
    if (!enc.matches(req.currentPassword(), u.getPasswordHash())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A senha atual não confere.");
    }
    if (req.currentPassword().equals(req.newPassword())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A nova senha precisa ser diferente da atual.");
    }
    PasswordPolicy.problem(req.newPassword(), u.getEmail()).ifPresent(msg -> {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
    });
    u.setPasswordHash(enc.encode(req.newPassword()));
    users.save(u);
    jwt.revokeAll(uid); // quem tinha a senha antiga perde a sessão; este dispositivo recebe uma nova
    res.addHeader(HttpHeaders.SET_COOKIE, jwt.issueRefreshCookie(uid).toString());
    return new AuthController.TokenResponse(jwt.issue(uid), uid, u.getDisplayName());
  }

  private User find(String uid) { return users.findById(uid).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND)); }
  private Me view(User u) { return new Me(u.getId(), u.getEmail(), u.getDisplayName(), u.getTimezone(), u.getThemePref(), u.getAvatar()); }
}
