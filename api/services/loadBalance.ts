import { getDb, get, all } from '../db';
import type { Window, Ticket, WindowLoad } from '../../shared';

interface WindowScore {
  windowId: number;
  score: number;
  waitCount: number;
  avgDuration: number;
  nextBreakTime: number;
}

export async function calculateLoadBalanceScore(window: Window, activeTickets: Ticket[]): Promise<WindowScore> {
  const waitCount = activeTickets.filter(
    (t) => t.window_id === window.id && t.status === '等待中'
  ).length;
  const avgDuration = await getWindowAverageDuration(window.id);
  const nextBreak = await getNextBreakTime(window.id);

  const waitScore = Math.max(0, 100 - waitCount * 10);
  const efficiencyScore = Math.min(100, (15 / Math.max(avgDuration, 5)) * 50);
  const breakPenalty = nextBreak < 30 ? (30 - nextBreak) * 2 : 0;

  const totalScore = waitScore + efficiencyScore - breakPenalty;

  return {
    windowId: window.id,
    score: totalScore,
    waitCount,
    avgDuration,
    nextBreakTime: nextBreak
  };
}

async function getWindowAverageDuration(windowId: number): Promise<number> {
  const db = await getDb();
  const result = await get<{ avg_duration: number | null }>(
    db,
    `SELECT AVG(strftime('%s', completed_at) - strftime('%s', called_at)) as avg_duration
     FROM tickets
     WHERE window_id = ? AND status = '已完成' AND completed_at IS NOT NULL
     AND date(created_at) = date('now')`,
    [windowId]
  );

  return result?.avg_duration ? Math.round(result.avg_duration / 60) : 15;
}

async function getNextBreakTime(windowId: number): Promise<number> {
  const db = await getDb();
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const schedule = await all<{ start_time: string; end_time: string; type: string }>(
    db,
    `SELECT start_time, end_time, type
     FROM schedules
     WHERE window_id = ? AND date = date('now')
     ORDER BY start_time`,
    [windowId]
  );

  for (const s of schedule) {
    if (s.type === '休息') {
      const [h, m] = s.start_time.split(':').map(Number);
      const startMinutes = h * 60 + m;
      if (startMinutes > currentMinutes) {
        return startMinutes - currentMinutes;
      }
    }
  }

  return 120;
}

export async function canHandleService(windowId: number, serviceId: number): Promise<boolean> {
  const db = await getDb();
  const result = await get(
    db,
    `SELECT 1 FROM window_services
     WHERE window_id = ? AND service_id = ?`,
    [windowId, serviceId]
  );

  return !!result;
}

export async function selectBestWindow(
  availableWindows: Window[],
  serviceId: number,
  activeTickets: Ticket[]
): Promise<number | null> {
  const eligibleWindows = availableWindows.filter(
    (w) => w.status !== '暂停' && w.status !== '休息'
  );

  const eligible = [];
  for (const w of eligibleWindows) {
    if (await canHandleService(w.id, serviceId)) {
      eligible.push(w);
    }
  }

  if (eligible.length === 0) return null;

  const scores = [];
  for (const w of eligible) {
    scores.push(await calculateLoadBalanceScore(w, activeTickets));
  }

  scores.sort((a, b) => b.score - a.score);
  return scores[0]?.windowId ?? null;
}

export async function getAllWindowsLoad(): Promise<WindowLoad[]> {
  const db = await getDb();
  const windows = await all<Window>(
    db,
    `SELECT w.*
     FROM windows w
     ORDER BY w.number`
  );

  const today = new Date().toISOString().split('T')[0];
  const activeTickets = await all<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE date(t.created_at) = ? AND t.status IN ('等待中', '叫号中', '办理中')`,
    [today]
  );

  const loads: WindowLoad[] = [];
  for (const window of windows) {
    const waitingCount = activeTickets.filter(
      (t) => t.window_id === window.id && t.status === '等待中'
    ).length;

    const completedToday = await get<{ count: number }>(
      db,
      `SELECT COUNT(*) as count FROM tickets
       WHERE window_id = ? AND status = '已完成' AND date(created_at) = ?`,
      [window.id, today]
    );

    const avgProcessingTime = await getWindowAverageDuration(window.id);
    const score = await calculateLoadBalanceScore(window, activeTickets);

    const currentTicket = activeTickets.find(
      (t) => t.id === window.current_ticket_id
    ) || null;

    const maxWait = 20;
    const loadPercentage = Math.min(100, Math.round(
      (waitingCount / maxWait) * 50 +
      (completedToday?.count || 0) / Math.max(1, 50) * 30 +
      Math.max(0, (100 - score.score)) / 100 * 20
    ));

    loads.push({
      window_id: window.id,
      window_name: window.name,
      window_number: window.number,
      status: window.status,
      waiting_count: waitingCount,
      completed_today: completedToday?.count || 0,
      avg_processing_time: avgProcessingTime,
      current_ticket: currentTicket,
      load_score: Math.max(0, Math.round(score.score * 10) / 10),
      load_percentage: loadPercentage
    });
  }

  return loads;
}
