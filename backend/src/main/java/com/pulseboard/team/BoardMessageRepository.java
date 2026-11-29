package com.pulseboard.team;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardMessageRepository extends JpaRepository<BoardMessage, String> {
  List<BoardMessage> findByBoardIdOrderByCreatedAtDesc(String boardId, Pageable page);
  List<BoardMessage> findByBoardIdAndCreatedAtAfterOrderByCreatedAtAsc(String boardId, Instant after);
  long countByBoardIdAndCreatedAtAfterAndAuthorIdNot(String boardId, Instant after, String authorId);
}
