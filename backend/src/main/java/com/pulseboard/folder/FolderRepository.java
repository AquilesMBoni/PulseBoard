package com.pulseboard.folder;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FolderRepository extends JpaRepository<Folder, String> {
  List<Folder> findByUserIdOrderByPositionAsc(String userId);
  Optional<Folder> findByIdAndUserId(String id, String userId);
  Optional<Folder> findByUserIdAndKind(String userId, String kind);
  Optional<Folder> findFirstByUserIdOrderByPositionDesc(String userId);
}
