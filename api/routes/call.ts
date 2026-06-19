import { Router, Request, Response } from 'express';
import {
  callNext,
  recallCurrent,
  completeCurrent,
  transferTicket,
  getCurrentTicket,
  getNextTicket,
  getWindowQueue,
  getAllActiveCalls,
  getCallRecords,
  setWindowStatus
} from '../services/parallelCall.js';

const router = Router();

router.post('/next', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.body;
    if (!windowId) {
      return res.status(400).json({ error: '缺少必要参数: windowId' });
    }

    const ticket = await callNext(Number(windowId));
    if (!ticket) {
      return res.status(404).json({ error: '没有等待中的取号' });
    }

    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/recall', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.body;
    if (!windowId) {
      return res.status(400).json({ error: '缺少必要参数: windowId' });
    }

    const ticket = await recallCurrent(Number(windowId));
    if (!ticket) {
      return res.status(404).json({ error: '当前没有正在呼叫的取号' });
    }

    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/complete', async (req: Request, res: Response) => {
  try {
    const { windowId, ticketId, remark } = req.body;
    if (!windowId || !ticketId) {
      return res.status(400).json({ error: '缺少必要参数: windowId, ticketId' });
    }

    const success = await completeCurrent(Number(windowId), Number(ticketId), String(remark || ''));
    if (!success) {
      return res.status(400).json({ error: '无法完成当前办理' });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/transfer', async (req: Request, res: Response) => {
  try {
    const { fromWindowId, toWindowId, ticketId } = req.body;
    if (!fromWindowId || !toWindowId || !ticketId) {
      return res.status(400).json({ error: '缺少必要参数: fromWindowId, toWindowId, ticketId' });
    }

    const success = await transferTicket(
      Number(ticketId),
      Number(fromWindowId),
      Number(toWindowId)
    );

    if (!success) {
      return res.status(400).json({ error: '无法转移取号' });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/current/:windowId', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.params;
    const ticket = await getCurrentTicket(Number(windowId));
    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/next/:windowId', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.params;
    const ticket = await getNextTicket(Number(windowId));
    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/queue/:windowId', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.params;
    const queue = await getWindowQueue(Number(windowId));
    res.json(queue);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/active', async (_req: Request, res: Response) => {
  try {
    const calls = await getAllActiveCalls();
    res.json(calls);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/current', async (_req: Request, res: Response) => {
  try {
    const calls = await getAllActiveCalls();
    res.json(calls);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/records/:ticketId', async (req: Request, res: Response) => {
  try {
    const { ticketId } = req.params;
    const records = await getCallRecords(Number(ticketId));
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/status', async (req: Request, res: Response) => {
  try {
    const { windowId, status } = req.body;
    if (!windowId || !status) {
      return res.status(400).json({ error: '缺少必要参数: windowId, status' });
    }

    const validStatuses = ['空闲', '办理中', '暂停', '休息'];
    if (!validStatuses.includes(String(status))) {
      return res.status(400).json({ error: '无效的状态值' });
    }

    const success = await setWindowStatus(
      Number(windowId),
      status as '空闲' | '办理中' | '暂停' | '休息'
    );

    res.json({ success });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/pause', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.body;
    if (!windowId) {
      return res.status(400).json({ error: '缺少必要参数: windowId' });
    }

    const success = await setWindowStatus(Number(windowId), '暂停');
    res.json({ success });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/resume', async (req: Request, res: Response) => {
  try {
    const { windowId } = req.body;
    if (!windowId) {
      return res.status(400).json({ error: '缺少必要参数: windowId' });
    }

    const success = await setWindowStatus(Number(windowId), '空闲');
    res.json({ success });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
