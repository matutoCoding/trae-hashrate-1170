import { create } from 'zustand';
import type { Ticket, Window, WindowLoad, User } from '../../shared';

interface AuthState {
  user: User | null;
  token: string | null;
  login: (user: User, token: string) => void;
  logout: () => void;
  isAuthenticated: boolean;
  isStaff: boolean;
  isAdmin: boolean;
}

interface QueueState {
  currentCalls: Ticket[];
  waitingList: Ticket[];
  windows: Window[];
  windowLoads: WindowLoad[];
  setCurrentCalls: (tickets: Ticket[]) => void;
  setWaitingList: (tickets: Ticket[]) => void;
  setWindows: (windows: Window[]) => void;
  setWindowLoads: (loads: WindowLoad[]) => void;
  addTicket: (ticket: Ticket) => void;
  updateTicket: (ticket: Ticket) => void;
  removeTicket: (ticketId: number) => void;
}

interface AppState extends AuthState, QueueState {
  wsConnected: boolean;
  setWsConnected: (connected: boolean) => void;
  notification: { message: string; type: 'success' | 'error' | 'info' } | null;
  showNotification: (message: string, type: 'success' | 'error' | 'info') => void;
  hideNotification: () => void;
}

const getStoredUser = (): User | null => {
  try {
    const stored = localStorage.getItem('user_info');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const getStoredToken = (): string | null => {
  return localStorage.getItem('auth_token');
};

export const useStore = create<AppState>((set) => ({
  user: getStoredUser(),
  token: getStoredToken(),
  isAuthenticated: !!getStoredToken(),
  isStaff: getStoredUser()?.role === '工作人员' || getStoredUser()?.role === '管理员',
  isAdmin: getStoredUser()?.role === '管理员',

  login: (user, token) => {
    localStorage.setItem('auth_token', token);
    localStorage.setItem('user_info', JSON.stringify(user));
    set({
      user,
      token,
      isAuthenticated: true,
      isStaff: user.role === '工作人员' || user.role === '管理员',
      isAdmin: user.role === '管理员',
    });
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_info');
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isStaff: false,
      isAdmin: false,
    });
  },

  currentCalls: [],
  waitingList: [],
  windows: [],
  windowLoads: [],

  setCurrentCalls: (tickets) => set({ currentCalls: tickets }),
  setWaitingList: (tickets) => set({ waitingList: tickets }),
  setWindows: (windows) => set({ windows }),
  setWindowLoads: (loads) => set({ windowLoads: loads }),

  addTicket: (ticket) =>
    set((state) => ({
      waitingList: [...state.waitingList, ticket].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      ),
    })),

  updateTicket: (ticket) =>
    set((state) => ({
      currentCalls: state.currentCalls.map((t) => (t.id === ticket.id ? ticket : t)),
      waitingList: state.waitingList.map((t) => (t.id === ticket.id ? ticket : t)),
    })),

  removeTicket: (ticketId) =>
    set((state) => ({
      currentCalls: state.currentCalls.filter((t) => t.id !== ticketId),
      waitingList: state.waitingList.filter((t) => t.id !== ticketId),
    })),

  wsConnected: false,
  setWsConnected: (connected) => set({ wsConnected: connected }),

  notification: null,
  showNotification: (message, type) => {
    set({ notification: { message, type } });
    setTimeout(() => set({ notification: null }), 3000);
  },
  hideNotification: () => set({ notification: null }),
}));
