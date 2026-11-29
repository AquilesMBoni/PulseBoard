package com.pulseboard.common;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Hash com chave (HMAC-SHA256). Usado onde um SHA-256 simples não basta:
 * tokens de sessão guardados no banco e assinatura de backups.
 *
 * <p>Cada finalidade recebe uma subchave própria derivada da chave mestra ({@link #derive}),
 * assim o mesmo segredo nunca é reutilizado para dois propósitos diferentes.
 * Classe Java pura (sem Spring) para ser testável isoladamente.
 */
public final class KeyedHash {
  private static final String ALG = "HmacSHA256";
  private final byte[] key;

  public KeyedHash(byte[] key) {
    if (key == null || key.length < 32) {
      throw new IllegalArgumentException("A chave do HMAC precisa ter pelo menos 32 bytes.");
    }
    this.key = key.clone();
  }

  /** Deriva uma subchave de 32 bytes para uma finalidade (HMAC(master, "pulseboard:" + purpose)). */
  public static KeyedHash derive(String masterSecret, String purpose) {
    byte[] master = masterSecret.getBytes(StandardCharsets.UTF_8);
    if (master.length < 32) {
      throw new IllegalArgumentException("O segredo mestre precisa ter pelo menos 32 bytes.");
    }
    return new KeyedHash(new KeyedHash(master).mac(("pulseboard:" + purpose).getBytes(StandardCharsets.UTF_8)));
  }

  public byte[] mac(byte[] data) {
    try {
      Mac mac = Mac.getInstance(ALG);
      mac.init(new SecretKeySpec(key, ALG));
      return mac.doFinal(data);
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("HMAC-SHA256 indisponível na JVM", e);
    }
  }

  public String hex(String value) {
    return HexFormat.of().formatHex(mac(value.getBytes(StandardCharsets.UTF_8)));
  }

  public String hex(byte[] value) {
    return HexFormat.of().formatHex(mac(value));
  }

  /** Comparação em tempo constante: não vaza, pelo tempo de resposta, quantos caracteres coincidiram. */
  public static boolean constantTimeEquals(String a, String b) {
    if (a == null || b == null) return false;
    return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
  }

  /** SHA-256 sem chave. Mantido apenas para reconhecer tokens gravados antes da v4. */
  public static String legacySha256(String value) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(md.digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
