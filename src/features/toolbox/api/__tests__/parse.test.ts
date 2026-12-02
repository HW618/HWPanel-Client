// i18n-allow-cjk-file -- cleanup fixtures exercise panel-provided labels.
import {
  parseCleanData,
  parseFail2banBase,
  parseIpList,
  parseSshInfo,
  parseSshLogs,
} from '../parse';

describe('toolbox parsers', () => {
  it('keeps all six cleanup categories and nested selectable nodes', () => {
    const data = parseCleanData({
      backupClean: [
        {
          canDelete: false,
          children: [
            {
              canDelete: true,
              id: 'old-panel-archives',
              isRecommend: true,
              label: '旧版面板安装包',
              name: '/opt/1panel/tmp/archive',
              size: 4096,
              type: 'old-upgrade',
            },
          ],
          label: '备份与升级文件',
          name: 'backup',
          type: 'backup',
        },
      ],
      containerClean: [
        {
          canDelete: true,
          id: 'docker-images',
          label: '未使用的镜像',
          name: 'images',
          size: 8192,
          type: 'docker-image',
        },
      ],
    });

    expect(data.systemClean).toEqual([]);
    expect(data.containerClean[0]).toMatchObject({
      canDelete: true,
      id: 'docker-images',
      isCheck: false,
      size: 8192,
    });
    expect(data.backupClean[0]?.children[0]).toMatchObject({
      isRecommend: true,
      label: '旧版面板安装包',
    });
    expect(Object.keys(data)).toEqual([
      'systemClean',
      'backupClean',
      'containerClean',
      'uploadClean',
      'downloadClean',
      'systemLogClean',
    ]);
  });

  it('maps SSH, login logs and Fail2ban descriptions', () => {
    expect(
      parseSshInfo({
        isActive: true,
        isExist: true,
        port: '22',
        pubkeyAuthentication: 'yes',
      }),
    ).toMatchObject({ isActive: true, isExist: true, port: '22' });

    expect(
      parseSshLogs({
        items: [
          {
            address: '192.0.2.10',
            date: '2026-12-01 10:00:00',
            status: 'Failed',
            user: 'root',
          },
        ],
      })[0],
    ).toMatchObject({ address: '192.0.2.10', status: 'Failed', user: 'root' });

    expect(
      parseFail2banBase({
        banTime: '1h',
        isActive: true,
        isEnable: true,
        isExist: true,
        maxRetry: 5,
      }),
    ).toMatchObject({ banTime: '1h', isActive: true, maxRetry: 5 });

    expect(parseIpList(['192.0.2.10', '', 42, '2001:db8::1'])).toEqual([
      '192.0.2.10',
      '2001:db8::1',
    ]);
  });
});
