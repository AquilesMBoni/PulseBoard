package com.pulseboard.auth;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * Regras mínimas para novas senhas (cadastro e troca), alinhadas ao NIST SP 800-63B:
 * comprimento em vez de regras de composição, e bloqueio de senhas óbvias ou derivadas do e-mail.
 * Classe Java pura (sem Spring) para ser testável isoladamente.
 */
public final class PasswordPolicy {
  public static final int MIN = 8;
  public static final int MAX = 128;

  // Amostra das senhas mais vazadas; para produção, consulte uma lista maior ou o serviço k-anonymity do HIBP.
  private static final Set<String> COMMON = Set.of(
      "12345678", "123456789", "1234567890", "password", "password1", "senha123", "senha1234",
      "qwerty123", "qwertyuiop", "11111111", "00000000", "abc12345", "iloveyou", "admin123",
      "brasil123", "mudar123", "trocar123", "welcome1", "123123123", "87654321", "12341234",
      "pulseboard", "pulseboard123", "flamengo", "corinthians", "palmeiras", "princesa", "estrela1");

  private PasswordPolicy() {}

  /** Mensagem do primeiro problema encontrado, ou vazio se a senha é aceitável. */
  public static Optional<String> problem(String password, String email) {
    if (password == null || password.length() < MIN) {
      return Optional.of("A senha precisa ter pelo menos " + MIN + " caracteres.");
    }
    if (password.length() > MAX) {
      return Optional.of("A senha pode ter no máximo " + MAX + " caracteres.");
    }
    String norm = normalize(password);
    if (COMMON.contains(norm)) {
      return Optional.of("Essa senha é muito comum e aparece em vazamentos. Escolha outra.");
    }
    if (norm.chars().distinct().count() < 4) {
      return Optional.of("A senha repete poucos caracteres. Use uma frase ou mais variedade.");
    }
    if (email != null && email.contains("@")) {
      String user = normalize(email.substring(0, email.indexOf('@')));
      if (user.length() >= 4 && norm.contains(user)) {
        return Optional.of("A senha não pode conter o seu e-mail.");
      }
    }
    return Optional.empty();
  }

  private static String normalize(String s) {
    return Normalizer.normalize(s, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
  }
}
