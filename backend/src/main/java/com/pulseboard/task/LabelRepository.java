package com.pulseboard.task;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LabelRepository extends JpaRepository<Label, String> {
  List<Label> findByBoardIdOrderByNameAsc(String boardId);
  Optional<Label> findByIdAndBoardId(String id, String boardId);
}
