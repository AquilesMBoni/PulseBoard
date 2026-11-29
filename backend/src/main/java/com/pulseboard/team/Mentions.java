package com.pulseboard.team;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Menções no chat: o front insere @[Nome](userId); o servidor só confia no userId (e confere se é membro). */
public final class Mentions {
  private static final Pattern TOKEN = Pattern.compile("@\\[([^\\]\\n]{1,80})\\]\\(([0-9a-fA-F-]{8,40})\\)");

  private Mentions() {}

  public static Set<String> userIds(String body) {
    Set<String> ids = new LinkedHashSet<>();
    if (body == null) return ids;
    Matcher m = TOKEN.matcher(body);
    while (m.find()) ids.add(m.group(2));
    return ids;
  }

  /** Texto legível para notificações e prévias: "@[Ana](id)" vira "@Ana". */
  public static String plain(String body) {
    return body == null ? "" : TOKEN.matcher(body).replaceAll("@$1");
  }

  public static String preview(String body, int max) {
    String p = plain(body).replaceAll("\\s+", " ").trim();
    return p.length() > max ? p.substring(0, max - 1) + "…" : p;
  }
}
