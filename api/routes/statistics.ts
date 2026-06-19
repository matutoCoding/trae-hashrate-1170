import { Router, Request, Response } from 'express';
import {
  getDailyStats,
  getWindowStats,
  getLoadBalanceStats
} from '../services/schedule';

const router = Router();

router.get('/daily', async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    const targetDate = date ? String(date) : new Date().toISOString().split('T')[0];
    const stats = await getDailyStats(targetDate);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/windows', async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const today = new Date().toISOString().split('T')[0];
    const start = startDate ? String(startDate) : today;
    const end = endDate ? String(endDate) : today;

    const stats = await getWindowStats(start, end);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/load-balance', async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const today = new Date().toISOString().split('T')[0];
    const start = startDate ? String(startDate) : today;
    const end = endDate ? String(endDate) : today;

    const stats = await getLoadBalanceStats(start, end);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
