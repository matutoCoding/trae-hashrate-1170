import { Router, Request, Response } from 'express';
import {
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule
} from '../services/schedule';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { date, windowId } = req.query;
    const schedules = await getSchedules(
      date ? String(date) : undefined,
      windowId ? Number(windowId) : undefined
    );
    res.json(schedules);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { windowId, date, startTime, endTime, type } = req.body;

    if (!windowId || !date || !startTime || !endTime || !type) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const validTypes = ['工作', '休息', '加班'];
    if (!validTypes.includes(String(type))) {
      return res.status(400).json({ error: '无效的类型值' });
    }

    const schedule = await createSchedule(
      Number(windowId),
      String(date),
      String(startTime),
      String(endTime),
      type as '工作' | '休息' | '加班'
    );

    res.status(201).json(schedule);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { startTime, endTime, type } = req.body;

    if (!startTime || !endTime || !type) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const validTypes = ['工作', '休息', '加班'];
    if (!validTypes.includes(String(type))) {
      return res.status(400).json({ error: '无效的类型值' });
    }

    const schedule = await updateSchedule(
      Number(id),
      String(startTime),
      String(endTime),
      type as '工作' | '休息' | '加班'
    );

    if (!schedule) {
      return res.status(404).json({ error: '排期不存在' });
    }

    res.json(schedule);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = await deleteSchedule(Number(id));

    if (!success) {
      return res.status(404).json({ error: '排期不存在' });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
