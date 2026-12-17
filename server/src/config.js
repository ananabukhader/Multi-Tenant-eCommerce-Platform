import 'dotenv/config';

const env = process.env.NODE_ENV || 'development';

export const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mysql: {
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    connectionLimit: Number(process.env.MYSQL_POOL || 10),
  },
  shardingEnabled: process.env.SHARDING_ENABLED === 'true',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  elasticUrl: process.env.ELASTIC_URL || 'http://localhost:9200',
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-secret',
  devAuth: process.env.DEV_AUTH === 'true' && env !== 'production',
  shipLogs: process.env.SHIP_LOGS === 'true',
};
