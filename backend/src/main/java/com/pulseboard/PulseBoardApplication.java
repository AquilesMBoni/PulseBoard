package com.pulseboard;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@org.springframework.scheduling.annotation.EnableScheduling
@SpringBootApplication
public class PulseBoardApplication {
  public static void main(String[] args) throws IOException {
    Files.createDirectories(Path.of("data"));
    SpringApplication.run(PulseBoardApplication.class, args);
  }
}
