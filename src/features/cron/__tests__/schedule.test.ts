// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import type { CronTaskDetail } from '../api/types';
import {
  buildCleanLogContentUpdate,
  buildCleanLogCreateBody,
  buildCronAlertFields,
  buildScheduleOnlyUpdate,
  buildScheduleSpec,
  buildShellContentUpdate,
  buildShellCreateBody,
  buildUrlContentUpdate,
  buildUrlCreateBody,
  buildWebsiteContentUpdate,
  buildWebsiteCreateBody,
  changedFields,
  isValidSpec,
  normalizeAlertMethodIds,
  parseSchedule,
} from '../schedule';

function detail(overrides: Partial<CronTaskDetail> = {}): CronTaskDetail {
  const raw = {
    executor: 'bash',
    id: 1,
    name: 'nightly',
    retainCopies: 1,
    script: 'echo hello',
    scriptMode: 'input',
    scriptID: 0,
    spec: '0 3 * * *',
    specCustom: false,
    type: 'shell',
    unknownField: { keep: true },
    ...overrides.raw,
  };
  return {
    alertCount: 0,
    alertMethod: '',
    alertTitle: '',
    alertTriggerMode: 'failed',
    command: '',
    containerName: '',
    dbName: '',
    dbType: '',
    downloadAccountID: 0,
    executor: 'bash',
    id: 1,
    name: 'nightly',
    raw,
    retainCopies: 1,
    retryTimes: 0,
    scopes: [],
    script: 'echo hello',
    scriptMode: 'input',
    sourceAccountIDs: '',
    sourceDir: '',
    spec: '0 3 * * *',
    timeout: 60,
    type: 'shell',
    url: '',
    urlItems: [],
    user: '',
    website: '',
    ...overrides,
  };
}

function urlDetail(): CronTaskDetail {
  return detail({
    id: 7,
    name: 'health',
    raw: {
      id: 7,
      name: 'health',
      spec: '*/15 * * * *',
      type: 'curl',
      url: 'http://127.0.0.1/health',
      urlItems: [{ header: 'probe', url: 'http://127.0.0.1/health' }],
      unknownField: 'keep',
    },
    spec: '*/15 * * * *',
    timeout: 30,
    type: 'curl',
    url: 'http://127.0.0.1/health',
    urlItems: [{ header: 'probe', url: 'http://127.0.0.1/health' }],
  });
}

function websiteDetail(): CronTaskDetail {
  return detail({
    downloadAccountID: 1,
    id: 8,
    name: 'web backup',
    raw: {
      downloadAccountID: 1,
      id: 8,
      name: 'web backup',
      retainCopies: 2,
      sourceAccountIDs: '1',
      spec: '0 2 * * *',
      type: 'website',
      unknownField: 'keep',
      website: 'demo.local',
    },
    retainCopies: 2,
    sourceAccountIDs: '1',
    spec: '0 2 * * *',
    type: 'website',
    website: 'demo.local',
  });
}

describe('cron schedule editor', () => {
  it('round-trips the presets and falls back to custom', () => {
    expect(parseSchedule('15 * * * *')).toMatchObject({ minute: '15', mode: 'hourly' });
    expect(parseSchedule('0 3 * * *')).toMatchObject({ hour: '3', minute: '0', mode: 'daily' });
    expect(parseSchedule('30 22 * * 1')).toMatchObject({
      hour: '22',
      minute: '30',
      mode: 'weekly',
      weekday: '1',
    });
    expect(parseSchedule('0 0 1 * *')).toMatchObject({ custom: '0 0 1 * *', mode: 'custom' });
    expect(parseSchedule('*/10 * * * *')).toMatchObject({ mode: 'custom' });
  });

  it('builds each preset and rejects out-of-range values', () => {
    expect(buildScheduleSpec({ ...parseSchedule('0 3 * * *'), minute: '5' })).toEqual({
      ok: true,
      value: '5 3 * * *',
    });
    expect(
      buildScheduleSpec({ custom: '', hour: '3', minute: '0', mode: 'weekly', weekday: '6' }),
    ).toEqual({ ok: true, value: '0 3 * * 6' });
    expect(buildScheduleSpec(parseSchedule('*/10 * * * *'))).toEqual({
      ok: true,
      value: '*/10 * * * *',
    });

    expect(
      buildScheduleSpec({ custom: '', hour: '3', minute: '60', mode: 'hourly', weekday: '1' }),
    ).toEqual({ error: 'invalidMinute', ok: false });
    expect(
      buildScheduleSpec({ custom: '', hour: '24', minute: '0', mode: 'daily', weekday: '1' }),
    ).toEqual({ error: 'invalidHour', ok: false });
    expect(
      buildScheduleSpec({ custom: '', hour: '3', minute: '0', mode: 'weekly', weekday: '7' }),
    ).toEqual({ error: 'invalidWeekday', ok: false });
    expect(buildScheduleSpec(parseSchedule('not a cron'))).toEqual({
      error: 'invalidSpec',
      ok: false,
    });
    expect(isValidSpec('@every 10m')).toBe(true);
    expect(isValidSpec('0 3 * *')).toBe(false);
  });

  it('replays the whole loaded object when only the schedule changes', () => {
    const source = detail();
    const result = buildScheduleOnlyUpdate(source, '0 4 * * *');
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value).toMatchObject({
      name: 'nightly',
      script: 'echo hello',
      spec: '0 4 * * *',
      unknownField: { keep: true },
    });
    expect(changedFields(source.raw, result.value, ['spec'])).toEqual([]);
    expect(changedFields(source.raw, result.value)).toEqual(['spec']);
  });

  it('refuses to submit when required content is missing', () => {
    const website = detail({
      downloadAccountID: 0,
      raw: { id: 2, name: 'web', spec: '0 3 * * *', type: 'website' },
      type: 'website',
    });
    expect(buildScheduleOnlyUpdate(website, '0 4 * * *')).toEqual({
      error: 'missingField',
      ok: false,
    });

    const directory = detail({
      raw: { id: 3, name: 'dir', spec: '0 3 * * *', type: 'directory' },
      sourceDir: '',
      type: 'directory',
    });
    expect(buildScheduleOnlyUpdate(directory, '0 4 * * *')).toEqual({
      error: 'missingField',
      ok: false,
    });

    expect(buildScheduleOnlyUpdate(detail(), 'bad spec')).toEqual({
      error: 'invalidSpec',
      ok: false,
    });
  });
});

describe('cron content forms', () => {
  it('creates a URL task with the verified body', () => {
    expect(
      buildUrlCreateBody(
        {
          items: [{ header: '', url: ' http://127.0.0.1/health ' }],
          name: ' health ',
          retryTimes: '1',
          timeout: '30',
        },
        '*/15 * * * *',
      ),
    ).toEqual({
      ok: true,
      value: {
        executor: 'local',
        ignoreErr: false,
        name: 'health',
        retainCopies: 1,
        retryTimes: 1,
        spec: '*/15 * * * *',
        timeout: 30,
        type: 'curl',
        url: 'http://127.0.0.1/health',
        urlItems: [{ header: '', url: 'http://127.0.0.1/health' }],
      },
    });
  });

  it('validates URL, timeout and retry inputs', () => {
    const valid = {
      items: [{ header: '', url: 'http://127.0.0.1' }],
      name: 'health',
      retryTimes: '0',
      timeout: '30',
    };
    expect(
      buildUrlCreateBody({ ...valid, items: [{ header: '', url: 'ftp://x' }] }, '0 3 * * *'),
    ).toEqual({
      error: 'invalidUrl',
      ok: false,
    });
    expect(buildUrlCreateBody({ ...valid, timeout: '0' }, '0 3 * * *')).toEqual({
      error: 'invalidTimeout',
      ok: false,
    });
    expect(buildUrlCreateBody({ ...valid, retryTimes: '-1' }, '0 3 * * *')).toEqual({
      error: 'invalidRetry',
      ok: false,
    });
  });

  it('updates URL content while preserving headers and unknown fields', () => {
    const result = buildUrlContentUpdate(urlDetail(), {
      items: [{ header: 'probe', url: 'http://127.0.0.1/ready' }],
      name: 'health',
      retryTimes: '2',
      timeout: '45',
    });
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        retryTimes: 2,
        timeout: 45,
        unknownField: 'keep',
        url: 'http://127.0.0.1/ready',
        urlItems: [{ header: 'probe', url: 'http://127.0.0.1/ready' }],
      }),
    });
  });

  it('supports several URL targets with per-target User-Agent', () => {
    const multiple = urlDetail();
    multiple.raw.urlItems = [
      { header: '', url: 'http://a' },
      { header: 'b-agent', url: 'http://b' },
    ];
    multiple.urlItems = [
      { header: '', url: 'http://a' },
      { header: 'b-agent', url: 'http://b' },
    ];
    expect(
      buildUrlContentUpdate(multiple, {
        items: [
          { header: 'a-agent', url: 'http://a' },
          { header: '', url: 'http://b' },
        ],
        name: 'a',
        retryTimes: '0',
        timeout: '30',
      }),
    ).toEqual({
      ok: true,
      value: expect.objectContaining({
        url: 'http://a,http://b',
        urlItems: [
          { header: 'a-agent', url: 'http://a' },
          { header: '', url: 'http://b' },
        ],
      }),
    });
  });

  it('ignores a blank URL row but rejects a header without a URL', () => {
    const base = {
      name: 'a',
      retryTimes: '0',
      timeout: '30',
    };
    expect(
      buildUrlCreateBody(
        {
          ...base,
          items: [
            { header: '', url: 'http://a' },
            { header: '', url: '   ' },
          ],
        },
        '0 3 * * *',
      ),
    ).toEqual({ ok: true, value: expect.objectContaining({ url: 'http://a' }) });
    expect(
      buildUrlCreateBody(
        {
          ...base,
          items: [{ header: 'agent', url: '' }],
        },
        '0 3 * * *',
      ),
    ).toEqual({ error: 'invalidUrl', ok: false });
  });

  it('creates and updates website backups without touching storage', () => {
    expect(
      buildWebsiteCreateBody(
        { accountId: '1', name: 'web backup', retainCopies: '2', website: 'demo.local' },
        '0 2 * * *',
      ),
    ).toEqual({
      ok: true,
      value: {
        downloadAccountID: 1,
        executor: 'local',
        ignoreErr: false,
        name: 'web backup',
        retainCopies: 2,
        sourceAccountIDs: '1',
        spec: '0 2 * * *',
        timeout: 3600,
        type: 'website',
        website: 'demo.local',
      },
    });

    const updated = buildWebsiteContentUpdate(websiteDetail(), {
      accountId: '1',
      name: 'web backup',
      retainCopies: '4',
      website: 'demo.local',
    });
    expect(updated).toEqual({
      ok: true,
      value: expect.objectContaining({
        retainCopies: 4,
        unknownField: 'keep',
        spec: '0 2 * * *',
      }),
    });

    expect(
      buildWebsiteContentUpdate(websiteDetail(), {
        accountId: '1',
        name: 'web backup',
        retainCopies: '0',
        website: 'demo.local',
      }),
    ).toEqual({ error: 'invalidRetain', ok: false });
  });

  it('refuses website edits that would drop a second account', () => {
    const multiple = websiteDetail();
    multiple.sourceAccountIDs = '1,2';
    multiple.raw.sourceAccountIDs = '1,2';
    expect(
      buildWebsiteContentUpdate(multiple, {
        accountId: '1',
        name: 'web backup',
        retainCopies: '2',
        website: 'demo.local',
      }),
    ).toEqual({ error: 'multipleTargets', ok: false });
  });
});

describe('shell and cleanLog content', () => {
  const shellInput = {
    command: '',
    containerName: '',
    executor: 'bash',
    inContainer: false,
    name: 'nightly',
    retryTimes: '0',
    script: 'echo hello',
    timeout: '60',
    user: '',
  };

  it('creates host and container shell tasks with only the relevant fields', () => {
    expect(buildShellCreateBody(shellInput, '0 3 * * *')).toEqual({
      ok: true,
      value: {
        alertCount: 0,
        command: '',
        containerName: '',
        executor: 'bash',
        ignoreErr: false,
        name: 'nightly',
        retainCopies: 1,
        retryTimes: 0,
        script: 'echo hello',
        scriptMode: 'input',
        spec: '0 3 * * *',
        timeout: 60,
        type: 'shell',
        user: '',
      },
    });

    expect(
      buildShellCreateBody(
        {
          ...shellInput,
          command: 'sh',
          containerName: 'web',
          executor: 'bash',
          inContainer: true,
          user: 'root',
        },
        '0 3 * * *',
      ),
    ).toEqual({
      ok: true,
      value: expect.objectContaining({
        command: 'sh',
        containerName: 'web',
        executor: '',
        scriptMode: 'input',
        user: 'root',
      }),
    });

    expect(
      buildShellCreateBody({ ...shellInput, containerName: 'web', inContainer: true }, '0 3 * * *'),
    ).toEqual({ error: 'missingContainer', ok: false });
    expect(buildShellCreateBody({ ...shellInput, script: ' ' }, '0 3 * * *')).toEqual({
      error: 'emptyScript',
      ok: false,
    });
  });

  it('updates a shell task without dropping unknown fields', () => {
    const updated = buildShellContentUpdate(detail(), {
      ...shellInput,
      script: 'echo updated',
      user: 'root',
    });
    expect(updated).toEqual({
      ok: true,
      value: expect.objectContaining({
        script: 'echo updated',
        scriptMode: 'input',
        spec: '0 3 * * *',
        unknownField: { keep: true },
        user: 'root',
      }),
    });

    const library = detail();
    library.scriptMode = 'library';
    expect(buildShellContentUpdate(library, { ...shellInput, script: 'echo x' })).toEqual({
      error: 'unsupportedType',
      ok: false,
    });
  });

  it('creates and updates log cleanup with the website scope only', () => {
    expect(buildCleanLogCreateBody({ name: 'clean website logs' }, '0 1 * * *')).toEqual({
      ok: true,
      value: {
        alertCount: 0,
        ignoreErr: false,
        name: 'clean website logs',
        retainCopies: 1,
        retryTimes: 0,
        scopes: ['website'],
        spec: '0 1 * * *',
        timeout: 3600,
        type: 'cleanLog',
      },
    });

    const cleanLog = detail({ scopes: ['website'], type: 'cleanLog' });
    cleanLog.raw.type = 'cleanLog';
    expect(buildCleanLogContentUpdate(cleanLog, { name: 'daily logs' })).toEqual({
      ok: true,
      value: expect.objectContaining({
        name: 'daily logs',
        scopes: ['website'],
        unknownField: { keep: true },
      }),
    });
  });
});

describe('cron alerts', () => {
  it('builds alert fields only when enabled and validates count/channels', () => {
    expect(
      buildCronAlertFields({
        channelIds: ['11', '12'],
        count: '3',
        enabled: true,
        title: '计划任务-Shell 脚本「nightly」执行告警',
        triggerMode: 'both',
      }),
    ).toEqual({
      ok: true,
      value: {
        alertCount: 3,
        alertMethod: '11,12',
        alertTitle: '计划任务-Shell 脚本「nightly」执行告警',
        alertTriggerMode: 'both',
      },
    });

    expect(
      buildCronAlertFields({
        channelIds: [],
        count: '3',
        enabled: false,
        title: 'ignored',
        triggerMode: 'success',
      }),
    ).toEqual({
      ok: true,
      value: {
        alertCount: 0,
        alertMethod: '',
        alertTitle: '',
        alertTriggerMode: 'failed',
      },
    });

    expect(
      buildCronAlertFields({
        channelIds: ['11'],
        count: '0',
        enabled: true,
        title: 'x',
        triggerMode: 'failed',
      }),
    ).toEqual({ error: 'invalidAlertCount', ok: false });
    expect(
      buildCronAlertFields({
        channelIds: [],
        count: '3',
        enabled: true,
        title: 'x',
        triggerMode: 'failed',
      }),
    ).toEqual({ error: 'missingAlertChannel', ok: false });
  });

  it('normalizes legacy method types and drops channels that are gone', () => {
    const channels = [
      { id: 11, type: 'email' },
      { id: 12, type: 'custom' },
    ];
    expect(normalizeAlertMethodIds(['mail', 'webhook', '99', 'sms'], channels)).toEqual([
      '11',
      '12',
    ]);
    expect(normalizeAlertMethodIds(['11', '11'], channels)).toEqual(['11']);
  });
});
