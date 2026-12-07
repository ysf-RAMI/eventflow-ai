FROM maven:3.9.9-eclipse-temurin-21-alpine AS build

WORKDIR /workspace
ARG SERVICE_DIR

COPY ${SERVICE_DIR}/pom.xml ${SERVICE_DIR}/pom.xml
COPY ${SERVICE_DIR}/src ${SERVICE_DIR}/src

RUN mvn -B -f "${SERVICE_DIR}/pom.xml" -DskipTests package

FROM eclipse-temurin:21-jre

ARG SERVICE_DIR
WORKDIR /app

RUN groupadd --system spring \
    && useradd --system --gid spring --home-dir /home/spring spring \
    && mkdir -p /home/spring/.cache/eventflow-ai/onnx \
    && chown -R spring:spring /app /home/spring

COPY --from=build --chown=spring:spring /workspace/${SERVICE_DIR}/target/*.jar /app/app.jar

USER spring
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
