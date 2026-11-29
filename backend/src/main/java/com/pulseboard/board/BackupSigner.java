package com.pulseboard.board;

import com.pulseboard.common.KeyedHash;

/**
 * Assina e confere backups JSON com HMAC-SHA256.
 *
 * <p>A assinatura cobre a forma canônica do backup (o JSON sem o próprio campo {@code integrity}).
 * Na importação, um arquivo alterado à mão ou corrompido é recusado; backups antigos, sem assinatura,
 * continuam aceitos e a resposta informa isso no cabeçalho {@code X-Backup-Integrity}.
 * Classe Java pura (sem Spring) para ser testável isoladamente.
 */
public final class BackupSigner {
  public static final String PREFIX = "hmac-sha256:";

  public enum Result { VERIFIED, UNSIGNED, INVALID }

  private final KeyedHash hmac;

  public BackupSigner(KeyedHash hmac) {
    this.hmac = hmac;
  }

  public String sign(byte[] canonical) {
    return PREFIX + hmac.hex(canonical);
  }

  public Result verify(byte[] canonical, String integrity) {
    if (integrity == null || integrity.isBlank()) return Result.UNSIGNED;
    return KeyedHash.constantTimeEquals(sign(canonical), integrity.trim()) ? Result.VERIFIED : Result.INVALID;
  }
}
