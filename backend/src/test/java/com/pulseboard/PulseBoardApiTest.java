package com.pulseboard;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.jayway.jsonpath.JsonPath;
import com.pulseboard.auth.RefreshToken;
import com.pulseboard.auth.RefreshTokenRepository;
import com.pulseboard.auth.User;
import com.pulseboard.auth.UserRepository;
import com.pulseboard.task.Task;
import com.pulseboard.task.TaskRepository;
import com.pulseboard.task.TrashPurgeJob;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Integração de ponta a ponta com SQLite REAL em arquivo temporário (mesmo motor da produção, ao contrário de H2). */
@SpringBootTest
@AutoConfigureMockMvc
class PulseBoardApiTest {
  static final Path DB = tempDb();
  static Path tempDb() {
    try { Path p = Files.createTempFile("pulseboard-test-", ".db"); p.toFile().deleteOnExit(); return p; }
    catch (IOException e) { throw new UncheckedIOException(e); }
  }
  @DynamicPropertySource
  static void props(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", () -> "jdbc:sqlite:" + DB.toAbsolutePath()
        + "?foreign_keys=on&journal_mode=WAL&busy_timeout=5000&transaction_mode=IMMEDIATE");
    r.add("app.assistant.api-key", () -> ""); // os testes nunca chamam a IA externa
  }

  @Autowired MockMvc mvc;
  @Autowired TaskRepository taskRepo;
  @Autowired TrashPurgeJob purgeJob;
  @Autowired UserRepository userRepo;
  @Autowired RefreshTokenRepository refreshRepo;
  @Autowired ObjectMapper mapper;

  // ---------- helpers ----------
  private String json(MockHttpServletRequestBuilder req, String token, String body, int expected) throws Exception {
    if (token != null) req.header("Authorization", "Bearer " + token);
    if (body != null) req.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(req).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
  }
  private String register() throws Exception {
    String body = "{\"email\":\"" + UUID.randomUUID() + "@teste.com\",\"password\":\"senha12345\",\"displayName\":\"T\"}";
    return JsonPath.read(json(post("/api/v1/auth/register"), null, body, 201), "$.accessToken");
  }
  private String newBoard(String token) throws Exception {
    return JsonPath.read(json(post("/api/v1/boards"), token, "{\"name\":\"Teste\",\"key\":\"TS\"}", 201), "$.id");
  }
  private String columnId(String token, String boardId, int index) throws Exception {
    return JsonPath.read(json(get("/api/v1/boards/" + boardId), token, null, 200), "$.columns[" + index + "].id");
  }
  private String newTask(String token, String boardId, String colId) throws Exception {
    return JsonPath.read(json(post("/api/v1/boards/" + boardId + "/tasks"), token,
        "{\"columnId\":\"" + colId + "\",\"title\":\"Cartão\"}", 201), "$.id");
  }

  // ---------- autenticação ----------
  @Test void registerLoginAndRejectWrongPassword() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    String cred = "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}";
    json(post("/api/v1/auth/register"), null, cred, 201);
    json(post("/api/v1/auth/login"), null, cred, 200);
    json(post("/api/v1/auth/login"), null, "{\"email\":\"" + email + "\",\"password\":\"errada12345\"}", 401);
  }
  @Test void shortPasswordReturns400NotMasked401() throws Exception {
    // regressão: /error precisava estar liberado, senão todo erro virava 401
    json(post("/api/v1/auth/register"), null, "{\"email\":\"a@b.com\",\"password\":\"12345\"}", 400);
  }
  @Test void protectedEndpointRequiresToken() throws Exception { json(get("/api/v1/boards"), null, null, 401); }

  // ---------- isolamento entre usuários ----------
  @Test void otherUsersBoardAndTaskReturn404() throws Exception {
    String a = register(), b = register(), boardId = newBoard(a);
    String taskId = newTask(a, boardId, columnId(a, boardId, 0));
    json(get("/api/v1/boards/" + boardId), b, null, 404);
    json(patch("/api/v1/tasks/" + taskId), b, "{\"title\":\"invasão\"}", 404);
    json(get("/api/v1/tasks/" + taskId), b, null, 404);
  }

  // ---------- fluxo de cartões ----------
  @Test void createIsIdempotentWithClientUuid() throws Exception {
    String t = register(), boardId = newBoard(t), col = columnId(t, boardId, 0), id = UUID.randomUUID().toString();
    String body = "{\"id\":\"" + id + "\",\"columnId\":\"" + col + "\",\"title\":\"Único\"}";
    json(post("/api/v1/boards/" + boardId + "/tasks"), t, body, 201);
    // segundo POST com o mesmo id não pode duplicar nem estourar 500
    int status = mvc.perform(post("/api/v1/boards/" + boardId + "/tasks").header("Authorization", "Bearer " + t)
        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
    assertTrue(status < 500, "criação repetida não pode dar erro de servidor: " + status);
    int count = JsonPath.read(json(get("/api/v1/boards/" + boardId), t, null, 200), "$.tasks.length()");
    assertEquals(1, count);
  }
  @Test void moveWithStaleVersionReturns409() throws Exception {
    String t = register(), boardId = newBoard(t), todo = columnId(t, boardId, 0), doing = columnId(t, boardId, 1);
    String taskId = newTask(t, boardId, todo);
    json(post("/api/v1/tasks/" + taskId + "/move"), t, "{\"columnId\":\"" + doing + "\",\"version\":999}", 409);
    json(patch("/api/v1/tasks/" + taskId), t, "{\"title\":\"x\",\"version\":999}", 409);
  }
  @Test void moveWithCurrentVersionSucceedsAndBumpsVersion() throws Exception {
    String t = register(), boardId = newBoard(t), todo = columnId(t, boardId, 0), doing = columnId(t, boardId, 1);
    String taskId = newTask(t, boardId, todo);
    int v = JsonPath.read(json(get("/api/v1/tasks/" + taskId), t, null, 200), "$.version");
    String res = json(post("/api/v1/tasks/" + taskId + "/move"), t, "{\"columnId\":\"" + doing + "\",\"version\":" + v + "}", 200);
    int next = JsonPath.read(res, "$.version");
    assertTrue(next > v, "version deve avançar após mover");
    json(post("/api/v1/tasks/" + taskId + "/move"), t, "{\"columnId\":\"" + todo + "\",\"version\":" + v + "}", 409); // versão antiga
  }
  @Test void skippingDoingStillSetsStartedAtForCycleTime() throws Exception {
    String t = register(), boardId = newBoard(t), todo = columnId(t, boardId, 0), done = columnId(t, boardId, 2);
    String taskId = newTask(t, boardId, todo);
    json(post("/api/v1/tasks/" + taskId + "/move"), t, "{\"columnId\":\"" + done + "\"}", 200);
    String view = json(get("/api/v1/tasks/" + taskId), t, null, 200);
    assertNotNull(JsonPath.read(view, "$.startedAt"));
    assertNotNull(JsonPath.read(view, "$.completedAt"));
  }

  // ---------- lixeira ----------
  @Test void softDeleteHidesAndRestoreBringsBack() throws Exception {
    String t = register(), boardId = newBoard(t), taskId = newTask(t, boardId, columnId(t, boardId, 0));
    json(delete("/api/v1/tasks/" + taskId), t, null, 204);
    assertEquals(0, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId), t, null, 200), "$.tasks.length()"));
    json(post("/api/v1/tasks/" + taskId + "/restore"), t, null, 200);
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId), t, null, 200), "$.tasks.length()"));
  }
  @Test void purgeJobRemovesOnlyItemsOlderThanRetention() throws Exception {
    String t = register(), boardId = newBoard(t), col = columnId(t, boardId, 0);
    String oldId = newTask(t, boardId, col), recentId = newTask(t, boardId, col);
    json(delete("/api/v1/tasks/" + oldId), t, null, 204);
    json(delete("/api/v1/tasks/" + recentId), t, null, 204);
    Task old = taskRepo.findById(oldId).orElseThrow();
    old.setDeletedAt(Instant.now().minus(31, ChronoUnit.DAYS));
    taskRepo.save(old);
    purgeJob.purge();
    assertTrue(taskRepo.findById(oldId).isEmpty(), "cartão com 31 dias na lixeira deve ser apagado");
    assertTrue(taskRepo.findById(recentId).isPresent(), "cartão recente deve permanecer na lixeira");
  }

  // ---------- quadros: favoritar, renomear, arquivar ----------
  @Test void boardCanBeFavoritedRenamedAndArchived() throws Exception {
    String t = register(), id = newBoard(t);
    String res = json(patch("/api/v1/boards/" + id), t, "{\"name\":\"Renomeado\",\"favorite\":true}", 200);
    assertEquals("Renomeado", JsonPath.read(res, "$.name"));
    assertEquals(true, JsonPath.read(res, "$.favorite"));
    json(patch("/api/v1/boards/" + id), t, "{\"archived\":true}", 200);
    assertEquals(0, (int) JsonPath.read(json(get("/api/v1/boards"), t, null, 200), "$.length()"));
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/boards?archived=true"), t, null, 200), "$.length()"));
    json(patch("/api/v1/boards/" + id), t, "{\"archived\":false}", 200);
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/boards"), t, null, 200), "$.length()"));
    json(patch("/api/v1/boards/" + id), register(), "{\"favorite\":true}", 404); // outro usuário
  }

  // ---------- perfil ----------
  @Test void meReturnsAndUpdatesPreferences() throws Exception {
    String t = register();
    assertEquals("AUTO", JsonPath.read(json(get("/api/v1/users/me"), t, null, 200), "$.themePref"));
    String res = json(patch("/api/v1/users/me"), t, "{\"themePref\":\"DARK\",\"timezone\":\"America/Sao_Paulo\"}", 200);
    assertEquals("DARK", JsonPath.read(res, "$.themePref"));
    json(patch("/api/v1/users/me"), t, "{\"themePref\":\"ROXO\"}", 400);
    json(patch("/api/v1/users/me"), t, "{\"timezone\":\"Marte/Olympus\"}", 400);
  }

  // ---------- etiquetas e subtarefas ----------
  @Test void labelCanBePatchedOnlyByItsOwner() throws Exception {
    String t = register(), boardId = newBoard(t);
    String labelId = JsonPath.read(json(post("/api/v1/boards/" + boardId + "/labels"), t, "{\"name\":\"Bug\",\"colorToken\":\"rose\"}", 201), "$.id");
    String res = json(patch("/api/v1/labels/" + labelId), t, "{\"name\":\"Defeito\",\"colorToken\":\"SKY\"}", 200);
    assertEquals("Defeito", JsonPath.read(res, "$.name"));
    assertEquals("sky", JsonPath.read(res, "$.colorToken"));
    json(patch("/api/v1/labels/" + labelId), register(), "{\"name\":\"invasão\"}", 404);
  }
  @Test void subtaskMoveRenumbersWithoutDuplicates() throws Exception {
    String t = register(), boardId = newBoard(t), taskId = newTask(t, boardId, columnId(t, boardId, 0));
    String c = null;
    for (String title : new String[]{"A", "B", "C"}) {
      c = JsonPath.read(json(post("/api/v1/tasks/" + taskId + "/subtasks"), t, "{\"title\":\"" + title + "\"}", 201), "$.id");
    }
    String res = json(post("/api/v1/subtasks/" + c + "/move"), t, "{\"position\":0}", 200); // C vai para o início
    assertEquals("C", JsonPath.read(res, "$[0].title"));
    assertEquals("A", JsonPath.read(res, "$[1].title"));
    assertEquals("B", JsonPath.read(res, "$[2].title"));
    for (int i = 0; i < 3; i++) assertEquals(i, (int) JsonPath.read(res, "$[" + i + "].position"));
    String clamped = json(post("/api/v1/subtasks/" + c + "/move"), t, "{\"position\":99}", 200); // além do fim = último
    assertEquals("C", JsonPath.read(clamped, "$[2].title"));
  }

  // ---------- analytics e feed ----------
  @Test void analyticsHasWeeklySeriesAndRespectsPeriod() throws Exception {
    String t = register(), boardId = newBoard(t), todo = columnId(t, boardId, 0), done = columnId(t, boardId, 2);
    String taskId = newTask(t, boardId, todo);
    json(post("/api/v1/tasks/" + taskId + "/move"), t, "{\"columnId\":\"" + done + "\"}", 200);

    String all = json(get("/api/v1/boards/" + boardId + "/analytics"), t, null, 200);
    assertEquals(8, (int) JsonPath.read(all, "$.weekly.length()"), "padrão: 8 semanas");
    assertEquals(1, (int) JsonPath.read(all, "$.doneTasks"));
    java.util.List<Integer> perWeek = JsonPath.read(all, "$.weekly[*].completed");
    int completedWeekly = perWeek.stream().mapToInt(Integer::intValue).sum();
    assertEquals(1, completedWeekly);

    String today = LocalDate.now(ZoneId.of("America/Sao_Paulo")).toString();
    String now = json(get("/api/v1/boards/" + boardId + "/analytics?from=" + today + "&to=" + today), t, null, 200);
    assertEquals(1, (int) JsonPath.read(now, "$.doneTasks"));
    assertEquals(today, JsonPath.read(now, "$.to"));

    String past = json(get("/api/v1/boards/" + boardId + "/analytics?from=2020-01-01&to=2020-01-31"), t, null, 200);
    assertEquals(0, (int) JsonPath.read(past, "$.doneTasks"));
    assertEquals(5, (int) JsonPath.read(past, "$.weekly.length()"));
    json(get("/api/v1/boards/" + boardId + "/analytics?from=2026-02-01&to=2026-01-01"), t, null, 400);
    json(get("/api/v1/boards/" + boardId + "/analytics"), register(), null, 404);
  }
  @Test void boardActivityFeedPaginatesWithCursor() throws Exception {
    String t = register(), boardId = newBoard(t), col = columnId(t, boardId, 0);
    newTask(t, boardId, col); newTask(t, boardId, col);
    assertTrue((int) JsonPath.read(json(get("/api/v1/boards/" + boardId + "/activity"), t, null, 200), "$.length()") >= 2);
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId + "/activity?limit=1"), t, null, 200), "$.length()"));
    assertEquals(0, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId + "/activity?before=0"), t, null, 200), "$.length()"));
    json(get("/api/v1/boards/" + boardId + "/activity"), register(), null, 404);
  }

  // ---------- segurança com hash (v4) ----------
  private MockHttpServletResponse raw(MockHttpServletRequestBuilder req, String body, Cookie cookie) throws Exception {
    if (body != null) req.contentType(MediaType.APPLICATION_JSON).content(body);
    if (cookie != null) req.cookie(cookie);
    return mvc.perform(req).andReturn().getResponse();
  }

  @Test void passwordsUseArgon2AndLegacyBcryptIsUpgradedOnLogin() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    json(post("/api/v1/auth/register"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 201);
    String hash = userRepo.findByEmail(email).orElseThrow().getPasswordHash();
    assertTrue(hash.startsWith("{argon2}"), "nova senha deve ser Argon2id: " + hash);
    assertFalse(hash.contains("senha12345"));

    // conta antiga (v3): BCrypt sem prefixo continua entrando e é migrada para Argon2id
    User u = userRepo.findByEmail(email).orElseThrow();
    u.setPasswordHash(new BCryptPasswordEncoder().encode("senha12345"));
    userRepo.save(u);
    json(post("/api/v1/auth/login"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 200);
    assertTrue(userRepo.findByEmail(email).orElseThrow().getPasswordHash().startsWith("{argon2}"));
  }

  @Test void weakOrCommonPasswordIsRejectedOnRegister() throws Exception {
    String res = json(post("/api/v1/auth/register"), null, "{\"email\":\"" + UUID.randomUUID() + "@t.com\",\"password\":\"12345678\"}", 400);
    assertTrue(((String) JsonPath.read(res, "$.detail")).contains("comum"));
  }

  @Test void loginIsLockedAfterRepeatedFailures() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    json(post("/api/v1/auth/register"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 201);
    String wrong = "{\"email\":\"" + email + "\",\"password\":\"errada12345\"}";
    for (int i = 0; i < 5; i++) {
      String res = json(post("/api/v1/auth/login"), null, wrong, 401);
      assertEquals("E-mail ou senha inválidos.", JsonPath.read(res, "$.detail"));
    }
    MockHttpServletResponse locked = raw(post("/api/v1/auth/login"), "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", null);
    assertEquals(429, locked.getStatus(), "bloqueado mesmo com a senha certa");
    assertNotNull(locked.getHeader("Retry-After"));
  }

  @Test void unknownEmailAndWrongPasswordLookTheSame() throws Exception {
    String a = json(post("/api/v1/auth/login"), null, "{\"email\":\"" + UUID.randomUUID() + "@x.com\",\"password\":\"qualquer123\"}", 401);
    assertEquals("E-mail ou senha inválidos.", JsonPath.read(a, "$.detail"));
  }

  @Test void reusingARotatedRefreshTokenRevokesAllSessions() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    MockHttpServletResponse reg = raw(post("/api/v1/auth/register"), "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", null);
    Cookie first = reg.getCookie("pb_refresh");
    assertNotNull(first);
    String userId = JsonPath.read(reg.getContentAsString(), "$.userId");
    for (RefreshToken rt : refreshRepo.findAll()) {
      if (rt.getUserId().equals(userId)) assertNotEquals(first.getValue(), rt.getTokenHash(), "o banco guarda só o HMAC");
    }

    MockHttpServletResponse rotated = raw(post("/api/v1/auth/refresh"), null, first);
    assertEquals(200, rotated.getStatus());
    Cookie second = rotated.getCookie("pb_refresh");

    // simula o reuso depois da janela de tolerância (cookie roubado usado mais tarde)
    for (RefreshToken rt : refreshRepo.findAll()) {
      if (rt.getUserId().equals(userId) && rt.getRevokedAt() != null) {
        rt.setRevokedAt(Instant.now().minusSeconds(120));
        refreshRepo.save(rt);
      }
    }
    assertEquals(401, raw(post("/api/v1/auth/refresh"), null, first).getStatus());
    assertEquals(401, raw(post("/api/v1/auth/refresh"), null, second).getStatus(), "o token legítimo também cai");
  }

  @Test void changePasswordChecksCurrentAndInvalidatesOldOne() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    String t = JsonPath.read(json(post("/api/v1/auth/register"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 201), "$.accessToken");
    json(post("/api/v1/users/me/password"), t, "{\"currentPassword\":\"errada12345\",\"newPassword\":\"nova-frase-segura\"}", 400);
    String res = json(post("/api/v1/users/me/password"), t, "{\"currentPassword\":\"senha12345\",\"newPassword\":\"nova-frase-segura\"}", 200);
    assertNotNull(JsonPath.read(res, "$.accessToken"));
    json(post("/api/v1/auth/login"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 401);
    json(post("/api/v1/auth/login"), null, "{\"email\":\"" + email + "\",\"password\":\"nova-frase-segura\"}", 200);
  }

  @Test void exportedBackupIsSignedAndTamperingIsDetected() throws Exception {
    String t = register(), boardId = newBoard(t);
    newTask(t, boardId, columnId(t, boardId, 0));
    String exported = json(get("/api/v1/boards/" + boardId + "/export/json"), t, null, 200);
    assertTrue(((String) JsonPath.read(exported, "$.integrity")).startsWith("hmac-sha256:"));

    MockHttpServletResponse ok = mvc.perform(post("/api/v1/boards/" + boardId + "/import/json").header("Authorization", "Bearer " + t)
        .contentType(MediaType.APPLICATION_JSON).content(exported)).andReturn().getResponse();
    assertEquals(200, ok.getStatus());
    assertEquals("verified", ok.getHeader("X-Backup-Integrity"));

    ObjectNode tampered = (ObjectNode) mapper.readTree(exported);
    tampered.put("boardName", "Alterado à mão");
    json(post("/api/v1/boards/" + boardId + "/import/json"), t, mapper.writeValueAsString(tampered), 400);

    tampered.remove("integrity"); // backup antigo, sem assinatura: aceito e sinalizado
    MockHttpServletResponse legacy = mvc.perform(post("/api/v1/boards/" + boardId + "/import/json").header("Authorization", "Bearer " + t)
        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(tampered))).andReturn().getResponse();
    assertEquals(200, legacy.getStatus());
    assertEquals("unsigned", legacy.getHeader("X-Backup-Integrity"));
  }

  @Test void assistantStatusIsLocalWithoutApiKey() throws Exception {
    String t = register();
    assertEquals(false, JsonPath.read(json(get("/api/v1/assistant/status"), t, null, 200), "$.llmEnabled"));
    json(post("/api/v1/assistant/chat"), t, "{\"boardId\":\"x\",\"message\":\"oi\"}", 503);
  }

  // ---------- equipes (v4.1) ----------
  private record Acc(String token, String id, String email) {}
  private Acc account() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    String res = json(post("/api/v1/auth/register"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\",\"displayName\":\"Pessoa\"}", 201);
    return new Acc(JsonPath.read(res, "$.accessToken"), JsonPath.read(res, "$.userId"), email);
  }
  private void addMember(Acc admin, String boardId, Acc who, String role, int expected) throws Exception {
    json(post("/api/v1/boards/" + boardId + "/members"), admin.token(), "{\"email\":\"" + who.email() + "\",\"role\":\"" + role + "\",\"title\":\"Dev\"}", expected);
  }

  @Test void membersGetAccessByRoleAndOutsidersStillSee404() throws Exception {
    Acc owner = account(), member = account(), viewer = account(), outsider = account();
    String boardId = newBoard(owner.token()), col = columnId(owner.token(), boardId, 0);
    addMember(owner, boardId, member, "MEMBER", 201);
    addMember(owner, boardId, viewer, "VIEWER", 201);
    addMember(owner, boardId, member, "MEMBER", 409); // já é membro

    String list = json(get("/api/v1/boards"), member.token(), null, 200);
    assertEquals(1, (int) JsonPath.read(list, "$.length()"));
    assertEquals("MEMBER", JsonPath.read(list, "$[0].role"));
    assertEquals(3, (int) JsonPath.read(list, "$[0].memberCount"));

    newTask(member.token(), boardId, col); // membro edita
    assertEquals("VIEWER", JsonPath.read(json(get("/api/v1/boards/" + boardId), viewer.token(), null, 200), "$.myRole"));
    json(post("/api/v1/boards/" + boardId + "/tasks"), viewer.token(), "{\"columnId\":\"" + col + "\",\"title\":\"x\"}", 403);
    json(post("/api/v1/boards/" + boardId + "/columns"), member.token(), "{\"name\":\"Nova\"}", 403); // estrutura: só admin
    addMember(member, boardId, outsider, "VIEWER", 403);

    json(get("/api/v1/boards/" + boardId), outsider.token(), null, 404);
    json(get("/api/v1/boards/" + boardId + "/members"), outsider.token(), null, 404);
    json(get("/api/v1/boards/" + boardId + "/messages"), outsider.token(), null, 404);

    String notes = json(get("/api/v1/notifications"), member.token(), null, 200);
    assertEquals("MEMBER_ADDED", JsonPath.read(notes, "$[0].type"));
    json(get("/api/v1/notifications"), outsider.token(), null, 200); // só as próprias: vazia
    assertEquals(0, (int) JsonPath.read(json(get("/api/v1/notifications"), outsider.token(), null, 200), "$.length()"));
  }

  @Test void onlyOwnerManagesAdminsAndOwnerCannotBeRemoved() throws Exception {
    Acc owner = account(), a = account(), b = account();
    String boardId = newBoard(owner.token());
    addMember(owner, boardId, a, "MEMBER", 201);
    addMember(owner, boardId, b, "VIEWER", 201);
    json(patch("/api/v1/boards/" + boardId + "/members/" + a.id()), owner.token(), "{\"role\":\"ADMIN\"}", 200);
    json(patch("/api/v1/boards/" + boardId + "/members/" + b.id()), a.token(), "{\"role\":\"ADMIN\"}", 403);
    json(patch("/api/v1/boards/" + boardId + "/members/" + b.id()), a.token(), "{\"role\":\"MEMBER\",\"title\":\"QA\"}", 200);
    json(delete("/api/v1/boards/" + boardId + "/members/" + owner.id()), a.token(), null, 400);
    json(patch("/api/v1/boards/" + boardId + "/members/" + b.id()), b.token(), "{\"title\":\"Analista de QA\"}", 200); // o próprio cargo
    json(delete("/api/v1/boards/" + boardId + "/members/" + b.id()), a.token(), null, 204);
    json(get("/api/v1/boards/" + boardId), b.token(), null, 404);
    json(delete("/api/v1/boards/" + boardId + "/members/" + a.id()), a.token(), null, 204); // sair do quadro
    assertEquals(0, (int) JsonPath.read(json(get("/api/v1/boards"), a.token(), null, 200), "$.length()"));
  }

  @Test void inviteForUnregisteredEmailIsAcceptedOnSignup() throws Exception {
    Acc owner = account();
    String boardId = newBoard(owner.token());
    String email = UUID.randomUUID() + "@novo.com";
    String res = json(post("/api/v1/boards/" + boardId + "/members"), owner.token(), "{\"email\":\"" + email + "\",\"role\":\"VIEWER\"}", 201);
    assertEquals("INVITED", JsonPath.read(res, "$.status"));
    String t = JsonPath.read(json(post("/api/v1/auth/register"), null, "{\"email\":\"" + email + "\",\"password\":\"senha12345\"}", 201), "$.accessToken");
    String list = json(get("/api/v1/boards"), t, null, 200);
    assertEquals(boardId, JsonPath.read(list, "$[0].id"));
    assertEquals("VIEWER", JsonPath.read(list, "$[0].role"));
    assertEquals("INVITE_ACCEPTED", JsonPath.read(json(get("/api/v1/notifications"), owner.token(), null, 200), "$[0].type"));
  }

  @Test void favoriteIsPersonalAndAssigneeMustBeMember() throws Exception {
    Acc owner = account(), member = account(), outsider = account();
    String boardId = newBoard(owner.token());
    addMember(owner, boardId, member, "MEMBER", 201);
    json(patch("/api/v1/boards/" + boardId), owner.token(), "{\"favorite\":true}", 200);
    assertEquals(false, JsonPath.read(json(get("/api/v1/boards"), member.token(), null, 200), "$[0].favorite"));
    json(patch("/api/v1/boards/" + boardId), member.token(), "{\"name\":\"Renomear\"}", 403);

    String taskId = newTask(owner.token(), boardId, columnId(owner.token(), boardId, 0));
    String res = json(patch("/api/v1/tasks/" + taskId), owner.token(), "{\"assigneeId\":\"" + member.id() + "\"}", 200);
    assertEquals(member.id(), JsonPath.read(res, "$.assigneeId"));
    assertEquals("TASK_ASSIGNED", JsonPath.read(json(get("/api/v1/notifications"), member.token(), null, 200), "$[0].type"));
    json(patch("/api/v1/tasks/" + taskId), owner.token(), "{\"assigneeId\":\"" + outsider.id() + "\"}", 422);
    json(patch("/api/v1/tasks/" + taskId), owner.token(), "{\"clearAssignee\":true}", 200);
  }

  @Test void chatMentionsNotifyAndPresenceCountsUnread() throws Exception {
    Acc owner = account(), member = account();
    String boardId = newBoard(owner.token());
    addMember(owner, boardId, member, "VIEWER", 201);
    String body = "{\"body\":\"Oi @[Dono](" + owner.id() + "), revisa o APP-1?\"}";
    json(post("/api/v1/boards/" + boardId + "/messages"), member.token(), body, 201);
    String presence = json(post("/api/v1/boards/" + boardId + "/presence"), owner.token(), null, 200);
    assertEquals(1, (int) JsonPath.read(presence, "$.unreadChat"));
    assertTrue(((java.util.List<?>) JsonPath.read(presence, "$.online")).contains(owner.id()));
    String note = JsonPath.read(json(get("/api/v1/notifications"), owner.token(), null, 200), "$[0].text");
    assertTrue(note.contains("@Dono"), note);
    json(post("/api/v1/boards/" + boardId + "/messages/read"), owner.token(), null, 204);
    assertEquals(0, (int) JsonPath.read(json(post("/api/v1/boards/" + boardId + "/presence"), owner.token(), null, 200), "$.unreadChat"));
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId + "/messages"), owner.token(), null, 200), "$.length()"));
    json(post("/api/v1/notifications/read-all"), owner.token(), null, 204);
    assertEquals(0, (int) JsonPath.read(json(post("/api/v1/boards/" + boardId + "/presence"), owner.token(), null, 200), "$.unreadNotifications"));
  }

  @Test void demoAccountIsPerBrowser() throws Exception {
    MockHttpServletResponse first = raw(post("/api/v1/auth/demo"), null, null);
    MockHttpServletResponse second = raw(post("/api/v1/auth/demo"), null, null);
    String a = JsonPath.read(first.getContentAsString(), "$.userId"), b = JsonPath.read(second.getContentAsString(), "$.userId");
    assertNotEquals(a, b, "navegadores diferentes não compartilham a conta demo");
    MockHttpServletResponse again = raw(post("/api/v1/auth/demo"), null, first.getCookie("pb_demo"));
    assertEquals(a, JsonPath.read(again.getContentAsString(), "$.userId"));
    String token = JsonPath.read(first.getContentAsString(), "$.accessToken");
    String boardId = JsonPath.read(json(get("/api/v1/boards"), token, null, 200), "$[0].id");
    assertEquals(4, (int) JsonPath.read(json(get("/api/v1/boards/" + boardId + "/members"), token, null, 200), "$.members.length()"));
  }

  // ---------- pastas (v4.2) ----------
  @Test void everyAccountStartsWithAPersonalFolderNamedAfterThePerson() throws Exception {
    String email = UUID.randomUUID() + "@teste.com";
    String t = JsonPath.read(json(post("/api/v1/auth/register"), null,
        "{\"email\":\"" + email + "\",\"password\":\"senha12345\",\"displayName\":\"Ana Souza\"}", 201), "$.accessToken");
    String list = json(get("/api/v1/folders"), t, null, 200);
    assertEquals(1, (int) JsonPath.read(list, "$.length()"));
    assertEquals("Ana Souza", JsonPath.read(list, "$[0].name"));
    assertEquals("PERSONAL", JsonPath.read(list, "$[0].kind"));

    // o quadro novo cai na pasta pessoal
    String folderId = JsonPath.read(list, "$[0].id");
    String boardId = newBoard(t);
    assertEquals(folderId, JsonPath.read(json(get("/api/v1/boards"), t, null, 200), "$[0].folderId"));
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/folders"), t, null, 200), "$[0].boardCount"));
    assertEquals(folderId, JsonPath.read(json(get("/api/v1/boards/" + boardId), t, null, 200), "$.board.folderId"));
  }

  @Test void projectFoldersAreCreatedMovedAndDeletedWithoutLosingBoards() throws Exception {
    Acc me = account();
    String boardId = newBoard(me.token());
    String folderId = JsonPath.read(json(post("/api/v1/folders"), me.token(), "{\"name\":\"Clientes 2026\",\"colorToken\":\"teal\"}", 201), "$.id");

    json(patch("/api/v1/boards/" + boardId), me.token(), "{\"folderId\":\"" + folderId + "\"}", 200);
    assertEquals(folderId, JsonPath.read(json(get("/api/v1/boards"), me.token(), null, 200), "$[0].folderId"));

    json(patch("/api/v1/folders/" + folderId), me.token(), "{\"name\":\"Clientes\",\"colorToken\":\"rose\"}", 200);
    String renamed = json(get("/api/v1/folders"), me.token(), null, 200);
    assertTrue(renamed.contains("Clientes"));
    assertFalse(renamed.contains("Clientes 2026"));

    // excluir a pasta NÃO apaga o quadro: ele só fica sem pasta
    json(delete("/api/v1/folders/" + folderId), me.token(), null, 204);
    assertNull(JsonPath.read(json(get("/api/v1/boards"), me.token(), null, 200), "$[0].folderId"));
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/folders"), me.token(), null, 200), "$.length()"));
  }

  @Test void foldersArePrivateAndThePersonalOneCannotBeDeleted() throws Exception {
    Acc a = account(), b = account();
    String personalA = JsonPath.read(json(get("/api/v1/folders"), a.token(), null, 200), "$[0].id");
    json(delete("/api/v1/folders/" + personalA), a.token(), null, 400);

    String folderA = JsonPath.read(json(post("/api/v1/folders"), a.token(), "{\"name\":\"Só minha\"}", 201), "$.id");
    json(patch("/api/v1/folders/" + folderA), b.token(), "{\"name\":\"Invadida\"}", 404);
    json(delete("/api/v1/folders/" + folderA), b.token(), null, 404);
    assertEquals(1, (int) JsonPath.read(json(get("/api/v1/folders"), b.token(), null, 200), "$.length()"));

    // mover um quadro para a pasta de outra pessoa é recusado
    String boardB = newBoard(b.token());
    json(patch("/api/v1/boards/" + boardB), b.token(), "{\"folderId\":\"" + folderA + "\"}", 422);
  }

  @Test void folderPlacementIsPersonalLikeTheFavorite() throws Exception {
    Acc owner = account(), member = account();
    String boardId = newBoard(owner.token());
    addMember(owner, boardId, member, "MEMBER", 201);
    String folderMember = JsonPath.read(json(post("/api/v1/folders"), member.token(), "{\"name\":\"Trabalho\"}", 201), "$.id");
    json(patch("/api/v1/boards/" + boardId), member.token(), "{\"folderId\":\"" + folderMember + "\"}", 200);

    assertEquals(folderMember, JsonPath.read(json(get("/api/v1/boards"), member.token(), null, 200), "$[0].folderId"));
    String ownerPersonal = JsonPath.read(json(get("/api/v1/folders"), owner.token(), null, 200), "$[0].id");
    assertEquals(ownerPersonal, JsonPath.read(json(get("/api/v1/boards"), owner.token(), null, 200), "$[0].folderId"));

    json(patch("/api/v1/boards/" + boardId), member.token(), "{\"clearFolder\":true}", 200);
    assertNull(JsonPath.read(json(get("/api/v1/boards"), member.token(), null, 200), "$[0].folderId"));
  }
}
