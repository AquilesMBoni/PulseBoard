package com.pulseboard.common;

/** Chaves de ordenação fracionárias (base62, ordem ASCII = BINARY do SQLite). between(null,null) gera a 1ª chave. */
public final class FractionalIndex {
  private static final String D = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  private FractionalIndex() {}

  public static String between(String a, String b) {
    if (a == null) a = "";
    if (b != null && !a.isEmpty() && a.compareTo(b) >= 0) {
      throw new IllegalArgumentException("a deve ser < b");
    }
    return mid(a, b);
  }

  private static String mid(String a, String b) {
    if (b != null) {
      int n = 0;
      while (n < b.length() && (n < a.length() ? a.charAt(n) : '0') == b.charAt(n)) n++;
      if (n > 0) return b.substring(0, n) + mid(a.length() > n ? a.substring(n) : "", b.substring(n));
    }
    int da = a.isEmpty() ? 0 : D.indexOf(a.charAt(0));
    int db = b != null ? D.indexOf(b.charAt(0)) : D.length();
    if (db - da > 1) return String.valueOf(D.charAt((int) Math.round(0.5 * (da + db))));
    if (b != null && b.length() > 1) return b.substring(0, 1);
    return D.charAt(da) + mid(a.isEmpty() ? "" : a.substring(1), null);
  }
}
