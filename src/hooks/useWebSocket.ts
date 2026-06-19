import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../store';
import type { Ticket } from '../../shared';

interface WebSocketMessage {
  type: 'new_ticket' | 'call_ticket' | 'complete_ticket' | 'transfer_ticket' | 'update_status';
  data: Ticket;
}

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const { setWsConnected, addTicket, updateTicket, removeTicket, showNotification } = useStore();

  const connect = useCallback(() => {
    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3001/ws';
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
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
            updateTicket(message.data);
            showNotification(`请${message.data.ticket_no}到${message.data.window_name}办理`, 'info');
            break;
          case 'complete_ticket':
            removeTicket(message.data.id);
            break;
          case 'transfer_ticket':
            updateTicket(message.data);
            showNotification(`${message.data.ticket_no}已转至${message.data.window_name}`, 'info');
            break;
          case 'update_status':
            updateTicket(message.data);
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
