import { useState, useEffect } from 'react';
import { Calendar, Clock, User, CreditCard, ChevronRight, CheckCircle, FileText } from 'lucide-react';
import { servicesAPI, ticketsAPI } from '../lib/api';
import { useStore } from '../store';
import type { Service, TimeSlot, Ticket } from '../../shared';

export function Home() {
  const [step, setStep] = useState<'select-service' | 'select-time' | 'fill-info' | 'success'>('select-service');
  const [services, setServices] = useState<Service[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [citizenName, setCitizenName] = useState('');
  const [idCard, setIdCard] = useState('');
  const [createdTicket, setCreatedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(false);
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
    } catch (error) {
      showNotification('取号失败，请重试', 'error');
      console.error(error);
    } finally {
      setLoading(false);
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
        <div className="bg-gradient-to-br from-blue-600 to-blue-800 rounded-2xl p-8 max-w-md mx-auto text-white shadow-2xl">
          <div className="text-center">
            <div className="text-blue-200 mb-2">您的号码</div>
            <div className="text-6xl font-bold mb-4">{createdTicket.ticket_no}</div>
            <div className="space-y-2 text-blue-100">
              <p>业务类型：{selectedService?.name}</p>
              <p>办理窗口：{createdTicket.window_name || '系统自动分配'}</p>
              <p>预约时间：{selectedDate} {selectedSlot?.time}</p>
              <p>姓名：{citizenName}</p>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-blue-400/30 text-center">
            <p className="text-sm text-blue-200">
              请在办理时间前15分钟到达大厅，过号需重新取号
            </p>
          </div>
        </div>
      )}

      <button
        onClick={() => {
          setStep('select-service');
          setSelectedService(null);
          setSelectedSlot(null);
          setCitizenName('');
          setIdCard('');
          setCreatedTicket(null);
        }}
        className="mt-8 px-8 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
      >
        继续取号
      </button>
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

      {step === 'select-service' && renderSelectService()}
      {step === 'select-time' && renderSelectTime()}
      {step === 'fill-info' && renderFillInfo()}
      {step === 'success' && renderSuccess()}
    </div>
  );
}
