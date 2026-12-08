-- Teradata source: keep each order's latest event before checking its status.
WITH latest AS (
    SELECT order_id, sale_date, region, status, amount_cents
    FROM order_events
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY order_id
        ORDER BY event_ts DESC, source_sequence DESC
    ) = 1
)
SELECT
    sale_date,
    COALESCE(region, 'UNKNOWN') AS region,
    COUNT(*) AS order_count,
    SUM(COALESCE(amount_cents, 0)) AS net_cents
FROM latest
WHERE status = 'POSTED'
GROUP BY sale_date, COALESCE(region, 'UNKNOWN')
ORDER BY 1, 2;
