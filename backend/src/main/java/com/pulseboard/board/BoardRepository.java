package com.pulseboard.board;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardRepository extends JpaRepository<Board, String> {
  Optional<Board> findByIdAndOwnerId(String id, String ownerId);
  List<Board> findByOwnerIdAndArchivedAtIsNull(String ownerId);
  List<Board> findByOwnerIdAndArchivedAtIsNotNull(String ownerId);
}
