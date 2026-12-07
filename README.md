# EventFlow AI

EventFlow AI is a distributed event-reservation platform with an AI booking assistant planned for a later phase. The MVP focuses on event management, seat availability, temporary seat holds, booking orchestration, and a simulated payment flow.

> **Architecture baseline:** Java 21, Spring Boot 4.1.2 (Catalog and Booking use 4.1), PostgreSQL 16, REST between services, Keycloak for identity, and MCP tools for authorized AI access when the AI phase is implemented. RabbitMQ is not used in this project. Notifications are deferred.

## 1. Services and current status

| Component | Port | Database | Scope / status |
|---|---:|---|---|
| Discovery Service (Eureka) | 8761 | none | Service registry in `discovery-service/` |
| Config Server | 8888 | none | Serves `config-repo/` (native profile) in `config-server/` |
| API Gateway | 8080 | none | Routing via Eureka in `api-gateway/`; Keycloak JWT check behind a flag (T-050) |
| Catalog Service | 8081 | `catalog_db` (Docker host 5432) | Spring Boot domain/persistence baseline |
| Inventory Service | 8082 | `inventory_db` (Docker host 5433) | Existing Seat skeleton; SeatHold design and migration added |
| Booking Service | 8083 | `booking_db` (Docker host 5434) | Architecture baseline; local implementation available in `booking-service/` |
| Payment Service | 8084 | `payment_db` (Docker host 5435) | Simulation REST endpoints and persistence |
| AI Agent Service | 8085 | `ai_db` (Docker host 5436) | Groq chat endpoint (T-061) with Catalog event tools (T-062) policy RAG with citations (T-065) and a Telegram channel (T-064); the Inventory and Booking tools are next |
| Notification Service | 8086 | none initially | Deferred; no notification implementation in MVP |
| Angular frontend | 4200 | none | Planned |

Each business service owns its database. Cross-service identifiers are UUID values; there are no cross-database foreign keys or JPA relationships.

## 2. MVP workflow

1. An authenticated customer submits an event and seat selection to Booking.
2. Booking creates a `PENDING` booking and calls Inventory over REST.
3. Inventory atomically holds all requested seats for 10 minutes and returns the prices and expiry time.
4. Booking stores one `BookingItem` per seat, the total, and a copy of the hold expiry (`hold_expires_at`), then changes to `HELD`.
5. The customer explicitly confirms the simulated payment.
6. Booking calls Payment over REST. Payment records one deterministic simulation result per booking.
7. If the simulation succeeds, Booking asks Inventory to confirm the hold. Only then does Booking become `CONFIRMED`.
8. If payment fails or the hold cannot be confirmed, Booking fails and Inventory releases any still-active hold.

No real money is collected. A simulated success is not a bank charge.

## 3. Local services: database, Config Server, Eureka, and Gateway

For the current local setup, start the installed PostgreSQL 16 Windows service first. All four core service configurations connect to their own database (`catalog_db`, `inventory_db`, `booking_db`, or `payment_db`) on `localhost:5432`. Do not start Docker Compose databases at the same time; the Compose stack maps a separate database to each of ports `5432`–`5436`.

Then use IntelliJ with Java 21 and start:

1. `DiscoveryServiceApplication` (`discovery-service`, port `8761`).
2. `ConfigServerApplication` (`config-server`, port `8888`).
3. `CatalogServiceApplication` (`8081`), `InventoryServiceApplication` (`8082`), `BookingServiceApplication` (`8083`), and `PaymentServiceApplication` (`8084`).
4. The `api-gateway` Spring Boot application (port `8080`).

Services read shared Eureka settings from `config-repo/application.yml` through Config Server and register using their `spring.application.name`. Check Eureka at `http://localhost:8761`, Config Server at `http://localhost:8888/application/default`, and service health at `/actuator/health` on each service.

The aggregate Swagger UI is `http://localhost:8080/swagger-ui.html`; direct service Swagger UIs are at ports `8081`–`8085` using `/swagger-ui.html`. The AI Agent is optional and additionally requires pgvector and `GROQ_API_KEY`. The Gateway exposes event, seat, and booking APIs; internal hold and payment endpoints remain service-to-service only.

The Gateway routes Inventory's `/api/events/{eventId}/seats` and `/availability` paths to Inventory before the broader Catalog `/api/events/**` route. Shared Eureka configuration lives in `config-repo/application.yml`; database settings remain service-local. The Config Server reads that repository using its native profile.

Development database credentials are intentionally simple and must be replaced outside local development. Do not commit real secrets.

## 4. Project structure

```text
docs/
  adr/                 Architecture decision records
  api-contracts/       REST and MCP interface baseline
  architecture/        C4 view, state machine, sequence
  database/            Database ownership and schema overview
  project/             Phases, roles, backlog
  requirements/        SRS
  uml/                 Separate Mermaid UML source files (.mmd)
  classes/             Per-service Java class responsibilities and package layout
catalog-service/       Catalog implementation
inventory-service/     Inventory implementation
booking-service/       Booking implementation (PostgreSQL, REST, Swagger)
payment-service/       Payment simulator implementation
frontend/angular-app/  Planned Angular client
```

### Local Booking service quick start

The active local implementation is at the repository root in `booking-service/`:

```bash
cd booking-service
./mvnw spring-boot:run
```

On Windows, use `mvnw.cmd spring-boot:run`.

- API base URL: http://localhost:8083
- Swagger UI: http://localhost:8083/swagger-ui.html
- OpenAPI JSON: http://localhost:8083/v3/api-docs
- H2 console: http://localhost:8083/h2-console

The local service uses a file-backed H2 database at `./data/bookingdb`, Spring profiles,
and temporary local Inventory and Payment clients. The production target remains
PostgreSQL, separate Booking/Inventory/Payment services, and REST communication.

### Infrastructure services quick start

Start them in this order, from the repository root (so the config server finds `config-repo/`):

```bash
mvn -f discovery-service/pom.xml spring-boot:run   # http://localhost:8761 (Eureka dashboard)
mvn -f config-server/pom.xml spring-boot:run       # http://localhost:8888/api-gateway/default
mvn -f api-gateway/pom.xml spring-boot:run         # http://localhost:8080/actuator/gateway/routes
```

Gateway routes (resolved through Eureka by `spring.application.name`):

| Path | Service |
|---|---|
| `/api/events/**` | `catalog-service` |
| `/api/inventory/**`, `/api/seats/**`, `/api/holds/**` | `inventory-service` |
| `/api/bookings/**` | `booking-service` |
| `/internal/**` | blocked at the gateway (Payment is internal) |

For a business service to be reachable through the gateway, it must register with Eureka:
add `spring-cloud-starter-netflix-eureka-client` (and optionally `spring-cloud-starter-config`
with `spring.config.import: optional:configserver:http://localhost:8888`) to its `pom.xml`.

JWT validation is off by default for local testing. Set `eventflow.security.jwt-enabled: true`
in `config-repo/api-gateway.yml` once Keycloak runs; `KEYCLOAK_ISSUER_URI` sets the realm.

## 5. Design rules

- Keep each service responsible for its own data and business rules.
- Use REST for synchronous service-to-service communication in the MVP.
- Keep DTOs as Java `record` types and JPA entities as regular classes.
- Keep REST endpoints and MCP tools separate; MCP tools are not ordinary `@RestController` methods.
- Catalog, Inventory, and Booking are planned to expose REST plus restricted MCP tools. Payment exposes REST only.
- GraphQL is a future extension, not part of the MVP.
- No RabbitMQ, Kafka, Outbox, Inbox, or AsyncAPI in this MVP.
- Keycloak owns user identities and roles (`CUSTOMER`, `ADMIN`); there is no local `Customer` or `Admin` JPA entity.
- Inventory is the source of truth for seat holds and their real expiry. Booking may store `hold_expires_at` as a read/display snapshot.
- Notification and AI/RAG implementation are later phases.

## 6. Documentation

- [Architecture](docs/architecture/README.md)
- [Requirements / SRS](docs/requirements/SRS.md)
- [UML diagrams](docs/uml/README.md)
- [Java class design](docs/classes/CLASS_DESIGN.md)
- [Database model](docs/database/README.md)
- [REST interface baseline](docs/api-contracts/REST.md)
- [MCP tool baseline](docs/api-contracts/MCP.md)
- [Project phases](docs/project/PHASES.md)
- [Backlog](docs/project/BACKLOG.md)
- [Team roles](docs/project/ROLES.md)
- [Architecture decisions](docs/adr/)

## 7. Current implementation boundary

The repository architecture includes domain entities, repositories, migrations, and application
configuration baselines for the core services. The Payment simulator is also implemented.

The root `booking-service/` is the active local Booking implementation. It provides:

- REST endpoints for creating, listing, retrieving, filtering, and cancelling bookings.
- Swagger/OpenAPI documentation.
- UUID-based Booking and BookingItem persistence.
- A local 15-minute Inventory hold simulation.
- Simulated payment followed by hold confirmation or release.
- No cross-service JPA relationships.

Keycloak enforcement, production REST clients, PostgreSQL/Flyway runtime configuration, and
end-to-end orchestration remain for the next implementation phase. Notification and AI Agent
implementation are deferred. Existing test files are preserved unchanged.

See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) for the current status and [AGENT_PROMPT.md](AGENT_PROMPT.md) for the repository-update instructions.

## 8. Git workflow

- `master`: current integration branch.
- `feature/<task-id>-short-name`: feature work.
- Use Conventional Commits and reference the task ID, e.g. `feat(inventory): T-021 add seat hold model`.
