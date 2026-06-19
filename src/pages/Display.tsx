import { useState, useEffect } from 'react';
import { Volume2, Users, Clock } from 'lucide-react';
import { callAPI, windowsAPI, ticketsAPI } from '../lib/api';
import { useStore } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Ticket, Window } from '../../shared';

export function Display() {
  const [currentCalls, setCurrentCalls] = useState<Ticket[]>([]);
  const [windows, setWindows] = useState<Window[]>([]);
  const [waitingCount, setWaitingCount] = useState(0);
  const { currentCalls: storeCurrentCalls, waitingList } = useStore();
  useWebSocket();

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (storeCurrentCalls.length > 0) {
      setCurrentCalls(storeCurrentCalls);
    }
  }, [storeCurrentCalls]);

  useEffect(() => {
    setWaitingCount(waitingList.length);
  }, [waitingList]);

  const loadData = async () => {
    try {
      const [calls, wins, waiting] = await Promise.all([
        callAPI.getCurrentCall(),
        windowsAPI.getAll(),
        ticketsAPI.getWaitingList(),
      ]);
      setCurrentCalls(calls);
      setWindows(wins);
      setWaitingCount(waiting.length);
    } catch (error) {
      console.error('Failed to load display data:', error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case '空闲':
        return 'bg-green-500';
      case '办理中':
        return 'bg-blue-500';
      case '叫号中':
        return 'bg-yellow-500';
      case '暂停':
        return 'bg-gray-500';
      case '休息':
        return 'bg-orange-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-800 to-blue-950 rounded-2xl p-8 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2">政务服务大厅</h1>
            <p className="text-blue-200 text-xl">实时叫号显示屏</p>
          </div>
          <div className="text-right">
            <div className="text-6xl font-bold font-mono">
              {new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="text-blue-200 mt-2">
              {new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
              <Users className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">当前等待人数</p>
              <p className="text-3xl font-bold text-gray-800">{waitingCount}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Volume2 className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">正在叫号</p>
              <p className="text-3xl font-bold text-gray-800">{currentCalls.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
              <Clock className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">开放窗口</p>
              <p className="text-3xl font-bold text-gray-800">
                {windows.filter(w => w.status !== '暂停' && w.status !== '休息').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl p-6 shadow-sm">
        <h2 className="text-xl font-bold text-gray-800 mb-6">当前叫号</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {windows.map((window) => {
            const currentCall = currentCalls.find(c => c.window_id === window.id);
            return (
              <div
                key={window.id}
                className={`rounded-xl p-6 border-2 transition-all ${
                  currentCall
                    ? 'border-blue-500 bg-gradient-to-br from-blue-50 to-white'
                    : 'border-gray-200 bg-gray-50'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-gray-800">{window.name}</h3>
                  <span className={`w-3 h-3 rounded-full ${getStatusColor(window.status)}`} />
                </div>

                {currentCall ? (
                  <div className="text-center">
                    <div className="text-xs text-gray-500 mb-1">请</div>
                    <div className="text-5xl font-bold text-blue-600 mb-2 animate-pulse">
                      {currentCall.ticket_no}
                    </div>
                    <div className="text-sm text-gray-600">
                      {currentCall.citizen_name}
                    </div>
                    <div className="text-xs text-gray-400 mt-2">
                      {currentCall.service_name}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <div className={`text-lg font-medium ${
                      window.status === '空闲' ? 'text-green-600' :
                      window.status === '暂停' ? 'text-gray-400' :
                      'text-orange-600'
                    }`}>
                      {window.status === '空闲' ? '空闲中' :
                       window.status === '暂停' ? '暂停服务' :
                       window.status === '休息' ? '休息中' : '办理中'}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6">
        <div className="flex items-start space-x-4">
          <Volume2 className="w-6 h-6 text-yellow-600 flex-shrink-0 mt-1" />
          <div>
            <h3 className="font-medium text-yellow-800">温馨提示</h3>
            <p className="text-yellow-700 text-sm mt-1">
              请叫到号的市民携带好相关材料，尽快前往对应窗口办理业务。过号需重新取号。
              如有疑问，请咨询大厅导办人员。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
