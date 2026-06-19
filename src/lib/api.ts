import axios from 'axios';
import type {
  Service,
  Ticket,
  Window,
  WindowLoad,
  TimeSlot,
  Schedule,
  DailyStats,
  WindowStats,
  LoadBalanceStats,
  MaterialCheck
} from '../../shared';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user_info');
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: async (username: string, password: string) => {
    const response = await api.post('/auth/login', { username, password });
    return response.data;
  },
};

export const servicesAPI = {
  getAll: async (): Promise<Service[]> => {
    const response = await api.get('/services');
    return response.data;
  },
};

export const ticketsAPI = {
  getAvailableSlots: async (serviceId: number, date: string): Promise<TimeSlot[]> => {
    const response = await api.get('/tickets/available-slots', {
      params: { serviceId, date },
    });
    return response.data;
  },

  create: async (data: {
    serviceId: number;
    slotId: string;
    citizenName: string;
    idCard: string;
  }): Promise<Ticket> => {
    const response = await api.post('/tickets', data);
    return response.data;
  },

  getById: async (id: number): Promise<Ticket> => {
    const response = await api.get(`/tickets/${id}`);
    return response.data;
  },

  getWaitingList: async (serviceId?: number): Promise<Ticket[]> => {
    const response = await api.get('/tickets', {
      params: { status: '等待中', serviceId },
    });
    return response.data;
  },

  getByWindow: async (windowId: number, status?: string): Promise<Ticket[]> => {
    const response = await api.get('/tickets', {
      params: { windowId, status },
    });
    return response.data;
  },

  search: async (keyword: string): Promise<Array<Ticket & { material_check?: MaterialCheck | null }>> => {
    const response = await api.get('/tickets/search', {
      params: { keyword },
    });
    return response.data;
  },

  cancel: async (id: number, reason?: string): Promise<Ticket> => {
    const response = await api.post(`/tickets/${id}/cancel`, { reason });
    return response.data;
  },
};

export const callAPI = {
  next: async (windowId: number): Promise<Ticket> => {
    const response = await api.post('/call/next', { windowId });
    return response.data;
  },

  complete: async (windowId: number, ticketId: number, remark?: string): Promise<boolean> => {
    const response = await api.post('/call/complete', { windowId, ticketId, remark });
    return response.data.success;
  },

  transfer: async (ticketId: number, fromWindowId: number, toWindowId: number): Promise<boolean> => {
    const response = await api.post('/call/transfer', { ticketId, fromWindowId, toWindowId });
    return response.data.success;
  },

  recall: async (windowId: number): Promise<Ticket> => {
    const response = await api.post('/call/recall', { windowId });
    return response.data;
  },

  pause: async (windowId: number): Promise<boolean> => {
    const response = await api.post('/call/pause', { windowId });
    return response.data.success;
  },

  resume: async (windowId: number): Promise<boolean> => {
    const response = await api.post('/call/resume', { windowId });
    return response.data.success;
  },

  getCurrentCall: async (): Promise<Ticket[]> => {
    const response = await api.get('/call/current');
    return response.data;
  },
};

export const windowsAPI = {
  getAll: async (): Promise<Window[]> => {
    const response = await api.get('/windows');
    return response.data;
  },

  create: async (data: {
    name: string;
    number: string;
    type: string;
    serviceIds: number[];
    status?: string;
  }): Promise<Window> => {
    const response = await api.post('/windows', data);
    return response.data;
  },

  update: async (id: number, data: {
    name: string;
    number: string;
    type: string;
    serviceIds: number[];
    status: string;
  }): Promise<Window> => {
    const response = await api.put(`/windows/${id}`, data);
    return response.data;
  },

  deactivate: async (id: number): Promise<boolean> => {
    const response = await api.delete(`/windows/${id}`);
    return response.data.success;
  },

  getLoad: async (): Promise<WindowLoad[]> => {
    const response = await api.get('/windows/load');
    return response.data;
  },
};

export const schedulesAPI = {
  getAll: async (date?: string, windowId?: number): Promise<Schedule[]> => {
    const response = await api.get('/schedules', {
      params: { date, windowId },
    });
    return response.data;
  },

  create: async (data: {
    windowId: number;
    date: string;
    startTime: string;
    endTime: string;
    type: '工作' | '休息' | '加班';
  }): Promise<Schedule> => {
    const response = await api.post('/schedules', data);
    return response.data;
  },

  update: async (id: number, data: {
    startTime: string;
    endTime: string;
    type: '工作' | '休息' | '加班';
  }): Promise<Schedule> => {
    const response = await api.put(`/schedules/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<boolean> => {
    const response = await api.delete(`/schedules/${id}`);
    return response.data.success;
  },
};

export const statisticsAPI = {
  getDaily: async (date?: string): Promise<DailyStats> => {
    const response = await api.get('/statistics/daily', {
      params: { date },
    });
    return response.data;
  },

  getWindows: async (startDate?: string, endDate?: string): Promise<WindowStats[]> => {
    const response = await api.get('/statistics/windows', {
      params: { startDate, endDate },
    });
    return response.data;
  },

  getLoadBalance: async (startDate?: string, endDate?: string): Promise<LoadBalanceStats> => {
    const response = await api.get('/statistics/load-balance', {
      params: { startDate, endDate },
    });
    return response.data;
  },
};

export const materialCheckAPI = {
  create: async (data: {
    ticketId: number;
    materials: string;
    isComplete: boolean;
    remark?: string;
  }): Promise<MaterialCheck> => {
    const response = await api.post(`/tickets/${data.ticketId}/material-check`, data);
    return response.data;
  },

  getByTicket: async (ticketId: number): Promise<MaterialCheck | null> => {
    const response = await api.get(`/tickets/${ticketId}/material-check`);
    return response.data;
  },
};

export default api;
