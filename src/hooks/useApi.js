import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import axios from 'axios';

export const useSensorData = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['sensorData'],
        queryFn: async () => {
            const res = await authApi.get('/arduino/dht-sensor');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to fetch sensor data');
            return res.data;
        },
        refetchInterval: 5000,
        staleTime: 1000,
        enabled: isAuthenticated,
    });
};

export const useAirHistory = (page, rowsPerPage) => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['airHistory', page, rowsPerPage],
        queryFn: async () => {
            const res = await authApi.get('/arduino/aircon-history', { params: { page, limit: rowsPerPage } });
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to fetch history');
            return res.data;
        },
        placeholderData: (previousData) => previousData,
        enabled: isAuthenticated,
    });
};

const getBucket = (timestamp) => {
    const d = new Date(timestamp);
    d.setMinutes(Math.floor(d.getMinutes() / 5) * 5);
    d.setSeconds(0);
    d.setMilliseconds(0);
    return d.getTime();
};

export const useTempHistory = (page, rowsPerPage) => {
    const { authApi } = useAuth();
    return useQuery({
        queryKey: ['tempHistory', page, rowsPerPage],
        queryFn: async () => {
            const dhtRes = await authApi.get('/arduino/dht-history', { params: { page, limit: rowsPerPage } });
            if (dhtRes.data.status !== 'success') throw new Error(dhtRes.data.message || 'Failed to fetch history');

            const rows = dhtRes.data.data;
            if (rows.length === 0) return { ...dhtRes.data, data: [] };

            const from = new Date(new Date(rows[rows.length - 1].timestamp).getTime() - 5 * 60 * 1000).toISOString();
            const to = new Date(new Date(rows[0].timestamp).getTime() + 5 * 60 * 1000).toISOString();

            const dustRes = await authApi.get('/arduino/dust-history', { params: { from, to } }).catch(() => null);
            const dustRows = dustRes?.data?.status === 'success' ? dustRes.data.data : [];

            const dustMap = new Map();
            dustRows.forEach(row => {
                const key = getBucket(row.timestamp);
                if (!dustMap.has(key)) dustMap.set(key, row);
            });

            const mergedData = rows.map(row => {
                const dust = dustMap.get(getBucket(row.timestamp)) || {};
                return { ...row, pm1_0: dust.pm1_0 ?? null, pm2_5: dust.pm2_5 ?? null, pm10: dust.pm10 ?? null };
            });

            return { ...dhtRes.data, data: mergedData };
        },
        placeholderData: (previousData) => previousData,
        enabled: !!authApi,
    });
};

export const useDustSensor = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['dustSensor'],
        queryFn: async () => {
            const res = await authApi.get('/arduino/dust-sensor');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to fetch dust data');
            return res.data;
        },
        refetchInterval: 5000,
        staleTime: 1000,
        enabled: isAuthenticated,
        retry: 0,
    });
};

const postCommand = async ({ command, authApi }) => {
    const res = await authApi.post(`/arduino/send-command`, { command });
    const data = res.data;
    if (data.status !== 'success') throw new Error(data.message || 'Failed to send command');
    return data;
};

export const useSendCommand = () => {
    const queryClient = useQueryClient();
    const { authApi } = useAuth();

    return useMutation({
        mutationFn: (command) => postCommand({ command, authApi }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['airHistory'] });
        },
    });
};

export const useLogin = () => {
    const { fetchUserProfile } = useAuth();

    return useMutation({
        mutationFn: async ({ username, password }) => {
            // withCredentials: true → 백엔드가 내려주는 HttpOnly 쿠키를 브라우저가 저장
            const res = await axios.post('/api/auth/login', { username, password }, { withCredentials: true });
            return res.data;
        },
        onSuccess: () => {
            fetchUserProfile();
        },
    });
};

export const useRegister = () => {
    return useMutation({
        mutationFn: async ({ username, password }) => {
            const res = await axios.post('/api/auth/register', { username, password });
            return res.data;
        },
    });
};

export const useLogout = () => {
    const { logout } = useAuth();

    return useMutation({
        mutationFn: async () => {
            // withCredentials: true → refresh_token_cookie를 백엔드로 전송해 서버에서 쿠키 삭제
            await axios.post('/api/auth/logout', {}, { withCredentials: true });
        },
        onSuccess: () => {
            logout();
        },
        onError: () => {
            // 서버 요청 실패해도 클라이언트 상태는 초기화
            logout();
        },
    });
};

export const useDeleteUser = () => {
    const { authApi, logout } = useAuth();

    return useMutation({
        mutationFn: async () => {
            const res = await authApi.delete('/user/delete');
            return res.data;
        },
        onSuccess: () => {
            logout();
        },
    });
};

export const useWeather = () => {
    const apiKey = import.meta.env.VITE_WEATHER_API_KEY;
    const city = import.meta.env.VITE_WEATHER_CITY || 'Seoul';
    const lat = import.meta.env.VITE_WEATHER_LAT;
    const lon = import.meta.env.VITE_WEATHER_LON;
    // 좌표가 있으면 좌표로 조회 (OpenWeatherMap은 '조치원' 같은 읍 단위 이름 검색을 지원하지 않음)
    const location = lat && lon ? { lat, lon } : { q: city };
    return useQuery({
        queryKey: ['weather', location],
        queryFn: async () => {
            const res = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
                params: { ...location, appid: apiKey, units: 'metric', lang: 'kr' },
            });
            return res.data;
        },
        refetchInterval: 10 * 60 * 1000,
        staleTime: 5 * 60 * 1000,
        enabled: !!apiKey,
        retry: 1,
    });
};

export const useTodayDustHistory = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['todayDustHistory'],
        queryFn: async () => {
            const res = await authApi.get('/arduino/dust-history/today');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to fetch today dust history');
            return res.data;
        },
        refetchInterval: 5 * 60 * 1000,
        enabled: isAuthenticated,
        retry: 0,
    });
};

export const useTodayTempHistory = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['todayTempHistory'],
        queryFn: async () => {
            const res = await authApi.get('/arduino/dht-history/today');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to fetch today history');
            return res.data;
        },
        refetchInterval: 5 * 60 * 1000,
        enabled: isAuthenticated,
    });
};

export const useSeekPage = (endpoint) => {
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async ({ timestamp, limit }) => {
            const res = await authApi.get(endpoint, { params: { timestamp, limit } });
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed to seek page');
            return res.data;
        },
    });
};

export const useCctvConfig = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['cctvConfig'],
        queryFn: async () => {
            const res = await authApi.get('/system/cctv/config');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data.data;
        },
        enabled: isAuthenticated,
    });
};

export const useUpdateCctvConfig = () => {
    const queryClient = useQueryClient();
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async ({ resolution, fps }) => {
            const res = await authApi.post('/system/cctv/config', { resolution, fps });
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data.data;
        },
        onSuccess: (data) => {
            queryClient.setQueryData(['cctvConfig'], (prev) => prev ? { ...prev, current: data } : prev);
        },
    });
};

export const useAirconSchedules = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['airconSchedules'],
        queryFn: async () => {
            const res = await authApi.get('/schedule/aircon');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data.data;
        },
        enabled: isAuthenticated,
        refetchInterval: 60000,
    });
};

export const useCreateAirconSchedule = () => {
    const queryClient = useQueryClient();
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async (payload) => {
            const res = await authApi.post('/schedule/aircon', payload);
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['airconSchedules'] });
        },
    });
};

export const useCancelAirconSchedule = () => {
    const queryClient = useQueryClient();
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async (id) => {
            const res = await authApi.delete(`/schedule/aircon/${id}`);
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['airconSchedules'] });
        },
    });
};

export const useDeleteAirconSchedulesBulk = () => {
    const queryClient = useQueryClient();
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async (payload) => {
            const res = await authApi.delete('/schedule/aircon/bulk', { data: payload });
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['airconSchedules'] });
        },
    });
};

export const useAirconStatus = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['airconStatus'],
        queryFn: async () => {
            const res = await authApi.get('/arduino/aircon-status');
            if (res.data.status !== 'success') throw new Error(res.data.message || 'Failed');
            // 백엔드가 0.5초마다 읽은 최근 5개 값 중 1개라도 threshold 이상이면 켜진 것으로 판단
            const values = res.data.recent_values ?? [res.data.light_value];
            const isOn = values.some(v => v >= res.data.threshold);
            return { ...res.data, is_on: isOn };
        },
        enabled: isAuthenticated,
        refetchInterval: 1000,
        retry: 0,
    });
};

export const useSendChat = () => {
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: async ({ message, history }) => {
            const res = await authApi.post('/chat', { message, history });
            return res.data;
        },
    });
};

const fetchSystemStats = async (authApi) => {
    const res = await authApi.get('/system/stats');
    if (res.status !== 200) throw new Error('Network response was not ok');
    const data = res.data;
    if (data.status !== 'success') throw new Error(data.message || 'Failed to fetch system stats');
    return data.data;
};

export const useSystemStats = () => {
    const { authApi } = useAuth();

    return useQuery({
        queryKey: ['systemStats'],
        queryFn: () => fetchSystemStats(authApi),
        refetchInterval: 3000,
        staleTime: 1000,
        enabled: !!authApi,
    });
};

export const useServoPTZ = () => {
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: (direction) => authApi.post('/servo/move', { direction }),
        retry: 0,
    });
};

export const useTorchControl = () => {
    const { authApi } = useAuth();
    return useMutation({
        mutationFn: (action) => authApi.post('/torch', { action }),
        retry: 0,
    });
};

export const useRebootSchedule = () => {
    const { authApi, isAuthenticated } = useAuth();
    return useQuery({
        queryKey: ['rebootSchedule'],
        queryFn: async () => {
            const res = await authApi.get('/system/reboot-schedule');
            return res.data.data;
        },
        enabled: isAuthenticated,
        staleTime: Infinity,
    });
};

export const useRebootScheduleMutation = () => {
    const { authApi } = useAuth();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (payload) => authApi.post('/system/reboot-schedule', payload),
        onSuccess: (_, payload) => {
            queryClient.setQueryData(['rebootSchedule'], payload);
        },
        retry: 0,
    });
};
