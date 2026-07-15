SELECT
    i.user_id,
    u.email,
    COUNT(*) AS total_interactions
FROM interactions i
JOIN users u
    ON u.id = i.user_id
WHERE i.created_at >= NOW() - INTERVAL 7 DAY
GROUP BY i.user_id, u.email
ORDER BY total_interactions DESC
LIMIT 10;