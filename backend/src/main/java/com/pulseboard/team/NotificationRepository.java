package com.pulseboard.team;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<Notification, String> {
  List<Notification> findByUserIdOrderByCreatedAtDesc(String userId, Pageable page);
  List<Notification> findByUserIdAndReadAtIsNull(String userId);
  Optional<Notification> findByIdAndUserId(String id, String userId);
  long countByUserIdAndReadAtIsNull(String userId);
}
