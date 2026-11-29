package com.pulseboard.team;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardMemberRepository extends JpaRepository<BoardMember, String> {
  Optional<BoardMember> findByBoardIdAndUserId(String boardId, String userId);
  List<BoardMember> findByBoardIdOrderByJoinedAtAsc(String boardId);
  List<BoardMember> findByUserId(String userId);
  long countByBoardId(String boardId);
}
