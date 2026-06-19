import { getDb, get, all, run } from '../db';
import { selectBestWindow, canHandleService } from './loadBalance';
import type { Ticket, TimeSlot, AssignmentResult, Window } from '../../shared';

async function getAvailableWindows(serviceId: number, slotId: string): Promise<Window[]> {
  const db = await getDb();
  const [dateStr, timeStr] = slotId.split('_');
  const [startHour] = timeStr.split('-');
  const targetTime = `${startHour}:00`;

  let windows = await all<Window>(
    db,
    `SELECT DISTINCT w.*
     FROM windows w
     INNER JOIN window_services ws ON w.id = ws.window_id
     LEFT JOIN schedules s ON w.id = s.window_id
       AND s.date = ?
       AND s.start_time <= ?
       AND s.end_time >= ?
       AND s.type = '工作'
     WHERE ws.service_id = ?
       AND w.status IN ('空闲', '办理中')
       AND (s.id IS NOT NULL OR w.status IN ('空闲', '办理中'))
     ORDER BY w.number`,
    [dateStr, targetTime, targetTime, serviceId]
  );

  if (windows.length === 0) {
    windows = await all<Window>(
      db,
      `SELECT DISTINCT w.*
       FROM windows w
       INNER JOIN window_services ws ON w.id = ws.window_id
       WHERE ws.service_id = ?
         AND w.status IN ('空闲', '办理中')
       ORDER BY w.number`,
      [serviceId]
    );
  }

  return windows;
}

async function getActiveTickets(): Promise<Ticket[]> {
  const db = await getDb();
  return await all<Ticket>(
    db,
    `SELECT * FROM tickets
     WHERE status IN ('等待中', '叫号中', '办理中')
     ORDER BY created_at`
  );
}

async function calculateGap(windowId: number, slotId: string): Promise<number> {
  const db = await getDb();
  const [dateStr, timeStr] = slotId.split('_');
  const [startStr] = timeStr.split('-');
  const [targetHour, targetMin] = startStr.split(':').map(Number);
  const targetMinutes = targetHour * 60 + targetMin;

  const lastTicket = await get<Ticket>(
    db,
    `SELECT * FROM tickets
     WHERE window_id = ? AND slot_id LIKE ?
     ORDER BY created_at DESC LIMIT 1`,
    [windowId, `${dateStr}_%`]
  );

  if (!lastTicket) return 0;

  const [, lastTimeStr] = lastTicket.slot_id.split('_');
  const [lastEndStr] = lastTimeStr.split('-');
  const [lastHour, lastMin] = lastEndStr.split(':').map(Number);
  const lastEndMinutes = lastHour * 60 + lastMin;

  return targetMinutes - lastEndMinutes;
}

async function avoidTimeFragmentation(
  windows: Window[],
  slotId: string
): Promise<Window[]> {
  const result: Window[] = [];
  for (const w of windows) {
    const gapMinutes = await calculateGap(w.id, slotId);
    if (gapMinutes >= 0 && gapMinutes < 30) {
      result.push(w);
    }
  }
  return result;
}

async function generateTicketNo(serviceId: number, windowId: number): Promise<string> {
  const db = await getDb();
  const service = await get<{ name: string }>(
    db,
    'SELECT name FROM services WHERE id = ?',
    [serviceId]
  );

  const prefix = service?.name.charAt(0) || 'A';
  const today = new Date();
  const dateStr = `${today.getFullYear()}${(today.getMonth() + 1).toString().padStart(2, '0')}${today.getDate().toString().padStart(2, '0')}`;

  const countResult = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets
     WHERE window_id = ? AND date(created_at) = date('now')`,
    [windowId]
  );

  const seq = ((countResult?.count || 0) + 1).toString().padStart(3, '0');
  return `${prefix}${dateStr.slice(-4)}-${seq}`;
}

async function calculateEstimatedWaitTime(windowId: number): Promise<number> {
  const db = await getDb();
  const waitingCount = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets
     WHERE window_id = ? AND status = '等待中'`,
    [windowId]
  );

  const avgResult = await get<{ avg: number | null }>(
    db,
    `SELECT AVG(strftime('%s', completed_at) - strftime('%s', called_at)) as avg
     FROM tickets
     WHERE window_id = ? AND status = '已完成' AND date(created_at) = date('now')`,
    [windowId]
  );

  const avgMinutes = avgResult?.avg ? Math.round(avgResult.avg / 60) : 15;
  return (waitingCount?.count || 0) * avgMinutes;
}

export async function autoAssignTicket(
  serviceId: number,
  slotId: string,
  citizenName: string,
  idCard: string
): Promise<AssignmentResult & { ticket_id?: number; ticket_no?: string; window_name?: string; window_number?: string; queue_position?: number }> {
  const availableWindows = await getAvailableWindows(serviceId, slotId);

  if (availableWindows.length === 0) {
    return { success: false, reason: '该时段无可用窗口' };
  }

  let targetWindows = await avoidTimeFragmentation(availableWindows, slotId);

  if (targetWindows.length === 0) {
    targetWindows = availableWindows;
  }

  const activeTickets = await getActiveTickets();
  const bestWindowId = await selectBestWindow(targetWindows, serviceId, activeTickets);

  if (!bestWindowId) {
    return { success: false, reason: '无法分配到合适的窗口' };
  }

  const db = await getDb();
  const windowWaitCount = activeTickets.filter(
    (t) => t.window_id === bestWindowId && t.status === '等待中'
  ).length;

  const bestWindow = availableWindows.find(w => w.id === bestWindowId);
  const ticketNo = await generateTicketNo(serviceId, bestWindowId);
  const queuePosition = windowWaitCount + 1;

  const insertResult = await run(
    db,
    `INSERT INTO tickets (ticket_no, service_id, window_id, citizen_name, id_card, slot_id, queue_position)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [ticketNo, serviceId, bestWindowId, citizenName, idCard, slotId, queuePosition]
  );

  return {
    success: true,
    window_id: bestWindowId,
    window_name: bestWindow?.name,
    window_number: bestWindow?.number,
    estimated_wait_time: await calculateEstimatedWaitTime(bestWindowId),
    ticket_id: insertResult.lastID,
    ticket_no: ticketNo,
    queue_position: queuePosition
  };
}

export async function getTimeSlots(serviceId: number, date: string): Promise<TimeSlot[]> {
  const db = await getDb();
  const slots: TimeSlot[] = [];

  const timeRanges = [
    { start: '09:00', end: '10:00' },
    { start: '10:00', end: '11:00' },
    { start: '11:00', end: '12:00' },
    { start: '13:30', end: '14:30' },
    { start: '14:30', end: '15:30' },
    { start: '15:30', end: '16:30' },
    { start: '16:30', end: '17:00' }
  ];

  const service = await get<{ daily_limit: number; average_duration: number }>(
    db,
    'SELECT * FROM services WHERE id = ? AND active = 1',
    [serviceId]
  );

  if (!service) return [];

  const availableWindows = await get<{ count: number }>(
    db,
    `SELECT COUNT(DISTINCT w.id) as count
     FROM windows w
     INNER JOIN window_services ws ON w.id = ws.window_id
     INNER JOIN schedules s ON w.id = s.window_id
     WHERE ws.service_id = ?
       AND s.date = ?
       AND s.type = '工作'
       AND w.status IN ('空闲', '办理中')`,
    [serviceId, date]
  );

  const windowsPerSlot = Math.max(1, availableWindows?.count || 1);
  const totalPerSlot = Math.floor(
    (service.daily_limit * service.average_duration) / (timeRanges.length * 15)
  );

  let minRemaining = Infinity;
  let recommendedIndex = 0;

  for (let i = 0; i < timeRanges.length; i++) {
    const range = timeRanges[i];
    const slotId = `${date}_${range.start}-${range.end}`;
    const usedCount = await get<{ count: number }>(
      db,
      `SELECT COUNT(*) as count FROM tickets
       WHERE service_id = ? AND slot_id = ?`,
      [serviceId, slotId]
    );

    const remaining = Math.max(0, totalPerSlot * windowsPerSlot - (usedCount?.count || 0));

    if (remaining > 0 && remaining < minRemaining) {
      minRemaining = remaining;
      recommendedIndex = i;
    }

    slots.push({
      id: slotId,
      date,
      start_time: range.start,
      end_time: range.end,
      remaining_count: remaining,
      total_count: totalPerSlot * windowsPerSlot,
      is_recommended: false,
      time: `${range.start}-${range.end}`,
      available: remaining
    });
  }

  if (slots[recommendedIndex]?.remaining_count > 0) {
    slots[recommendedIndex].is_recommended = true;
  }

  return slots;
}

export async function getTicketById(ticketId: number): Promise<Ticket & { estimated_wait_time?: number; queue_position?: number } | null> {
  const db = await getDb();
  const ticket = await get<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.name as window_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.id = ?`,
    [ticketId]
  );

  if (!ticket || !ticket.window_id) return ticket;

  const waitingResult = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets
     WHERE window_id = ? AND status = '等待中' AND created_at < (SELECT created_at FROM tickets WHERE id = ?)`,
    [ticket.window_id, ticketId]
  );

  const avgResult = await get<{ avg: number | null }>(
    db,
    `SELECT AVG(strftime('%s', completed_at) - strftime('%s', called_at)) as avg
     FROM tickets
     WHERE window_id = ? AND status = '已完成' AND date(created_at) = date('now')`,
    [ticket.window_id]
  );

  const avgMinutes = avgResult?.avg ? Math.round(avgResult.avg / 60) : 15;
  const queuePos = ticket.status === '等待中' ? (waitingResult?.count || 0) + 1 : ticket.queue_position;
  const waitMinutes = ticket.status === '已完成' || ticket.status === '已取消' ? 0 : (waitingResult?.count || 0) * avgMinutes;

  return {
    ...ticket,
    queue_position: queuePos,
    estimated_wait_time: waitMinutes
  };
}

export { canHandleService };
