import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { prisma } from '../database/prisma.js';
import type { IAIProvider } from '../interfaces/ai.interfaces.js';
import { CalendarEventsService } from './calendar-events.service.js';
import { ContestService } from './contest.service.js';

describe('ContestService.delete', () => {
  const suffix = `${Date.now()}`;
  const service = new ContestService({} as IAIProvider);
  let userId = '';

  const createSchedule = (contestId: string | null, day: string) =>
    prisma.studySchedule.create({
      data: {
        userId,
        contestId,
        examDate: '2027-01-10',
        dailyHours: 2,
        subjects: [],
        schedule: { title: 'Plano', weeks: [{ days: [{ date: day, type: 'estudo', totalHours: 2, subject: 'Direito' }] }] },
      },
    });

  before(async () => {
    const user = await prisma.user.create({ data: { email: `del-${suffix}@teste.local`, name: 'Delete' } });
    userId = user.id;
  });

  after(async () => {
    await prisma.user.delete({ where: { id: userId } });
  });

  it('apaga junto o cronograma do edital, e ele some do calendário', async () => {
    const contest = await prisma.contest.create({ data: { userId, name: 'Edital apagado' } });
    const kept = await prisma.contest.create({ data: { userId, name: 'Edital mantido' } });
    await createSchedule(contest.id, '2027-01-04');
    const other = await createSchedule(kept.id, '2027-01-05');
    const free = await createSchedule(null, '2027-01-06');

    await service.delete(userId, contest.id);

    const remaining = await prisma.studySchedule.findMany({ where: { userId }, select: { id: true } });
    assert.deepEqual(remaining.map((s) => s.id).sort(), [other.id, free.id].sort());

    const events = await new CalendarEventsService().build(userId, {
      syncTasks: true, syncExams: true, syncSchedule: true, syncReminders: true, defaultTime: '08:00',
    });
    const days = events.map((e) => e.start?.toISOString().slice(0, 10)).sort();
    assert.deepEqual(days, ['2027-01-05', '2027-01-06']);
  });
});
