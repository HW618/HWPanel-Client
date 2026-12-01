// i18n-allow-cjk-file -- fixtures assert Chinese labels from the panel payload.
import {
  parseAppDetail,
  parseAppVersions,
  parseCatalogItems,
  parseFormFields,
  parseInstalledItems,
  parseInstalledParams,
} from '../parse';

describe('parseCatalogItems', () => {
  it('maps search items and tolerates a null page', () => {
    expect(
      parseCatalogItems({
        items: [
          {
            description: 'Web platform',
            icon: 'https://apps.example.com/openresty.png',
            id: 23,
            installed: true,
            key: 'openresty',
            name: 'OpenResty',
            type: 'runtime',
          },
        ],
        total: 1,
      }),
    ).toEqual([
      {
        description: 'Web platform',
        icon: 'https://apps.example.com/openresty.png',
        id: 23,
        installed: true,
        key: 'openresty',
        name: 'OpenResty',
        type: 'runtime',
      },
    ]);

    expect(parseCatalogItems({ items: null, total: 0 })).toEqual([]);
  });
});

describe('parseAppVersions', () => {
  it('keeps string versions only', () => {
    expect(parseAppVersions({ installed: true, versions: ['1.0', '1.1', 3] })).toEqual([
      '1.0',
      '1.1',
    ]);
    expect(parseAppVersions({ versions: null })).toEqual([]);
  });
});

describe('parseFormFields', () => {
  it('maps dynamic fields, default values and select options', () => {
    const fields = parseFormFields({
      formFields: [
        {
          default: 80,
          envKey: 'PANEL_APP_PORT_HTTP',
          labelZh: 'HTTP 端口',
          required: true,
          rule: 'paramPort',
          type: 'number',
        },
        {
          default: 'redis',
          envKey: 'PANEL_REDIS_ROOT_PASSWORD',
          labelZh: '数据库密码',
          random: true,
          required: false,
          type: 'password',
        },
        {
          default: 'mysql',
          envKey: 'DB_TYPE',
          labelZh: '数据库类型',
          required: false,
          type: 'select',
          values: [
            { label: 'MySQL', value: 'mysql' },
            { label: 'MariaDB', value: 'mariadb' },
          ],
        },
      ],
    });

    expect(fields).toEqual([
      {
        defaultValue: '80',
        envKey: 'PANEL_APP_PORT_HTTP',
        label: 'HTTP 端口',
        random: false,
        required: true,
        rule: 'paramPort',
        type: 'number',
        values: null,
      },
      {
        defaultValue: 'redis',
        envKey: 'PANEL_REDIS_ROOT_PASSWORD',
        label: '数据库密码',
        random: true,
        required: false,
        rule: '',
        type: 'password',
        values: null,
      },
      {
        defaultValue: 'mysql',
        envKey: 'DB_TYPE',
        label: '数据库类型',
        random: false,
        required: false,
        rule: '',
        type: 'select',
        values: [
          { label: 'MySQL', value: 'mysql' },
          { label: 'MariaDB', value: 'mariadb' },
        ],
      },
    ]);
  });
});

describe('parseAppDetail', () => {
  it('maps the detail payload and host mode', () => {
    const detail = parseAppDetail({
      appId: 23,
      dockerCompose: 'services: {}\n',
      hostMode: true,
      id: 183,
      params: { formFields: [] },
      version: '1.0.0',
    });

    expect(detail).toEqual({
      appId: 23,
      dockerCompose: 'services: {}\n',
      formFields: [],
      hostMode: true,
      id: 183,
      version: '1.0.0',
    });
  });
});

describe('parseInstalledItems', () => {
  it('maps the installed page without leaking env', () => {
    const rows = parseInstalledItems({
      items: [
        {
          appKey: 'redis',
          appName: 'Redis',
          canUpdate: false,
          container: '1Panel-redis-WkX0',
          createdAt: '2026-11-30T19:47:09Z',
          env: { PANEL_REDIS_ROOT_PASSWORD: 'secret' },
          httpPort: 6379,
          icon: 'https://apps.example.com/redis.png',
          id: 1,
          name: 'redis-demo',
          path: '/opt/1panel/apps/redis/redis-demo',
          status: 'Running',
          version: '8.12.0',
        },
      ],
      total: 1,
    });

    expect(rows).toEqual([
      {
        appKey: 'redis',
        appName: 'Redis',
        canUpdate: false,
        container: '1Panel-redis-WkX0',
        createdAt: '2026-11-30T19:47:09Z',
        httpPort: 6379,
        icon: 'https://apps.example.com/redis.png',
        id: 1,
        name: 'redis-demo',
        path: '/opt/1panel/apps/redis/redis-demo',
        status: 'Running',
        version: '8.12.0',
      },
    ]);
    expect(rows[0]).not.toHaveProperty('env');
  });
});

describe('parseInstalledParams', () => {
  it('marks password/token params sensitive and stringifies values', () => {
    expect(
      parseInstalledParams({
        params: [
          {
            key: 'PANEL_REDIS_ROOT_PASSWORD',
            labelZh: '数据库密码',
            type: 'password',
            value: 'secret',
          },
          { key: 'PANEL_APP_PORT_HTTP', labelZh: '端口', type: 'number', value: 6379 },
          { key: 'API_TOKEN', labelZh: '令牌', type: 'text', value: 'abc' },
        ],
      }),
    ).toEqual([
      { key: 'PANEL_REDIS_ROOT_PASSWORD', label: '数据库密码', sensitive: true, value: 'secret' },
      { key: 'PANEL_APP_PORT_HTTP', label: '端口', sensitive: false, value: '6379' },
      { key: 'API_TOKEN', label: '令牌', sensitive: true, value: 'abc' },
    ]);
  });
});
