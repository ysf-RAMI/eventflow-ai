# Payment Service

EventFlow AI uses this service to simulate payments. It stores one result per
booking in PostgreSQL. It does not charge cards or move money.

## Run locally

From the EventFlow root, with Docker Desktop running and Java 21 selected:

```bash
docker compose up -d --wait payment-db
mvn -f payment-service/pom.xml spring-boot:run
```

The service runs on port 8084. Compose publishes `payment_db` on host port `15435`;
the local application configuration uses PostgreSQL on `localhost:5432`. To use
the Compose database from a locally run app, set
`SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:15435/payment_db`. Flyway
creates the payment table on a fresh database, then Hibernate checks the schema.
Remove any temporary DataSourceAutoConfiguration exclusion from your IntelliJ
run settings before starting this version.

Check the service with:

```bash
curl -i http://localhost:8084/actuator/health
```

Swagger UI: `http://localhost:8084/swagger-ui.html`

OpenAPI JSON: `http://localhost:8084/v3/api-docs`

The simulator returns SUCCEEDED by default. To try a failure, stop the service
and restart it from Git Bash with:

```bash
PAYMENT_SIMULATION_RESULT=FAILED mvn -f payment-service/pom.xml spring-boot:run
```

Use a fresh booking ID when trying the other outcome. A payment already in
PostgreSQL keeps its original result.

## Try the API

```bash
curl -i http://localhost:8084/internal/payments/simulate \
  -H "Content-Type: application/json" \
  -d '{"bookingId":"e27047dd-35d2-4d08-b918-4737a161b327","amountCents":15000}'

curl -i http://localhost:8084/internal/payments/by-booking/e27047dd-35d2-4d08-b918-4737a161b327

curl -i -X POST http://localhost:8084/internal/payments/refund/e27047dd-35d2-4d08-b918-4737a161b327
```

| Request | Result |
| --- | --- |
| Valid simulation | 200 with id, bookingId, amountCents, status and createdAt |
| Same booking and amount | 200 with the stored result, even after a restart |
| Same booking and a different amount | 409 |
| Missing or invalid UUID or amount | 400 |
| Lookup of an unknown booking | 404 |
| Refund a successful payment | 200 with status `REFUNDED` |
| Repeat a refund | 200 with the same `REFUNDED` result |
| Refund a failed or pending payment | 409 |

Amounts are integers in the smallest currency unit. Zero is allowed.
The simulator's result comes from server settings. A simulated FAILED result is
returned in a normal 200 response.

PostgreSQL enforces a unique booking_id. If two requests try to insert at once,
PostgreSQL keeps one row and the service reads the saved result.

The API is for internal use. Keep it on a trusted network until service
authentication is in place.
