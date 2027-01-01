import { z } from 'zod';
import { keepError } from '../lib/errors.js';
import { Router } from '../lib/router.js';
import { describeVisitor, isAutomated } from '../lib/visitor.js';

const router = Router();

const reportSchema = z.object({
  message: z.string().trim().min(1).max(500),
  path: z.string().max(200).default(''),
  stack: z.string().max(4000).default(''),
  crashed: z.boolean().default(false),
});

/** Something broke in someone's browser. Kept without who it was. */
router.post('/', async (request, response) => {
  const parsed = reportSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Not a report.' });
  if (!isAutomated(request)) {
    const { device, browser } = describeVisitor(request, undefined);
    const { message, path, stack, crashed } = parsed.data;
    await keepError({ source: 'app', message, place: path.split(/[?#]/)[0], stack, crashed, device, browser });
  }
  return response.status(204).end();
});

export default router;
