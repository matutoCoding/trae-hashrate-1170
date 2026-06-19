import { useState, useEffect } from 'react';
import { Play, CheckCircle, RefreshCw, Pause, PlayCircle, FileText, Users, Clock, ArrowRightLeft } from 'lucide-react';
import { callAPI, ticketsAPI, windowsAPI, materialCheckAPI } from '../lib/api';
import { useStore } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Ticket, Window } from '../../shared';

export function Staff() {
  const { user, showNotification, currentCalls, waitingList, updateTicket, removeTicket } = useStore();
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [windowWaitingList, setWindowWaitingList] = useState<Ticket[]>([]);
  const [windows, setWindows] = useState<Window[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferToWindowId, setTransferToWindowId] = useState<number | null>(null);
  const [showMaterialCheck, setShowMaterialCheck] = useState(false);
  const [materials, setMaterials] = useState('');
  const [isMaterialComplete, setIsMaterialComplete] = useState(true);
  const [materialRemark, setMaterialRemark] = useState('');
  const [loading, setLoading] = useState(false);

  useWebSocket();

  const windowId = user?.window_id;

  useEffect(() => {
    if (windowId) {
      loadData();
    }
  }, [windowId]);

  useEffect(() => {
    if (windowId && currentCalls.length > 0) {
      const myCurrent = currentCalls.find(c => c.window_id === windowId);
      if (myCurrent) {
        setCurrentTicket(myCurrent);
      }
    }
  }, [currentCalls, windowId]);

  useEffect(() => {
    if (windowId) {
      const myWaiting = waitingList.filter(t => t.window_id === windowId);
      setWindowWaitingList(myWaiting);
    }
  }, [waitingList, windowId]);

  const loadData = async () => {
    if (!windowId) return;
    try {
      const [wins, waiting, calls] = await Promise.all([
        windowsAPI.getAll(),
        ticketsAPI.getByWindow(windowId, '等待中'),
        callAPI.getCurrentCall(),
      ]);
      setWindows(wins.filter(w => w.id !== windowId && w.status !== '暂停' && w.status !== '休息'));
      setWindowWaitingList(waiting);

      const myCurrent = calls.find(c => c.window_id === windowId);
      if (myCurrent) {
        setCurrentTicket(myCurrent);
      } else {
        setCurrentTicket(null);
      }
    } catch (error) {
      console.error('Failed to load staff data:', error);
    }
  };

  const handleCallNext = async () => {
    if (!windowId || loading) return;
    setLoading(true);
    try {
      const ticket = await callAPI.next(windowId);
      setCurrentTicket(ticket);
      updateTicket(ticket);
      showNotification(`已叫号：${ticket.ticket_no}`, 'success');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '叫号失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async () => {
    if (!windowId || !currentTicket || loading) return;
    setLoading(true);
    try {
      await callAPI.complete(windowId, currentTicket.id);
      removeTicket(currentTicket.id);
      setCurrentTicket(null);
      showNotification('业务办理完成', 'success');
    } catch (error) {
      showNotification('操作失败，请重试', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRecall = async () => {
    if (!windowId || !currentTicket || loading) return;
    setLoading(true);
    try {
      const ticket = await callAPI.recall(windowId);
      setCurrentTicket(ticket);
      updateTicket(ticket);
      showNotification(`已重呼：${ticket.ticket_no}`, 'info');
    } catch (error) {
      showNotification('重呼失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePause = async () => {
    if (!windowId || loading) return;
    setLoading(true);
    try {
      if (isPaused) {
        await callAPI.resume(windowId);
        setIsPaused(false);
        showNotification('窗口已恢复服务', 'success');
      } else {
        await callAPI.pause(windowId);
        setIsPaused(true);
        showNotification('窗口已暂停服务', 'info');
      }
    } catch (error) {
      showNotification('操作失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTransfer = async () => {
    if (!windowId || !currentTicket || !transferToWindowId || loading) return;
    setLoading(true);
    try {
      const success = await callAPI.transfer(currentTicket.id, windowId, transferToWindowId);
      const targetWindow = windows.find(w => w.id === transferToWindowId);

      if (success) {
        const targetIsBusy = windows.find(w => w.id === transferToWindowId && (w.status === '办理中' || w.status === '叫号中'));

        showNotification(
          `转办成功！号码 ${currentTicket.ticket_no} 已转至 ${targetWindow?.name || '目标窗口'}\n` +
          (targetIsBusy ? '目标窗口正忙，已进入等待队列' : '目标窗口空闲，立即办理'),
          'success'
        );

        setCurrentTicket(null);
        setShowTransferModal(false);
        setTransferToWindowId(null);
        removeTicket(currentTicket.id);

        setTimeout(async () => {
          await loadData();
        }, 300);
      } else {
        showNotification('转办失败，请重试', 'error');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '转办失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleMaterialCheck = async () => {
    if (!currentTicket || loading) return;
    setLoading(true);
    try {
      await materialCheckAPI.create({
        ticketId: currentTicket.id,
        materials,
        isComplete: isMaterialComplete,
        remark: materialRemark,
      });
      showNotification('材料预审已登记', 'success');
      setShowMaterialCheck(false);
      setMaterials('');
      setMaterialRemark('');
      setIsMaterialComplete(true);
    } catch (error) {
      showNotification('登记失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 rounded-2xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">工作人员工作台</h1>
            <p className="text-blue-200 mt-1">
              {user?.username} | {windows.find(w => w.id === windowId)?.name || '综合窗口'}
            </p>
          </div>
          <button
            onClick={handlePause}
            disabled={loading}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
              isPaused
                ? 'bg-green-500 hover:bg-green-600'
                : 'bg-yellow-500 hover:bg-yellow-600'
            }`}
          >
            {isPaused ? (
              <>
                <PlayCircle className="w-5 h-5" />
                <span>恢复服务</span>
              </>
            ) : (
              <>
                <Pause className="w-5 h-5" />
                <span>暂停服务</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-800 mb-4">当前办理</h2>

            {currentTicket ? (
              <div className="border-2 border-blue-200 rounded-xl p-6 bg-blue-50">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-6xl font-bold text-blue-600">{currentTicket.ticket_no}</span>
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                    {currentTicket.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <p className="text-sm text-gray-500">姓名</p>
                    <p className="font-medium text-gray-800">{currentTicket.citizen_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">身份证号</p>
                    <p className="font-medium text-gray-800">{currentTicket.id_card}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">业务类型</p>
                    <p className="font-medium text-gray-800">{currentTicket.service_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">取号时间</p>
                    <p className="font-medium text-gray-800">
                      {new Date(currentTicket.created_at).toLocaleTimeString('zh-CN')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={handleMaterialCheck}
                    className="flex items-center space-x-2 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors"
                  >
                    <FileText className="w-5 h-5" />
                    <span>材料预审</span>
                  </button>

                  <button
                    onClick={handleRecall}
                    disabled={loading}
                    className="flex items-center space-x-2 px-4 py-2 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 transition-colors"
                  >
                    <RefreshCw className="w-5 h-5" />
                    <span>重呼</span>
                  </button>

                  <button
                    onClick={() => setShowTransferModal(true)}
                    className="flex items-center space-x-2 px-4 py-2 bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 transition-colors"
                  >
                    <ArrowRightLeft className="w-5 h-5" />
                    <span>转办</span>
                  </button>

                  <button
                    onClick={handleComplete}
                    disabled={loading}
                    className="flex items-center space-x-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                  >
                    <CheckCircle className="w-5 h-5" />
                    <span>办理完成</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Users className="w-10 h-10 text-gray-400" />
                </div>
                <p className="text-gray-500 mb-6">暂无正在办理的业务</p>
                <button
                  onClick={handleCallNext}
                  disabled={loading || isPaused}
                  className="flex items-center space-x-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors mx-auto"
                >
                  <Play className="w-5 h-5" />
                  <span>叫下一位</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">等待列表</h2>
              <span className="text-sm text-gray-500">共 {windowWaitingList.length} 人等待</span>
            </div>

            {windowWaitingList.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <Clock className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>暂无等待人员</p>
              </div>
            ) : (
              <div className="space-y-3">
                {windowWaitingList.map((ticket, index) => (
                  <div
                    key={ticket.id}
                    className={`flex items-center justify-between p-4 rounded-lg ${
                      index === 0 ? 'bg-blue-50 border border-blue-200' : 'bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center space-x-4">
                      <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                        index === 0 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-bold text-gray-800">{ticket.ticket_no}</p>
                        <p className="text-sm text-gray-500">{ticket.citizen_name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">{ticket.service_name}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(ticket.created_at).toLocaleTimeString('zh-CN')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h3 className="font-bold text-gray-800 mb-4">快捷操作</h3>
            <div className="space-y-3">
              <button
                onClick={handleCallNext}
                disabled={loading || isPaused || !!currentTicket}
                className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                <Play className="w-5 h-5" />
                <span>叫下一位</span>
              </button>

              <button
                onClick={loadData}
                className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                <RefreshCw className="w-5 h-5" />
                <span>刷新数据</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h3 className="font-bold text-gray-800 mb-4">窗口状态</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">服务状态</span>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                  isPaused
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-green-100 text-green-700'
                }`}>
                  {isPaused ? '暂停服务' : '正常服务'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">当前等待</span>
                <span className="font-bold text-gray-800">{windowWaitingList.length} 人</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">已叫号</span>
                <span className="font-bold text-gray-800">{currentTicket ? '是' : '否'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showTransferModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-xl font-bold text-gray-800 mb-4">转办业务</h3>
            <p className="text-gray-600 mb-4">
              选择要转办的目标窗口：
            </p>

            <div className="space-y-2 mb-6">
              {windows.map((win) => {
                const isIdle = win.status === '空闲';
                return (
                  <button
                    key={win.id}
                    onClick={() => setTransferToWindowId(win.id)}
                    className={`w-full p-3 rounded-lg border-2 text-left transition-all ${
                      transferToWindowId === win.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-medium text-gray-800">{win.name}</p>
                        <p className="text-sm text-gray-500">{win.type}</p>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        isIdle ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {isIdle ? '空闲' : '办理中'}
                      </span>
                    </div>
                    {!isIdle && (
                      <p className="text-xs text-gray-400 mt-1">转办后将进入等待队列</p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowTransferModal(false);
                  setTransferToWindowId(null);
                }}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleTransfer}
                disabled={!transferToWindowId || loading}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                确认转办
              </button>
            </div>
          </div>
        </div>
      )}

      {showMaterialCheck && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-xl font-bold text-gray-800 mb-4">材料预审登记</h3>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  提交材料清单
                </label>
                <textarea
                  value={materials}
                  onChange={(e) => setMaterials(e.target.value)}
                  placeholder="请列出已提交的材料，用逗号分隔"
                  rows={3}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  材料是否齐全
                </label>
                <div className="flex space-x-4">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={isMaterialComplete}
                      onChange={() => setIsMaterialComplete(true)}
                      className="w-4 h-4 text-blue-600"
                    />
                    <span>齐全</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={!isMaterialComplete}
                      onChange={() => setIsMaterialComplete(false)}
                      className="w-4 h-4 text-blue-600"
                    />
                    <span>不齐全</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  备注
                </label>
                <input
                  type="text"
                  value={materialRemark}
                  onChange={(e) => setMaterialRemark(e.target.value)}
                  placeholder="如有需要请填写备注信息"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                />
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowMaterialCheck(false);
                  setMaterials('');
                  setMaterialRemark('');
                  setIsMaterialComplete(true);
                }}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleMaterialCheck}
                disabled={!materials || loading}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                确认登记
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
