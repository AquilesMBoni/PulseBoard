package com.pulseboard.folder;

import com.pulseboard.auth.User;
import com.pulseboard.common.FractionalIndex;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Criação de pastas reaproveitada pelo cadastro, pela demo e pelo controller. */
@Service
public class FolderService {
  public static final String PERSONAL = "PERSONAL";
  public static final String PROJECT = "PROJECT";

  private final FolderRepository folders;

  FolderService(FolderRepository folders) {
    this.folders = folders;
  }

  /** A pasta com o nome da pessoa. Criada uma vez; se já existe, é devolvida como está. */
  @Transactional
  public Folder personalFolder(User user) {
    return folders.findByUserIdAndKind(user.getId(), PERSONAL)
        .orElseGet(() -> create(user.getId(), user.getDisplayName(), PERSONAL, "indigo"));
  }

  @Transactional
  public Folder create(String userId, String name, String kind, String colorToken) {
    Folder f = new Folder();
    f.setId(UUID.randomUUID().toString());
    f.setUserId(userId);
    f.setName(name == null || name.isBlank() ? "Nova pasta" : name.trim());
    f.setKind(kind);
    f.setColorToken(colorToken == null || colorToken.isBlank() ? "indigo" : colorToken);
    f.setPosition(FractionalIndex.between(
        folders.findFirstByUserIdOrderByPositionDesc(userId).map(Folder::getPosition).orElse(null), null));
    f.setCreatedAt(Instant.now());
    return folders.save(f);
  }
}
