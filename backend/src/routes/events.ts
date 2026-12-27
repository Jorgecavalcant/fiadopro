import { Router, Response, NextFunction, json } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { getUserPlan } from '../services/plans.js';
import { maxFor } from '../services/planLimits.js';

const router = Router();
router.use(json({ limit: '10mb' }));
router.use(requireAuth);

const Item = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(255),
  price: z.number().finite().min(0),
  quantity: z.number().finite().min(0).optional(),
  unitPrice: z.number().finite().min(0).optional(),
}).strict();
const Participant = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(255),
  itemIds: z.array(z.string().max(100)).max(500),
  isOwner: z.boolean().optional(),
}).strict();
export const EventSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  date: z.number().finite(),
  items: z.array(Item).max(500),
  participants: z.array(Participant).max(500),
  isCompleted: z.boolean(),
  ownerParticipating: z.boolean(),
  splitDirty: z.boolean().optional(),
}).strict();
const ImportSchema = z.object({ events: z.array(EventSchema).max(200) }).strict();

function toClient(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    date: new Date(row.event_date as string | Date).getTime(),
    items: row.items,
    participants: row.participants,
    isCompleted: row.is_completed,
    ownerParticipating: row.owner_participating,
    splitDirty: row.split_dirty,
  };
}
function values(event: z.infer<typeof EventSchema>, ownerId: string) {
  return [event.id, ownerId, event.name, new Date(event.date), JSON.stringify(event.items), JSON.stringify(event.participants), event.isCompleted, event.ownerParticipating, event.splitDirty ?? false];
}
async function assertParticipantLimit(userId: string, events: z.infer<typeof EventSchema>[]) {
  const plan = await getUserPlan(userId);
  const max = maxFor(plan, 'participants');
  const participantCount = (event: z.infer<typeof EventSchema>) =>
    event.participants.length - (event.ownerParticipating && event.participants.some((participant) => participant.isOwner) ? 1 : 0);
  if (max !== null && events.some((event) => participantCount(event) > max)) {
    throw new ApiError(403, `Seu plano permite até ${max} participantes por evento.`, 'PLAN_LIMIT');
  }
}
async function save(event: z.infer<typeof EventSchema>, ownerId: string) {
  return query(
    `INSERT INTO bill_events (id, owner_user_id, name, event_date, items, participants, is_completed, owner_participating, split_dirty)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, event_date=EXCLUDED.event_date,
       items=EXCLUDED.items, participants=EXCLUDED.participants, is_completed=EXCLUDED.is_completed,
       owner_participating=EXCLUDED.owner_participating, split_dirty=EXCLUDED.split_dirty,
       updated_at=NOW()
     WHERE bill_events.owner_user_id=$2 AND bill_events.deleted_at IS NULL
     RETURNING *`, values(event, ownerId));
}
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query('SELECT * FROM bill_events WHERE owner_user_id=$1 AND deleted_at IS NULL ORDER BY event_date DESC', [req.user!.sub]);
    res.json({ success: true, events: result.rows.map(toClient) });
  } catch (err) { next(err); }
});
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const event = EventSchema.parse(req.body);
    await assertParticipantLimit(req.user!.sub, [event]);
    const existing = await query('SELECT id FROM bill_events WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL', [event.id, req.user!.sub]);
    if (existing.rows[0]) return next(new ApiError(409, 'Evento já existe', 'EVENT_EXISTS'));
    const plan = await getUserPlan(req.user!.sub);
    const max = maxFor(plan, 'events');
    if (max !== null) {
      const result = await query(
        `INSERT INTO bill_events (id, owner_user_id, name, event_date, items, participants, is_completed, owner_participating, split_dirty)
         SELECT $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9
          WHERE (SELECT COUNT(*) FROM bill_events WHERE owner_user_id=$2 AND deleted_at IS NULL) < $10
         ON CONFLICT (id) DO NOTHING RETURNING *`, [...values(event, req.user!.sub), max]);
      if (!result.rows[0]) throw new ApiError(403, `Seu plano permite até ${max} eventos.`, 'PLAN_LIMIT');
      res.status(201).json({ success: true, event: toClient(result.rows[0]) });
      return;
    }
    const result = await save(event, req.user!.sub);
    if (!result.rows[0]) return next(new ApiError(404, 'Evento não encontrado', 'NOT_FOUND'));
    res.status(201).json({ success: true, event: toClient(result.rows[0]) });
  } catch (err) { if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR')); next(err); }
});
router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const event = EventSchema.parse({ ...req.body, id: req.params.id });
    await assertParticipantLimit(req.user!.sub, [event]);
    const result = await save(event, req.user!.sub);
    if (!result.rows[0]) return next(new ApiError(404, 'Evento não encontrado', 'NOT_FOUND'));
    res.json({ success: true, event: toClient(result.rows[0]) });
  } catch (err) { if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR')); next(err); }
});
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await query('UPDATE bill_events SET deleted_at=NOW(), updated_at=NOW() WHERE id=$1 AND owner_user_id=$2 AND deleted_at IS NULL RETURNING id', [req.params.id, req.user!.sub]);
    if (!result.rows[0]) return next(new ApiError(404, 'Evento não encontrado', 'NOT_FOUND'));
    res.json({ success: true });
  } catch (err) { next(err); }
});
router.post('/import', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { events } = ImportSchema.parse(req.body);
    let imported = 0;
    for (const event of events) {
      const result = await query(
        `INSERT INTO bill_events (id, owner_user_id, name, event_date, items, participants, is_completed, owner_participating, split_dirty)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9) ON CONFLICT (id) DO NOTHING RETURNING id`, values(event, req.user!.sub));
      imported += result.rowCount ?? 0;
    }
    res.json({ success: true, imported });
  } catch (err) { if (err instanceof z.ZodError) return next(new ApiError(400, err.errors[0].message, 'VALIDATION_ERROR')); next(err); }
});

export default router;
