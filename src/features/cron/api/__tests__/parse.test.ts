import {
  parseAppOptions,
  parseCronRecords,
  parseCronTaskDetail,
  parseCronTasks,
  parseDatabaseOptions,
  parseWebsiteOptions,
} from '../parse';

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

  it('maps the editable task detail without losing execution controls', () => {
    const detail = parseCronTaskDetail({
      alertCount: 5,
      alertMethod: '3,7',
      alertTitle: 'Nightly failed',
      alertTriggerMode: 'both',
      containerName: 'nginx',
      executor: 'bash',
      id: 11,
      name: 'nightly',
      retryTimes: 0,
      script: 'printf ok',
      scriptMode: 'input',
      snapshotRule: { ignoreAppIDs: [2], withImage: true },
      sourceAccountIDs: '1,4',
      spec: '0 3 * * *',
      timeout: 900,
      type: 'shell',
      url: 'https://example.com/health',
      user: 'deploy',
    });

    expect(detail).toMatchObject({
      alertCount: 5,
      alertMethods: ['3', '7'],
      alertTriggerMode: 'both',
      containerName: 'nginx',
      id: 11,
      retryTimes: 0,
      snapshotIgnoreAppIDs: [2],
      snapshotWithImage: true,
      sourceAccountIDs: '1,4',
      timeout: 900,
      urlItems: [{ header: '', url: 'https://example.com/health' }],
      user: 'deploy',
    });
  });

  it('maps the official website, app and database option payloads', () => {
    expect(
      parseWebsiteOptions([
        { alias: 'commerce', id: 3, primaryDomain: 'shop.example.com' },
        { alias: '', id: 4, primaryDomain: '' },
      ]),
    ).toEqual([
      { id: '3', label: 'shop.example.com', meta: 'commerce' },
      { id: '4', label: '#4', meta: '' },
    ]);
    expect(
      parseAppOptions([
        { id: 7, key: 'wordpress', name: 'WordPress' },
        { id: '', key: 'ignored', name: 'Invalid' },
      ]),
    ).toEqual([{ id: '7', label: 'WordPress', meta: 'wordpress' }]);
    expect(
      parseDatabaseOptions([
        { database: 'mysql', from: 'local', id: 9, name: 'production' },
        { database: 'mysql', from: 'remote', id: 10, name: '' },
      ]),
    ).toEqual([
      { id: '9', label: 'production', meta: 'local' },
      { id: '10', label: 'remote', meta: 'remote' },
    ]);
  });
});
