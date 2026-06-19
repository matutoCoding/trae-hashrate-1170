import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../store';
import { callAPI, ticketsAPI } from '../lib/api';
import type { Ticket } from '../../shared';

interface WebSocketMessage {
  type: 'new_ticket' | 'call_ticket' | 'complete_ticket' | 'transfer_ticket' | 'update_status' | 'QUEUE_UPDATE' | 'NEW_CALL' | 'TICKET_UPDATE' | 'WINDOW_STATUS';
  data: any;
}

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const { setWsConnected, addTicket, updateTicket, removeTicket, setCurrentCalls, setWaitingList, showNotification } = useStore();

  const connect = useCallback(() => {
    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3001/ws';
    const ws = new WebSocket(wsUrl);

    ws.onopen = async () => {
      console.log('WebSocket connected');
      setWsConnected(true);
      try {
        const [calls, waiting] = await Promise.all([
          callAPI.getCurrentCall().catch(() => []),
          ticketsAPI.getWaitingList().catch(() => []),
        ]);
        setCurrentCalls(calls);
        setWaitingList(waiting);
      } catch (e) {
        console.error('Failed to load initial data:', e);
      }
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        console.log('WebSocket message:', message);

        switch (message.type) {
          case 'new_ticket':
            addTicket(message.data);
            showNotification(`新取号: ${message.data.ticket_no}`, 'info');
            break;
          case 'call_ticket':
          case 'NEW_CALL':
            updateTicket(message.data.ticket || message.data);
            if (message.data.ticket) {
              setCurrentCalls(prev => {
                const filtered = prev.filter(t => t.id !== message.data.ticket.id);
                return [...filtered, message.data.ticket];
              });
            }
            showNotification(`请${(message.data.ticket || message.data).ticket_no}到${(message.data.ticket || message.data).window_name}办理`, 'info');
            break;
          case 'complete_ticket':
            removeTicket(message.data.id);
            setCurrentCalls(prev => prev.filter(t => t.id !== message.data.id));
            break;
          case 'transfer_ticket':
          case 'TICKET_UPDATE':
            updateTicket(message.data);
            if (message.data.status === '叫号中' || message.data.status === '办理中') {
              setCurrentCalls(prev => {
                const filtered = prev.filter(t => t.id !== message.data.id);
                return [...filtered, message.data];
              });
            } else if (message.data.status === '已取消') {
              removeTicket(message.data.id);
              setCurrentCalls(prev => prev.filter(t => t.id !== message.data.id));
            }
            showNotification(`${message.data.ticket_no}已转至${message.data.window_name || '新窗口'}`, 'info');
            break;
          case 'QUEUE_UPDATE':
            if (message.data.queue) {
              setWaitingList(prev => {
                const otherWindow = prev.filter(t => t.window_id !== message.data.windowId);
                return [...otherWindow, ...message.data.queue];
              });
            }
            break;
          case 'update_status':
          case 'WINDOW_STATUS':
            updateTicket(message.data.ticket || message.data);
            break;
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected, retrying in 3 seconds...');
      setWsConnected(false);
      setTimeout(connect, 3000);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    wsRef.current = ws;
  }, [setWsConnected, addTicket, updateTicket, removeTicket, showNotification]);

  useEffect(() => {
    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  const sendMessage = useCallback((type: string, data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, data }));
    }
  }, []);

  return { sendMessage };
}
