import { Router, Request, Response } from 'express';
import { getServices } from '../services/schedule.js';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    const services = await getServices();
    res.json(services);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
