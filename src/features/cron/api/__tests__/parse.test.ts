import { parseCronRecords, parseCronTasks } from '../parse';

describe('cron parsers', () => {
  it('maps task status and derives running/enabled', () => {
    const tasks = parseCronTasks({
      items: [
        {
          id: 3,
          lastRecordStatus: 'Waiting',
          lastRecordTime: '2026-11-30 10:00:00',
          name: 'nightly',
          spec: '0 3 * * *',
          status: 'Enable',
          type: 'shell',
        },
        {
          id: 4,
          lastRecordTime: '-',
          name: 'idle',
          spec: '* * * * *',
          status: 'Disable',
          type: 'curl',
        },
      ],
      total: 2,
    });

    expect(tasks[0]).toEqual({
      enabled: true,
      id: 3,
      lastRecordStatus: 'Waiting',
      lastRecordTime: '2026-11-30 10:00:00',
      name: 'nightly',
      running: true,
      spec: '0 3 * * *',
      status: 'Enable',
      type: 'shell',
    });
    expect(tasks[1]).toMatchObject({ enabled: false, lastRecordTime: '', running: false });
  });

  it('maps execution records and keeps the interval in milliseconds', () => {
    const records = parseCronRecords({
      items: [
        {
          id: 8,
          interval: 1250,
          message: '',
          records: '',
          startTime: '2026-11-30 03:00:00',
          status: 'Success',
          taskID: 'task-8',
        },
      ],
      total: 1,
    });

    expect(records).toEqual([
      {
        id: 8,
        intervalMs: 1250,
        message: '',
        startTime: '2026-11-30 03:00:00',
        status: 'Success',
        taskId: 'task-8',
      },
    ]);
  });

  it('tolerates an unexpected payload', () => {
    expect(parseCronTasks(null)).toEqual([]);
    expect(parseCronRecords({})).toEqual([]);
  });
});
