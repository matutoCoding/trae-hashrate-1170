import { getDb, get, all, run } from '../db';
import type { Schedule, WindowStats, DailyStats, LoadBalanceStats } from '../../shared';

export async function getSchedules(
  date?: string,
  windowId?: number
): Promise<Schedule[]> {
  const db = await getDb();
  let sql = `
    SELECT s.*, w.name as window_name, w.number as window_number
    FROM schedules s
    LEFT JOIN windows w ON s.window_id = w.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];

  if (date) {
    sql += ' AND s.date = ?';
    params.push(date);
  }

  if (windowId) {
    sql += ' AND s.window_id = ?';
    params.push(windowId);
  }

  sql += ' ORDER BY s.date, s.start_time';

  return await all<Schedule>(db, sql, params);
}

export async function createSchedule(
  windowId: number,
  date: string,
  startTime: string,
  endTime: string,
  type: '工作' | '休息' | '加班'
): Promise<Schedule> {
  const db = await getDb();
  const result = await run(
    db,
    `INSERT INTO schedules (window_id, date, start_time, end_time, type)
     VALUES (?, ?, ?, ?, ?)`,
    [windowId, date, startTime, endTime, type]
  );

  return await get<Schedule>(
    db,
    `SELECT s.*, w.name as window_name, w.number as window_number
     FROM schedules s
     LEFT JOIN windows w ON s.window_id = w.id
     WHERE s.id = ?`,
    [result.lastID]
  ) as Schedule;
}

export async function updateSchedule(
  id: number,
  startTime: string,
  endTime: string,
  type: '工作' | '休息' | '加班'
): Promise<Schedule | null> {
  const db = await getDb();
  await run(
    db,
    `UPDATE schedules SET start_time = ?, end_time = ?, type = ? WHERE id = ?`,
    [startTime, endTime, type, id]
  );

  return await get<Schedule>(
    db,
    `SELECT s.*, w.name as window_name, w.number as window_number
     FROM schedules s
     LEFT JOIN windows w ON s.window_id = w.id
     WHERE s.id = ?`,
    [id]
  );
}

export async function deleteSchedule(id: number): Promise<boolean> {
  const db = await getDb();
  const result = await run(db, `DELETE FROM schedules WHERE id = ?`, [id]);
  return result.changes > 0;
}

export async function getDailyStats(date: string): Promise<DailyStats> {
  const db = await getDb();

  const totalTickets = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets WHERE date(created_at) = ?`,
    [date]
  );

  const completedTickets = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets
     WHERE date(created_at) = ? AND status = '已完成'`,
    [date]
  );

  const avgWaitingTime = await get<{ avg: number | null }>(
    db,
    `SELECT AVG(strftime('%s', called_at) - strftime('%s', created_at)) as avg
     FROM tickets
     WHERE date(created_at) = ? AND called_at IS NOT NULL`,
    [date]
  );

  const avgProcessingTime = await get<{ avg: number | null }>(
    db,
    `SELECT AVG(strftime('%s', completed_at) - strftime('%s', called_at)) as avg
     FROM tickets
     WHERE date(created_at) = ? AND completed_at IS NOT NULL`,
    [date]
  );

  const serviceDistribution = await all<{ service_id: number; service_name: string; count: number }>(
    db,
    `SELECT s.id as service_id, s.name as service_name, COUNT(t.id) as count
     FROM services s
     LEFT JOIN tickets t ON t.service_id = s.id AND date(t.created_at) = ?
     GROUP BY s.id, s.name
     ORDER BY count DESC`,
    [date]
  );

  return {
    date,
    total_tickets: totalTickets?.count || 0,
    completed_tickets: completedTickets?.count || 0,
    avg_waiting_time: avgWaitingTime?.avg ? Math.round(avgWaitingTime.avg / 60) : 0,
    avg_processing_time: avgProcessingTime?.avg
      ? Math.round(avgProcessingTime.avg / 60)
      : 0,
    service_distribution: serviceDistribution
  };
}

export async function getWindowStats(startDate: string, endDate: string): Promise<WindowStats[]> {
  const db = await getDb();
  const windows = await all<{ id: number; name: string; number: string }>(
    db,
    `SELECT w.id, w.name, w.number
     FROM windows w
     ORDER BY w.number`
  );

  const result: WindowStats[] = [];
  for (const window of windows) {
    const stats = await get<{
      total_processed: number;
      avg_time: number | null;
    }>(
      db,
      `SELECT
        COUNT(*) as total_processed,
        AVG(strftime('%s', completed_at) - strftime('%s', called_at)) as avg_time
       FROM tickets
       WHERE window_id = ?
         AND status = '已完成'
         AND date(created_at) BETWEEN ? AND ?`,
      [window.id, startDate, endDate]
    );

    const totalMinutes = await get<{ total: number | null }>(
      db,
      `SELECT SUM(strftime('%s', end_time) - strftime('%s', start_time)) / 60 as total
       FROM schedules
       WHERE window_id = ? AND date BETWEEN ? AND ? AND type = '工作'`,
      [window.id, startDate, endDate]
    );

    const workingMinutes = totalMinutes?.total || 480;
    const usedMinutes = stats?.avg_time
      ? (stats.total_processed || 0) * (stats.avg_time / 60)
      : 0;
    const utilizationRate = workingMinutes > 0 ? (usedMinutes / workingMinutes) * 100 : 0;

    result.push({
      window_id: window.id,
      window_name: window.name,
      window_number: window.number,
      total_processed: stats?.total_processed || 0,
      avg_processing_time: stats?.avg_time ? Math.round(stats.avg_time / 60) : 0,
      utilization_rate: Math.round(utilizationRate * 10) / 10
    });
  }

  return result;
}

export async function getLoadBalanceStats(
  startDate: string,
  endDate: string
): Promise<LoadBalanceStats> {
  const windowStats = await getWindowStats(startDate, endDate);
  const loads = windowStats.map((w) => w.total_processed);

  const avgLoad = loads.reduce((a, b) => a + b, 0) / loads.length || 0;
  const variance =
    loads.reduce((sum, load) => sum + Math.pow(load - avgLoad, 2), 0) /
      loads.length || 0;
  const stdDev = Math.sqrt(variance);

  const maxLoad = Math.max(...loads);
  const minLoad = Math.min(...loads);

  const maxWindow = windowStats.find((w) => w.total_processed === maxLoad);
  const minWindow = windowStats.find((w) => w.total_processed === minLoad);

  const balanceScore = avgLoad > 0 ? (1 - stdDev / avgLoad) * 100 : 100;

  return {
    period: `${startDate} 至 ${endDate}`,
    avg_window_load: Math.round(avgLoad),
    load_std_dev: Math.round(stdDev * 10) / 10,
    max_load_window: maxWindow?.window_number || '-',
    min_load_window: minWindow?.window_number || '-',
    balance_score: Math.max(0, Math.round(balanceScore * 10) / 10)
  };
}

export async function getWindows(): Promise<Array<{
  id: number; name: string; number: string; type: string; status: string;
  current_ticket_id: number | null; created_at: string;
  service_ids: number[]; service_names: string[];
}>> {
  const db = await getDb();
  const windows = await all<{
    id: number; name: string; number: string; type: string; status: string;
    current_ticket_id: number | null; created_at: string;
  }>(
    db,
    `SELECT id, name, number, type, status, current_ticket_id, created_at FROM windows ORDER BY number`
  );

  const result = [];
  for (const win of windows) {
    const services = await all<{ id: number; name: string }>(
      db,
      `SELECT s.id, s.name FROM services s
       INNER JOIN window_services ws ON s.id = ws.service_id
       WHERE ws.window_id = ? ORDER BY s.name`,
      [win.id]
    );
    result.push({
      ...win,
      service_ids: services.map(s => s.id),
      service_names: services.map(s => s.name)
    });
  }

  return result;
}

export async function createWindow(
  name: string,
  number: string,
  type: string,
  serviceIds: number[],
  status: string = '空闲'
): Promise<{ id: number; name: string; number: string; type: string; status: string }> {
  const db = await getDb();

  const result = await run(
    db,
    `INSERT INTO windows (name, number, type, status) VALUES (?, ?, ?, ?)`,
    [name, number, type, status]
  );

  const windowId = result.lastID;

  for (const serviceId of serviceIds) {
    await run(
      db,
      `INSERT INTO window_services (window_id, service_id) VALUES (?, ?)`,
      [windowId, serviceId]
    );
  }

  return await get<{ id: number; name: string; number: string; type: string; status: string }>(
    db,
    `SELECT id, name, number, type, status FROM windows WHERE id = ?`,
    [windowId]
  ) as { id: number; name: string; number: string; type: string; status: string };
}

export async function updateWindow(
  id: number,
  name: string,
  number: string,
  type: string,
  serviceIds: number[],
  status: string
): Promise<{ id: number; name: string; number: string; type: string; status: string } | null> {
  const db = await getDb();

  await run(
    db,
    `UPDATE windows SET name = ?, number = ?, type = ?, status = ? WHERE id = ?`,
    [name, number, type, status, id]
  );

  await run(db, `DELETE FROM window_services WHERE window_id = ?`, [id]);

  for (const serviceId of serviceIds) {
    await run(
      db,
      `INSERT INTO window_services (window_id, service_id) VALUES (?, ?)`,
      [id, serviceId]
    );
  }

  return await get<{ id: number; name: string; number: string; type: string; status: string }>(
    db,
    `SELECT id, name, number, type, status FROM windows WHERE id = ?`,
    [id]
  );
}

export async function deactivateWindow(id: number): Promise<boolean> {
  const db = await getDb();
  const result = await run(db, `UPDATE windows SET status = '暂停' WHERE id = ?`, [id]);
  return result.changes > 0;
}

export async function getServices(): Promise<Array<{ id: number; name: string; description: string; average_duration: number; daily_limit: number; active: boolean }>> {
  const db = await getDb();
  return await all<{ id: number; name: string; description: string; average_duration: number; daily_limit: number; active: boolean }>(
    db,
    `SELECT * FROM services WHERE active = 1 ORDER BY name`
  );
}

export async function createMaterialCheck(
  ticketId: number,
  materials: string,
  isComplete: boolean,
  remark?: string
): Promise<{ id: number; ticket_id: number; materials: string; is_complete: boolean; remark: string | null }> {
  const db = await getDb();
  const result = await run(
    db,
    `INSERT INTO material_checks (ticket_id, materials, is_complete, remark)
     VALUES (?, ?, ?, ?)`,
    [ticketId, materials, isComplete ? 1 : 0, remark || null]
  );

  return await get<{ id: number; ticket_id: number; materials: string; is_complete: boolean; remark: string | null }>(
    db,
    `SELECT * FROM material_checks WHERE id = ?`,
    [result.lastID]
  ) as { id: number; ticket_id: number; materials: string; is_complete: boolean; remark: string | null };
}

export async function getMaterialCheck(ticketId: number): Promise<{ id: number; ticket_id: number; materials: string; is_complete: boolean; remark: string | null } | null> {
  const db = await getDb();
  return await get<{ id: number; ticket_id: number; materials: string; is_complete: boolean; remark: string | null }>(
    db,
    `SELECT * FROM material_checks WHERE ticket_id = ? ORDER BY created_at DESC LIMIT 1`,
    [ticketId]
  );
}

export async function login(username: string, password: string): Promise<{ id: number; username: string; role: string; window_id: number | null } | null> {
  const db = await getDb();
  const user = await get<{ id: number; username: string; role: string; window_id: number | null }>(
    db,
    `SELECT id, username, role, window_id FROM users WHERE username = ? AND password = ?`,
    [username, password]
  );

  return user;
}
