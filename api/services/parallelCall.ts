import { getDb, get, all, run } from '../db';
import type { Ticket, CallRecord } from '../../shared';
import { WebSocketServer, WebSocket } from 'ws';

let wss: WebSocketServer | null = null;

export function setWebSocketServer(server: WebSocketServer): void {
  wss = server;
}

function broadcastMessage(type: string, data: unknown): void {
  if (!wss) return;

  const message = JSON.stringify({ type, data });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

async function updateQueuePositions(windowId: number): Promise<void> {
  const db = await getDb();
  const waitingTickets = await all<{ id: number }>(
    db,
    `SELECT id FROM tickets
     WHERE window_id = ? AND status = '等待中'
     ORDER BY created_at`,
    [windowId]
  );

  for (let i = 0; i < waitingTickets.length; i++) {
    await run(
      db,
      'UPDATE tickets SET queue_position = ? WHERE id = ?',
      [i + 1, waitingTickets[i].id]
    );
  }
}

export async function getNextTicket(windowId: number): Promise<Ticket | null> {
  const db = await getDb();
  const ticket = await get<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.window_id = ? AND t.status = '等待中'
     ORDER BY t.created_at ASC
     LIMIT 1`,
    [windowId]
  );

  return ticket;
}

export async function getCurrentTicket(windowId: number): Promise<Ticket | null> {
  const db = await getDb();
  const window = await get<{ current_ticket_id: number | null }>(
    db,
    'SELECT current_ticket_id FROM windows WHERE id = ?',
    [windowId]
  );

  if (!window?.current_ticket_id) return null;

  const ticket = await get<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.id = ?`,
    [window.current_ticket_id]
  );

  return ticket;
}

export async function getWindowQueue(windowId: number): Promise<Ticket[]> {
  const db = await getDb();
  const tickets = await all<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.window_id = ? AND t.status = '等待中'
     ORDER BY t.queue_position`,
    [windowId]
  );

  return tickets;
}

export async function callNext(windowId: number): Promise<Ticket | null> {
  const db = await getDb();
  const nextTicket = await getNextTicket(windowId);

  if (!nextTicket) return null;

  await run(
    db,
    `UPDATE tickets SET status = '叫号中', called_at = datetime('now') WHERE id = ?`,
    [nextTicket.id]
  );

  await run(
    db,
    `UPDATE windows SET current_ticket_id = ?, status = '办理中' WHERE id = ?`,
    [nextTicket.id, windowId]
  );

  await run(
    db,
    `INSERT INTO call_records (ticket_id, window_id, call_count, result)
     VALUES (?, ?, 1, '呼叫中')`,
    [nextTicket.id, windowId]
  );

  await updateQueuePositions(windowId);

  const updatedTicket = await getTicketById(nextTicket.id);
  if (updatedTicket) {
    broadcastMessage('NEW_CALL', { windowId, ticket: updatedTicket });
    broadcastMessage('QUEUE_UPDATE', { windowId, queue: await getWindowQueue(windowId) });
    broadcastMessage('WINDOW_STATUS', { windowId, status: '办理中' });
  }

  return updatedTicket;
}

export async function recallCurrent(windowId: number): Promise<Ticket | null> {
  const db = await getDb();
  const currentTicket = await getCurrentTicket(windowId);

  if (!currentTicket) return null;

  await run(
    db,
    `INSERT INTO call_records (ticket_id, window_id, call_count, result)
     SELECT ticket_id, window_id, call_count + 1, '呼叫中'
     FROM call_records
     WHERE ticket_id = ? AND window_id = ?
     ORDER BY id DESC LIMIT 1`,
    [currentTicket.id, windowId]
  );

  broadcastMessage('NEW_CALL', { windowId, ticket: currentTicket, isRecall: true });

  return currentTicket;
}

export async function completeCurrent(
  windowId: number,
  ticketId: number,
  remark?: string
): Promise<boolean> {
  const db = await getDb();
  const currentTicket = await getCurrentTicket(windowId);

  if (!currentTicket || currentTicket.id !== ticketId) return false;

  await run(
    db,
    `UPDATE tickets
     SET status = '已完成', completed_at = datetime('now'), remark = ?
     WHERE id = ?`,
    [remark || null, ticketId]
  );

  await run(
    db,
    `UPDATE call_records SET result = '已到' WHERE ticket_id = ? AND window_id = ? ORDER BY id DESC LIMIT 1`,
    [ticketId, windowId]
  );

  const hasNext = await getNextTicket(windowId);
  const newStatus = hasNext ? '空闲' : '空闲';

  await run(
    db,
    `UPDATE windows SET current_ticket_id = NULL, status = ? WHERE id = ?`,
    [newStatus, windowId]
  );

  broadcastMessage('TICKET_UPDATE', {
    ticketId,
    status: '已完成'
  });
  broadcastMessage('WINDOW_STATUS', {
    windowId,
    status: '空闲'
  });

  return true;
}

export async function transferTicket(
  ticketId: number,
  fromWindowId: number,
  toWindowId: number
): Promise<boolean> {
  const db = await getDb();
  const ticket = await get<Ticket>(
    db,
    `SELECT * FROM tickets WHERE id = ? AND window_id = ? AND status IN ('等待中', '叫号中', '办理中')`,
    [ticketId, fromWindowId]
  );

  if (!ticket) return false;

  const wasActive = ticket.status === '叫号中' || ticket.status === '办理中';

  const toWaitCount = await get<{ count: number }>(
    db,
    `SELECT COUNT(*) as count FROM tickets
     WHERE window_id = ? AND status = '等待中'`,
    [toWindowId]
  );

  const toCurrentTicket = await get<{ current_ticket_id: number | null }>(
    db,
    'SELECT current_ticket_id FROM windows WHERE id = ?',
    [toWindowId]
  );

  const toHasActive = toCurrentTicket?.current_ticket_id !== null;
  const newQueuePosition = toHasActive ? (toWaitCount?.count || 0) + 1 : 1;
  const newStatus = toHasActive ? '等待中' : '叫号中';

  await run(
    db,
    `UPDATE tickets SET window_id = ?, queue_position = ?, status = ?, called_at = CASE WHEN ? = '叫号中' THEN datetime('now') ELSE called_at END WHERE id = ?`,
    [toWindowId, newQueuePosition, newStatus, newStatus, ticketId]
  );

  if (wasActive) {
    await run(
      db,
      `UPDATE windows SET current_ticket_id = NULL, status = '空闲' WHERE id = ?`,
      [fromWindowId]
    );
    broadcastMessage('WINDOW_STATUS', { windowId: fromWindowId, status: '空闲' });
  }

  if (!toHasActive) {
    await run(
      db,
      `UPDATE windows SET current_ticket_id = ?, status = '办理中' WHERE id = ?`,
      [ticketId, toWindowId]
    );
    const transferredTicket = await getTicketById(ticketId);
    if (transferredTicket) {
      broadcastMessage('NEW_CALL', { windowId: toWindowId, ticket: transferredTicket });
    }
    broadcastMessage('WINDOW_STATUS', { windowId: toWindowId, status: '办理中' });
  }

  await updateQueuePositions(fromWindowId);
  await updateQueuePositions(toWindowId);

  broadcastMessage('TICKET_UPDATE', { ticketId, window_id: toWindowId, status: newStatus });
  broadcastMessage('QUEUE_UPDATE', {
    windowId: fromWindowId,
    queue: await getWindowQueue(fromWindowId)
  });
  broadcastMessage('QUEUE_UPDATE', {
    windowId: toWindowId,
    queue: await getWindowQueue(toWindowId)
  });

  return true;
}

export async function setWindowStatus(
  windowId: number,
  status: '空闲' | '办理中' | '暂停' | '休息'
): Promise<boolean> {
  const db = await getDb();
  await run(db, `UPDATE windows SET status = ? WHERE id = ?`, [status, windowId]);

  broadcastMessage('WINDOW_STATUS', { windowId, status });

  return true;
}

export async function getTicketById(ticketId: number): Promise<Ticket | null> {
  const db = await getDb();
  return await get<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.name as window_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.id = ?`,
    [ticketId]
  );
}

export async function getAllActiveCalls(): Promise<Ticket[]> {
  const db = await getDb();
  const tickets = await all<Ticket>(
    db,
    `SELECT t.*, s.name as service_name, w.name as window_name, w.number as window_number
     FROM tickets t
     LEFT JOIN services s ON t.service_id = s.id
     LEFT JOIN windows w ON t.window_id = w.id
     WHERE t.status IN ('叫号中', '办理中')
     ORDER BY t.called_at DESC`
  );

  return tickets;
}

export async function getCallRecords(ticketId: number): Promise<CallRecord[]> {
  const db = await getDb();
  return await all<CallRecord>(
    db,
    `SELECT * FROM call_records WHERE ticket_id = ? ORDER BY called_at DESC`,
    [ticketId]
  );
}
