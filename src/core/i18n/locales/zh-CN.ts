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
  common: {
    showPassword: '显示',
    hidePassword: '隐藏',
  },
  errors: {
    network: '无法连接到该面板，请检查地址与端口',
    timeout: '连接超时，请检查网络或服务器状态',
    tls: '证书不受信任；如为自签名，请开启「允许自签名证书」',
    entrance: '安全入口不正确，请补充或修改入口路径',
    auth: '鉴权失败，请检查凭据后重试',
    authSessionExpired: '登录会话已过期，请重新验证',
    captcha: '需要输入图形验证码',
    mfa: '需要输入两步验证码',
    forbiddenIp: '当前设备 IP 不在面板白名单',
    clockSkew: '请求时间戳已过期，请检查本机时间同步',
    version: '当前面板版本未经验证，部分功能可能不可用',
    business: '面板服务异常',
    unknown: '发生未知错误，请稍后重试',
    panel: {
      apiDisabled: '面板未启用 API 接口',
      apiKeyInvalid: 'API-Key 无效',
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
      titleAdd: '添加 1Panel 面板',
      titleEdit: '编辑 1Panel 面板',
      back: '返回',
      loading: '正在读取连接配置…',
      mode: {
        apiKey: 'API-Key',
        password: '用户名密码',
      },
      fields: {
        name: '服务器名称',
        namePlaceholder: '例如：生产主节点-华东',
        endpoint: '面板地址',
        endpointPlaceholder: 'https://192.168.1.10:8443',
        endpointHint: '需包含 http:// 或 https:// 协议与端口（默认对接 1Panel v2）',
        entrance: '安全入口（选填）',
        entrancePlaceholder: '若面板开启安全入口请填写路径名',
        apiKey: 'API-Key',
        apiKeyPlaceholder: '在 1Panel 面板设置 → API 接口中获取',
        apiKeyHint: '需确保面板已启用 API 接口并放行当前设备出口 IP',
        apiKeyKeep: '已保存的 API-Key（留空保持不变）',
        username: '用户名',
        usernamePlaceholder: '1Panel 登录用户名',
        usernameKeep: '已保存的用户名（留空保持不变）',
        password: '密码',
        passwordPlaceholder: '1Panel 登录密码',
        passwordHint: '若面板启用图形验证码或 MFA 两步验证，点击测试或保存时将弹出验证步骤',
        passwordKeep: '已保存的密码（留空保持不变）',
      },
      options: {
        allowSelfSigned: '允许自签名 HTTPS 证书',
        allowSelfSignedSubtitle: '仅建议在内网或 VPN 环境下开启，开启将跳过 TLS 证书链校验',
        allowSelfSignedWarning: '已放行自签名证书：请确认当前网络可信以防中间人攻击',
        setDefault: '设为默认服务器',
        setDefaultSubtitle: '开启后启动 App 将直接进入该服务器概览页',
      },
      actions: {
        test: '测试连接',
        save: '保存并连接',
      },
      result: {
        success: '连接成功',
        withVersion: '连接成功 · 1Panel {{version}}',
        withHost: '连接成功 · 1Panel {{version}} · 主机 {{hostname}}',
        failure: '连接失败：{{message}}',
        versionUnverified: '识别到 1Panel {{version}}，尚未在此版本上验证，部分功能可能不可用。',
        versionIncompatible: '当前面板版本 {{version}} 不在支持范围内（需 1Panel v2.5.x）。',
      },
      errors: {
        nameRequired: '请填写 1–32 个字符的服务器名称',
        endpointInvalid: '面板地址格式不正确，请包含协议与端口',
        entranceInvalid: '安全入口格式不正确，请不要包含空格或查询参数',
        apiKeyRequired: '请填写 API-Key',
        usernameRequired: '请填写用户名',
        passwordRequired: '请填写密码',
        captchaRequired: '请输入图形验证码',
        captchaInvalid: '验证码不正确，请刷新后重试',
        mfaLength: '请输入 6 位数字动态码',
        mfaInvalid: '动态码不正确，请重试',
        saveFailed: '保存失败，请重试',
      },
      captcha: {
        title: '输入图形验证码',
        placeholder: '输入验证码',
        refresh: '点击图片刷新验证码',
        confirm: '确认',
        cancel: '取消',
      },
      mfa: {
        title: '两步验证（MFA）',
        description: '该 1Panel 实例已开启 MFA，请输入身份验证器中的 6 位动态码',
        placeholder: '6 位动态码',
        confirm: '验证',
        cancel: '取消',
      },
      security:
        '所有 API-Key、密码与会话凭据均通过系统 Keychain / Keystore 加密保存在本机，直连您的 1Panel 服务器，无第三方中转。',
    },
  },
} as const;

export default zhCN;
