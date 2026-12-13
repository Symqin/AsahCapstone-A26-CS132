import { Router } from 'express';
import adminRouter from './admin.js';
import chatRouter from './chat.js';
import healthRouter from './health.js';
import menusRouter from './menus.js';
import ordersRouter from './orders.js';

const router = Router();

router.use('/health', healthRouter);
router.use('/admin', adminRouter);
router.use('/menus', menusRouter);
router.use('/orders', ordersRouter);
router.use('/chat', chatRouter);

export default router;
