package com.pulseboard.board;

import com.pulseboard.auth.*;
import com.pulseboard.common.FractionalIndex;
import com.pulseboard.task.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Auth")
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true")
public class DemoController {
  /** Cookie que identifica a conta demo DESTE navegador (antes, todos os visitantes dividiam a mesma conta). */
  static final String DEMO_COOKIE = "pb_demo";
  /** Colegas fictícios que aparecem na equipe dos quadros demo: nome, e-mail, cargo e papel. */
  private static final String[][] TEAMMATES = {
    {"Ana Souza", "ana@demo.pulseboard.local", "Designer de Produto", "ADMIN"},
    {"Bruno Lima", "bruno@demo.pulseboard.local", "Dev Back-end", "MEMBER"},
    {"Carla Mendes", "carla@demo.pulseboard.local", "Analista de QA", "VIEWER"},
  };
  private final UserRepository users;
  private final BoardRepository boards;
  private final BoardColumnRepository columns;
  private final TaskRepository tasks;
  private final LabelRepository labels;
  private final SubtaskRepository subtasks;
  private final PasswordEncoder enc;
  private final JwtService jwt;
  private final com.pulseboard.common.KeyedHash hasher;
  private final com.pulseboard.team.TeamService team;
  private final com.pulseboard.team.BoardMemberRepository members;
  private final com.pulseboard.team.BoardMessageRepository messages;
  private final com.pulseboard.team.NotificationService notifications;
  private final com.pulseboard.folder.FolderService folders;
  private final boolean secureCookie;
  private final java.security.SecureRandom random = new java.security.SecureRandom();

  DemoController(
      UserRepository u, BoardRepository b, BoardColumnRepository c, TaskRepository t,
      LabelRepository l, SubtaskRepository s, PasswordEncoder e, JwtService j,
      com.pulseboard.common.KeyedHash hasher, com.pulseboard.team.TeamService team,
      com.pulseboard.team.BoardMemberRepository members, com.pulseboard.team.BoardMessageRepository messages,
      com.pulseboard.team.NotificationService notifications, com.pulseboard.folder.FolderService folders,
      @org.springframework.beans.factory.annotation.Value("${app.security.secure-cookie:false}") boolean secureCookie) {
    this.folders = folders;
    users = u;
    boards = b;
    columns = c;
    tasks = t;
    labels = l;
    subtasks = s;
    enc = e;
    jwt = j;
    this.hasher = hasher;
    this.team = team;
    this.members = members;
    this.messages = messages;
    this.notifications = notifications;
    this.secureCookie = secureCookie;
  }

  @PostMapping("/demo")
  @Transactional
  @Operation(summary = "Entrar na conta demo deste navegador (criada na primeira vez, com quadro e equipe de exemplo)")
  public AuthController.TokenResponse demo(
      @CookieValue(name = DEMO_COOKIE, required = false) String demoCookie, HttpServletResponse res) {
    User u = demoCookie == null || demoCookie.isBlank() ? null
        : users.findByDemoToken(hasher.hex("demo:" + demoCookie)).orElse(null);
    String cookieValue = demoCookie;
    if (u == null) {
      cookieValue = randomToken();
      u = new User();
      u.setId(UUID.randomUUID().toString());
      u.setEmail("maracuja-" + cookieValue.substring(0, 8).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "x") + "@demo.pulseboard.local");
      u.setPasswordHash(enc.encode(randomToken())); // ninguém sabe a senha: só se entra pelo cookie deste navegador
      u.setDisplayName("Maracujá");
      u.setTimezone("America/Sao_Paulo");
      u.setThemePref("AUTO");
      u.setCreatedAt(Instant.now());
      u.setDemoToken(hasher.hex("demo:" + cookieValue));
      users.save(u);
    }
    if (members.findByUserId(u.getId()).isEmpty()) {
      seed(u);
    }
    res.addHeader(HttpHeaders.SET_COOKIE, jwt.issueRefreshCookie(u.getId()).toString());
    res.addHeader(HttpHeaders.SET_COOKIE, org.springframework.http.ResponseCookie.from(DEMO_COOKIE, cookieValue)
        .httpOnly(true).secure(secureCookie).sameSite("Lax").path("/api/v1/auth").maxAge(180L * 86400).build().toString());
    return new AuthController.TokenResponse(jwt.issue(u.getId()), u.getId(), u.getDisplayName());
  }

  private String randomToken() {
    byte[] raw = new byte[24];
    random.nextBytes(raw);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
  }

  /** Colegas fictícios (criados uma vez). A senha é aleatória e descartada: ninguém entra com essas contas. */
  private List<User> teammates() {
    List<User> list = new ArrayList<>();
    for (String[] tm : TEAMMATES) {
      list.add(users.findByEmail(tm[1]).orElseGet(() -> {
        User n = new User();
        n.setId(UUID.randomUUID().toString());
        n.setEmail(tm[1]);
        n.setPasswordHash(enc.encode(randomToken()));
        n.setDisplayName(tm[0]);
        n.setTimezone("America/Sao_Paulo");
        n.setThemePref("AUTO");
        n.setCreatedAt(Instant.now());
        return users.save(n);
      }));
    }
    return list;
  }

  private void seed(User owner) {
    String ownerId = owner.getId();
    List<Task> created = new ArrayList<>();
    Board b = new Board();
    b.setId(UUID.randomUUID().toString());
    b.setOwnerId(ownerId);
    b.setName("Lançamento App Mobile v2.0");
    b.setKey("APP");
    b.setNextTaskNumber(1);
    b.setCreatedAt(Instant.now());
    boards.save(b);

    Object[][] cols = {
      {"Backlog", BoardColumn.Category.TODO, null},
      {"Em andamento", BoardColumn.Category.DOING, 3},
      {"Em revisão", BoardColumn.Category.DOING, null},
      {"Concluído", BoardColumn.Category.DONE, null}
    };
    List<BoardColumn> cs = new ArrayList<>();
    String pos = null;
    for (Object[] c : cols) {
      BoardColumn col = new BoardColumn();
      col.setId(UUID.randomUUID().toString());
      col.setBoardId(b.getId());
      col.setName((String) c[0]);
      col.setCategory((BoardColumn.Category) c[1]);
      col.setWipLimit((Integer) c[2]);
      pos = FractionalIndex.between(pos, null);
      col.setPosition(pos);
      cs.add(col);
    }
    columns.saveAll(cs);

    Label lFront = makeLabel(b.getId(), "Front-end", "indigo");
    Label lBack = makeLabel(b.getId(), "Back-end", "emerald");
    Label lA11y = makeLabel(b.getId(), "WCAG 2.2 AA", "sky");
    Label lBug = makeLabel(b.getId(), "Bug", "rose");
    labels.saveAll(List.of(lFront, lBack, lA11y, lBug));

    // {colIdx, título, prioridade, diasPrazo, estimativaMin, descriçãoMd, labels, subtasks}
    Object[][] seed = {
      {0, "Definir tokens de acessibilidade WCAG 2.2", "MEDIUM", 6, 90,
        "### Critérios de aceite\n- Contraste mínimo **4.5:1** em textos\n- Foco visível em todos os controles\n- Suporte a `prefers-reduced-motion`",
        List.of(lFront, lA11y), List.of("Auditar paleta escura", "Validar foco nos modais", "Testar leitor de tela")},
      {0, "Especificar telemetria de onboarding", "LOW", 8, 60,
        "Mapear eventos essenciais sem coletar dados sensíveis.", List.of(lBack), List.of()},
      {0, "Configurar rotação de refresh token em cookie", "HIGH", 4, 120,
        "Implementar cookie `httpOnly` com `SameSite=Lax` e revogação no logout.", List.of(lBack), List.of("Criar migration V2", "Testar renovação 401")},
      {1, "Corrigir validação de sessão expirada no mobile", "URGENT", -1, 75,
        "Quando o accessToken expira durante a movimentação de cards, renovar automaticamente.", List.of(lBug, lBack), List.of("Reproduzir cenário 401", "Validar retry automático")},
      {1, "Construir quadro Kanban com teclado e Drag & Drop", "HIGH", 0, 180,
        "Garantir conformidade **WCAG 2.2 (2.5.7)** mantendo botões `↑`/`↓` e seletor de coluna.", List.of(lFront, lA11y), List.of("Atalhos de teclado", "Arrastar entre colunas", "Anúncio aria-live")},
      {1, "Prototipar fluxo de checkout expresso", "MEDIUM", 4, 120,
        "Revisar etapas de confirmação e validação acessível de formulário.", List.of(lFront), List.of()},
      {1, "Revisar mensagens de erro do formulário", "LOW", null, 45,
        "Garantir mensagens descritivas vinculadas via `aria-describedby`.", List.of(lA11y), List.of()},
      {2, "Suíte de testes de integração SQLite + Flyway", "HIGH", 2, 90,
        "Validar persistência de `Instant` em colunas `INTEGER`.", List.of(lBack), List.of("Testar FractionalIndex", "Validar constraints FK")},
      {2, "Otimizar bundle inicial e carregamento de fontes", "MEDIUM", 4, 60,
        "Reduzir CLS e melhorar LCP.", List.of(lFront), List.of()},
      {3, "Estruturar arquitetura de estados com React Query", "HIGH", -3, 150,
        "Optimistic UI com rollback e foco preservado.", List.of(lFront), List.of("Cache snapshot único", "Rollback em erro 409")},
      {3, "Publicar notas da versão 2.0", "LOW", -5, 30,
        "Documentação técnica no Swagger UI.", List.of(lBack), List.of()}
    };

    Map<Integer, String> last = new HashMap<>();
    Instant now = Instant.now();
    for (Object[] s : seed) {
      int colIdx = (Integer) s[0];
      BoardColumn col = cs.get(colIdx);
      Task t = new Task();
      t.setId(UUID.randomUUID().toString());
      t.setBoardId(b.getId());
      t.setColumnId(col.getId());
      t.setNumber(b.getNextTaskNumber());
      b.setNextTaskNumber(b.getNextTaskNumber() + 1);
      t.setTitle((String) s[1]);
      t.setPriority((String) s[2]);
      t.setDueDate(s[3] == null ? null : LocalDate.now().plusDays((Integer) s[3]).toString());
      t.setEstimateMinutes((Integer) s[4]);
      t.setDescriptionMd((String) s[5]);
      @SuppressWarnings("unchecked")
      List<Label> taskLabels = (List<Label>) s[6];
      t.setLabels(new ArrayList<>(taskLabels));

      String p = FractionalIndex.between(last.get(colIdx), null);
      last.put(colIdx, p);
      t.setPosition(p);
      t.setCreatedAt(now.minusSeconds(86400L * 5));
      t.setUpdatedAt(now);
      if (col.getCategory() != BoardColumn.Category.TODO) t.setStartedAt(now.minusSeconds(86400L * 3));
      if (col.getCategory() == BoardColumn.Category.DONE) t.setCompletedAt(now.minusSeconds(86400L));
      tasks.save(t);
      created.add(t);

      @SuppressWarnings("unchecked")
      List<String> subTitles = (List<String>) s[7];
      for (int i = 0; i < subTitles.size(); i++) {
        Subtask st = new Subtask();
        st.setId(UUID.randomUUID().toString());
        st.setTaskId(t.getId());
        st.setTitle(subTitles.get(i));
        st.setDone(i == 0);
        st.setPosition(i);
        subtasks.save(st);
      }
    }
    boards.save(b);
    seedTeam(b, owner, created);
  }

  /** Equipe de exemplo: papéis, cargos, responsáveis, conversa no chat e notificações. */
  private void seedTeam(Board b, User owner, List<Task> created) {
    com.pulseboard.team.BoardMember ownerMember = team.addMember(b.getId(), owner.getId(), com.pulseboard.team.Role.OWNER, "Product Owner");
    // a demo já vem com as duas pastas: a pessoal (com o nome da pessoa) e uma de projeto
    ownerMember.setFolderId(folders.personalFolder(owner).getId());
    members.save(ownerMember);
    folders.create(owner.getId(), "Projetos 2026", com.pulseboard.folder.FolderService.PROJECT, "teal");
    List<User> mates = teammates();
    for (int i = 0; i < mates.size(); i++) {
      team.addMember(b.getId(), mates.get(i).getId(), com.pulseboard.team.Role.valueOf(TEAMMATES[i][3]), TEAMMATES[i][2]);
    }
    User ana = mates.get(0), bruno = mates.get(1), carla = mates.get(2);
    // responsáveis: índices dos cartões na ordem do seed (0 = APP-1)
    String[] assignees = {ana.getId(), null, bruno.getId(), owner.getId(), owner.getId(), ana.getId(), null, bruno.getId(), ana.getId(), bruno.getId(), owner.getId()};
    for (int i = 0; i < created.size() && i < assignees.length; i++) {
      if (assignees[i] != null) {
        created.get(i).setAssigneeId(assignees[i]);
        tasks.save(created.get(i));
      }
    }
    Instant now = Instant.now();
    Object[][] chat = {
      {ana, "Bom dia, time! Subi os novos tokens de cor no Figma. Revisem o contraste do tema escuro, por favor 🎨", 180},
      {carla, "Testei o checkout com leitor de tela: os erros do formulário não estão sendo anunciados. Deixei nota no APP-7.", 95},
      {bruno, "@[" + owner.getDisplayName() + "](" + owner.getId() + ") o APP-4 está derrubando a sessão no mobile. Consegue olhar hoje?", 40},
      {ana, "Fechado! Depois da daily a gente prioriza o APP-5 também.", 12},
    };
    for (Object[] c : chat) {
      com.pulseboard.team.BoardMessage m = new com.pulseboard.team.BoardMessage();
      m.setId(UUID.randomUUID().toString());
      m.setBoardId(b.getId());
      m.setAuthorId(((User) c[0]).getId());
      m.setBody((String) c[1]);
      m.setCreatedAt(now.minusSeconds(60L * (Integer) c[2]));
      messages.save(m);
    }
    String key = b.getKey();
    notifications.notify(owner.getId(), b.getId(), created.size() > 3 ? created.get(3).getId() : null, bruno.getId(), "MENTION",
        "Bruno Lima mencionou você no chat de “" + b.getName() + "”: o APP-4 está derrubando a sessão no mobile.");
    if (created.size() > 4) {
      notifications.notify(owner.getId(), b.getId(), created.get(4).getId(), ana.getId(), "TASK_ASSIGNED",
          "Ana Souza atribuiu " + key + "-" + created.get(4).getNumber() + " — " + created.get(4).getTitle() + " a você.");
    }
  }


  private Label makeLabel(String boardId, String name, String color) {
    Label l = new Label();
    l.setId(UUID.randomUUID().toString());
    l.setBoardId(boardId);
    l.setName(name);
    l.setColorToken(color);
    return l;
  }
}
