# syntax=docker/dockerfile:1
# API do PulseBoard (Spring Boot + SQLite). Contexto de build: raiz do repositório.
#   docker build -f deploy/docker/backend.Dockerfile -t pulseboard-backend:4.2 .

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
# O pom vem primeiro: enquanto as dependências não mudam, esta camada fica em cache.
COPY backend/pom.xml ./pom.xml
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY backend/src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package \
    && mv target/*.jar /app.jar

FROM eclipse-temurin:21-jre-alpine AS runtime
RUN addgroup -S pulse && adduser -S pulse -G pulse
WORKDIR /app
COPY --from=build /app.jar ./app.jar
# O banco fica em /data (volume): a imagem continua somente-leitura e descartável.
RUN mkdir -p /data && chown -R pulse:pulse /data /app
USER pulse
ENV DB_PATH=/data/pulseboard.db \
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/urandom"
EXPOSE 8080
VOLUME ["/data"]
# /v3/api-docs é público (não exige token), então serve de sonda sem abrir nada a mais.
HEALTHCHECK --interval=20s --timeout=4s --start-period=40s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/v3/api-docs > /dev/null || exit 1
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
