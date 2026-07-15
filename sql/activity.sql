-- feed.sql
-- Fetches one page of the ranked feed for a given user.
-- The backend uses cursor-based pagination: each response returns `next_before`
-- (an ISO timestamp) which becomes the `before` param of the next request.
--
-- Parameters (replace with actual values or bind params):
--   :user_id  — the authenticated user's ID
--   :before   — ISO timestamp cursor; omit (or NULL) for the first page
--   :limit    — page size, 1-50 (backend default: 20)

WITH

-- 1. Relationship scores: how strongly has this user engaged with each author?
relationship_scores AS (
    SELECT
        p.user_id                       AS author_id,
        SUM(i.weight)                   AS raw_score,
        LEAST(SUM(i.weight) / 20.0, 1) AS relationship_score   -- normalised 0-1
    FROM interactions i
    JOIN posts p ON p.id = i.post_id
    WHERE i.user_id = :user_id
    GROUP BY p.user_id
),

-- 2. Combine feed score for every post (no semantic component here — that lives
--    in Pinecone; we replicate the formula the PHP layer uses on the subset it
--    pulls from Pinecone so the SQL result matches what the API returns).
ranked_posts AS (
    SELECT
        posts.id,
        posts.user_id,
        posts.text,
        posts.image_url,
        posts.authenticity_score,
        posts.created_at,
        users.name                                              AS author_name,
        users.email                                             AS author_email,

        -- authenticity normalised to 0-1
        (posts.authenticity_score / 10.0)                      AS auth_norm,

        -- relationship score (0 when no interaction history)
        COALESCE(rs.relationship_score, 0)                     AS rel_score,

        -- exponential recency decay: half-life ≈ 72 hours
        EXP(-EXTRACT(EPOCH FROM (NOW() - posts.created_at)) / 3600.0 / 72.0) AS recency,

        -- weighted composite (matches FeedController weights minus semantic)
        ROUND(
            (COALESCE(rs.relationship_score, 0) * 0.25) +
            ((posts.authenticity_score / 10.0)  * 0.20) +
            (EXP(-EXTRACT(EPOCH FROM (NOW() - posts.created_at)) / 3600.0 / 72.0) * 0.15),
        4)                                                     AS feed_score

    FROM posts
    JOIN users ON users.id = posts.user_id
    LEFT JOIN relationship_scores rs ON rs.author_id = posts.user_id
)

SELECT
    id,
    user_id,
    text,
    image_url,
    authenticity_score,
    created_at,
    author_name,
    author_email,
    feed_score
FROM ranked_posts
-- Cursor: only posts older than the previous page's last timestamp
WHERE (:before IS NULL OR created_at < :before::timestamptz)
  AND created_at >= NOW() - INTERVAL '30 days'
ORDER BY feed_score DESC, created_at DESC
LIMIT :limit;
