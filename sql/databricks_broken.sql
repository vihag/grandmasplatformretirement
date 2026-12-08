-- Databricks candidate: expand QUALIFY into a ranked CTE.
WITH ranked AS (
    SELECT
        order_id, sale_date, region, status, amount_cents,
        ROW_NUMBER() OVER (
            PARTITION BY order_id
            ORDER BY event_ts DESC, source_sequence DESC
        ) AS event_rank
    FROM order_events
    WHERE status = 'POSTED'
)
SELECT
    sale_date,
    COALESCE(region, 'UNKNOWN') AS region,
    COUNT(*) AS order_count,
    SUM(COALESCE(amount_cents, 0)) AS net_cents
FROM ranked
WHERE event_rank = 1
GROUP BY sale_date, COALESCE(region, 'UNKNOWN')
ORDER BY 1, 2;
