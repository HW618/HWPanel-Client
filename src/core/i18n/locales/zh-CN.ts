// i18n-allow-cjk-file
// The only place in the codebase where zh-CN UI copy is allowed to be literal.

const zhCN = {
  app: {
    name: 'HWPanel',
  },
  tabs: {
    overview: '概览',
    containers: '容器',
    apps: '应用',
    tasks: '任务',
    more: '更多',
  },
  screens: {
    overview: {
      title: '概览',
      body: '资源总览将在后续切片接入。',
    },
    containers: {
      title: '容器',
      body: '容器与编排列表将在后续切片接入。',
    },
    apps: {
      title: '应用',
      body: '应用商店与已安装列表将在后续切片接入。',
    },
    tasks: {
      title: '任务',
      body: '计划任务列表将在后续切片接入。',
    },
    more: {
      title: '更多',
      body: '网站、外观与设置入口将在后续切片接入。',
    },
  },
  servers: {
    title: '全部面板',
    summary: {
      all: '全部面板',
      online: '在线',
      offline: '离线',
    },
    searchPlaceholder: '搜索服务器备注名或地址',
    empty: {
      title: '尚未添加 1Panel 服务器',
      description:
        '支持通过 API-Key 或用户名密码连接多台 1Panel v2 面板，凭据仅安全保存在本机钥匙串。',
      action: '添加第一台面板',
    },
    noResults: {
      title: '没有匹配的服务器',
      description: '换个备注名或地址关键词试试。',
      action: '清空搜索',
    },
    error: {
      title: '无法读取服务器列表',
      message: '本地存储暂时不可用，请重试。',
      action: '重试',
    },
    status: {
      online: '在线',
      offline: '无法连接',
      checking: '检测中',
    },
    card: {
      default: '默认服务器',
      menu: '服务器操作',
      authMode: {
        'api-key': 'API-Key',
        password: '用户名密码',
      },
      cpu: 'CPU',
      memory: '内存',
      lastOnline: '最后在线 {{time}}',
      neverOnline: '尚未成功连接过',
      uptime: '运行时长 {{uptime}}',
      containers: '容器 {{running}}/{{total}}',
    },
    menu: {
      title: '{{name}}',
      setDefault: '设为默认服务器',
      clearDefault: '取消默认',
      test: '测试连接',
      edit: '编辑连接',
      delete: '移除服务器',
    },
    toast: {
      online: '连接正常',
      offline: '无法连接到该面板',
      defaultSet: '已设为默认服务器',
      defaultCleared: '已取消默认服务器',
      deleted: '服务器已移除',
      deleteFailed: '移除失败，请重试',
      actionFailed: '操作失败，请重试',
    },
    delete: {
      title: '移除服务器连接？',
      description:
        '将从本机移除「{{name}}」({{endpoint}}) 的连接配置与本地凭据，不会影响远端 1Panel 服务器运行。',
      confirm: '确认移除',
      cancel: '取消',
    },
    topBar: {
      theme: '切换浅色/深色模式',
      add: '添加 1Panel 面板',
    },
    connect: {
      title: '添加面板',
      body: '连接表单将在后续切片接入。',
    },
  },
} as const;

export default zhCN;
