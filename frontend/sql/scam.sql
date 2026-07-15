SELECT
    u.id,
    u.email,
    COUNT(p.id) AS post_count
FROM users u
JOIN posts p
    ON p.user_id = u.id
WHERE p.created_at >= NOW() - INTERVAL 24 HOUR
GROUP BY
    u.id,
    u.email
HAVING COUNT(p.id) > 20
ORDER BY post_count DESC;