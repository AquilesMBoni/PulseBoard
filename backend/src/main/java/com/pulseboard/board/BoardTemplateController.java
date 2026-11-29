package com.pulseboard.board;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/board-templates")
@Tag(name = "Boards", description = "Templates de quadro disponíveis na criação")
public class BoardTemplateController {
  public record TemplateInfo(String id, String name, String description) {}
  @GetMapping
  @Operation(summary = "Listar templates de quadro (use o id em POST /boards, campo template)")
  public List<TemplateInfo> list() {
    return List.of(
      new TemplateInfo("DEFAULT", "Fluxo básico", "A fazer, Em andamento e Concluído"),
      new TemplateInfo("SPRINT", "Sprint Dev", "Backlog, Em desenvolvimento (WIP 3), Code Review (WIP 2) e Concluído"),
      new TemplateInfo("STUDY", "Estudos", "Temas a estudar, Praticando (WIP 2) e Revisado"));
  }
}
