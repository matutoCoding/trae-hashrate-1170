import { Router, Request, Response } from 'express';
import { autoAssignTicket, getTimeSlots, getTicketById } from '../services/autoAssign.js';
import { createMaterialCheck, getMaterialCheck } from '../services/schedule.js';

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

export default router;
