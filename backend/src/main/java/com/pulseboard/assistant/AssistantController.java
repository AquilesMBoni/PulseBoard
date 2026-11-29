package com.pulseboard.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pulseboard.board.Board;
import com.pulseboard.board.BoardColumn;
import com.pulseboard.board.BoardColumnRepository;
import com.pulseboard.team.BoardAccess;
import com.pulseboard.team.Role;
import com.pulseboard.board.BoardRepository;
import com.pulseboard.task.Subtask;
import com.pulseboard.task.SubtaskRepository;
import com.pulseboard.task.Task;
import com.pulseboard.task.TaskRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Chatbot com LLM (opcional). Sem ANTHROPIC_API_KEY o front-end usa o motor local e nem chama /chat.
 * A chave fica só no servidor; o navegador nunca a vê.
 */
@RestController
@RequestMapping("/api/v1/assistant")
@Tag(name = "Assistant", description = "Chatbot do quadro (motor local no front-end; LLM opcional no servidor)")
public class AssistantController {
  public record Status(boolean llmEnabled, String provider) {}
  public record Turn(@Pattern(regexp = "user|assistant") String role, @Size(max = 2000) String text) {}
  public record ChatRequest(@NotBlank String boardId, @NotBlank @Size(max = 1000) String message, @Size(max = 10) List<@Valid Turn> history) {}
  public record ChatReply(String reply, String provider) {}

  private static final Logger log = LoggerFactory.getLogger(AssistantController.class);
  private static final URI ENDPOINT = URI.create("https://api.anthropic.com/v1/messages");

  private final BoardRepository boards;
  private final BoardColumnRepository columns;
  private final TaskRepository tasks;
  private final SubtaskRepository subtasks;
  private final ObjectMapper mapper;
  private final BoardAccess access;
  private final String apiKey;
  private final String model;
  private final int maxTokens;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
  private final AssistantPrompt.RateWindow rate = new AssistantPrompt.RateWindow(30, Duration.ofMinutes(10));

  AssistantController(BoardRepository b, BoardColumnRepository c, TaskRepository t, SubtaskRepository s, ObjectMapper m, BoardAccess access,
                      @Value("${app.assistant.api-key:}") String apiKey,
                      @Value("${app.assistant.model:claude-haiku-5-5}") String model,
                      @Value("${app.assistant.max-tokens:700}") int maxTokens) {
    boards = b; columns = c; tasks = t; subtasks = s; mapper = m; this.access = access;
    this.apiKey = apiKey == null ? "" : apiKey.trim();
    this.model = model;
    this.maxTokens = maxTokens;
  }

  @GetMapping("/status")
  @Operation(summary = "Informa se o servidor tem um LLM configurado")
  public Status status() {
    return apiKey.isEmpty() ? new Status(false, "local") : new Status(true, "anthropic");
  }

  @PostMapping("/chat") // sem @Transactional: não segura conexão do SQLite enquanto espera o LLM
  @Operation(summary = "Pergunta ao LLM sobre o quadro (requer ANTHROPIC_API_KEY no servidor)")
  public ChatReply chat(@AuthenticationPrincipal String uid, @Valid @RequestBody ChatRequest req) {
    if (apiKey.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "IA externa não configurada; use o assistente local.");
    }
    if (!rate.tryAcquire(uid, Instant.now())) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Muitas perguntas seguidas. Espere alguns minutos.");
    }
    Board board = access.require(req.boardId(), uid, Role.VIEWER); // 404 para quem não é membro

    List<BoardColumn> cols = columns.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(board.getId());
    List<Task> ts = tasks.findByBoardIdAndDeletedAtIsNullOrderByPositionAsc(board.getId());
    Map<String, List<Subtask>> subs = ts.isEmpty() ? Map.of()
        : subtasks.findByTaskIdInOrderByPositionAsc(ts.stream().map(Task::getId).toList()).stream()
            .collect(Collectors.groupingBy(Subtask::getTaskId));

    String context = AssistantPrompt.boardContext(board.getName(),
        cols.stream().map(c -> new AssistantPrompt.ColumnLine(c.getId(), c.getName(), c.getCategory().name(), c.getWipLimit())).toList(),
        ts.stream().map(t -> {
          List<Subtask> list = subs.getOrDefault(t.getId(), List.of());
          return new AssistantPrompt.TaskLine(board.getKey() + "-" + t.getNumber(), t.getTitle(), t.getColumnId(),
              t.getPriority(), t.getDueDate(), t.getCompletedAt() != null,
              (int) list.stream().filter(Subtask::isDone).count(), list.size());
        }).toList());

    try {
      ObjectNode body = mapper.createObjectNode();
      body.put("model", model);
      body.put("max_tokens", maxTokens);
      body.put("system", AssistantPrompt.system(LocalDate.now(ZoneId.of("America/Sao_Paulo")).toString()) + "\n\n" + context);
      ArrayNode messages = body.putArray("messages");
      if (req.history() != null) {
        for (Turn turn : req.history()) {
          if (turn == null || turn.text() == null || turn.text().isBlank()) continue;
          messages.addObject().put("role", turn.role()).put("content", turn.text());
        }
      }
      // a API exige que a conversa comece pelo usuário
      while (!messages.isEmpty() && !"user".equals(messages.get(0).path("role").asText())) messages.remove(0);
      messages.addObject().put("role", "user").put("content", req.message());

      HttpRequest httpReq = HttpRequest.newBuilder(ENDPOINT)
          .timeout(Duration.ofSeconds(30))
          .header("content-type", "application/json")
          .header("x-api-key", apiKey)
          .header("anthropic-version", "2023-06-01")
          .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
          .build();
      HttpResponse<String> res = http.send(httpReq, HttpResponse.BodyHandlers.ofString());
      if (res.statusCode() / 100 != 2) {
        log.warn("LLM respondeu {}: {}", res.statusCode(), res.body().length() > 300 ? res.body().substring(0, 300) : res.body());
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A IA externa não respondeu agora.");
      }
      JsonNode json = mapper.readTree(res.body());
      StringBuilder text = new StringBuilder();
      for (JsonNode block : json.path("content")) {
        if ("text".equals(block.path("type").asText())) text.append(block.path("text").asText());
      }
      if (text.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Resposta vazia da IA externa.");
      return new ChatReply(text.toString().trim(), "anthropic");
    } catch (ResponseStatusException e) {
      throw e;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A IA externa não respondeu agora.");
    } catch (Exception e) {
      log.warn("Falha ao consultar o LLM", e);
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A IA externa não respondeu agora.");
    }
  }
}
