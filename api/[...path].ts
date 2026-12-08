import { handle } from 'hono/vercel';
import { app } from '../server/app';

// Handles every nested /api/* route through the existing Hono router.
export const config = {
  runtime: 'nodejs',
};

export default handle(app);
