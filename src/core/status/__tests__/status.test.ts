import {
  appStatus,
  composeStatus,
  containerFilterOf,
  containerStatus,
  cronRunStatus,
  cronStatus,
  sslStatus,
  websiteStatus,
} from '../index';

describe('containerStatus', () => {
  it.each([
    ['running', 'running', 'success'],
    ['restarting', 'restarting', 'warning'],
    ['exited', 'stopped', 'neutral'],
    ['created', 'stopped', 'neutral'],
    ['paused', 'stopped', 'neutral'],
    ['dead', 'abnormal', 'danger'],
    ['removing', 'abnormal', 'danger'],
    ['some-future-state', 'abnormal', 'danger'],
  ])('maps %s to %s/%s', (state, labelKey, tone) => {
    expect(containerStatus(state)).toEqual({ labelKey, tone });
  });

  it('buckets filters per the contract', () => {
    expect(containerFilterOf('running')).toBe('running');
    expect(containerFilterOf('paused')).toBe('stopped');
    expect(containerFilterOf('dead')).toBe('abnormal');
  });
});

describe('composeStatus', () => {
  it('is running only when every service runs', () => {
    expect(composeStatus(2, 2).labelKey).toBe('running');
    expect(composeStatus(1, 2)).toEqual({ labelKey: 'partial', tone: 'warning' });
    expect(composeStatus(0, 2).labelKey).toBe('stopped');
  });
});

describe('appStatus', () => {
  it('prefers the upgradable badge', () => {
    expect(appStatus('Running', true)).toEqual({ labelKey: 'upgradable', tone: 'brand' });
    expect(appStatus('Running').tone).toBe('success');
    expect(appStatus('Stopped').tone).toBe('neutral');
  });
});

describe('cronStatus', () => {
  it('maps panel casing to labels', () => {
    expect(cronStatus('Enable').labelKey).toBe('enabled');
    expect(cronStatus('Disable')).toEqual({ labelKey: 'disabled', tone: 'neutral' });
  });

  it('maps record results', () => {
    expect(cronRunStatus('Success')).toEqual({ labelKey: 'success', tone: 'success' });
    expect(cronRunStatus('Failed').tone).toBe('danger');
    expect(cronRunStatus('Waiting').labelKey).toBe('running');
    expect(cronRunStatus('Running').labelKey).toBe('running');
    expect(cronRunStatus('Unexecuted').labelKey).toBe('unexecuted');
    expect(cronRunStatus('').labelKey).toBe('never');
  });
});

describe('websiteStatus and sslStatus', () => {
  it('maps run state', () => {
    expect(websiteStatus('Running').tone).toBe('success');
    expect(websiteStatus('Stopped').labelKey).toBe('stopped');
  });

  it('grades certificate days per the threshold table', () => {
    expect(sslStatus(null)).toEqual({ labelKey: 'none', tone: 'neutral' });
    expect(sslStatus(0)).toEqual({ labelKey: 'expired', tone: 'danger' });
    expect(sslStatus(30)).toEqual({ labelKey: 'days', tone: 'warning' });
    expect(sslStatus(31)).toEqual({ labelKey: 'days', tone: 'success' });
  });
});
