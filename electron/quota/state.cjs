'use strict';
const { QuotaError } = require('./errors.cjs');
const safeText = (value, limit = 120) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, limit) : null;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function cleanAccount(response) {
  if (!record(response) || !Object.hasOwn(response, 'account')) throw new QuotaError('protocol-error');
  if (response.account === null) return { status: 'signed-out', account: null };
  if (!record(response.account)) throw new QuotaError('protocol-error');
  const account = response.account;
  if (account.type === 'apiKey') return { status: 'api-key', account: null };
  if (account.type !== 'chatgpt') return { status: 'unsupported', account: null };
  return { status: 'ready', account: { email: safeText(account.email, 200), planType: safeText(account.planType, 40), workspaceName: safeText(account.workspaceName) } };
}
function cleanWindow(value) {
  if (value == null) return null;
  if (!record(value) || typeof value.usedPercent !== 'number' || !Number.isFinite(value.usedPercent) || value.usedPercent < 0) throw new QuotaError('protocol-error');
  const duration = value.windowDurationMins;
  const resetsAt = value.resetsAt;
  return {
    usedPercent: value.usedPercent,
    remainingPercent: Math.max(0, Math.min(100, 100 - value.usedPercent)),
    windowDurationMins: typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : null,
    resetsAt: typeof resetsAt === 'number' && Number.isFinite(resetsAt) && resetsAt >= 0 && resetsAt <= 8640000000000 ? resetsAt : null
  };
}
function cleanLimits(response) {
  if (!record(response)) throw new QuotaError('protocol-error');
  const mapped = record(response.rateLimitsByLimitId) ? Object.entries(response.rateLimitsByLimitId) : [];
  const entries = mapped.length ? mapped : record(response.rateLimits) ? [[response.rateLimits.limitId || 'codex', response.rateLimits]] : [];
  if (!entries.length || entries.length > 64) throw new QuotaError('protocol-error');
  const buckets = entries.map(([id, snapshot]) => {
    if (!record(snapshot)) throw new QuotaError('protocol-error');
    return { id: safeText(id), name: safeText(snapshot.limitName) || safeText(id),
      primary: cleanWindow(snapshot.primary), secondary: cleanWindow(snapshot.secondary) };
  }).sort((a, b) => (a.id === 'codex' ? -1 : b.id === 'codex' ? 1 : a.id.localeCompare(b.id)));
  return { buckets, ordinaryUsageAllowed: typeof response.ordinaryUsageAllowed === 'boolean' ? response.ordinaryUsageAllowed : null };
}
const MESSAGES = Object.freeze({
  disconnected: '优先连接本机 Codex 桌面组件，读取可用登录账号的额度。',
  connecting: '正在连接本机 Codex…',
  ready: '来自本机 Codex；每分钟自动刷新，请核对账号与工作区。',
  'missing-cli': '未找到 Codex 桌面组件或 CLI。请确认已安装官方 Codex，并重启灵动岛。',
  'signed-out': '未读取到登录账号。请先在 Codex 桌面版登录后重试；独立 CLI 用户请检查 CLI 登录。',
  'api-key': '当前连接使用 API Key；此卡片只显示 ChatGPT 登录的 Codex 额度。',
  unsupported: 'Codex 组件版本或登录方式不支持此接口。请更新官方 Codex 并使用 ChatGPT 登录。',
  unavailable: '当前未返回可显示的额度窗口，请稍后刷新。',
  error: '暂时无法读取额度，请稍后重试。'
});
function emptyState() {
  return { status: 'disconnected', message: MESSAGES.disconnected, account: null, cliVersion: null, connectionSource: null,
    buckets: [], ordinaryUsageAllowed: null, updatedAt: null, refreshing: false, step: null, failure: null };
}
function describeFailure(code, step) {
  const labels = {discovery:'查找组件',initialize:'连接组件',account:'读取账号',limits:'读取额度'};
  const safeStep = Object.hasOwn(labels,step) ? step : 'initialize';
  const reasons = {timeout:'等待超时，请重试。尚不能据此判断登录失效。', 'launch-failed':'未能启动组件，请重新打开 Codex 后重试。', 'connection-lost':'连接已中断，请重试。', 'protocol-error':'收到无法识别的响应，请重试；持续失败时请更新 Codex。', 'request-failed':'服务暂未返回成功结果，请稍后重试。'};
  const safeCode = Object.hasOwn(reasons,code) ? code : 'request-failed';
  return { failure:{code:safeCode,step:safeStep}, message:`${labels[safeStep]}：${reasons[safeCode]}` };
}
module.exports = { cleanAccount, cleanWindow, cleanLimits, MESSAGES, emptyState, describeFailure };
