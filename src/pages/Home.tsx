import { useState, useEffect } from 'react';
import { Calendar, Clock, User, CreditCard, ChevronRight, CheckCircle, FileText, Search, ArrowLeft } from 'lucide-react';
import { servicesAPI, ticketsAPI } from '../lib/api';
import { useStore } from '../store';
import type { Service, TimeSlot, Ticket } from '../../shared';

export function Home() {
  const [step, setStep] = useState<'select-service' | 'select-time' | 'fill-info' | 'success' | 'query'>('select-service');
  const [services, setServices] = useState<Service[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [citizenName, setCitizenName] = useState('');
  const [idCard, setIdCard] = useState('');
  const [createdTicket, setCreatedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(false);
  const [queryTicketNo, setQueryTicketNo] = useState('');
  const [queryLoading, setQueryLoading] = useState(false);
  const [queriedTicket, setQueriedTicket] = useState<Ticket | null>(null);
  const { showNotification } = useStore();

  useEffect(() => {
    servicesAPI.getAll().then(setServices).catch(console.error);
  }, []);

  useEffect(() => {
    if (selectedService && selectedDate) {
      ticketsAPI.getAvailableSlots(selectedService.id, selectedDate).then(setTimeSlots).catch(console.error);
    }
  }, [selectedService, selectedDate]);

  const handleServiceSelect = (service: Service) => {
    setSelectedService(service);
    setStep('select-time');
  };

  const handleSlotSelect = (slot: TimeSlot) => {
    if (slot.available > 0) {
      setSelectedSlot(slot);
      setStep('fill-info');
    }
  };

  const handleSubmit = async () => {
    if (!selectedService || !selectedSlot || !citizenName || !idCard) {
      showNotification('请填写完整信息', 'error');
      return;
    }

    setLoading(true);
    try {
      const ticket = await ticketsAPI.create({
        serviceId: selectedService.id,
        slotId: selectedSlot.id,
        citizenName,
        idCard,
      });
      setCreatedTicket(ticket);
      setStep('success');
      showNotification('取号成功！', 'success');
      localStorage.setItem('last_ticket_id', String(ticket.id));
    } catch (error) {
      showNotification('取号失败，请重试', 'error');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleQuery = async () => {
    if (!queryTicketNo.trim()) {
      showNotification('请输入取号号码', 'error');
      return;
    }
    setQueryLoading(true);
    try {
      const searchResult = await ticketsAPI.search(queryTicketNo.trim());
      if (searchResult.length === 0) {
        showNotification('未找到该号码的取号记录', 'info');
        setQueriedTicket(null);
      } else {
        const found = searchResult.find(t => t.ticket_no === queryTicketNo.trim()) || searchResult[0];
        const fullTicket = await ticketsAPI.getById(found.id);
        setQueriedTicket(fullTicket);
        setStep('query');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      showNotification(err.response?.data?.error || '查询失败，请重试', 'error');
    } finally {
      setQueryLoading(false);
    }
  };

  const handleRefreshTicket = async (ticketId: number, isQuery = false) => {
    try {
      const fresh = await ticketsAPI.getById(ticketId);
      if (isQuery) {
        setQueriedTicket(fresh);
      } else {
        setCreatedTicket(fresh);
      }
      showNotification('状态已刷新', 'success');
    } catch {
      showNotification('刷新失败', 'error');
    }
  };

  const renderSelectService = () => (
    <div className="space-y-6">
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-gray-800">选择办理业务</h2>
        <p className="text-gray-500 mt-2">请选择您要办理的业务类型</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {services.map((service) => (
          <button
            key={service.id}
            onClick={() => handleServiceSelect(service)}
            className="p-6 bg-white rounded-xl border-2 border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all text-left group"
          >
            <div className="flex items-start justify-between">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-500 transition-colors">
                <FileText className="w-6 h-6 text-blue-600 group-hover:text-white transition-colors" />
              </div>
              <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-blue-500 transition-colors" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-gray-800">{service.name}</h3>
            <p className="mt-2 text-sm text-gray-500 line-clamp-2">{service.description}</p>
            <div className="mt-4 flex items-center text-sm text-gray-400">
              <Clock className="w-4 h-4 mr-1" />
              预计办理时间：{service.average_duration}分钟
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const renderSelectTime = () => {
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return d.toISOString().split('T')[0];
    });

    const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    return (
      <div className="space-y-6">
        <button
          onClick={() => setStep('select-service')}
          className="text-blue-600 hover:text-blue-700 font-medium flex items-center"
        >
          ← 返回选择业务
        </button>

        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">选择办理时间</h2>
          <p className="text-gray-500 mt-2">
            已选择：<span className="text-blue-600 font-medium">{selectedService?.name}</span>
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="flex items-center mb-4">
            <Calendar className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="font-medium text-gray-700">选择日期</h3>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-6">
            {dates.map((date) => {
              const d = new Date(date);
              const dayOfWeek = weekDays[d.getDay()];
              const isToday = date === new Date().toISOString().split('T')[0];
              const isSelected = date === selectedDate;

              return (
                <button
                  key={date}
                  onClick={() => setSelectedDate(date)}
                  className={`p-3 rounded-lg text-center transition-all ${
                    isSelected
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-50 hover:bg-gray-100 text-gray-700'
                  }`}
                >
                  <div className="text-xs mb-1">{isToday ? '今天' : dayOfWeek}</div>
                  <div className="text-lg font-semibold">{d.getDate()}</div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center mb-4">
            <Clock className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="font-medium text-gray-700">选择时段</h3>
          </div>

          {timeSlots.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>暂无可用时段</p>
            </div>
          ) : (
            <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
              {timeSlots.map((slot) => (
                <button
                  key={slot.id}
                  onClick={() => handleSlotSelect(slot)}
                  disabled={slot.available === 0}
                  className={`p-3 rounded-lg text-center transition-all ${
                    slot.available === 0
                      ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
                      : selectedSlot?.id === slot.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-50 hover:bg-blue-50 text-gray-700 hover:border-blue-300 border'
                  }`}
                >
                  <div className="font-medium">{slot.time}</div>
                  <div className={`text-xs mt-1 ${
                    slot.available === 0 ? 'text-gray-400' : slot.available < 3 ? 'text-orange-500' : 'text-green-500'
                  }`}>
                    {slot.available === 0 ? '已满' : `剩余${slot.available}号`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderFillInfo = () => (
    <div className="space-y-6">
      <button
        onClick={() => setStep('select-time')}
        className="text-blue-600 hover:text-blue-700 font-medium flex items-center"
      >
        ← 返回选择时间
      </button>

      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">填写个人信息</h2>
        <p className="text-gray-500 mt-2">请填写您的真实信息以便办理业务</p>
      </div>

      <div className="bg-white rounded-xl p-6 shadow-sm max-w-lg mx-auto">
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              业务类型
            </label>
            <div className="p-3 bg-gray-50 rounded-lg text-gray-600">
              {selectedService?.name}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              办理时间
            </label>
            <div className="p-3 bg-gray-50 rounded-lg text-gray-600">
              {selectedDate} {selectedSlot?.time}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <User className="w-4 h-4 inline mr-1" />
              姓名
            </label>
            <input
              type="text"
              value={citizenName}
              onChange={(e) => setCitizenName(e.target.value)}
              placeholder="请输入您的真实姓名"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <CreditCard className="w-4 h-4 inline mr-1" />
              身份证号
            </label>
            <input
              type="text"
              value={idCard}
              onChange={(e) => setIdCard(e.target.value)}
              placeholder="请输入18位身份证号"
              maxLength={18}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={loading || !citizenName || !idCard}
            className="w-full py-4 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? '提交中...' : '确认取号'}
          </button>
        </div>
      </div>
    </div>
  );

  const renderSuccess = () => (
    <div className="text-center py-12">
      <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
        <CheckCircle className="w-12 h-12 text-green-500" />
      </div>
      <h2 className="text-3xl font-bold text-gray-800 mb-2">取号成功！</h2>
      <p className="text-gray-500 mb-8">请妥善保管您的号码，按时到达窗口办理</p>

      {createdTicket && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-gradient-to-br from-blue-600 to-blue-800 rounded-2xl p-8 text-white shadow-2xl mb-6">
            <div className="text-center">
              <div className="text-blue-200 mb-2">您的号码</div>
              <div className="text-6xl font-bold mb-6 tracking-wider">{createdTicket.ticket_no}</div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">业务类型</p>
                <p className="font-medium text-white">{selectedService?.name}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">办理窗口</p>
                <p className="font-medium text-white">
                  {createdTicket.window_number || '-'} {createdTicket.window_name || ''}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">预约时间</p>
                <p className="font-medium text-white">{selectedDate} {selectedSlot?.time}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">排队位置</p>
                <p className="font-medium text-white">
                  第 {createdTicket.queue_position || 1} 位
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">预计等待</p>
                <p className="font-medium text-white">
                  {(createdTicket as any).estimated_wait_time || 0} 分钟
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">申请人</p>
                <p className="font-medium text-white">{citizenName}</p>
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-left">
            <h3 className="font-bold text-amber-800 mb-3 flex items-center">
              <Clock className="w-5 h-5 mr-2" />
              办理指引
            </h3>
            <ul className="text-amber-700 text-sm space-y-2">
              <li>• 请在预约时间前 <span className="font-medium">15分钟</span> 到达政务大厅</li>
              <li>• 到 <span className="font-medium">{createdTicket.window_number || '指定'}</span> 号窗口等候叫号，留意大屏叫号信息</li>
              <li>• 叫号后请在 <span className="font-medium">3分钟</span> 内到达窗口，过号需重新取号</li>
              <li>• 请携带身份证及相关材料原件办理</li>
              <li>• 当前前方还有 <span className="font-medium">{Math.max(0, (createdTicket.queue_position || 1) - 1)} 人</span> 等待，预计等待约 <span className="font-medium">{(createdTicket as any).estimated_wait_time || 0} 分钟</span></li>
            </ul>
          </div>
        </div>
      )}

      <div className="mt-8 flex justify-center space-x-4">
        <button
          onClick={() => {
            if (createdTicket) {
              handleRefreshTicket(createdTicket.id, false);
            }
          }}
          className="px-6 py-3 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition-colors"
        >
          刷新状态
        </button>
        <button
          onClick={() => {
            setStep('select-service');
            setSelectedService(null);
            setSelectedSlot(null);
            setCitizenName('');
            setIdCard('');
            setCreatedTicket(null);
            setQueriedTicket(null);
          }}
          className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          继续取号
        </button>
      </div>
    </div>
  );

  const renderQueryResult = () => {
    if (!queriedTicket) {
      return (
        <div className="text-center py-12 text-gray-400">
          <Search className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>请输入取号号码查询办理指引</p>
        </div>
      );
    }

    const t = queriedTicket;
    const waitTime = (t as any).estimated_wait_time || 0;
    const queuePos = t.queue_position || 1;

    return (
      <div className="text-center py-8">
        <div className="flex items-center justify-center mb-6">
          <button
            onClick={() => {
              setStep('select-service');
              setQueriedTicket(null);
              setQueryTicketNo('');
            }}
            className="flex items-center text-gray-600 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 mr-2" />
            <span>返回取号</span>
          </button>
        </div>

        <div className="max-w-2xl mx-auto">
          <div className="bg-gradient-to-br from-blue-600 to-blue-800 rounded-2xl p-8 text-white shadow-2xl mb-6">
            <div className="text-center">
              <div className="text-blue-200 mb-2">您的号码</div>
              <div className="text-6xl font-bold mb-6 tracking-wider">{t.ticket_no}</div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">当前状态</p>
                <p className="font-medium text-white text-lg">{t.status}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">办理窗口</p>
                <p className="font-medium text-white text-lg">
                  {t.window_number || '-'} {t.window_name || ''}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">业务类型</p>
                <p className="font-medium text-white">{t.service_name || '-'}</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">排队位置</p>
                <p className="font-medium text-white">第 {queuePos} 位</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">预计等待</p>
                <p className="font-medium text-white">{waitTime} 分钟</p>
              </div>
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-blue-200 mb-1">申请人</p>
                <p className="font-medium text-white">{t.citizen_name}</p>
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-left">
            <h3 className="font-bold text-amber-800 mb-3 flex items-center">
              <Clock className="w-5 h-5 mr-2" />
              办理指引
            </h3>
            <ul className="text-amber-700 text-sm space-y-2">
              <li>• 请在预约时间前 <span className="font-medium">15分钟</span> 到达政务大厅</li>
              <li>• 到 <span className="font-medium">{t.window_number || '指定'}</span> 号窗口等候叫号，留意大屏叫号信息</li>
              <li>• 叫号后请在 <span className="font-medium">3分钟</span> 内到达窗口，过号需重新取号</li>
              <li>• 请携带身份证及相关材料原件办理</li>
              {t.status !== '已完成' && t.status !== '已取消' && (
                <li>• 当前前方还有 <span className="font-medium">{Math.max(0, queuePos - 1)} 人</span> 等待，预计等待约 <span className="font-medium">{waitTime} 分钟</span></li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex justify-center space-x-4">
          <button
            onClick={() => t.id && handleRefreshTicket(t.id, true)}
            className="px-6 py-3 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition-colors"
          >
            刷新状态
          </button>
          <button
            onClick={() => {
              setStep('select-service');
              setQueriedTicket(null);
              setQueryTicketNo('');
            }}
            className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
          >
            继续取号
          </button>
        </div>
      </div>
    );
  };

  const renderQueryBox = () => (
    <div className="bg-white rounded-xl p-4 mb-6 shadow-sm">
      <div className="flex space-x-3">
        <input
          type="text"
          value={queryTicketNo}
          onChange={(e) => setQueryTicketNo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleQuery()}
          placeholder="输入取号号码查询办理状态和指引..."
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
        <button
          onClick={handleQuery}
          disabled={queryLoading}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center space-x-2"
        >
          <Search className="w-5 h-5" />
          <span>{queryLoading ? '查询中...' : '查询'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 rounded-2xl p-8 mb-8 text-white">
        <h1 className="text-3xl font-bold mb-2">欢迎使用智能排队系统</h1>
        <p className="text-blue-100">
          选择业务 → 选择时间 → 填写信息 → 获取号码，三步完成取号，免去排队烦恼
        </p>
      </div>

      {(step === 'select-service' || step === 'query') && renderQueryBox()}

      {step === 'select-service' && renderSelectService()}
      {step === 'select-time' && renderSelectTime()}
      {step === 'fill-info' && renderFillInfo()}
      {step === 'success' && renderSuccess()}
      {step === 'query' && renderQueryResult()}
    </div>
  );
}
