export type UsageTodayStats = {
    actual_cost: number;
    cache_creation_tokens: number;
    cache_read_tokens: number;
    cost: number;
    input_tokens: number;
    output_tokens: number;
    requests: number;
    total_tokens: number;
};

export type DailyUsageItem = {
    date: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    cache_read_tokens: number;
    cache_write_tokens?: number;
    total_tokens: number;
    cost: number;
    actual_cost: number;
};

export type ModelUsageItem = {
    model: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    cache_creation_tokens?: number;
    cache_read_tokens?: number;
    total_tokens: number;
    cost: number;
    actual_cost: number;
    account_cost?: number;
};

export type UsageResponse = {
    daily_usage?: DailyUsageItem[];
    days_until_expiry?: number;
    expires_at?: string;
    isValid?: boolean;
    mode?: string;
    model_stats?: ModelUsageItem[];
    quota?: {
        limit?: number;
        remaining?: number;
        unit?: string;
        used?: number;
    };
    remaining?: number;
    status?: string;
    unit?: string;
    usage?: {
        average_duration_ms?: number;
        rpm?: number;
        today?: UsageTodayStats;
        total?: UsageTodayStats;
        tpm?: number;
    };
};

export type UsageApiResult =
    | {
          ok: true;
          data: UsageResponse;
      }
    | {
          ok: false;
          error: string;
          status?: number;
      };

const API_BASE_URL = 'http://43.156.132.219:8080';

export async function GET(request: Request): Promise<Response> {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token')?.trim();

    if (!token) {
        return Response.json(
            {
                ok: false,
                error: '请先填写 Bearer Token'
            } satisfies UsageApiResult,
            { status: 400 }
        );
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const upstreamResponse = await fetch(`${API_BASE_URL}/v1/usage`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json'
            },
            cache: 'no-store',
            signal: controller.signal
        });

        const rawText = await upstreamResponse.text();
        let parsed: unknown = null;

        if (rawText) {
            try {
                parsed = JSON.parse(rawText);
            } catch {
                parsed = null;
            }
        }

        if (!upstreamResponse.ok) {
            const objectError =
                typeof parsed === 'object' && parsed !== null && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
                    ? (parsed as { error: string }).error
                    : null;

            return Response.json(
                {
                    ok: false,
                    error: objectError || rawText || `接口请求失败，状态码 ${upstreamResponse.status}`,
                    status: upstreamResponse.status
                } satisfies UsageApiResult,
                { status: upstreamResponse.status }
            );
        }

        return Response.json(
            {
                ok: true,
                data: (parsed ?? {}) as UsageResponse
            } satisfies UsageApiResult,
            { status: 200 }
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : '请求失败';
        return Response.json(
            {
                ok: false,
                error: message.includes('abort') ? '请求超时，请稍后重试' : `请求失败：${message}`
            } satisfies UsageApiResult,
            { status: 500 }
        );
    } finally {
        clearTimeout(timeoutId);
    }
}
