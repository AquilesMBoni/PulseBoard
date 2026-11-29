package com.pulseboard.team;

import com.pulseboard.auth.User;
import com.pulseboard.auth.UserRepository;
import com.pulseboard.board.Board;
import com.pulseboard.task.Task;
import com.pulseboard.task.TaskRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/boards/{boardId}")
@Tag(name = "Team", description = "Membros, papéis e cargos, convites, presença e chat da equipe do quadro")
public class TeamController {
  public record MemberView(String userId, String displayName, String email, String avatar, String role, String roleLabel,
                           String title, Instant joinedAt, boolean online, Instant lastSeen) {}
  public record InviteView(String id, String email, String role, String title, Instant createdAt) {}
  public record TeamView(String myRole, List<MemberView> members, List<InviteView> invites) {}
  public record AddMember(@NotBlank @Email @Size(max = 254) String email, @NotBlank String role, @Size(max = 60) String title) {}
  public record AddResult(String status, MemberView member, InviteView invite) {}
  public record UpdateMember(String role, @Size(max = 60) String title) {}
  public record PresenceView(List<String> online, long unreadChat, long unreadNotifications) {}
  public record MessageView(String id, String authorId, String body, Instant createdAt) {}
  public record PostMessage(@NotBlank @Size(max = 2000) String body) {}

  private final BoardAccess access;
  private final BoardMemberRepository members;
  private final BoardInviteRepository invites;
  private final BoardMessageRepository messages;
  private final NotificationRepository notificationRepo;
  private final NotificationService notifications;
  private final TeamService team;
  private final UserRepository users;
  private final TaskRepository tasks;
  private final PresenceRegistry presence;

  TeamController(BoardAccess access, BoardMemberRepository members, BoardInviteRepository invites, BoardMessageRepository messages,
                 NotificationRepository notificationRepo, NotificationService notifications, TeamService team,
                 UserRepository users, TaskRepository tasks, PresenceRegistry presence) {
    this.access = access;
    this.members = members;
    this.invites = invites;
    this.messages = messages;
    this.notificationRepo = notificationRepo;
    this.notifications = notifications;
    this.team = team;
    this.users = users;
    this.tasks = tasks;
    this.presence = presence;
  }

  // ---------- membros ----------
  @GetMapping("/members")
  @Operation(summary = "Equipe do quadro: membros (papel, cargo, online) e, para administradores, convites pendentes")
  public TeamView team(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    access.require(boardId, uid, Role.VIEWER);
    Role me = access.roleOf(boardId, uid);
    List<BoardMember> list = members.findByBoardIdOrderByJoinedAtAsc(boardId);
    Map<String, User> byId = usersById(list.stream().map(BoardMember::getUserId).toList());
    Set<String> online = new HashSet<>(presence.online(boardId, Instant.now()));
    List<MemberView> views = list.stream()
        .sorted(Comparator.comparing((BoardMember m) -> -Role.parse(m.getRole()).orElse(Role.VIEWER).ordinal())
            .thenComparing(m -> byId.containsKey(m.getUserId()) ? byId.get(m.getUserId()).getDisplayName().toLowerCase() : ""))
        .map(m -> view(m, byId.get(m.getUserId()), online.contains(m.getUserId()), presence.lastSeen(boardId, m.getUserId())))
        .filter(Objects::nonNull)
        .toList();
    List<InviteView> pending = me != null && me.atLeast(Role.ADMIN)
        ? invites.findByBoardIdOrderByCreatedAtAsc(boardId).stream().map(TeamController::inviteView).toList()
        : List.of();
    return new TeamView(me == null ? null : me.name(), views, pending);
  }

  @PostMapping("/members")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Adicionar membro por e-mail (se ainda não tiver conta, vira convite aceito no cadastro)")
  public AddResult add(@AuthenticationPrincipal String uid, @PathVariable String boardId, @Valid @RequestBody AddMember req) {
    Board board = access.require(boardId, uid, Role.ADMIN);
    Role actor = access.roleOf(boardId, uid);
    Role role = Role.parse(req.role()).orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Papel inválido."));
    if (!Role.canGrant(actor, role)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Só o proprietário pode conceder o papel " + role.label + ".");
    }
    String email = req.email().trim().toLowerCase(Locale.ROOT);
    String title = clean(req.title());
    Optional<User> existing = users.findByEmail(email);
    if (existing.isPresent()) {
      User u = existing.get();
      if (members.findByBoardIdAndUserId(boardId, u.getId()).isPresent()) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, u.getDisplayName() + " já faz parte deste quadro.");
      }
      BoardMember m = team.addMember(boardId, u.getId(), role, title);
      notifications.notify(u.getId(), boardId, null, uid, "MEMBER_ADDED",
          name(uid) + " adicionou você ao quadro “" + board.getName() + "” como " + role.label + ".");
      return new AddResult("ADDED", view(m, u, false, null), null);
    }
    BoardInvite inv = invites.findByBoardIdAndEmail(boardId, email).orElseGet(BoardInvite::new);
    if (inv.getId() == null) {
      inv.setId(UUID.randomUUID().toString());
      inv.setBoardId(boardId);
      inv.setEmail(email);
      inv.setCreatedAt(Instant.now());
    }
    inv.setRole(role.name());
    inv.setTitle(title);
    inv.setInvitedBy(uid);
    invites.save(inv);
    return new AddResult("INVITED", null, inviteView(inv));
  }

  @PatchMapping("/members/{userId}")
  @Transactional
  @Operation(summary = "Mudar papel (administradores) ou cargo (administradores ou a própria pessoa)")
  public MemberView update(@AuthenticationPrincipal String uid, @PathVariable String boardId, @PathVariable String userId,
                           @Valid @RequestBody UpdateMember req) {
    Board board = access.require(boardId, uid, Role.VIEWER);
    Role actor = access.roleOf(boardId, uid);
    BoardMember target = members.findByBoardIdAndUserId(boardId, userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Membro não encontrado."));
    Role targetRole = Role.parse(target.getRole()).orElse(Role.VIEWER);
    boolean self = uid.equals(userId);

    if (req.title() != null) {
      if (!self && !actor.atLeast(Role.ADMIN)) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Só administradores mudam o cargo de outras pessoas.");
      }
      target.setTitle(clean(req.title()));
    }
    if (req.role() != null) {
      Role newRole = Role.parse(req.role()).orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Papel inválido."));
      if (newRole != targetRole) {
        if (self || !Role.canManage(actor, targetRole, newRole)) {
          throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você não pode mudar o papel desta pessoa para " + newRole.label + ".");
        }
        target.setRole(newRole.name());
        notifications.notify(userId, boardId, null, uid, "ROLE_CHANGED",
            name(uid) + " mudou seu papel no quadro “" + board.getName() + "” para " + newRole.label + ".");
      }
    }
    members.save(target);
    return view(target, users.findById(userId).orElse(null),
        presence.online(boardId, Instant.now()).contains(userId), presence.lastSeen(boardId, userId));
  }

  @DeleteMapping("/members/{userId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Remover membro (administradores) ou sair do quadro (a própria pessoa)")
  public void remove(@AuthenticationPrincipal String uid, @PathVariable String boardId, @PathVariable String userId) {
    Board board = access.require(boardId, uid, Role.VIEWER);
    Role actor = access.roleOf(boardId, uid);
    BoardMember target = members.findByBoardIdAndUserId(boardId, userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Membro não encontrado."));
    Role targetRole = Role.parse(target.getRole()).orElse(Role.VIEWER);
    boolean self = uid.equals(userId);
    if (targetRole == Role.OWNER) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O proprietário não pode sair nem ser removido do quadro.");
    }
    if (!self && !Role.canManage(actor, targetRole, null)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Você não pode remover esta pessoa.");
    }
    for (Task t : tasks.findByBoardIdAndAssigneeId(boardId, userId)) { // cartões dela ficam sem responsável
      t.setAssigneeId(null);
      tasks.save(t);
    }
    members.delete(target);
    presence.leave(boardId, userId);
    if (!self) {
      notifications.notify(userId, boardId, null, uid, "MEMBER_REMOVED",
          name(uid) + " removeu você do quadro “" + board.getName() + "”.");
    }
  }

  @DeleteMapping("/invites/{inviteId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Cancelar convite pendente")
  public void cancelInvite(@AuthenticationPrincipal String uid, @PathVariable String boardId, @PathVariable String inviteId) {
    access.require(boardId, uid, Role.ADMIN);
    BoardInvite inv = invites.findById(inviteId).filter(i -> i.getBoardId().equals(boardId))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    Role actor = access.roleOf(boardId, uid);
    if (Role.ADMIN.name().equals(inv.getRole()) && actor != Role.OWNER) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Só o proprietário cancela convites de administrador.");
    }
    invites.delete(inv);
  }

  // ---------- presença ----------
  @PostMapping("/presence")
  @Operation(summary = "Batimento de presença (a cada ~15 s): devolve quem está online e os contadores de não lidos")
  public PresenceView beat(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    BoardMember me = access.membership(boardId, uid);
    Instant now = Instant.now();
    presence.beat(boardId, uid, now);
    Instant since = me.getChatReadAt() != null ? me.getChatReadAt() : me.getJoinedAt();
    long unreadChat = messages.countByBoardIdAndCreatedAtAfterAndAuthorIdNot(boardId, since, uid);
    return new PresenceView(presence.online(boardId, now), unreadChat, notificationRepo.countByUserIdAndReadAtIsNull(uid));
  }

  @DeleteMapping("/presence")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Sair do quadro (fechou a aba ou trocou de quadro)")
  public void leave(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    access.membership(boardId, uid);
    presence.leave(boardId, uid);
  }

  // ---------- chat ----------
  @GetMapping("/messages")
  @Operation(summary = "Mensagens do chat da equipe (sem after: as 50 mais recentes; com after = epoch ms: só as novas)")
  public List<MessageView> messages(@AuthenticationPrincipal String uid, @PathVariable String boardId,
                                    @RequestParam(required = false) Long after) {
    access.require(boardId, uid, Role.VIEWER);
    List<BoardMessage> list;
    if (after == null) {
      list = new ArrayList<>(messages.findByBoardIdOrderByCreatedAtDesc(boardId, PageRequest.of(0, 50)));
      Collections.reverse(list);
    } else {
      list = messages.findByBoardIdAndCreatedAtAfterOrderByCreatedAtAsc(boardId, Instant.ofEpochMilli(after));
    }
    return list.stream().map(TeamController::messageView).toList();
  }

  @PostMapping("/messages")
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Enviar mensagem; menções @[Nome](userId) notificam a pessoa")
  public MessageView post(@AuthenticationPrincipal String uid, @PathVariable String boardId, @Valid @RequestBody PostMessage req) {
    Board board = access.require(boardId, uid, Role.VIEWER);
    BoardMessage m = new BoardMessage();
    m.setId(UUID.randomUUID().toString());
    m.setBoardId(boardId);
    m.setAuthorId(uid);
    m.setBody(req.body().strip());
    m.setCreatedAt(Instant.now());
    messages.save(m);
    BoardMember me = access.membership(boardId, uid);
    me.setChatReadAt(m.getCreatedAt()); // quem escreve já leu tudo até aqui
    members.save(me);

    String author = name(uid);
    for (String mentioned : Mentions.userIds(m.getBody())) {
      if (members.findByBoardIdAndUserId(boardId, mentioned).isPresent()) {
        notifications.notify(mentioned, boardId, null, uid, "MENTION",
            author + " mencionou você no chat de “" + board.getName() + "”: " + Mentions.preview(m.getBody(), 120));
      }
    }
    return messageView(m);
  }

  @PostMapping("/messages/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Marcar o chat do quadro como lido")
  public void read(@AuthenticationPrincipal String uid, @PathVariable String boardId) {
    BoardMember me = access.membership(boardId, uid);
    me.setChatReadAt(Instant.now());
    members.save(me);
  }

  @DeleteMapping("/messages/{messageId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Apagar mensagem (autor ou administradores)")
  public void deleteMessage(@AuthenticationPrincipal String uid, @PathVariable String boardId, @PathVariable String messageId) {
    access.require(boardId, uid, Role.VIEWER);
    BoardMessage m = messages.findById(messageId).filter(x -> x.getBoardId().equals(boardId))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    if (!m.getAuthorId().equals(uid) && !access.roleOf(boardId, uid).atLeast(Role.ADMIN)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Só o autor ou um administrador apaga a mensagem.");
    }
    messages.delete(m);
  }

  // ---------- auxiliares ----------
  private Map<String, User> usersById(Collection<String> ids) {
    return users.findAllById(ids).stream().collect(Collectors.toMap(User::getId, Function.identity()));
  }

  private String name(String userId) {
    return users.findById(userId).map(User::getDisplayName).orElse("Alguém");
  }

  private static String clean(String title) {
    return title == null || title.isBlank() ? null : title.strip();
  }

  static MemberView view(BoardMember m, User u, boolean online, Instant lastSeen) {
    if (u == null) return null;
    Role r = Role.parse(m.getRole()).orElse(Role.VIEWER);
    return new MemberView(u.getId(), u.getDisplayName(), u.getEmail(), u.getAvatar(), r.name(), r.label,
        m.getTitle(), m.getJoinedAt(), online, lastSeen);
  }

  static InviteView inviteView(BoardInvite i) {
    return new InviteView(i.getId(), i.getEmail(), i.getRole(), i.getTitle(), i.getCreatedAt());
  }

  static MessageView messageView(BoardMessage m) {
    return new MessageView(m.getId(), m.getAuthorId(), m.getBody(), m.getCreatedAt());
  }
}
