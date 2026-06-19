import { Router, Request, Response } from 'express';
import {
  getWindows,
  createWindow,
  updateWindow,
  deactivateWindow
} from '../services/schedule.js';
import { getAllWindowsLoad } from '../services/loadBalance.js';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    const windows = await getWindows();
    res.json(windows);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/load', async (_req: Request, res: Response) => {
  try {
    const loads = await getAllWindowsLoad();
    res.json(loads);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, number, type, serviceIds, services, status } = req.body;
    const serviceList = serviceIds || services || [];

    if (!name || !number || !type) {
      return res.status(400).json({ error: '缺少必要参数: name, number, type' });
    }

    const window = await createWindow(
      String(name),
      String(number),
      String(type),
      Array.isArray(serviceList) ? serviceList.map(Number) : [],
      String(status || '空闲')
    );

    res.status(201).json(window);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, number, type, serviceIds, services, status } = req.body;
    const serviceList = serviceIds || services || [];

    if (!name || !number || !type) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const window = await updateWindow(
      Number(id),
      String(name),
      String(number),
      String(type),
      Array.isArray(serviceList) ? serviceList.map(Number) : [],
      String(status || '空闲')
    );

    if (!window) {
      return res.status(404).json({ error: '窗口不存在' });
    }

    res.json(window);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = await deactivateWindow(Number(id));

    if (!success) {
      return res.status(404).json({ error: '窗口不存在' });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
