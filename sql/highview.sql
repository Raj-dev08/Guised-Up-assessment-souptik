-- search.sql
-- Exact-match post search, ranked by authenticity score descending.
-- Semantic results (via Pinecone) are merged in application code after this.
--
-- Parameters:
--   :query  — the raw search term entered by the user (e.g. 'hiking weekend')

SELECT
    posts.id,
    posts.user_id,
    posts.text,
    posts.image_url,
    posts.authenticity_score,
    posts.created_at,
    users.name  AS author_name,
    users.email AS author_email
FROM posts
JOIN users ON users.id = posts.user_id
WHERE
    -- Text body contains the query (case-insensitive)
    posts.text ILIKE '%' || :query || '%'
    OR
    -- Author name contains the query (case-insensitive)
    users.name ILIKE '%' || :query || '%'
ORDER BY posts.authenticity_score DESC;
