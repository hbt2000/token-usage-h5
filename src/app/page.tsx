'use client';

import type { DailyUsageItem, ModelUsageItem, UsageApiResult, UsageResponse } from '@/app/api/usage/route';
import * as React from 'react';

type QueryState = {
    loading: boolean;
    error: string;
    data: UsageResponse | null;
};

const STORAGE_KEY = 'token-usage-query-token';

function formatNumber(value?: number, digits = 0): string {
    if (typeof value !== 'number' || Number.isNaN(value)) return '-';
    return new Intl.NumberFormat('zh-CN', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    }).format(value);
}

function formatCurrency(value?: number, unit = 'USD'): string {
    if (typeof value !== 'number' || Number.isNaN(value)) return '-';
    return `${formatNumber(value, 4)} ${unit}`;
}

function formatDateTime(value?: string): string {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    }).format(date);
}

function shortModelName(name: string): string {
    if (!name) return '未命名模型';
    return name.length > 24 ? `${name.slice(0, 24)}...` : name;
}

function getModelUsageValue(item: ModelUsageItem): number {
    if (typeof item.actual_cost === 'number' && item.actual_cost > 0) return item.actual_cost;
    if (typeof item.cost === 'number' && item.cost > 0) return item.cost;
    if (typeof item.total_tokens === 'number' && item.total_tokens > 0) return item.total_tokens;
    return 0;
}

function getDailyUsageValue(item: DailyUsageItem): number {
    if (typeof item.actual_cost === 'number' && item.actual_cost > 0) return item.actual_cost;
    if (typeof item.cost === 'number' && item.cost > 0) return item.cost;
    if (typeof item.total_tokens === 'number' && item.total_tokens > 0) return item.total_tokens;
    return 0;
}

export default function HomePage() {
    const [token, setToken] = React.useState('');
    const [showToken, setShowToken] = React.useState(false);
    const [copyText, setCopyText] = React.useState('一键复制');
    const [pasteText, setPasteText] = React.useState('一键粘贴');
    const [state, setState] = React.useState<QueryState>({
        loading: false,
        error: '',
        data: null
    });

    React.useEffect(() => {
        const savedToken = window.localStorage.getItem(STORAGE_KEY);
        if (savedToken) setToken(savedToken);
    }, []);

    React.useEffect(() => {
        if (copyText === '已复制') {
            const timer = window.setTimeout(() => setCopyText('一键复制'), 1200);
            return () => window.clearTimeout(timer);
        }
    }, [copyText]);

    React.useEffect(() => {
        if (pasteText === '已粘贴') {
            const timer = window.setTimeout(() => setPasteText('一键粘贴'), 1200);
            return () => window.clearTimeout(timer);
        }
    }, [pasteText]);

    async function handlePaste() {
        try {
            const text = await navigator.clipboard.readText();
            if (!text.trim()) {
                setState((current) => ({ ...current, error: '剪贴板里没有可粘贴的内容' }));
                return;
            }
            setToken(text.trim());
            setPasteText('已粘贴');
            setState((current) => ({ ...current, error: '' }));
        } catch {
            setState((current) => ({ ...current, error: '浏览器不允许直接读取剪贴板，请手动粘贴' }));
        }
    }

    async function handleCopy() {
        const trimmedToken = token.trim();
        if (!trimmedToken) {
            setState((current) => ({ ...current, error: '当前没有可复制的 Token' }));
            return;
        }
        try {
            await navigator.clipboard.writeText(trimmedToken);
            setCopyText('已复制');
            setState((current) => ({ ...current, error: '' }));
        } catch {
            setState((current) => ({ ...current, error: '浏览器不允许直接复制，请手动复制' }));
        }
    }

    async function handleSubmit(event?: React.FormEvent<HTMLFormElement> | React.MouseEvent<HTMLButtonElement>) {
        event?.preventDefault();
        const trimmedToken = token.trim().replace(/^Bearer\s+/i, '');

        if (!trimmedToken) {
            setState({ loading: false, error: '请先填写 Token', data: null });
            return;
        }

        setToken(trimmedToken);
        window.localStorage.setItem(STORAGE_KEY, trimmedToken);
        setState((current) => ({ ...current, loading: true, error: '' }));

        try {
            const apiBase = window.location.pathname.startsWith('/token-usage') ? '/token-usage' : '';
            const response = await fetch(`${apiBase}/api/usage?token=${encodeURIComponent(trimmedToken)}`, {
                method: 'GET',
                cache: 'no-store'
            });
            const result = (await response.json()) as UsageApiResult;

            if (!result.ok) {
                setState({ loading: false, error: toFriendlyError(result.error), data: null });
                return;
            }

            setState({ loading: false, error: '', data: result.data });
        } catch (error) {
            const message = error instanceof Error ? error.message : '查询失败';
            setState({ loading: false, error: `查询失败：${message}`, data: null });
        }
    }

    const data = state.data;
    const unit = data?.quota?.unit || data?.unit || 'USD';
    const today = data?.usage?.today;
    const total = data?.usage?.total;
    const fallback = data?.daily_usage?.[0];
    const totalLimit = data?.quota?.limit ?? 0;
    const totalRemaining = data?.quota?.remaining ?? data?.remaining ?? 0;
    const totalUsed = data?.quota?.used ?? data?.usage?.total?.actual_cost ?? data?.usage?.total?.cost ?? 0;
    const usagePercent = totalLimit > 0 ? Math.min((totalUsed / totalLimit) * 100, 100) : 0;
    const remainPercent = totalLimit > 0 ? Math.min((totalRemaining / totalLimit) * 100, 100) : 0;
    const todayRequests = today?.requests ?? fallback?.requests ?? 0;
    const todayTokens = today?.total_tokens ?? fallback?.total_tokens ?? 0;
    const todayCost = today?.actual_cost ?? today?.cost ?? fallback?.actual_cost ?? fallback?.cost ?? 0;
    const todayInput = today?.input_tokens ?? fallback?.input_tokens ?? 0;
    const todayOutput = today?.output_tokens ?? fallback?.output_tokens ?? 0;
    const modelStats = [...(data?.model_stats ?? [])].sort((a, b) => getModelUsageValue(b) - getModelUsageValue(a)).slice(0, 8);
    const modelMax = Math.max(...modelStats.map((item) => getModelUsageValue(item)), 0);
    const dailyStats = [...(data?.daily_usage ?? [])].slice(0, 7);
    const dailyMax = Math.max(...dailyStats.map((item) => getDailyUsageValue(item)), 0);

    return (
        <main style={styles.page}>
            <div style={styles.bgGlowOne} />
            <div style={styles.bgGlowTwo} />
            <div style={styles.wrap}>
                <section style={styles.heroCard}>
                    <div style={styles.heroBadge}>Token Dashboard</div>
                    <h1 style={styles.title}>Token 余量查询面板</h1>
                    <p style={styles.desc}>更直观地查看额度、今日用量、模型分布和最近趋势，适合日常快速查询与截图汇报。</p>

                    <form
                        action='javascript:void(0)'
                        method='post'
                        onSubmit={(event) => {
                            event.preventDefault();
                            void handleSubmit(event);
                            return false;
                        }}
                        style={styles.form}
                    >
                        <label htmlFor='token' style={styles.label}>
                            Token
                        </label>
                        <div style={styles.inputWrap}>
                            <input
                                id='token'
                                name='token'
                                type={showToken ? 'text' : 'password'}
                                value={token}
                                onChange={(event) => setToken(event.target.value)}
                                placeholder='请输入 Token，支持 Bearer xxx'
                                autoComplete='off'
                                spellCheck={false}
                                style={styles.input}
                            />
                        </div>
                        <div style={styles.buttonRow}>
                            <button type='button' onClick={() => setShowToken((current) => !current)} style={styles.secondaryButton}>
                                {showToken ? '隐藏内容' : '显示内容'}
                            </button>
                            <button type='button' onClick={() => void handlePaste()} style={styles.secondaryButton}>
                                {pasteText}
                            </button>
                            <button type='button' onClick={() => void handleCopy()} style={styles.secondaryButton}>
                                {copyText}
                            </button>
                            <button
                                type='button'
                                onClick={(event) => {
                                    event.preventDefault();
                                    void handleSubmit(event);
                                }}
                                style={styles.primaryButton}
                            >
                                {state.loading ? '查询中...' : '立即查询'}
                            </button>
                        </div>
                        <div style={styles.tipRow}>
                            <div style={styles.tip}>自动去掉 Bearer 前缀，避免输错格式</div>
                            <div style={styles.tip}>当前已输入 {token.length} 个字符</div>
                        </div>
                    </form>
                </section>

                {state.loading ? <div style={styles.loading}>正在查询，请稍候...</div> : null}
                {state.error ? <div style={styles.error}>{state.error}</div> : null}

                {data ? (
                    <>
                        <section style={styles.kpiGrid}>
                            <MetricCard label='剩余额度' value={formatCurrency(totalRemaining, unit)} subValue={`剩余占比 ${formatNumber(remainPercent, 2)}%`} accent='#22c55e' />
                            <MetricCard label='累计已用' value={formatCurrency(totalUsed, unit)} subValue={`已用占比 ${formatNumber(usagePercent, 2)}%`} accent='#60a5fa' />
                            <MetricCard label='今日请求数' value={formatNumber(todayRequests)} subValue={`今日 Tokens ${formatNumber(todayTokens)}`} accent='#f59e0b' />
                            <MetricCard label='过期时间' value={formatDateTime(data.expires_at)} subValue={typeof data.days_until_expiry === 'number' ? `距离过期 ${data.days_until_expiry} 天` : '未返回过期信息'} accent='#a78bfa' />
                        </section>

                        <section style={styles.panel}>
                            <div style={styles.panelHeader}>
                                <div>
                                    <div style={styles.panelEyebrow}>总览</div>
                                    <h2 style={styles.panelTitle}>额度总览</h2>
                                </div>
                            </div>
                            <div style={styles.progressCard}>
                                <div style={styles.progressHeader}>
                                    <div>
                                        <div style={styles.progressLabel}>总额度</div>
                                        <div style={styles.progressValue}>{formatCurrency(totalLimit, unit)}</div>
                                    </div>
                                    <div style={styles.progressStats}>
                                        <span>已用 {formatCurrency(totalUsed, unit)}</span>
                                        <span>剩余 {formatCurrency(totalRemaining, unit)}</span>
                                    </div>
                                </div>
                                <div style={styles.progressTrack}>
                                    <div style={{ ...styles.progressUsed, width: `${usagePercent}%` }} />
                                    <div style={{ ...styles.progressRemain, width: `${remainPercent}%` }} />
                                </div>
                            </div>
                            <div style={styles.infoGrid}>
                                <InfoPill label='状态' value={data.status || '-'} />
                                <InfoPill label='是否有效' value={data.isValid ? '是' : '否'} />
                                <InfoPill label='今日输入 Tokens' value={formatNumber(todayInput)} />
                                <InfoPill label='今日输出 Tokens' value={formatNumber(todayOutput)} />
                                <InfoPill label='今日费用' value={formatCurrency(todayCost, unit)} />
                                <InfoPill label='总使用费用' value={formatCurrency(total?.actual_cost ?? total?.cost, unit)} />
                            </div>
                        </section>

                        <section style={styles.chartGrid}>
                            <section style={styles.panel}>
                                <div style={styles.panelHeader}>
                                    <div>
                                        <div style={styles.panelEyebrow}>模型分布</div>
                                        <h2 style={styles.panelTitle}>模型用量柱状图</h2>
                                    </div>
                                </div>
                                {modelStats.length > 0 ? (
                                    <div style={styles.chartStack}>
                                        {modelStats.map((item) => {
                                            const value = getModelUsageValue(item);
                                            const width = modelMax > 0 ? Math.max((value / modelMax) * 100, 6) : 6;
                                            return (
                                                <div key={item.model} style={styles.chartRow}>
                                                    <div style={styles.chartHeadRow}>
                                                        <span style={styles.chartLabel}>{shortModelName(item.model)}</span>
                                                        <span style={styles.chartValue}>{formatCurrency(item.actual_cost ?? item.cost, unit)} · {formatNumber(item.total_tokens)} tokens</span>
                                                    </div>
                                                    <div style={styles.chartTrack}>
                                                        <div style={{ ...styles.chartBar, width: `${width}%` }} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div style={styles.empty}>暂无模型统计数据</div>
                                )}
                            </section>

                            <section style={styles.panel}>
                                <div style={styles.panelHeader}>
                                    <div>
                                        <div style={styles.panelEyebrow}>最近趋势</div>
                                        <h2 style={styles.panelTitle}>每日用量柱状图</h2>
                                    </div>
                                </div>
                                {dailyStats.length > 0 ? (
                                    <div style={styles.dailyChartWrap}>
                                        {dailyStats.map((item) => {
                                            const height = dailyMax > 0 ? Math.max((getDailyUsageValue(item) / dailyMax) * 100, 8) : 8;
                                            return (
                                                <div key={item.date} style={styles.dailyColumn}>
                                                    <div style={styles.dailyColumnValue}>{formatCurrency(item.actual_cost ?? item.cost, unit)}</div>
                                                    <div style={styles.dailyColumnTrack}>
                                                        <div style={{ ...styles.dailyColumnBar, height: `${height}%` }} />
                                                    </div>
                                                    <div style={styles.dailyColumnLabel}>{item.date.slice(5)}</div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div style={styles.empty}>暂无每日用量数据</div>
                                )}
                            </section>
                        </section>

                        <section style={styles.panel}>
                            <div style={styles.panelHeader}>
                                <div>
                                    <div style={styles.panelEyebrow}>明细</div>
                                    <h2 style={styles.panelTitle}>模型统计表</h2>
                                </div>
                            </div>
                            {data.model_stats && data.model_stats.length > 0 ? (
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th style={styles.th}>模型</th>
                                            <th style={styles.th}>请求数</th>
                                            <th style={styles.th}>输入</th>
                                            <th style={styles.th}>输出</th>
                                            <th style={styles.th}>总 Tokens</th>
                                            <th style={styles.th}>费用</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.model_stats.map((item) => (
                                            <tr key={item.model}>
                                                <td style={styles.td}>{item.model}</td>
                                                <td style={styles.td}>{formatNumber(item.requests)}</td>
                                                <td style={styles.td}>{formatNumber(item.input_tokens)}</td>
                                                <td style={styles.td}>{formatNumber(item.output_tokens)}</td>
                                                <td style={styles.td}>{formatNumber(item.total_tokens)}</td>
                                                <td style={styles.td}>{formatCurrency(item.actual_cost ?? item.cost, unit)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <div style={styles.empty}>暂无模型统计数据</div>
                            )}
                        </section>

                        <section style={styles.panel}>
                            <div style={styles.panelHeader}>
                                <div>
                                    <div style={styles.panelEyebrow}>趋势明细</div>
                                    <h2 style={styles.panelTitle}>每日用量表</h2>
                                </div>
                            </div>
                            {data.daily_usage && data.daily_usage.length > 0 ? (
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th style={styles.th}>日期</th>
                                            <th style={styles.th}>请求数</th>
                                            <th style={styles.th}>输入</th>
                                            <th style={styles.th}>输出</th>
                                            <th style={styles.th}>总 Tokens</th>
                                            <th style={styles.th}>费用</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.daily_usage.map((item) => (
                                            <tr key={item.date}>
                                                <td style={styles.td}>{item.date}</td>
                                                <td style={styles.td}>{formatNumber(item.requests)}</td>
                                                <td style={styles.td}>{formatNumber(item.input_tokens)}</td>
                                                <td style={styles.td}>{formatNumber(item.output_tokens)}</td>
                                                <td style={styles.td}>{formatNumber(item.total_tokens)}</td>
                                                <td style={styles.td}>{formatCurrency(item.actual_cost ?? item.cost, unit)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <div style={styles.empty}>暂无每日用量数据</div>
                            )}
                        </section>
                    </>
                ) : (
                    <section style={styles.panel}>
                        <div style={styles.panelHeader}>
                            <div>
                                <div style={styles.panelEyebrow}>等待查询</div>
                                <h2 style={styles.panelTitle}>结果展示区</h2>
                            </div>
                        </div>
                        <div style={styles.empty}>请输入 Token 后点击查询，查询成功后这里会显示额度总览、图表、模型分布和每日趋势。</div>
                    </section>
                )}
            </div>
        </main>
    );
}

function toFriendlyError(error: string): string {
    if (!error) return '查询失败';
    if (error.includes('INVALID_API_KEY')) return 'Token 无效，请检查是否填写正确';
    if (error.includes('API_KEY_REQUIRED')) return '缺少 Token，请先填写';
    return error;
}

function MetricCard({ label, value, subValue, accent }: { label: string; value: string; subValue: string; accent: string }) {
    return (
        <div style={styles.metricCard}>
            <div style={{ ...styles.metricAccent, background: accent }} />
            <div style={styles.metricLabel}>{label}</div>
            <div style={styles.metricValue}>{value}</div>
            <div style={styles.metricSub}>{subValue}</div>
        </div>
    );
}

function InfoPill({ label, value }: { label: string; value: string }) {
    return (
        <div style={styles.infoPill}>
            <div style={styles.infoPillLabel}>{label}</div>
            <div style={styles.infoPillValue}>{value}</div>
        </div>
    );
}

const styles: Record<string, React.CSSProperties> = {
    page: {
        minHeight: '100vh',
        background: 'radial-gradient(circle at top, #1e293b 0%, #0f172a 38%, #020617 100%)',
        color: '#e2e8f0',
        padding: '28px 14px 60px',
        position: 'relative',
        overflow: 'hidden'
    },
    bgGlowOne: {
        position: 'absolute',
        width: 320,
        height: 320,
        borderRadius: '50%',
        background: 'rgba(59,130,246,0.18)',
        filter: 'blur(80px)',
        top: -80,
        left: -60,
        pointerEvents: 'none'
    },
    bgGlowTwo: {
        position: 'absolute',
        width: 300,
        height: 300,
        borderRadius: '50%',
        background: 'rgba(168,85,247,0.16)',
        filter: 'blur(90px)',
        right: -80,
        top: 160,
        pointerEvents: 'none'
    },
    wrap: {
        maxWidth: 1180,
        margin: '0 auto',
        position: 'relative',
        zIndex: 1
    },
    heroCard: {
        background: 'linear-gradient(135deg, rgba(15,23,42,0.94), rgba(30,41,59,0.88))',
        border: '1px solid rgba(148,163,184,0.22)',
        borderRadius: 24,
        padding: 24,
        marginBottom: 18,
        boxShadow: '0 20px 70px rgba(2,6,23,0.45)',
        backdropFilter: 'blur(18px)'
    },
    heroBadge: {
        display: 'inline-block',
        padding: '7px 12px',
        borderRadius: 999,
        background: 'rgba(59,130,246,0.16)',
        color: '#bfdbfe',
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: 1,
        marginBottom: 16
    },
    title: {
        margin: '0 0 10px',
        fontSize: 34,
        fontWeight: 800,
        letterSpacing: 0.2
    },
    desc: {
        margin: '0 0 22px',
        color: '#cbd5e1',
        fontSize: 16,
        lineHeight: 1.7,
        maxWidth: 760
    },
    form: {
        background: 'rgba(15,23,42,0.62)',
        border: '1px solid rgba(71,85,105,0.7)',
        borderRadius: 18,
        padding: 18
    },
    label: {
        display: 'block',
        marginBottom: 10,
        fontWeight: 700,
        fontSize: 15,
        color: '#e2e8f0'
    },
    inputWrap: {
        position: 'relative'
    },
    input: {
        width: '100%',
        height: 56,
        borderRadius: 14,
        border: '1px solid rgba(100,116,139,0.8)',
        background: 'rgba(2,6,23,0.88)',
        color: '#fff',
        padding: '0 16px',
        fontSize: 16,
        boxSizing: 'border-box',
        outline: 'none'
    },
    buttonRow: {
        display: 'flex',
        gap: 12,
        marginTop: 14,
        flexWrap: 'wrap'
    },
    primaryButton: {
        minWidth: 152,
        height: 48,
        border: 'none',
        borderRadius: 12,
        background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
        color: '#fff',
        fontSize: 16,
        fontWeight: 800,
        cursor: 'pointer',
        boxShadow: '0 12px 26px rgba(59,130,246,0.32)'
    },
    secondaryButton: {
        minWidth: 128,
        height: 48,
        borderRadius: 12,
        border: '1px solid rgba(100,116,139,0.8)',
        background: 'rgba(30,41,59,0.9)',
        color: '#fff',
        fontSize: 15,
        fontWeight: 700,
        cursor: 'pointer'
    },
    tipRow: {
        marginTop: 12,
        display: 'flex',
        gap: 10,
        flexWrap: 'wrap'
    },
    tip: {
        color: '#94a3b8',
        fontSize: 13,
        padding: '6px 10px',
        borderRadius: 999,
        background: 'rgba(15,23,42,0.45)',
        border: '1px solid rgba(51,65,85,0.85)'
    },
    loading: {
        background: 'rgba(30,64,175,0.35)',
        color: '#dbeafe',
        border: '1px solid rgba(96,165,250,0.7)',
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
        backdropFilter: 'blur(12px)'
    },
    error: {
        background: 'rgba(127,29,29,0.45)',
        color: '#fecaca',
        border: '1px solid rgba(248,113,113,0.8)',
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
        whiteSpace: 'pre-wrap',
        backdropFilter: 'blur(12px)'
    },
    kpiGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 14,
        marginBottom: 18
    },
    metricCard: {
        position: 'relative',
        background: 'linear-gradient(180deg, rgba(15,23,42,0.92), rgba(17,24,39,0.82))',
        border: '1px solid rgba(71,85,105,0.7)',
        borderRadius: 20,
        padding: '18px 18px 16px',
        boxShadow: '0 14px 40px rgba(2,6,23,0.35)'
    },
    metricAccent: {
        width: 44,
        height: 6,
        borderRadius: 999,
        marginBottom: 16
    },
    metricLabel: {
        color: '#94a3b8',
        fontSize: 14,
        marginBottom: 8
    },
    metricValue: {
        fontSize: 28,
        fontWeight: 800,
        lineHeight: 1.2,
        marginBottom: 8
    },
    metricSub: {
        color: '#cbd5e1',
        fontSize: 13
    },
    panel: {
        background: 'linear-gradient(180deg, rgba(15,23,42,0.88), rgba(17,24,39,0.78))',
        border: '1px solid rgba(71,85,105,0.7)',
        borderRadius: 22,
        padding: 18,
        marginBottom: 18,
        overflowX: 'auto',
        boxShadow: '0 16px 44px rgba(2,6,23,0.34)',
        backdropFilter: 'blur(16px)'
    },
    panelHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
        gap: 12
    },
    panelEyebrow: {
        color: '#7dd3fc',
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: 1,
        marginBottom: 6
    },
    panelTitle: {
        margin: 0,
        fontSize: 24,
        fontWeight: 800
    },
    progressCard: {
        padding: 16,
        borderRadius: 18,
        background: 'rgba(2,6,23,0.5)',
        border: '1px solid rgba(51,65,85,0.85)',
        marginBottom: 16
    },
    progressHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        marginBottom: 14
    },
    progressLabel: {
        color: '#94a3b8',
        fontSize: 13,
        marginBottom: 4
    },
    progressValue: {
        fontSize: 24,
        fontWeight: 800
    },
    progressStats: {
        display: 'flex',
        gap: 12,
        flexWrap: 'wrap',
        color: '#cbd5e1',
        fontSize: 14,
        alignItems: 'center'
    },
    progressTrack: {
        width: '100%',
        height: 16,
        borderRadius: 999,
        overflow: 'hidden',
        background: 'rgba(30,41,59,0.95)',
        position: 'relative'
    },
    progressUsed: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        borderRadius: 999,
        background: 'linear-gradient(90deg, #60a5fa, #2563eb)'
    },
    progressRemain: {
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        borderRadius: 999,
        background: 'linear-gradient(90deg, #34d399, #22c55e)',
        opacity: 0.92
    },
    infoGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
        gap: 12
    },
    infoPill: {
        borderRadius: 16,
        padding: '14px 14px 12px',
        background: 'rgba(15,23,42,0.58)',
        border: '1px solid rgba(51,65,85,0.85)'
    },
    infoPillLabel: {
        color: '#94a3b8',
        fontSize: 12,
        marginBottom: 6
    },
    infoPillValue: {
        color: '#f8fafc',
        fontSize: 16,
        fontWeight: 700,
        wordBreak: 'break-word'
    },
    chartGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: 18,
        marginBottom: 2
    },
    chartStack: {
        display: 'flex',
        flexDirection: 'column',
        gap: 14
    },
    chartRow: {
        display: 'flex',
        flexDirection: 'column',
        gap: 8
    },
    chartHeadRow: {
        display: 'flex',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap'
    },
    chartLabel: {
        color: '#e2e8f0',
        fontSize: 14,
        fontWeight: 700
    },
    chartValue: {
        color: '#93c5fd',
        fontSize: 13
    },
    chartTrack: {
        height: 14,
        width: '100%',
        borderRadius: 999,
        background: 'rgba(30,41,59,0.95)',
        overflow: 'hidden'
    },
    chartBar: {
        height: '100%',
        borderRadius: 999,
        background: 'linear-gradient(90deg, #38bdf8, #8b5cf6, #22c55e)'
    },
    dailyChartWrap: {
        height: 280,
        display: 'flex',
        alignItems: 'flex-end',
        gap: 14,
        paddingTop: 18,
        overflowX: 'auto'
    },
    dailyColumn: {
        minWidth: 72,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10
    },
    dailyColumnValue: {
        color: '#c4b5fd',
        fontSize: 12,
        textAlign: 'center',
        minHeight: 34
    },
    dailyColumnTrack: {
        width: '100%',
        height: 180,
        borderRadius: 18,
        background: 'rgba(30,41,59,0.9)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: 8,
        border: '1px solid rgba(51,65,85,0.85)'
    },
    dailyColumnBar: {
        width: '100%',
        borderRadius: 14,
        background: 'linear-gradient(180deg, #60a5fa, #2563eb 55%, #7c3aed)',
        minHeight: 16
    },
    dailyColumnLabel: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: 700
    },
    table: {
        width: '100%',
        borderCollapse: 'collapse',
        minWidth: 720
    },
    th: {
        textAlign: 'left',
        borderBottom: '1px solid rgba(71,85,105,0.85)',
        padding: '12px 10px',
        color: '#93c5fd',
        fontSize: 14,
        whiteSpace: 'nowrap'
    },
    td: {
        borderBottom: '1px solid rgba(51,65,85,0.7)',
        padding: '12px 10px',
        color: '#e2e8f0',
        fontSize: 14,
        verticalAlign: 'top'
    },
    empty: {
        color: '#94a3b8',
        lineHeight: 1.8,
        padding: '8px 2px 2px'
    }
};
