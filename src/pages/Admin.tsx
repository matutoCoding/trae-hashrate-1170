import { useState, useEffect } from 'react';
import { Users, Monitor, Settings, BarChart3, Calendar, Plus, Edit2, Trash2, RefreshCw, Building2, Clock, CheckCircle2, Search, XCircle, FileText, Eye } from 'lucide-react';
import { windowsAPI, statisticsAPI, schedulesAPI, servicesAPI, ticketsAPI } from '../lib/api';
import { useStore } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Window, WindowLoad, DailyStats, WindowStats, LoadBalanceStats, Schedule, Service, Ticket, MaterialCheck } from '../../shared';

type TabType = 'overview' | 'windows' | 'schedules' | 'statistics' | 'tickets';

export function Admin() {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [windows, setWindows] = useState<Window[]>([]);
  const [windowLoads, setWindowLoads] = useState<WindowLoad[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStats | null>(null);
  const [windowStats, setWindowStats] = useState<WindowStats[]>([]);
  const [loadBalanceStats, setLoadBalanceStats] = useState<LoadBalanceStats | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(false);
  const [showWindowModal, setShowWindowModal] = useState(false);
  const [editingWindow, setEditingWindow] = useState<Window | null>(null);
  const [windowForm, setWindowForm] = useState({
    name: '',
    number: '',
    type: '综合窗口',
    serviceIds: [] as number[],
    status: '空闲',
  });
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    windowId: 0,
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00:00',
    endTime: '12:00:00',
    type: '工作' as '工作' | '休息' | '加班',
  });
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchedTickets, setSearchedTickets] = useState<Array<Ticket & { material_check?: MaterialCheck | null }>>([]);
  const [searching, setSearching] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<(Ticket & { material_check?: MaterialCheck | null }) | null>(null);
  const [showTicketDetail, setShowTicketDetail] = useState(false);

  const { showNotification } = useStore();
  useWebSocket();

  useEffect(() => {
    loadAllData();
  }, [activeTab]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [wins, loads, svcs] = await Promise.all([
        windowsAPI.getAll(),
        windowsAPI.getLoad(),
        servicesAPI.getAll(),
      ]);
      setWindows(wins);
      setWindowLoads(loads);
      setServices(svcs);

      if (activeTab === 'overview' || activeTab === 'statistics') {
        const [daily, winStats, lbStats] = await Promise.all([
          statisticsAPI.getDaily(),
          statisticsAPI.getWindows(),
          statisticsAPI.getLoadBalance(),
        ]);
        setDailyStats(daily);
        setWindowStats(winStats);
        setLoadBalanceStats(lbStats);
      }

      if (activeTab === 'schedules') {
        const scheds = await schedulesAPI.getAll();
        setSchedules(scheds);
      }
    } catch (error) {
      console.error('Failed to load admin data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveWindow = async () => {
    if (!windowForm.name || !windowForm.number) {
      showNotification('请填写完整信息', 'error');
      return;
    }

    if (!windowForm.serviceIds || windowForm.serviceIds.length === 0) {
      if (!confirm('您还没有勾选任何可办业务，确定要保存吗？\n\n未配置业务的窗口无法接收取号。')) {
        return;
      }
    }

    setLoading(true);
    try {
      if (editingWindow) {
        await windowsAPI.update(editingWindow.id, windowForm);
        showNotification('窗口更新成功', 'success');
      } else {
        await windowsAPI.create(windowForm);
        showNotification('窗口创建成功', 'success');
      }
      setShowWindowModal(false);
      setEditingWindow(null);
      resetWindowForm();
      loadAllData();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '操作失败，请重试', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteWindow = async (id: number) => {
    if (!confirm('确定要停用此窗口吗？')) return;
    try {
      await windowsAPI.deactivate(id);
      showNotification('窗口已停用', 'success');
      loadAllData();
    } catch (error) {
      showNotification('操作失败', 'error');
    }
  };

  const handleEditWindow = (window: Window) => {
    setEditingWindow(window);
    setWindowForm({
      name: window.name,
      number: window.number,
      type: window.type,
      serviceIds: window.service_ids || [],
      status: window.status,
    });
    setShowWindowModal(true);
  };

  const resetWindowForm = () => {
    setWindowForm({
      name: '',
      number: '',
      type: '综合窗口',
      serviceIds: [],
      status: '空闲',
    });
  };

  const handleSaveSchedule = async () => {
    if (!scheduleForm.windowId || !scheduleForm.date) {
      showNotification('请填写完整信息', 'error');
      return;
    }

    setLoading(true);
    try {
      await schedulesAPI.create(scheduleForm);
      showNotification('排期创建成功', 'success');
      setShowScheduleModal(false);
      loadAllData();
    } catch (error) {
      showNotification('操作失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchTickets = async () => {
    if (!searchKeyword.trim()) {
      showNotification('请输入搜索关键词', 'error');
      return;
    }
    setSearching(true);
    try {
      const result = await ticketsAPI.search(searchKeyword.trim());
      setSearchedTickets(result);
      if (result.length === 0) {
        showNotification('未找到匹配的取号记录', 'info');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '搜索失败', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleCancelTicket = async (ticket: Ticket) => {
    const reason = prompt('请输入取消原因（可选）：');
    if (reason === null) return;
    if (!confirm(`确定要取消号码 ${ticket.ticket_no} 吗？`)) return;

    try {
      await ticketsAPI.cancel(ticket.id, reason || undefined);
      showNotification('号码已取消', 'success');
      setSelectedTicket(null);
      setShowTicketDetail(false);
      handleSearchTickets();
      loadAllData();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '取消失败', 'error');
    }
  };

  const handleViewTicketDetail = (ticket: Ticket & { material_check?: MaterialCheck | null }) => {
    setSelectedTicket(ticket);
    setShowTicketDetail(true);
  };

  const handleDeleteSchedule = async (id: number) => {
    if (!confirm('确定要删除此排期吗？')) return;
    try {
      await schedulesAPI.delete(id);
      showNotification('排期已删除', 'success');
      loadAllData();
    } catch (error) {
      showNotification('操作失败', 'error');
    }
  };

  const tabs = [
    { id: 'overview' as TabType, label: '总览', icon: Monitor },
    { id: 'windows' as TabType, label: '窗口管理', icon: Building2 },
    { id: 'schedules' as TabType, label: '排期管理', icon: Calendar },
    { id: 'tickets' as TabType, label: '号码查询', icon: Search },
    { id: 'statistics' as TabType, label: '数据统计', icon: BarChart3 },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case '空闲':
        return 'bg-green-100 text-green-700';
      case '办理中':
        return 'bg-blue-100 text-blue-700';
      case '叫号中':
        return 'bg-yellow-100 text-yellow-700';
      case '暂停':
        return 'bg-gray-100 text-gray-700';
      case '休息':
        return 'bg-orange-100 text-orange-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getLoadColor = (load: number) => {
    if (load < 30) return 'bg-green-500';
    if (load < 70) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-700 to-blue-900 rounded-2xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">管理后台</h1>
            <p className="text-blue-200 mt-1">窗口管理、排期设置、数据统计</p>
          </div>
          <button
            onClick={loadAllData}
            className="flex items-center space-x-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
          >
            <RefreshCw className="w-5 h-5" />
            <span>刷新数据</span>
          </button>
        </div>
      </div>

      <div className="flex space-x-1 bg-white rounded-xl p-1 shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center space-x-2 px-4 py-3 rounded-lg transition-all ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="font-medium">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Users className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-gray-500 text-sm">今日取号</p>
                  <p className="text-3xl font-bold text-gray-800">{dailyStats?.total_tickets || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <p className="text-gray-500 text-sm">已完成</p>
                  <p className="text-3xl font-bold text-gray-800">{dailyStats?.completed_tickets || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                  <Clock className="w-6 h-6 text-yellow-600" />
                </div>
                <div>
                  <p className="text-gray-500 text-sm">平均等待(分钟)</p>
                  <p className="text-3xl font-bold text-gray-800">{dailyStats?.avg_waiting_time || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                  <Settings className="w-6 h-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-gray-500 text-sm">均衡度评分</p>
                  <p className="text-3xl font-bold text-gray-800">{Math.max(0, Math.min(100, Number(loadBalanceStats?.balance_score) || 0))}%</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-800 mb-4">窗口负载情况</h3>
            <div className="space-y-4">
              {windowLoads.map((load) => {
                const pct = Math.max(0, Math.min(100, Number(load.load_percentage) || 0));
                const wait = Number(load.waiting_count) || 0;
                return (
                  <div key={load.window_id} className="flex items-center space-x-4">
                    <div className="w-32 font-medium text-gray-700">{load.window_name}</div>
                    <div className="flex-1">
                      <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${getLoadColor(pct)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <div className="w-24 text-right">
                      <span className="font-medium text-gray-800">{wait}人等待</span>
                      <span className="text-gray-400 text-sm ml-2">({Math.round(pct)}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {dailyStats?.service_distribution && dailyStats.service_distribution.length > 0 && (
            <div className="bg-white rounded-xl p-6 shadow-sm">
              <h3 className="text-lg font-bold text-gray-800 mb-4">业务分布</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {dailyStats.service_distribution.map((item) => (
                  <div key={item.service_id} className="p-4 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-500 truncate">{item.service_name}</p>
                    <p className="text-2xl font-bold text-gray-800 mt-1">{item.count}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'windows' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-gray-800">窗口列表</h2>
            <button
              onClick={() => {
                setEditingWindow(null);
                resetWindowForm();
                setShowWindowModal(true);
              }}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-5 h-5" />
              <span>新增窗口</span>
            </button>
          </div>

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">窗口编号</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">窗口名称</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">可办业务</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {windows.map((window) => (
                  <tr key={window.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-800">{window.number}</td>
                    <td className="px-6 py-4 text-gray-800">{window.name}</td>
                    <td className="px-6 py-4 text-gray-600">{window.type}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(window.status)}`}>
                        {window.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600 text-sm">
                      {window.service_names?.join('、') || '-'}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleEditWindow(window)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteWindow(window.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'schedules' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-gray-800">排期列表</h2>
            <button
              onClick={() => setShowScheduleModal(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-5 h-5" />
              <span>新增排期</span>
            </button>
          </div>

          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">窗口</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">日期</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">开始时间</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">结束时间</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {schedules.map((schedule) => (
                  <tr key={schedule.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-800">{schedule.window_name}</td>
                    <td className="px-6 py-4 text-gray-600">{schedule.date}</td>
                    <td className="px-6 py-4 text-gray-600">{schedule.start_time}</td>
                    <td className="px-6 py-4 text-gray-600">{schedule.end_time}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                        schedule.type === '工作' ? 'bg-green-100 text-green-700' :
                        schedule.type === '休息' ? 'bg-orange-100 text-orange-700' :
                        'bg-blue-100 text-blue-700'
                      }`}>
                        {schedule.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleDeleteSchedule(schedule.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'tickets' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-800 mb-4">号码查询</h2>
            <p className="text-gray-500 text-sm mb-4">
              支持按号码、身份证号、姓名搜索取号记录，可查看当前状态、所属窗口和材料预审情况
            </p>
            <div className="flex space-x-3 mb-6">
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchTickets()}
                placeholder="输入号码、身份证号或姓名搜索..."
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <button
                onClick={handleSearchTickets}
                disabled={searching}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center space-x-2"
              >
                <Search className="w-5 h-5" />
                <span>{searching ? '搜索中...' : '搜索'}</span>
              </button>
            </div>

            {searchedTickets.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-medium text-gray-600">号码</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">业务类型</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">申请人</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">窗口</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">状态</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">材料预审</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">取号时间</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {searchedTickets.map((ticket) => (
                      <tr key={ticket.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 font-medium text-gray-800">{ticket.ticket_no}</td>
                        <td className="py-3 px-4 text-gray-600">{ticket.service_name || '-'}</td>
                        <td className="py-3 px-4 text-gray-600">{ticket.citizen_name}</td>
                        <td className="py-3 px-4 text-gray-600">
                          {ticket.window_number ? `${ticket.window_number}号 ${ticket.window_name || ''}` : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            ticket.status === '已完成' ? 'bg-green-100 text-green-700' :
                            ticket.status === '办理中' ? 'bg-blue-100 text-blue-700' :
                            ticket.status === '叫号中' ? 'bg-yellow-100 text-yellow-700' :
                            ticket.status === '已取消' ? 'bg-gray-100 text-gray-500' :
                            'bg-indigo-100 text-indigo-700'
                          }`}>
                            {ticket.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-gray-600">
                          {ticket.material_check ? (
                            <span className={ticket.material_check.is_complete ? 'text-green-600' : 'text-amber-600'}>
                              {ticket.material_check.is_complete ? '材料齐全' : '材料不齐'}
                            </span>
                          ) : (
                            <span className="text-gray-400">未登记</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-gray-500 text-sm">
                          {ticket.created_at ? new Date(ticket.created_at).toLocaleString('zh-CN') : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleViewTicketDetail(ticket)}
                              className="p-1 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                              title="查看详情"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {(ticket.status === '等待中' || ticket.status === '叫号中' || ticket.status === '办理中') && (
                              <button
                                onClick={() => handleCancelTicket(ticket)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                                title="取消号码"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!searching && searchedTickets.length === 0 && searchKeyword && (
              <div className="text-center py-12 text-gray-400">
                <Search className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>未找到匹配的取号记录</p>
              </div>
            )}

            {!searchKeyword && searchedTickets.length === 0 && (
              <div className="text-center py-12 text-gray-400">
                <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>请输入关键词搜索取号记录</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'statistics' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-800 mb-4">负载均衡统计</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="text-center">
                <p className="text-sm text-gray-500">统计周期</p>
                <p className="text-lg font-bold text-gray-800">{loadBalanceStats?.period || '-'}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-gray-500">平均窗口负载</p>
                <p className="text-2xl font-bold text-gray-800">{Number(loadBalanceStats?.avg_window_load) || 0}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-gray-500">负载标准差</p>
                <p className="text-2xl font-bold text-gray-800">{Number(loadBalanceStats?.load_std_dev) || 0}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-gray-500">最高/最低负载窗口</p>
                <p className="text-lg font-bold text-gray-800">
                  {loadBalanceStats?.max_load_window || '-'} / {loadBalanceStats?.min_load_window || '-'}
                </p>
              </div>
              <div className="text-center">
                {(() => {
                  const bs = Math.max(0, Math.min(100, Number(loadBalanceStats?.balance_score) || 0));
                  return (
                    <>
                      <p className="text-sm text-gray-500">均衡度评分</p>
                      <p className={`text-2xl font-bold ${
                        bs >= 80 ? 'text-green-600' :
                        bs >= 60 ? 'text-yellow-600' :
                        'text-red-600'
                      }`}>
                        {bs}%
                      </p>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-800 mb-4">窗口效率统计</h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">窗口</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">办理量</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">平均办理时长(分钟)</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">利用率(%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {windowStats.map((stat) => {
                    const ur = Math.max(0, Math.min(100, Number(stat.utilization_rate) || 0));
                    const tp = Number(stat.total_processed) || 0;
                    const apt = Number(stat.avg_processing_time) || 0;
                    return (
                      <tr key={stat.window_id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-800">{stat.window_name}</td>
                        <td className="px-4 py-3 text-gray-600">{tp}</td>
                        <td className="px-4 py-3 text-gray-600">{apt}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center space-x-2">
                            <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  ur >= 80 ? 'bg-green-500' :
                                  ur >= 50 ? 'bg-yellow-500' :
                                  'bg-red-500'
                                }`}
                                style={{ width: `${ur}%` }}
                              />
                            </div>
                            <span className="text-sm text-gray-600">{ur}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showWindowModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg">
            <h3 className="text-xl font-bold text-gray-800 mb-4">
              {editingWindow ? '编辑窗口' : '新增窗口'}
            </h3>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">窗口编号</label>
                <input
                  type="text"
                  value={windowForm.number}
                  onChange={(e) => setWindowForm({ ...windowForm, number: e.target.value })}
                  placeholder="如：A01"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">窗口名称</label>
                <input
                  type="text"
                  value={windowForm.name}
                  onChange={(e) => setWindowForm({ ...windowForm, name: e.target.value })}
                  placeholder="如：综合窗口1"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">窗口类型</label>
                <select
                  value={windowForm.type}
                  onChange={(e) => setWindowForm({ ...windowForm, type: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                >
                  <option value="综合窗口">综合窗口</option>
                  <option value="专项窗口">专项窗口</option>
                  <option value="绿色通道">绿色通道</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">可办业务</label>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {services.map((service) => (
                    <label key={service.id} className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={windowForm.serviceIds.includes(service.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setWindowForm({
                              ...windowForm,
                              serviceIds: [...windowForm.serviceIds, service.id],
                            });
                          } else {
                            setWindowForm({
                              ...windowForm,
                              serviceIds: windowForm.serviceIds.filter((id) => id !== service.id),
                            });
                          }
                        }}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span className="text-gray-700">{service.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">状态</label>
                <select
                  value={windowForm.status}
                  onChange={(e) => setWindowForm({ ...windowForm, status: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                >
                  <option value="空闲">空闲</option>
                  <option value="暂停">暂停</option>
                  <option value="休息">休息</option>
                </select>
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowWindowModal(false);
                  setEditingWindow(null);
                }}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleSaveWindow}
                disabled={loading || !windowForm.name || !windowForm.number}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showScheduleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg">
            <h3 className="text-xl font-bold text-gray-800 mb-4">新增排期</h3>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">窗口</label>
                <select
                  value={scheduleForm.windowId}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, windowId: Number(e.target.value) })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                >
                  <option value={0}>请选择窗口</option>
                  {windows.map((win) => (
                    <option key={win.id} value={win.id}>{win.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">日期</label>
                <input
                  type="date"
                  value={scheduleForm.date}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">开始时间</label>
                  <input
                    type="time"
                    value={scheduleForm.startTime.substring(0, 5)}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, startTime: `${e.target.value}:00` })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">结束时间</label>
                  <input
                    type="time"
                    value={scheduleForm.endTime.substring(0, 5)}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, endTime: `${e.target.value}:00` })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">类型</label>
                <select
                  value={scheduleForm.type}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value as '工作' | '休息' | '加班' })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                >
                  <option value="工作">工作</option>
                  <option value="休息">休息</option>
                  <option value="加班">加班</option>
                </select>
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => setShowScheduleModal(false)}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleSaveSchedule}
                disabled={loading || !scheduleForm.windowId}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTicketDetail && selectedTicket && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-gray-800">号码详情</h3>
              <button
                onClick={() => setShowTicketDetail(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="text-center bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-6">
                <div className="text-sm text-gray-500 mb-1">取号号码</div>
                <div className="text-4xl font-bold text-blue-600 tracking-wider">{selectedTicket.ticket_no}</div>
                <div className="mt-2">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    selectedTicket.status === '已完成' ? 'bg-green-100 text-green-700' :
                    selectedTicket.status === '办理中' ? 'bg-blue-100 text-blue-700' :
                    selectedTicket.status === '叫号中' ? 'bg-yellow-100 text-yellow-700' :
                    selectedTicket.status === '已取消' ? 'bg-gray-100 text-gray-500' :
                    'bg-indigo-100 text-indigo-700'
                  }`}>
                    {selectedTicket.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500 mb-1">业务类型</p>
                  <p className="font-medium text-gray-800">{selectedTicket.service_name || '-'}</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1">申请人</p>
                  <p className="font-medium text-gray-800">{selectedTicket.citizen_name}</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1">身份证号</p>
                  <p className="font-medium text-gray-800">{selectedTicket.id_card || '-'}</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1">所属窗口</p>
                  <p className="font-medium text-gray-800">
                    {selectedTicket.window_number ? `${selectedTicket.window_number}号 ${selectedTicket.window_name || ''}` : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1">排队位置</p>
                  <p className="font-medium text-gray-800">第 {selectedTicket.queue_position || '-'} 位</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1">取号时间</p>
                  <p className="font-medium text-gray-800">
                    {selectedTicket.created_at ? new Date(selectedTicket.created_at).toLocaleString('zh-CN') : '-'}
                  </p>
                </div>
                {selectedTicket.called_at && (
                  <div>
                    <p className="text-gray-500 mb-1">叫号时间</p>
                    <p className="font-medium text-gray-800">{new Date(selectedTicket.called_at).toLocaleString('zh-CN')}</p>
                  </div>
                )}
                {selectedTicket.completed_at && (
                  <div>
                    <p className="text-gray-500 mb-1">完成时间</p>
                    <p className="font-medium text-gray-800">{new Date(selectedTicket.completed_at).toLocaleString('zh-CN')}</p>
                  </div>
                )}
              </div>

              <div className="border-t border-gray-100 pt-4">
                <h4 className="font-medium text-gray-800 mb-3 flex items-center">
                  <FileText className="w-4 h-4 mr-2" />
                  材料预审情况
                </h4>
                {selectedTicket.material_check ? (
                  <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500">材料状态</span>
                      <span className={`font-medium ${selectedTicket.material_check.is_complete ? 'text-green-600' : 'text-amber-600'}`}>
                        {selectedTicket.material_check.is_complete ? '材料齐全' : '材料不齐'}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">提交材料：</span>
                      <span className="text-gray-800">{selectedTicket.material_check.materials}</span>
                    </div>
                    {selectedTicket.material_check.remark && (
                      <div>
                        <span className="text-gray-500">备注：</span>
                        <span className="text-gray-800">{selectedTicket.material_check.remark}</span>
                      </div>
                    )}
                    <div className="text-xs text-gray-400">
                      登记时间：{selectedTicket.material_check.created_at ? new Date(selectedTicket.material_check.created_at).toLocaleString('zh-CN') : '-'}
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-400 text-sm bg-gray-50 rounded-lg p-4">暂无材料预审记录</p>
                )}
              </div>

              {selectedTicket.remark && (
                <div className="border-t border-gray-100 pt-4">
                  <h4 className="font-medium text-gray-800 mb-2">备注</h4>
                  <p className="text-gray-600 text-sm">{selectedTicket.remark}</p>
                </div>
              )}
            </div>
            <div className="p-6 border-t border-gray-100 flex space-x-3">
              <button
                onClick={() => setShowTicketDetail(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                关闭
              </button>
              {(selectedTicket.status === '等待中' || selectedTicket.status === '叫号中' || selectedTicket.status === '办理中') && (
                <button
                  onClick={() => handleCancelTicket(selectedTicket)}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center justify-center space-x-1"
                >
                  <XCircle className="w-4 h-4" />
                  <span>取消号码</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


