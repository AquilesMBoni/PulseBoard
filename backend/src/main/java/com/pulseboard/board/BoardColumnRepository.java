package com.pulseboard.board;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardColumnRepository extends JpaRepository<BoardColumn, String> {
  java.util.List<BoardColumn> findByDeletedAtBefore(java.time.Instant before);
  List<BoardColumn> findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(String boardId);
  List<BoardColumn> findByBoardIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(String boardId);
  Optional<BoardColumn> findFirstByBoardIdAndDeletedAtIsNullOrderByPositionDesc(String boardId);
}
