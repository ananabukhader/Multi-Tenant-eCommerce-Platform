-- Usage: mysql -t <database> < scripts/perf/index-sizes.sql      (run by scripts/perf/run-full.sh)
-- Table sizes, size of every index (mysql.innodb_index_stats, pages x page size) and the index definitions.

SELECT table_name,
       table_rows                              AS est_rows,
       ROUND(data_length  / 1048576, 1)        AS data_mb,
       ROUND(index_length / 1048576, 1)        AS secondary_index_mb,
       ROUND((data_length + index_length) / 1048576, 1) AS total_mb
FROM information_schema.tables
WHERE table_schema = DATABASE()
ORDER BY data_length + index_length DESC;

SELECT table_name, index_name,
       ROUND(stat_value * @@innodb_page_size / 1048576, 1) AS size_mb
FROM mysql.innodb_index_stats
WHERE database_name = DATABASE() AND stat_name = 'size'
ORDER BY table_name, index_name;

SELECT table_name, index_name,
       GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_,
       IF(MIN(non_unique) = 0, 'UNIQUE', '')           AS uniqueness,
       MIN(is_visible)                                 AS visible
FROM information_schema.statistics
WHERE table_schema = DATABASE()
GROUP BY table_name, index_name
ORDER BY table_name, index_name;
