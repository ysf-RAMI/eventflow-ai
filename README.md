# EventFlow AI

EventFlow AI is a distributed event-reservation platform with an AI booking assistant planned for a later phase. The MVP focuses on event management, seat availability, temporary seat holds, booking orchestration, and a simulated payment flow.

> **Architecture baseline:** Java 21, Spring Boot 4.1.2 (Catalog and Booking use 4.1), PostgreSQL 16, REST between services, Keycloak for identity, and MCP tools for authorized AI access when the AI phase is implemented. RabbitMQ is not used in this project. Notifications are deferred.

## 1. Services and current status

| Component | Port | Database | Scope / status |
|---|---:|---|---|
| Discovery Service (Eureka) | 8761 | none | Service registry in `discovery-service/` |
| Config Server | 8888 | none | Serves `config-repo/` (native profile) in `config-server/` |
| API Gateway | 8080 | none | Eureka routing and mandatory Keycloak JWT validation for protected routes |
| Catalog Service | 8081 | `catalog_db` (Docker host 15432) | Event catalog |
| Inventory Service | 8082 | `inventory_db` (Docker host 15433) | Seat availability and holds |
| Booking Service | 8083 | `booking_db` (Docker host 15434) | Booking orchestration |
| Payment Service | 8084 | `payment_db` (Docker host 15435) | Simulated payments |
| AI Agent Service | 8085 | `ai_db` (Docker host 15436) | Optional; requires pgvector and a Groq API key |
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

## 3. Run with Docker Compose

Install Docker Desktop with the Compose plugin, then run these commands from the repository root:

```powershell
docker compose up -d
docker compose ps
docker compose logs -f booking-service
```

The default stack builds and starts PostgreSQL, Keycloak, Eureka, Config Server, Catalog, Inventory, Payment, Booking, and the API Gateway. Keycloak imports the `eventflow` realm, enables customer self-registration, and assigns the `CUSTOMER` role by default. The optional AI Agent is excluded from the default stack because it needs a Groq API key:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Add your Groq key to .env, then:
docker compose --profile ai up -d ai-agent-service
```

Compose starts required dependencies automatically when starting one service. For example, `docker compose up -d catalog-service` also starts its database, Eureka, and Config Server; `docker compose up -d booking-service` also starts Inventory and Payment. To start another service individually, replace the service name with `inventory-service`, `payment-service`, `api-gateway`, `discovery-service`, or `config-server`.

Only the Gateway and Keycloak are exposed for API use: the combined Swagger UI is at `http://localhost:8080/swagger-ui.html`, and Keycloak is at `http://localhost:8180`. Business services are internal to the Compose network, so callers cannot bypass Gateway authorization by calling a service's host port. Eureka (`8761`) and Config Server (`8888`) and database ports (`15432`–`15436`) are bound to localhost for development.

### Set up admin access and test login

1. Sign up as a customer through Swagger: open the combined Swagger UI, choose **Authorize**, then **Login/Sign up** in Keycloak. Registration collects the user's profile details, email, and password. New registrations receive `CUSTOMER`.
2. To promote a trusted account, open the Keycloak Admin Console at `http://localhost:8180/admin/`, sign in using `KEYCLOAK_ADMIN` and `KEYCLOAK_ADMIN_PASSWORD` from `.env` or Infisical Development (defaults: `admin` / `change-me-local`), select the `eventflow` realm, find the user, and assign the `ADMIN` realm role. Registrations keep their default `CUSTOMER` role claim, but application authorization treats `ADMIN` as admin-only: an admin cannot use customer booking, hold, or payment operations. Set a strong admin password before sharing the environment. If Keycloak has already initialized its data volume, rotate the password in Keycloak too; changing the Infisical value alone does not reset an existing admin account.
3. Return to Swagger, click **Authorize**, and sign in as the customer or admin. Public event and seat reads work without a token; booking requires `CUSTOMER`; event create/update/publish/delete requires `ADMIN`.

The Booking API takes customer identity from the token's `sub` claim. A customer can only list, retrieve, or cancel their own bookings. The request body must not include a customer ID.

Use `docker compose up -d --build <service>` after changing that service's code. Stop containers with `docker compose down`; database contents are preserved in named volumes. `docker compose down -v` also deletes those database volumes.

The default credentials and ports are for local development. Copy `.env.example` to `.env` to override them; `.env` is ignored by Git. Do not put production secrets in this file or commit it.

### Shared development secrets with Infisical

The repository is linked to the EventFlow Infisical project through `.infisical.yaml`; that file contains only the project ID and is safe to commit. The project has separate Development, Staging, and Production environments. Put shared development values (using the variable names in `.env.example`) in the Development environment at `/`. Invite teammates to the project from Infisical and grant only the access they need; each teammate should use their own Infisical login.

On Windows PowerShell, run Compose with Infisical-injected values like this:

```powershell
cmd /c infisical secrets-manager run --env dev -- docker compose up -d
cmd /c infisical secrets-manager run --env dev -- docker compose --profile ai up -d ai-agent-service
```

For one service, replace `up -d` with `up -d <service-name>`. Store production values only in the Production environment and use a separate deployment identity for the VPS. Never commit `.env` or paste secret values into source files or chat.

### Run locally from IntelliJ instead

Use Java 21 and a PostgreSQL 16 server with the four core databases (`catalog_db`, `inventory_db`, `booking_db`, and `payment_db`) on `localhost:5432`. Start services in this order: Discovery (`8761`), Config Server (`8888`), Catalog (`8081`), Inventory (`8082`), Payment (`8084`), Booking (`8083`), and then API Gateway (`8080`). The AI Agent is optional and additionally needs pgvector, Catalog running, and `GROQ_API_KEY`.

Do not run a Dockerized service and its IntelliJ copy at the same time; they use the same application ports. Local PostgreSQL can coexist with the Compose databases because Compose publishes them on ports `15432`–`15436`.

Services read shared Eureka settings from `config-repo/application.yml` through Config Server and register using `spring.application.name`. Check Eureka at `http://localhost:8761`, Config Server at `http://localhost:8888/application/default`, and service health at `/actuator/health`.

The combined Swagger UI is `http://localhost:8080/swagger-ui.html`. Select Catalog, Inventory, Booking, or Payment from its API dropdown. Business services are not exposed on individual host ports. The Gateway routes Inventory's `/api/events/{eventId}/seats` and `/availability` paths before the broader Catalog `/api/events/**` route. Internal hold and payment endpoints remain service-to-service only.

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

Run from the repository root with the local PostgreSQL server and the other required services available:

```bash
mvn -f booking-service/pom.xml spring-boot:run
```

- API base URL: http://localhost:8083
- Swagger UI: http://localhost:8080/swagger-ui.html (select Booking)
- OpenAPI JSON: http://localhost:8083/v3/api-docs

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

The Gateway and business services validate Keycloak access tokens using the `eventflow` realm's issuer. Docker services reach Keycloak's signing keys through the internal Compose hostname, while tokens use the browser-facing issuer `http://localhost:8180/realms/eventflow`. Keep the private service ports unpublished; the Gateway is the public API entry point.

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

Keycloak resource-server validation, role checks, customer booking ownership, and Swagger OAuth login are implemented for the Docker development stack. Production identity-provider hardening, Google sign-in, notifications, and AI Agent integration remain future work.

See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) for the current status and [AGENT_PROMPT.md](AGENT_PROMPT.md) for the repository-update instructions.

## 8. Git workflow

- `master`: current integration branch.
- `feature/<task-id>-short-name`: feature work.
- Use Conventional Commits and reference the task ID, e.g. `feat(inventory): T-021 add seat hold model`.
