SELECT
    p.id AS post_id,
    p.user_id AS author_id,
    COUNT(CASE WHEN i.type = 'view' THEN 1 END) AS view_count,
    p.created_at
FROM posts p
LEFT JOIN interactions i
    ON p.id = i.post_id
GROUP BY
    p.id,
    p.user_id,
    p.created_at
HAVING
    COUNT(CASE WHEN i.type = 'view' THEN 1 END) > 100
    AND COUNT(CASE WHEN i.type IN ('like') THEN 1 END) = 0;