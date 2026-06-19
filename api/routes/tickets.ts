import { Router, Request, Response } from 'express';
import { autoAssignTicket, getTimeSlots, getTicketById } from '../services/autoAssign.js';
import { createMaterialCheck, getMaterialCheck } from '../services/schedule.js';
import { getDb, get, all, run } from '../db/index.js';

const router = Router();

router.get('/available-slots', async (req: Request, res: Response) => {
  try {
    const { serviceId, date } = req.query;
    if (!serviceId || !date) {
      return res.status(400).json({ error: '缺少必要参数: serviceId, date' });
    }
    const slots = await getTimeSlots(Number(serviceId), String(date));
    res.json(slots);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const { status, windowId, serviceId } = req.query;
    const db = await import('../db/index.js');
    const database = await db.getDb();

    let sql = `
      SELECT t.*, s.name as service_name, w.name as window_name, w.number as window_number
      FROM tickets t
      LEFT JOIN services s ON t.service_id = s.id
      LEFT JOIN windows w ON t.window_id = w.id
      WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (status) {
      sql += ' AND t.status = ?';
      params.push(String(status));
    }

    if (windowId) {
      sql += ' AND t.window_id = ?';
      params.push(Number(windowId));
    }

    if (serviceId) {
      sql += ' AND t.service_id = ?';
      params.push(Number(serviceId));
    }

    sql += ' ORDER BY t.created_at DESC';

    const tickets = await db.all(database, sql, params);
    res.json(tickets);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { serviceId, slotId, citizenName, idCard, materials, isMaterialsComplete, materialRemark } = req.body;

    if (!serviceId || !slotId || !citizenName) {
      return res.status(400).json({ error: '缺少必要参数: serviceId, slotId, citizenName' });
    }

    const result = await autoAssignTicket(
      Number(serviceId),
      String(slotId),
      String(citizenName),
      String(idCard || '')
    );

    if (!result.success) {
      return res.status(400).json({ error: result.reason });
    }

    if (materials) {
      await createMaterialCheck(
        result.ticket_id as number,
        String(materials),
        Boolean(isMaterialsComplete),
        String(materialRemark || '')
      );
    }

    const ticket = await getTicketById(result.ticket_id as number);
    res.status(201).json({
      ...ticket,
      estimated_wait_time: result.estimated_wait_time
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const ticket = await getTicketById(Number(id));

    if (!ticket) {
      return res.status(404).json({ error: '取号记录不存在' });
    }

    const materialCheck = await getMaterialCheck(Number(id));
    res.json({ ...ticket, material_check: materialCheck });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/:id/material-check', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { materials, isComplete, remark } = req.body;

    if (!materials) {
      return res.status(400).json({ error: '缺少必要参数: materials' });
    }

    const check = await createMaterialCheck(
      Number(id),
      String(materials),
      Boolean(isComplete),
      String(remark || '')
    );

    res.status(201).json(check);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/:id/material-check', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const check = await getMaterialCheck(Number(id));
    res.json(check);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/search', async (req: Request, res: Response) => {
  try {
    const { keyword } = req.query;
    if (!keyword) {
      return res.status(400).json({ error: '请输入搜索关键词' });
    }

    const db = await getDb();
    const tickets = await all(
      db,
      `SELECT t.*, s.name as service_name, w.name as window_name, w.number as window_number
       FROM tickets t
       LEFT JOIN services s ON t.service_id = s.id
       LEFT JOIN windows w ON t.window_id = w.id
       WHERE t.ticket_no LIKE ? OR t.id_card LIKE ? OR t.citizen_name LIKE ?
       ORDER BY t.created_at DESC
       LIMIT 50`,
      [`%${keyword}%`, `%${keyword}%`, `%${keyword}%`]
    );

    const result = [];
    for (const ticket of tickets as Array<{ id: number }>) {
      const materialCheck = await getMaterialCheck(ticket.id);
      result.push({ ...ticket, material_check: materialCheck });
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/:id/cancel', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const db = await getDb();
    const ticket = await get(
      db,
      `SELECT * FROM tickets WHERE id = ?`,
      [Number(id)]
    );

    if (!ticket) {
      return res.status(404).json({ error: '取号记录不存在' });
    }

    const t = ticket as { status: string; window_id: number };

    if (t.status === '已完成' || t.status === '已取消') {
      return res.status(400).json({ error: '该号码已完成或已取消，无法再次取消' });
    }

    await run(
      db,
      `UPDATE tickets SET status = '已取消', remark = COALESCE(remark, '') || ? WHERE id = ?`,
      [reason ? ` [取消原因: ${reason}]` : ' [用户取消]', Number(id)]
    );

    const isActive = t.status === '叫号中' || t.status === '办理中';
    if (isActive && t.window_id) {
      const current = await get(
        db,
        'SELECT current_ticket_id FROM windows WHERE id = ?',
        [t.window_id]
      );
      if (current && (current as { current_ticket_id: number | null }).current_ticket_id === Number(id)) {
        await run(db, `UPDATE windows SET current_ticket_id = NULL, status = '空闲' WHERE id = ?`, [t.window_id]);
      }
    }

    if (t.status === '等待中' && t.window_id) {
      const remaining = await all(
        db,
        `SELECT id FROM tickets WHERE window_id = ? AND status = '等待中' ORDER BY created_at`,
        [t.window_id]
      );
      for (let i = 0; i < remaining.length; i++) {
        await run(
          db,
          'UPDATE tickets SET queue_position = ? WHERE id = ?',
          [i + 1, (remaining[i] as { id: number }).id]
        );
      }
    }

    const updatedTicket = await getTicketById(Number(id));
    res.json({ ...updatedTicket, material_check: await getMaterialCheck(Number(id)) });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
