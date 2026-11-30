export interface HealthStatus {
  status: 'ok';
  database: 'connected';
  uptime: number;
  timestamp: string;
}
