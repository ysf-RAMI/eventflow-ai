-- Document chunks and their embeddings for RAG (T-065).
-- 384 dimensions = the local all-MiniLM-L6-v2 model (ADR 0006).
-- Spring AI's PgVectorStore expects these column names; do not rename them.
CREATE TABLE vector_store (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content   TEXT,
    metadata  JSON,
    embedding VECTOR(384)
);

CREATE INDEX spring_ai_vector_index
    ON vector_store USING hnsw (embedding vector_cosine_ops);
