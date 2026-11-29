package com.pulseboard.folder;

import com.pulseboard.auth.UserRepository;
import com.pulseboard.common.FractionalIndex;
import com.pulseboard.team.BoardMember;
import com.pulseboard.team.BoardMemberRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/folders")
@Tag(name = "Folders", description = "Pastas de quadros da própria pessoa (uma pasta pessoal com o nome dela + pastas de projeto)")
public class FolderController {
  public static final int MAX_FOLDERS = 60;
  private static final String COLORS = "slate|blue|indigo|violet|cyan|teal|green|amber|orange|rose";

  public record FolderView(String id, String name, String kind, String colorToken, String position,
                           long boardCount, Instant createdAt) {}
  public record CreateFolder(@NotBlank @Size(max = 60) String name, @Pattern(regexp = COLORS) String colorToken) {}
  public record UpdateFolder(@Size(min = 1, max = 60) String name, @Pattern(regexp = COLORS) String colorToken,
                             String beforeId, String afterId) {}

  private final FolderRepository folders;
  private final FolderService service;
  private final BoardMemberRepository members;
  private final UserRepository users;

  FolderController(FolderRepository folders, FolderService service, BoardMemberRepository members, UserRepository users) {
    this.folders = folders;
    this.service = service;
    this.members = members;
    this.users = users;
  }

  @GetMapping
  @Operation(summary = "Pastas do usuário, com a contagem de quadros em cada uma")
  public List<FolderView> list(@AuthenticationPrincipal String uid) {
    ensurePersonal(uid);
    Map<String, Long> counts = members.findByUserId(uid).stream()
        .filter(m -> m.getFolderId() != null)
        .collect(Collectors.groupingBy(BoardMember::getFolderId, Collectors.counting()));
    return folders.findByUserIdOrderByPositionAsc(uid).stream()
        .map(f -> view(f, counts.getOrDefault(f.getId(), 0L)))
        .toList();
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Transactional
  @Operation(summary = "Criar pasta de projeto")
  public FolderView create(@AuthenticationPrincipal String uid, @Valid @RequestBody CreateFolder req) {
    if (folders.findByUserIdOrderByPositionAsc(uid).size() >= MAX_FOLDERS) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Você chegou ao limite de " + MAX_FOLDERS + " pastas.");
    }
    return view(service.create(uid, req.name(), FolderService.PROJECT, req.colorToken()), 0);
  }

  @PatchMapping("/{id}")
  @Transactional
  @Operation(summary = "Renomear, recolorir ou reordenar a pasta")
  public FolderView update(@AuthenticationPrincipal String uid, @PathVariable String id, @Valid @RequestBody UpdateFolder req) {
    Folder f = owned(uid, id);
    if (req.name() != null && !req.name().isBlank()) f.setName(req.name().trim());
    if (req.colorToken() != null) f.setColorToken(req.colorToken());
    if (req.beforeId() != null || req.afterId() != null) {
      Map<String, Folder> byId = folders.findByUserIdOrderByPositionAsc(uid).stream()
          .collect(Collectors.toMap(Folder::getId, Function.identity()));
      String before = req.beforeId() == null ? null : pos(byId, req.beforeId());
      String after = req.afterId() == null ? null : pos(byId, req.afterId());
      f.setPosition(FractionalIndex.between(before, after));
    }
    folders.save(f);
    long count = members.findByUserId(uid).stream().filter(m -> id.equals(m.getFolderId())).count();
    return view(f, count);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Transactional
  @Operation(summary = "Excluir a pasta; os quadros dentro dela ficam sem pasta (nada é apagado)")
  public void delete(@AuthenticationPrincipal String uid, @PathVariable String id) {
    Folder f = owned(uid, id);
    if (FolderService.PERSONAL.equals(f.getKind())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A pasta pessoal não pode ser excluída.");
    }
    for (BoardMember m : members.findByUserId(uid)) {
      if (id.equals(m.getFolderId())) {
        m.setFolderId(null);
        members.save(m);
      }
    }
    folders.delete(f);
  }

  /** Contas criadas antes da v4.2 (ou pela demo) ganham a pasta com o próprio nome na primeira listagem. */
  private void ensurePersonal(String uid) {
    if (folders.findByUserIdAndKind(uid, FolderService.PERSONAL).isEmpty()) {
      users.findById(uid).ifPresent(service::personalFolder);
    }
  }

  private Folder owned(String uid, String id) {
    return folders.findByIdAndUserId(id, uid)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pasta não encontrada."));
  }

  private static String pos(Map<String, Folder> byId, String id) {
    Folder f = byId.get(id);
    if (f == null) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Pasta de referência inválida.");
    return f.getPosition();
  }

  private static FolderView view(Folder f, long boardCount) {
    return new FolderView(f.getId(), f.getName(), f.getKind(), f.getColorToken(), f.getPosition(), boardCount, f.getCreatedAt());
  }
}
