package com.pulseboard.team;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardInviteRepository extends JpaRepository<BoardInvite, String> {
  List<BoardInvite> findByBoardIdOrderByCreatedAtAsc(String boardId);
  List<BoardInvite> findByEmail(String email);
  Optional<BoardInvite> findByBoardIdAndEmail(String boardId, String email);
}
