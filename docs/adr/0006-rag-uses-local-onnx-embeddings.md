# ADR 0006: RAG uses local ONNX embeddings

Status: Accepted — 29 November 2026 (owner of the AI Agent Service).

## Context

The agent answers policy questions from indexed documents (T-065). ADR 0005 left the embedding source open because Groq's embedding support had not been verified. Testing confirmed that the current Groq chat model (`openai/gpt-oss-120b`) does not support embeddings, and no embedding-specific model was found in the models returned by the API. The vectors are stored in pgvector in `ai_db`.

## Decision

- Embeddings are computed locally with Spring AI's ONNX Transformers embedding model, using the default `all-MiniLM-L6-v2` model (384 dimensions). The vector column is `vector(384)`.
- `spring.ai.model.embedding=transformers` selects it, so the OpenAI-compatible (Groq) client is used for chat only.
- Groq remains the chat model (ADR 0005). Chat and embeddings are independent choices.

## Consequences

- No extra API key or cost, and document text is not sent to an external provider for embedding.
- The model file is downloaded from GitHub when the service starts. Spring AI saved it in a temporary folder, so expect the download on each start (about 15 seconds when we measured it). The service and its tests therefore need internet access.
- Embedding runs on the service's own CPU, which is enough for a few short policy documents.
- Changing the embedding model later changes the vector size, so the documents must be re-embedded and the `vector_store` table recreated by a new migration.
