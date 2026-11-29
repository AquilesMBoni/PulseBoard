package com.pulseboard.team;

import com.pulseboard.auth.User;
import com.pulseboard.board.BoardRepository;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Operações de equipe reaproveitadas por outros módulos (criação de quadro, cadastro, demo). */
@Service
public class TeamService {
  private final BoardMemberRepository members;
  private final BoardInviteRepository invites;
  private final BoardRepository boards;
  private final NotificationService notifications;

  TeamService(BoardMemberRepository members, BoardInviteRepository invites, BoardRepository boards, NotificationService notifications) {
    this.members = members;
    this.invites = invites;
    this.boards = boards;
    this.notifications = notifications;
  }

  @Transactional
  public BoardMember addMember(String boardId, String userId, Role role, String title) {
    return members.findByBoardIdAndUserId(boardId, userId).orElseGet(() -> {
      BoardMember m = new BoardMember();
      m.setId(UUID.randomUUID().toString());
      m.setBoardId(boardId);
      m.setUserId(userId);
      m.setRole(role.name());
      m.setTitle(title == null || title.isBlank() ? null : title.trim());
      m.setJoinedAt(Instant.now());
      return members.save(m);
    });
  }

  /** No cadastro: convites pendentes para este e-mail viram participação nos quadros. */
  @Transactional
  public void acceptInvites(User u) {
    for (BoardInvite inv : invites.findByEmail(u.getEmail())) {
      Role role = Role.parse(inv.getRole()).filter(r -> r != Role.OWNER).orElse(Role.MEMBER);
      addMember(inv.getBoardId(), u.getId(), role, inv.getTitle());
      String boardName = boards.findById(inv.getBoardId()).map(b -> b.getName()).orElse("quadro");
      notifications.notify(inv.getInvitedBy(), inv.getBoardId(), null, u.getId(), "INVITE_ACCEPTED",
          u.getDisplayName() + " aceitou o convite e entrou no quadro “" + boardName + "”.");
      notifications.notify(u.getId(), inv.getBoardId(), null, inv.getInvitedBy(), "MEMBER_ADDED",
          "Você entrou no quadro “" + boardName + "” como " + role.label + ".");
      invites.delete(inv);
    }
  }
}
