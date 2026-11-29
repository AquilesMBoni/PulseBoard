package com.pulseboard.common;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.time.Instant;

/** Garante mapeamento determinístico Instant <-> INTEGER (epoch millis) no SQLite. */
@Converter(autoApply = true)
public class InstantEpochConverter implements AttributeConverter<Instant, Long> {
  @Override
  public Long convertToDatabaseColumn(Instant attribute) {
    return attribute == null ? null : attribute.toEpochMilli();
  }

  @Override
  public Instant convertToEntityAttribute(Long dbData) {
    return dbData == null ? null : Instant.ofEpochMilli(dbData);
  }
}
