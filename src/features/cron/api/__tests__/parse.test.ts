// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import {
  parseBackupTargets,
  parseCronAlertChannels,
  parseCronRecords,
  parseCronTaskDetail,
  parseCronTasks,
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
      target: '',
      type: 'shell',
    });
    expect(tasks[1]).toMatchObject({
      enabled: false,
      lastRecordTime: '',
      running: false,
      target: '',
    });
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
        result: '',
        startTime: '2026-11-30 03:00:00',
        status: 'Success',
        targetPath: '',
        taskId: 'task-8',
      },
    ]);
  });

  it('derives a display target for each task type', () => {
    const tasks = parseCronTasks({
      items: [
        { id: 1, name: 'w', spec: '0 3 * * *', type: 'website', website: 'demo.local' },
        { dbName: 'app', dbType: 'mysql', id: 2, name: 'd', spec: '0 3 * * *', type: 'database' },
        { id: 3, name: 'f', sourceDir: '/srv/data', spec: '0 3 * * *', type: 'directory' },
        { id: 4, name: 'u', spec: '0 3 * * *', type: 'curl', url: 'http://127.0.0.1' },
      ],
      total: 4,
    });
    expect(tasks.map((task) => task.target)).toEqual([
      'demo.local',
      'mysql / app',
      '/srv/data',
      'http://127.0.0.1',
    ]);
  });

  it('tolerates an unexpected payload', () => {
    expect(parseCronTasks(null)).toEqual([]);
    expect(parseCronRecords({})).toEqual([]);
    expect(parseCronTaskDetail(null)).toBeNull();
    expect(parseCronTaskDetail({ id: 0 })).toBeNull();
    expect(parseBackupTargets(null)).toEqual([]);
  });

  it('keeps the complete detail object for lossless updates', () => {
    const detail = parseCronTaskDetail({
      alertCount: 3,
      alertMethod: '11,12',
      alertTitle: '计划任务-网站备份「web backup」执行告警',
      alertTriggerMode: 'both',
      downloadAccountID: 1,
      id: 2,
      name: 'web backup',
      retainCopies: 3,
      sourceAccountIDs: '1',
      spec: '0 5 * * *',
      type: 'website',
      unknownField: { keep: true },
      website: 'demo.local',
    });

    expect(detail).toMatchObject({
      alertCount: 3,
      alertMethod: '11,12',
      alertTitle: '计划任务-网站备份「web backup」执行告警',
      alertTriggerMode: 'both',
      downloadAccountID: 1,
      id: 2,
      name: 'web backup',
      retainCopies: 3,
      sourceAccountIDs: '1',
      spec: '0 5 * * *',
      type: 'website',
      website: 'demo.local',
    });
    expect(detail?.raw).toMatchObject({ unknownField: { keep: true } });
  });

  it('parses URL items and backup targets without credential fields', () => {
    const detail = parseCronTaskDetail({
      id: 7,
      name: 'health',
      spec: '*/15 * * * *',
      type: 'curl',
      url: 'http://127.0.0.1',
      urlItems: [{ header: 'probe', url: 'http://127.0.0.1' }],
    });
    expect(detail?.urlItems).toEqual([{ header: 'probe', url: 'http://127.0.0.1' }]);

    expect(
      parseBackupTargets({
        items: [
          {
            accessKey: 'secret',
            backupPath: '/opt/1panel/backup',
            credential: 'secret',
            id: 1,
            name: 'localhost',
            type: 'LOCAL',
          },
        ],
      }),
    ).toEqual([{ backupPath: '/opt/1panel/backup', id: 1, name: 'localhost', type: 'LOCAL' }]);
  });

  it('keeps only enabled non-common alert channels and drops their config', () => {
    expect(
      parseCronAlertChannels([
        { config: '{"password":"secret"}', id: 1, status: 'Enable', title: '邮件', type: 'email' },
        { id: 2, status: 'Disable', title: '短信', type: 'sms' },
        { id: 3, status: 'Enable', title: '通用', type: 'common' },
        { id: 0, status: 'Enable', title: '坏数据', type: 'email' },
      ]),
    ).toEqual([{ id: 1, title: '邮件', type: 'email' }]);
    expect(parseCronAlertChannels(null)).toEqual([]);
  });
});
