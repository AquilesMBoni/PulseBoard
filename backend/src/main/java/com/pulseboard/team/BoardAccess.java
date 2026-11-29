package com.pulseboard.team;

import com.pulseboard.board.Board;
import com.pulseboard.board.BoardRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Porta única de autorização dos quadros. Quem não é membro recebe 404 (não revela que o quadro existe);
 * membro sem o papel necessário recebe 403 com explicação.
 */
@Service
public class BoardAccess {
  private final BoardRepository boards;
  private final BoardMemberRepository members;

  BoardAccess(BoardRepository boards, BoardMemberRepository members) {
    this.boards = boards;
    this.members = members;
  }

  public Board require(String boardId, String userId, Role min) {
    BoardMember m = membership(boardId, userId);
    Role role = Role.parse(m.getRole()).orElse(Role.VIEWER);
    if (!role.atLeast(min)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN,
          "Seu papel neste quadro (" + role.label + ") não permite esta ação. É preciso ser " + min.label + " ou acima.");
    }
    return boards.findById(boardId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  public BoardMember membership(String boardId, String userId) {
    if (boardId == null || userId == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return members.findByBoardIdAndUserId(boardId, userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
  }

  public Role roleOf(String boardId, String userId) {
    return members.findByBoardIdAndUserId(boardId, userId)
        .flatMap(m -> Role.parse(m.getRole()))
        .orElse(null);
  }
}
