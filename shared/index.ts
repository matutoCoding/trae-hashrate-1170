export interface Service {
  id: number;
  name: string;
  description: string;
  average_duration: number;
  daily_limit: number;
  active: boolean;
  created_at: string;
}

export interface Window {
  id: number;
  name: string;
  number: string;
  type: string;
  status: '空闲' | '办理中' | '暂停' | '休息';
  current_ticket_id: number | null;
  created_at: string;
  service_ids?: number[];
  service_names?: string[];
}

export interface Ticket {
  id: number;
  ticket_no: string;
  service_id: number;
  window_id: number;
  citizen_name: string;
  id_card: string;
  slot_id: string;
  status: '等待中' | '叫号中' | '办理中' | '已完成' | '已过号' | '已取消';
  queue_position: number;
  created_at: string;
  called_at: string | null;
  completed_at: string | null;
  remark: string | null;
  service_name?: string;
  window_number?: string;
  window_name?: string;
}

export interface TimeSlot {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  remaining_count: number;
  total_count: number;
  is_recommended: boolean;
  time: string;
  available: number;
}

export interface Schedule {
  id: number;
  window_id: number;
  date: string;
  start_time: string;
  end_time: string;
  type: '工作' | '休息' | '加班';
  is_holiday: boolean;
  created_at: string;
  window_name?: string;
  window_number?: string;
}

export interface MaterialCheck {
  id: number;
  ticket_id: number;
  materials: string;
  is_complete: boolean;
  remark: string;
  created_at: string;
}

export interface CallRecord {
  id: number;
  ticket_id: number;
  window_id: number;
  call_count: number;
  called_at: string;
  result: '呼叫中' | '已到' | '过号';
}

export interface WindowLoad {
  window_id: number;
  window_name: string;
  window_number: string;
  status: string;
  waiting_count: number;
  completed_today: number;
  avg_processing_time: number;
  current_ticket: Ticket | null;
  load_score: number;
  load_percentage: number;
}

export interface DailyStats {
  date: string;
  total_tickets: number;
  completed_tickets: number;
  avg_waiting_time: number;
  avg_processing_time: number;
  service_distribution: { service_id: number; service_name: string; count: number }[];
}

export interface WindowStats {
  window_id: number;
  window_name: string;
  window_number: string;
  total_processed: number;
  avg_processing_time: number;
  utilization_rate: number;
}

export interface LoadBalanceStats {
  period: string;
  avg_window_load: number;
  load_std_dev: number;
  max_load_window: string;
  min_load_window: string;
  balance_score: number;
}

export interface AssignmentResult {
  success: boolean;
  window_id?: number;
  estimated_wait_time?: number;
  reason?: string;
}

export interface User {
  id: number;
  username: string;
  role: '管理员' | '工作人员';
  window_id: number | null;
  created_at: string;
}

export interface WebSocketMessage {
  type: 'NEW_CALL' | 'TICKET_UPDATE' | 'WINDOW_STATUS' | 'QUEUE_UPDATE';
  data: unknown;
}

export type TicketStatus = Ticket['status'];
export type WindowStatus = Window['status'];
