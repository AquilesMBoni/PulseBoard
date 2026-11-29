package com.pulseboard.common;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {
  @Bean
  public OpenAPI pulseBoardOpenApi() {
    final String scheme = "bearerAuth";
    return new OpenAPI()
      .info(new Info()
        .title("PulseBoard API v2.0")
        .version("2.0.0")
        .description("API REST Kanban com SQLite, Fractional Indexing, Refresh Token em Cookie httpOnly e suporte WCAG 2.2 AA."))
      .addSecurityItem(new SecurityRequirement().addList(scheme))
      .components(new Components().addSecuritySchemes(scheme,
        new SecurityScheme().name(scheme).type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")));
  }
}
