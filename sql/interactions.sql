SELECT
    p.*
FROM posts p
JOIN (
    SELECT
        posts.user_id,
        COUNT(*) AS interaction_count
    FROM interactions
    JOIN posts
        ON posts.id = interactions.post_id
    WHERE interactions.user_id = targeted_user_id
    GROUP BY posts.user_id
) ranked_users
    ON ranked_users.user_id = p.user_id
WHERE p.created_at >= NOW() - INTERVAL 30 DAY
ORDER BY
    ranked_users.interaction_count DESC,
    p.created_at DESC;

