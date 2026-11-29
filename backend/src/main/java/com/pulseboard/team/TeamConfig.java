package com.pulseboard.team;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class TeamConfig {
  @Bean
  PresenceRegistry presenceRegistry() {
    return new PresenceRegistry();
  }
}
