package com.pulseboard.auth;

import com.pulseboard.board.BackupSigner;
import com.pulseboard.common.KeyedHash;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfig {

  /**
   * Senhas com Argon2id (vencedor da Password Hashing Competition, recomendado pela OWASP):
   * 19 MiB de memória, 2 iterações, sal aleatório de 16 bytes por senha.
   *
   * <p>O hash é gravado com prefixo ({@code {argon2}...}). Hashes antigos em BCrypt (sem prefixo,
   * criados até a v3) continuam válidos e são refeitos em Argon2id no próximo login bem-sucedido.
   */
  @Bean
  PasswordEncoder passwordEncoder() {
    String idForEncode = "argon2";
    Map<String, PasswordEncoder> encoders = Map.of(
        "argon2", new Argon2PasswordEncoder(16, 32, 1, 19_456, 2),
        "bcrypt", new BCryptPasswordEncoder(12));
    DelegatingPasswordEncoder delegating = new DelegatingPasswordEncoder(idForEncode, encoders);
    delegating.setDefaultPasswordEncoderForMatches(new BCryptPasswordEncoder()); // hashes legados sem {id}
    return delegating;
  }

  /** HMAC para tokens de sessão (refresh) guardados no banco. */
  @Bean
  KeyedHash tokenHasher(@Value("${app.security.hash-secret}") String secret) {
    return KeyedHash.derive(secret, "refresh-token");
  }

  /** HMAC para assinar e conferir backups JSON. */
  @Bean
  BackupSigner backupSigner(@Value("${app.security.hash-secret}") String secret) {
    return new BackupSigner(KeyedHash.derive(secret, "backup"));
  }

  @Bean
  LoginAttemptLimiter loginAttemptLimiter() {
    return LoginAttemptLimiter.defaults();
  }

  @Bean
  SecurityFilterChain chain(HttpSecurity http, JwtService jwt) throws Exception {
    OncePerRequestFilter filter = new OncePerRequestFilter() {
      @Override
      protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain fc)
          throws IOException, ServletException {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Bearer ")) {
          String uid = jwt.parse(h.substring(7));
          if (uid != null) {
            SecurityContextHolder.getContext()
              .setAuthentication(new UsernamePasswordAuthenticationToken(uid, null, List.of()));
          }
        }
        fc.doFilter(req, res);
      }
    };

    return http
      .csrf(c -> c.disable()) // API stateless com Bearer; o cookie de refresh é SameSite=Lax e restrito a /api/v1/auth
      .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
      .headers(h -> h
        .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
        .frameOptions(f -> f.deny()))
      .authorizeHttpRequests(a -> a
        .requestMatchers("/error", "/api/v1/auth/**", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
        .anyRequest().authenticated())
      .exceptionHandling(e -> e.authenticationEntryPoint((q, r, x) -> r.sendError(401)))
      .addFilterBefore(filter, UsernamePasswordAuthenticationFilter.class)
      .build();
  }
}
