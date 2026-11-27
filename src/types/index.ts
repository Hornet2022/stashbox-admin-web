/**
 * stashbox-admin-web 全局类型定义
 *
 * 字段以后端 v1 §3.6 admin 端点为参考（snake_case）。
 * 后端尚未上线的端点，字段按任务包约定先声明，实际响应有偏差时在
 * src/api/admin.ts 的 normalize 层做兼容。
 */

/** 统一后端响应包装（api-gateway 约定） */
export interface ApiResponse<T> {
  code: number
  message: string
  data: T
}

/** 分页请求参数 */
export interface PageParams {
  page?: number
  size?: number
}

/** 分页响应体（后端可能是 items / list / records 三种命名） */
export interface PageResult<T> {
  items?: T[]
  list?: T[]
  records?: T[]
  total?: number
  page?: number
  size?: number
  pageSize?: number
}

/**
 * 后台角色 —— **只有后端真实存在的两档**。
 *
 * 后端 `common/auth_admin.py::ADMIN_TIERS = {admin, operator}`，
 * 且两者权限完全相同（所有 admin 端点用 `require_admin_or_operator`）。
 *
 * 原来这里还列了 `super_admin` / `viewer` —— 后端**根本没有**这两个角色值
 * （`require_admin` 定义了但全仓零路由使用）。留着它们等于在前端编了一套
 * 后端不存在的等级，读代码的人会以为 admin 比 operator 权限大。
 * 要分 admin-only 端点时，先在后端真的用上 `require_admin`，再来这里加一档。
 */
export type AdminRole = 'admin' | 'operator'

/** GET /api/v1/admin/stats */
/** GET /api/v1/admin/stats 响应 —— 与 content-service/admin_router.py 实际返回对齐
 *
 * ⚠️ 2026-09-24 契约修正：旧类型里的 total_distilled 后端从未返回过，
 * 真实字段是 pending / listened / revenue（Dashboard 曾因此渲染崩溃）。
 */
export interface DashboardStats {
  // 总量（v1 字段不破坏）
  total_users: number
  total_articles: number
  /** 蒸馏队列中（pending） */
  pending: number
  /** 已收听 */
  listened: number
  /** 本月已支付营收（orders 表缺失时为 0） */
  revenue: number
  /** revenue_available=false → orders 表缺失，不要把 0 当真实没营收。CP-STATS-REWORK #3 */
  revenue_available?: boolean
  active_audio_files: number
  /** 蒸馏失败近 24h（来自 DistilledArticle.status='failed'）CP-STATS-REWORK #2 修口径 */
  failed_distillations_24h: number
  /** 文章侧失败近 24h（Article.status='failed'，与蒸馏失败分开统计） */
  failed_articles_24h?: number
  /** 蒸馏成功率（done / (done + failed)，全量） */
  distill_success_rate?: number
  /** 按 articles.source 聚合 */
  by_source?: Record<string, number>
  /** 最近 7 天按 day 分桶的趋势 */
  trends?: {
    articles_created_7d: Array<{ date: string; count: number }>
    users_created_7d: Array<{ date: string; count: number }>
    distill_completed_7d: Array<{ date: string; count: number }>
  }
  /** 环比：today vs yesterday */
  comparison?: {
    new_articles_24h: { today: number; yesterday: number; delta_pct: number | null }
    new_users_24h: { today: number; yesterday: number; delta_pct: number | null }
    distill_completed_24h: { today: number; yesterday: number; delta_pct: number | null }
  }
  /** 异常告警（None 或带 code/message） */
  warning?: { code: string; message: string; threshold: number; actual: number } | null
  /**
   * 月留存（2026-10-25 补）。
   *
   * 口径见后端 `backend/common/retention.py`：活跃 = 自然月内有任意一条埋点
   * 且 `user_id > 0`；分母 = 上月活跃人数，分子 = 两月都活跃的人数。
   *
   * ⚠️ `rate` 是 **null** 而不是 0 —— 「0% 留存」和「上月没有活跃样本」
   * 是两回事，混成 0 会让看板显示一个假的坏消息。
   */
  retention?: {
    /** 被考察的月份（上月），如 "2026-09" */
    month: string
    /** 上月活跃用户数（分母） */
    cohort_size: number
    /** 其中本月仍活跃的人数（分子） */
    retained: number
    /** retained / cohort_size；分母为 0 时为 null */
    rate: number | null
    /** 现在的自然月 */
    current_month: string
  }
  /**
   * 客户端性能：首屏加载 / 音频启动（2026-10-25 补）。
   *
   * 口径见后端 `backend/common/client_perf.py`：
   *   · 事件 `app_first_frame` / `audio_play_start_client`
   *     （**不是**服务端的 `audio_play_start` —— 那条是「取到音频直链」，
   *      名字相同但测的是另一件事，见后端 events.py 的说明）
   *   · 最近 N 天（UTC）的窗口，N = `window_days`
   *   · 统计量 **P50 + P95**（仓里既有的时长指标都用这个口径）
   *   · 目标线首屏 1500ms / 音频启动 500ms（来自仓内既有定义，后端一起下发）
   *
   * ⚠️ `p50_ms` / `p95_ms` 是 **null** 而不是 0 ——
   * 「没有样本」和「0ms」是两回事，渲染成 0ms 会显示一个假的「启动很快」。
   */
  client_perf?: ClientPerfStats
  /** 缓存生成时间（ISO8601），前端可显示"X 秒前更新" */
  generated_at?: string
}

/** 客户端性能的一个指标（首屏 或 音频启动） */
export interface ClientPerfMetric {
  /** 埋点事件名，如 "app_first_frame" */
  event: string
  /** 有效样本数（duration_ms 缺失 / 非数字 / ≤0 的行不算样本） */
  samples: number
  /** 中位数；没有样本时为 null */
  p50_ms: number | null
  /** 最慢的 5%；没有样本时为 null */
  p95_ms: number | null
  /** 目标线（毫秒），来自后端下发的仓内既有定义 */
  target_ms: number
}

/** 客户端性能的一组指标 */
export interface ClientPerfStats {
  /** 统计窗口天数 */
  window_days: number
  /** 窗口起点（含），YYYY-MM-DD */
  window_start: string
  /** 窗口终点（不含），YYYY-MM-DD */
  window_end: string
  /** 首屏加载 */
  first_frame: ClientPerfMetric
  /** 音频启动（客户端真的出声了） */
  audio_start: ClientPerfMetric
}

/** GET /api/v1/admin/users 行
 *
 * CP-USERS-REALITY：email / display_name / last_active_at 声明成可选，
 * 但后端在**没有值时返的是 null 而不是省略该字段**
 * （`AdminUserItem.email: str | None = None`）。两者不等价：
 * 写成 `email?: string` 的话 TS 认为它一定是 string，模板里裸渲染
 * 不会有任何提示，实际却会渲染出空单元格。这里显式带上 null。
 */
export interface UserRow {
  id: number
  email?: string | null
  display_name?: string | null
  /**
   * 唯一用户名（后端迁移 0043）。
   *
   * 为什么单独一列：`display_name`（昵称）**可以重名** —— 内测期所有账号的昵称
   * 都是常量「听友」，运营在列表里看到的全是同名 ⇒ 唯一标识必须单独可见。
   * 后端在**没有值时返 null**（`AdminUserItem.username: str = ""`，
   * 老数据可能是空串）⇒ 这里显式带上 null，渲染时自己兜底。
   */
  username?: string | null
  role?: string
  tier?: string
  status?: string
  monthly_quota?: number
  used_quota?: number
  created_at?: string
}

/** GET /api/v1/articles 行（用户端文章列表 API，admin 复用） */
export interface ArticleRow {
  id: string | number
  title: string
  status?: string
  tags?: string[] | { id: number; name: string }[]
  quality_score?: number | null
  audio_id?: string | number | null
  created_at?: string
}

/** GET /api/v1/tags 行 */
export interface TagRow {
  id: number
  /** CP-DELETE：admin 端点（/api/v1/admin/tags）返回 slug/category/is_system */
  slug?: string
  category?: string
  is_system?: boolean
  name: string
  subscriber_count?: number
  created_at?: string
}

/** GET /api/v1/notifications 行 */
/** GET /api/v1/admin/push-notifications 行
 *  （对齐 user-service AdminPushNotificationItem，v1 需求文档 §2.1） */
export interface PushNotificationRow {
  id: number
  user_id: number
  article_id: string | null
  tag_slug: string | null
  title: string
  body: string
  deeplink: string | null
  /** pending | sent | failed */
  status: string
  /** 失败原因（仅 failed 行有值） */
  error: string | null
  created_at: string | null
  sent_at: string | null
  read_at: string | null
}

/** POST /api/v1/admin/push-notifications/{id}/retry 响应
 *  （对齐 AdminPushNotificationRetryResponse；retry 仅 status=failed 可用） */
export interface PushNotificationRetryResult {
  id: number
  user_id: number
  status: string
  error: string | null
  sent_at: string | null
  /** 服务侧 retry 处理时间 */
  retried_at: string
}

/** GET /api/v1/admin/audit-log 行 */
export interface AuditLogRow {
  id: number
  actor_id?: number
  action_type?: string
  target_type?: string
  target_id?: string | number | null
  created_at?: string
}

/** 列表查询结果（已归一化） */
export interface ListResult<T> {
  items: T[]
  total: number
}

/** GET / PUT /api/v1/admin/llm/config 响应（api_key 只吐 set/last4） */
export interface LlmConfig {
  provider: string
  model: string
  api_key_set: boolean
  api_key_last4?: string | null
  base_url?: string | null
  /**
   * 来源（2026-11-10 起上游配置**只认 DB**）：
   *   - `db`       —— 值来自 system_config 表
   *   - `defaults` —— 表里没有这一行，用的是代码默认值
   *
   * ⚠️ 不再有 `env`：env 只在部署播种时用一次，运行时不再参与。
   */
  source?: string | null
  /** 调用预算（秒）—— 后台可改，落 DB */
  timeout?: number | null
  /** 调用重试次数 —— 后台可改，落 DB */
  max_retries?: number | null
  /** 连接超时（秒），独立于读超时 —— 后台可改，落 DB */
  connect_timeout?: number | null
  /** OCR 用的视觉模型（与 LLM 同一个端点/key） */
  ocr_model?: string | null
  updated_at?: string | null
}

/** GET /api/v1/admin/llm/test 响应 */
export interface LlmTestResult {
  provider: string
  model?: string | null
  text?: string | null
  ok: boolean
  /** 兼容字段：成功时为 null，失败时直接展示这一行 hint 文案 */
  error?: string | null
  /**
   * 错误分类（CP-LLM-TEST-ERR）。前端按 kind 渲染不同的 toast / 引导文案：
   *   - auth       401   API key 无效
   *   - forbidden  403   账号受限（欠费 / 模型权限 / 区域）
   *   - notfound   404   模型不存在或 Base URL 路径错
   *   - badreq     400/422 参数非法
   *   - ratelimit  429   触发限流
   *   - timeout    httpx.TimeoutException
   *   - connect    httpx.ConnectError（DNS / 端口不通）
   *   - network    httpx.NetworkError 兜底
   *   - internal   服务端 5xx 或 KeyError/JSONDecode 等内部异常
   */
  error_kind?:
    | 'auth'
    | 'forbidden'
    | 'notfound'
    | 'badreq'
    | 'ratelimit'
    | 'timeout'
    | 'connect'
    | 'network'
    | 'internal'
    | null
  /** 第三方服务实际返回的 HTTP 状态码；非 HTTP 类错误为 null */
  status_code?: number | null
  /** 给操作员的「下一步干啥」中文提示 */
  hint?: string | null
  /** 原始异常字符串（已脱敏），技术排查用 */
  detail?: string | null
}

/** PUT /api/v1/admin/llm/config 请求体 —— 留空/不传的字段视作「不动」 */
export interface LlmConfigUpdatePayload {
  provider?: string
  model?: string
  api_key?: string
  base_url?: string | null
  temperature?: number | null
  max_tokens?: number | null
}

/** GET / PUT /api/v1/admin/tts/config 响应（api_key 只吐 set/last4）—— CP TTS-Config */
export interface TtsConfig {
  provider: string
  // edge
  edge_voice?: string | null
  // openai 协议
  openai_base_url?: string | null
  openai_model?: string | null
  openai_voice?: string | null
  /**
   * 风格控制 prompt（上游字段名 `instructions`）。
   *
   * CustomVoice 模型靠它定语气/情绪/语速；同一篇每个分段都发**逐字相同**的
   * 一份 → 段间风格取向一致。留空 = 不发这个字段。
   */
  openai_instructions?: string | null
  openai_language?: string | null
  /**
   * 托管端点（openai）零样本克隆用的参考音频 + 参考文本。
   *
   * ⚠️ 原先参考音频只有 indextts_* 那组（本地 oMLX），而生产 provider 是
   * openai ⇒ 全局兜底读不到、后台「从当前配置导入音色」按钮也必然 400。
   */
  openai_ref_audio?: string | null
  openai_ref_text?: string | null
  // doubao
  doubao_voice?: string | null
  doubao_resource_id?: string | null
  // local
  local_voice?: string | null
  ffmpeg_bin?: string | null
  // indextts（oMLX /v1/audio/speech 零样本克隆）
  indextts_base_url?: string | null
  indextts_model?: string | null
  indextts_ref_audio?: string | null
  indextts_ref_text?: string | null
  api_key_set: boolean
  api_key_last4?: string | null
  /**
   * 分 provider 的「这把 key 有没有」（后端 2026-10-22 加）。
   *
   * 为什么单独给：`api_key_set` 是「任意一把密钥存在」，而配置页里
   * openai / 豆包两段各有自己的 key 输入框，共用一个标志会**说谎** ——
   * 豆包 env 里配了 key 时，openai 那一栏显示「已保存，留空则不变」，
   * 其实根本没保存。前端按当前 provider 取对应那个标志。
   */
  openai_api_key_set?: boolean
  openai_api_key_last4?: string | null
  doubao_api_key_set?: boolean
  doubao_api_key_last4?: string | null
  /**
   * 后端的「存下来了，但有副作用」提示。
   *
   * 最典型的是「显式清掉了当前 provider 唯一那把 key」：配置确实存好了，
   * 但下一次合成会 401 —— 这条必须让运营看见，不能只弹一句「保存成功」。
   */
  warning?: string | null
  /** db = system_config 表里配了；env = 回落环境变量/默认值 */
  source?: string | null
  updated_at?: string | null
}

/** GET /api/v1/admin/tts/test 响应 —— 用当前 factory client 真合成一次 */
export interface TtsTestResult {
  provider: string
  voice?: string | null
  bytes_len?: number | null
  ok: boolean
  /** 兼容字段：成功时为 null，失败时直接展示这一行 hint 文案 */
  error?: string | null
  /**
   * 错误分类（CP-TTS-TEST-ERR）。前端按 kind 渲染不同 toast / 引导：
   *   - auth       401 / 缺凭证（provider 抛"需要 api_key"）
   *   - forbidden  403
   *   - notfound   404 / indextts 参考音频路径错
   *   - badreq     400/422 参数错
   *   - ratelimit  429
   *   - timeout    httpx.TimeoutException
   *   - connect    httpx.ConnectError
   *   - network    httpx.NetworkError 子类（Read/Write/Close...）
   *   - empty      200 但 audio bytes 为空（4 个 provider 共用此 kind）
   *   - missing_dep  缺 Python 包（如 edge-tts 没装）
   *   - subprocess    本地子进程失败（say / ffmpeg）
   *   - business_code 火山引擎业务错误码（HTTP 200 但 code=4xxxxxxx）
   *   - internal    5xx 或 KeyError/JSONDecode 等内部异常
   */
  error_kind?:
    | 'auth'
    | 'forbidden'
    | 'notfound'
    | 'badreq'
    | 'ratelimit'
    | 'timeout'
    | 'connect'
    | 'network'
    | 'empty'
    | 'missing_dep'
    | 'subprocess'
    | 'business_code'
    | 'internal'
    | null
  /** 第三方服务实际返回的 HTTP 状态码；非 HTTP 类错误为 null */
  status_code?: number | null
  /** 给操作员的「下一步干啥」中文提示 */
  hint?: string | null
  /** 原始异常字符串（已脱敏），技术排查用 */
  detail?: string | null
  /**
   * 该 TTS 模型支持的音色列表（2026-10-21）。
   *
   * 运营配 TTS 最常踩的坑就是 voice 名不对：第三方 OpenAI 兼容服务
   * 的音色名跟 OpenAI 官方（alloy/echo/fable…）完全不一样。
   * 服务的 400 报错里通常就带着可用列表，这里把它结构化带出来，
   * 前端直接显示成可点击的候选，省得翻日志或一个个试。
   */
  supported_voices?: string[]
}

/** POST /api/v1/admin/tts/voices/probe 响应 —— 探测音色列表 */
export interface TtsVoiceProbeResult {
  provider: string
  /** 探测到的音色；服务不校验 voice 时为空数组 */
  supported_voices: string[]
  /** ok=false 表示没探出来（不是"探测失败"，是"这个服务探不出来"） */
  ok: boolean
  hint?: string | null
  detail?: string | null
}

/** PUT /api/v1/admin/tts/config 请求体 —— 留空/不传的字段视作「不动」 */
export interface TtsConfigUpdatePayload {
  provider: string
  // edge
  edge_voice?: string | null
  // openai 协议
  // 密钥字段是**三态**（后端 2026-10-22 定）：
  //   不传 / undefined → 不动；"" → 不动（用户没重新输入）；null → **清除**
  openai_api_key?: string | null
  openai_base_url?: string | null
  openai_model?: string | null
  openai_voice?: string | null
  /**
   * 风格控制 prompt（上游字段名 `instructions`）。
   *
   * CustomVoice 模型靠它定语气/情绪/语速；同一篇每个分段都发**逐字相同**的
   * 一份 → 段间风格取向一致。留空 = 不发这个字段。
   */
  openai_instructions?: string | null
  openai_language?: string | null
  /**
   * 托管端点（openai）零样本克隆用的参考音频 + 参考文本。
   *
   * ⚠️ 原先参考音频只有 indextts_* 那组（本地 oMLX），而生产 provider 是
   * openai ⇒ 全局兜底读不到、后台「从当前配置导入音色」按钮也必然 400。
   */
  openai_ref_audio?: string | null
  openai_ref_text?: string | null
  // doubao
  doubao_api_key?: string | null
  doubao_token?: string | null
  doubao_app_id?: string | null
  doubao_voice?: string | null
  doubao_resource_id?: string | null
  // local
  local_voice?: string | null
  ffmpeg_bin?: string | null
  // indextts
  indextts_base_url?: string | null
  indextts_model?: string | null
  indextts_ref_audio?: string | null
  indextts_ref_text?: string | null
}

// ---------------------------------------------------------------------------
// CP-TTS-VOICE：音色库
//
// IndexTTS 是零样本克隆，音色 = (参考音频, 参考文本) 对，**不是** provider 那种
// 填个 voice 名字就行的字符串。ref_text 必须与 ref_audio 的内容一致，
// 否则克隆出的音色会念错 —— 这是这个模块最容易配错、也最难在界面上看出来的点。
// ---------------------------------------------------------------------------

/** 音色库一行（管理端视图，比用户端多吐参考音频/文本/上下架状态） */
export interface VoiceRow {
  id: string
  slug: string
  display_name: string
  description: string | null
  is_default: boolean
  ref_audio_url: string
  ref_text: string
  is_active: boolean
  sort_order: number
  updated_at: string | null
  /**
   * 被多少用户选中。
   *
   * 为什么要有：音色库页原来只能看到「这个音色存在」，看不到「有人用吗」。
   * 生产实测 1 条音色、2 行用户偏好但 voice_id 全为 NULL —— 管理员
   * 完全看不出「用户其实没在选音色」。
   */
  selected_users: number
  /**
   * 是否**真的**会用于新剪藏的文章（默认音色，或有用户选了它）。
   *
   * ⚠️ 这条把「新建音色默认不生效」那个坑显式化：新建时 is_default
   * 默认 false、也没人选它 ⇒ 解析链回落到默认音色 ⇒ 建完**根本不会被用上**，
   * 而界面毫无提示。现在列表里直接标「未启用」。
   */
  is_effective: boolean
}

/** 「设为默认并重渲存量文章」的请求体 */
export interface VoiceRedistillPayload {
  reason: string
  article_ids?: string[] | null
  limit?: number
}

export interface VoiceRedistillItem {
  article_id: string
  current_voice_id: string | null
  queued: boolean
}

export interface VoiceRedistillResult {
  voice_id: string
  matched: number
  queued: number
  items: VoiceRedistillItem[]
}

export interface VoiceListResult {
  items: VoiceRow[]
}

/** 参考音频二选一：直接给路径/URL，或浏览器读文件转 base64 */
export interface VoiceCreatePayload {
  slug: string
  display_name: string
  ref_audio_url?: string | null
  ref_audio_b64?: string | null
  ref_text: string
  description?: string | null
  is_default?: boolean
  is_active?: boolean
  sort_order?: number
}

/** 不传的字段保持不变（后端按 model_fields_set 判定） */
export interface VoiceUpdatePayload {
  display_name?: string | null
  ref_audio_url?: string | null
  ref_audio_b64?: string | null
  ref_text?: string | null
  description?: string | null
  is_active?: boolean | null
  is_default?: boolean | null
  sort_order?: number | null
}

export interface VoicePreviewResult {
  audio_url: string
  bytes_len: number
  duration_sec: number
  voice_id: string
}

export interface ImportVoiceResult {
  voice: VoiceRow
  /** false = 之前已导入过，后端幂等返回，没有造重复行 */
  created: boolean
}

/** 蒸馏 P95 响应 — GET /api/v1/admin/distill-p95
 *
 * p50/p95/p99 为 null 表示**超出监控量程**（样本全落在直方图 +Inf 桶），
 * 不是「没有数据」。两种情况必须区分：前者说明该调桶上界或改监控配置，
 * 后者说明没跑过。宁可留 null 也不编造 —— 旧实现把 +Inf 当 1e18 插值，
 * 页面显示过 400000000000000320.00 秒。
 */
export interface DistillStepPercentiles {
  p50: number | null
  p95: number | null
  p99: number | null
  /** 样本数。分位数基于几个样本算出来的，直接决定它有多可信。 */
  count: number
  /** _sum/_count，精确均值。分位数不可解时它是唯一还准确的量。 */
  mean: number | null
  /** 直方图最大有限桶上界。p50 为 null 时用它解释「为什么算不出来」。 */
  upper_bound: number | null
}

export interface DistillP95Response {
  cached?: boolean
  by_step: Record<string, DistillStepPercentiles>
  overall: DistillStepPercentiles
  error?: string
}

/* ====================================================================
 * CP-NEW.1 听感运营重构 —— 接口文档 §2.2（A1-A8）11 个新端点
 * 全部挂在 ai-service（8103），鉴权统一 require_admin_or_operator
 * 上线硬前提：alembic 0029 已在 PG 环境执行（evaluator_id / ab_group 列）
 * ==================================================================== */

/* ── A2 · few-shot 池 ─────────────────────────────────────────── */

/** 健康度告警档位（空池/低量时由后端填） */
export type PoolHealthWarning =
  | 'insufficient'        // 总量过低
  | 'low_high_score'      // 高分条目不足
  | 'stale'               // 陈旧条目过多
  | null

/** GET /api/v1/admin/few-shot-pool/health */
export interface PoolHealthReport {
  total_count: number
  high_score_count: number
  medium_score_count: number
  low_score_count: number
  active_count: number
  stale_count: number
  /** 0-100 健康分；前端按 <60 / 60-80 / ≥80 三档染色 */
  health_score: number
  warning: PoolHealthWarning
}

/** kind 字段——池条目类型 */
export type FewShotKind = 'hook' | 'section' | 'outro' | 'rhythm' | string

/** GET /api/v1/admin/few-shot-pool 行 */
export interface PoolExample {
  id: string
  /** null = 全局池；非空 = 私有池 */
  user_id: number | null
  kind: FewShotKind
  /** source_pattern 是 hash 摘要（不可读） */
  source_pattern: string
  /** 后端已截断到 120 字符 */
  rewrite_text: string
  score_avg: number
  usage_count: number
  last_used_at: string | null
  active: boolean
  created_at: string
}

/** GET /api/v1/admin/few-shot-pool/audit-sample 行 */
export interface PoolAuditSampleItem {
  id: string
  kind: FewShotKind
  source_pattern: string
  /** 后端已截断到 200 字符 */
  rewrite_text: string
  score_avg: number
  usage_count: number
}

/** POST /api/v1/admin/few-shot-pool/cleanup 响应 */
export interface PoolCleanupResult {
  stale: number
  low_quality: number
  duplicates: number
  total: number
}

/** POST /api/v1/admin/few-shot-pool/audit-result 响应 */
export interface PoolAuditResult {
  example_id: string
  audit_score: number
  updated: boolean
}

/* ── A3 · 评分 + 评测员标注 ──────────────────────────────────── */

/** GET /api/v1/admin/evaluations 行
 *  注意：响应不含 comment / evaluator_id（接口文档 §2.2 契约） */
export interface Evaluation {
  id: string
  task_id: string
  user_id: number | null
  hook_score: number | null
  section_score: number | null
  outro_score: number | null
  rhythm_score: number | null
  overall_score: number | null
  skip_reason: string | null
  /** false = 用户提交 / 评测员标注；true = 系统自动重蒸追踪行 */
  auto_flag: boolean
  retried_task_id: string | null
  created_at: string
}

/** POST /api/v1/admin/evaluations/{id}/annotate 请求体
 *  4 维可 null（给了必须 1-5 整数），overall 必填 */
export interface EvaluationAnnotationPayload {
  hook_score?: number | null
  section_score?: number | null
  outro_score?: number | null
  rhythm_score?: number | null
  overall_score: number
  comment?: string
}

/** POST .../annotate 响应 */
export interface EvaluationAnnotation {
  id: string
  annotates: string
  task_id: string
  evaluator_id: number
  overall_score: number
}

/** GET /api/v1/admin/evaluations/agreement */
export interface EvaluatorAgreement {
  /** 0-1 简化一致性系数；校准目标 ≥ 0.8 */
  agreement: number
  evaluator_count: number
  annotated_count: number
  task_filter: string | null
}

/* ── A1 · tier-config 模型路由 ────────────────────────────────── */

/** provider 名白名单（与 llm/factory 实际实现对齐）
 *  未实现 client 的 provider 配置进 system_config 也不会生效，
 *  GET 响应的 warnings 字段会列出 */
export type TierProvider =
  | 'openai'
  | 'qwen_vl'
  | 'claude'
  | 'deepseek'
  | 'glm'
  | string

/** tier 档位（蒸馏任务侧 ctx.target_tier） */
export type TierName = 'simple' | 'full'

/** tier → provider → model 嵌套映射 */
export type TierModelMap = Record<TierName, Record<TierProvider, string>>

/** GET /api/v1/admin/tier-config 响应（响应永不含密钥） */
export interface TierConfig {
  tier_model_map: TierModelMap
  /** "db" = system_config 表里配了；"default" = 回落代码默认 */
  source: 'db' | 'default'
  /** 代码默认（给 UI 做「恢复默认」对照） */
  default_map: TierModelMap
  /** llm/factory 实际实现 client 的 provider 列表 */
  supported_providers: TierProvider[]
  /** 已配置但未实现 client 的 provider 警告 */
  warnings: string[]
  updated_at?: string | null
}

/** PUT /api/v1/admin/tier-config 请求体（允许部分覆盖） */
export interface TierConfigUpdatePayload {
  tier_model_map: Partial<Record<TierName, Partial<Record<TierProvider, string>>>>
}

/* ── A4 · A/B 实验报表 ───────────────────────────────────────── */

/** ab_group 分组口径（intention-to-treat）
 *  user_id % 100 < 30 → personalized；其余 general
 *  0029 上线前数据 ab_group=NULL → pre_experiment */
export type ABGroupName = 'personalized' | 'general' | 'pre_experiment'

/** 报表单组数据 */
export interface ABGroup {
  group: ABGroupName
  tasks: number
  /** null = 分母为 0 时不硬算 0 */
  avg_overall_score: number | null
  eval_count: number
  play_count: number
  complete_count: number
  completion_rate: number | null
  rewatch_pairs: number
  play_pairs: number
  rewatch_rate: number | null
  skip_count: number
  skip_rate: number | null
}

/** GET /api/v1/admin/ab-report 响应
 *  caveats 是必须展示给运营的硬约束（接口文档 §2.2 契约）
 *
 *  experiment_valid=false 表示「实验前提不成立」，此时 groups 里的差异
 *  **不能**当结论看 —— 2026-10-02 起后端会显式下发这个标记，之前是照常
 *  给数字、不给信号，运营会误读成「实验跑了，没差异」。 */
export interface ABReport {
  groups: ABGroup[]
  caveats: string[]
  experiment_valid?: boolean
}

/* ── A5 · 多码率变体统计 ─────────────────────────────────────── */

/** by_bitrate 单条 */
export interface AudioVariantBitrateStat {
  bitrate: number
  count: number
  avg_file_size_bytes: number
  avg_duration_sec: number
}

/** GET /api/v1/admin/audio-variants/stats */
export interface AudioVariantsStats {
  by_bitrate: AudioVariantBitrateStat[]
  /** 有 ≥1 变体的 distinct 蒸馏数 */
  covered_articles: number
  /** done 且有 audio_url 总数（分母） */
  done_articles: number
  /** covered/done，给 CP7.4 预加载调优用 */
  coverage_ratio: number
}

/* ── A7 · GDPR 同意抽查 ──────────────────────────────────────── */

/** GET /api/v1/admin/consents 行
 *  隐私端点仅回显结构化字段，**无 comment 类自由文本** */
export interface ConsentRow {
  user_id: number
  personalization_enabled: boolean
  cross_user_share_enabled: boolean
  consent_version: string
  consent_at: string
  created_at: string
}

/* ── A8 · TTS 盲测 ───────────────────────────────────────────── */

/** POST /api/v1/admin/tts/blind-test 请求 */
export interface BlindTestSetupPayload {
  /** 1-500 字符 */
  text: string
  /** 2-6 个 provider 标识串 */
  providers: string[]
}

/** POST .../blind-test 响应
 *  samples 的 key 是匿名化标识（sample_1 / sample_2...），provider 顺序已随机隐藏 */
export interface BlindTestSetup {
  blind_test_id: string
  samples: Array<{ key: string; audio_url: string }>
  note: string
}

/** POST /api/v1/admin/tts/blind-test/{id}/submit 请求 */
export interface BlindTestSubmitPayload {
  evaluator_id: string
  scores: Array<{ sample_key: string; score: number }>
}

/** POST .../submit 响应 */
export interface BlindTestSubmit {
  blind_test_id: string
  evaluator_id: string
  accepted: boolean
}

/** GET /api/v1/admin/tts/blind-test/{id}/results 响应
 *  revealed_mapping 仅在评测全部完成后展示给运营 */
export interface BlindTestResults {
  blind_test_id: string
  evaluator_count: number
  /** provider 维度的中位分 */
  provider_median: Record<string, number>
  revealed_mapping: Record<string, string>
}
