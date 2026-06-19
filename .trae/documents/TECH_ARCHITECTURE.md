## 1. 架构设计

```mermaid
graph TB
    subgraph "前端层"
        A["取号终端页面"]
        B["叫号工作台页面"]
        C["排队展示大屏"]
        D["管理后台页面"]
        E["React Router 路由管理"]
        F["Zustand 状态管理"]
    end
    
    subgraph "接口层"
        G["RESTful API"]
        H["WebSocket 实时推送"]
    end
    
    subgraph "业务层"
        I["并行叫号模块"]
        J["负载均衡模块"]
        K["窗口排期模块"]
        L["自动分配模块"]
        M["材料预审模块"]
    end
    
    subgraph "数据层"
        N["SQLite 数据库"]
        O["内存队列（Redis模拟）"]
    end
    
    A --> E & F
    B --> E & F
    C --> E & F
    D --> E & F
    
    E & F --> G & H
    
    G --> I & J & K & L & M
    H --> I & J
    
    I --> N & O
    J --> N & O
    K --> N
    L --> N & O
    M --> N
```

## 2. 技术选型

### 2.1 整体技术栈
- **前端**: React 18 + TypeScript + Vite
- **后端**: Express 4 + TypeScript
- **状态管理**: Zustand
- **路由**: React Router DOM 6
- **样式**: TailwindCSS 3
- **图标**: Lucide React
- **数据库**: SQLite（开发环境）+ better-sqlite3
- **实时通信**: WebSocket（ws库）
- **HTTP客户端**: Axios

### 2.2 核心依赖版本
```json
{
  "react": "^18.2.0",
  "react-dom": "^18.2.0",
  "react-router-dom": "^6.20.0",
  "zustand": "^4.4.7",
  "tailwindcss": "^3.3.6",
  "lucide-react": "^0.294.0",
  "express": "^4.18.2",
  "better-sqlite3": "^9.2.2",
  "ws": "^8.14.2",
  "axios": "^1.6.2"
}
```

## 3. 前端路由定义

| 路由路径 | 页面名称 | 用途说明 |
|---------|---------|---------|
| `/` | 取号首页 | 市民取号主页面，业务选择、时段选择 |
| `/ticket/:id` | 取号凭证 | 显示取号成功后的凭证信息 |
| `/call` | 叫号工作台 | 窗口工作人员叫号处理页面 |
| `/display` | 排队大屏 | 大厅展示排队叫号信息 |
| `/admin/login` | 管理员登录 | 管理员登录入口 |
| `/admin/windows` | 窗口管理 | 窗口建档、列表管理 |
| `/admin/schedule` | 排期管理 | 窗口排期设置 |
| `/admin/monitor` | 负载监控 | 实时监控各窗口负载 |
| `/admin/statistics` | 数据统计 | 办理数据统计报表 |

## 4. 后端API定义

### 4.1 业务类型接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| GET | `/api/services` | 获取所有业务类型 | - | `Service[]` |

### 4.2 取号接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| GET | `/api/available-slots` | 获取可选时段 | `serviceId, date` | `TimeSlot[]` |
| POST | `/api/tickets` | 创建取号 | `{ serviceId, slotId, citizenName, idCard, materials }` | `Ticket` |
| GET | `/api/tickets/:id` | 查询取号详情 | - | `Ticket` |

### 4.3 叫号接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| POST | `/api/call/next` | 呼叫下一位 | `{ windowId }` | `Ticket` |
| POST | `/api/call/recall` | 重新呼叫当前号 | `{ windowId }` | `Ticket` |
| POST | `/api/call/complete` | 完成当前办理 | `{ windowId, ticketId, remark }` | `{ success: boolean }` |
| POST | `/api/call/transfer` | 跨窗口调剂 | `{ fromWindowId, toWindowId, ticketId }` | `{ success: boolean }` |

### 4.4 窗口管理接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| GET | `/api/windows` | 获取所有窗口列表 | - | `Window[]` |
| POST | `/api/windows` | 新增窗口 | `{ name, number, type, services, status }` | `Window` |
| PUT | `/api/windows/:id` | 更新窗口信息 | `{ name, number, type, services, status }` | `Window` |
| DELETE | `/api/windows/:id` | 停用窗口 | - | `{ success: boolean }` |
| GET | `/api/windows/load` | 获取窗口负载状态 | - | `WindowLoad[]` |

### 4.5 排期管理接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| GET | `/api/schedules` | 获取排期列表 | `date, windowId` | `Schedule[]` |
| POST | `/api/schedules` | 创建排期 | `{ windowId, date, startTime, endTime, type }` | `Schedule` |
| PUT | `/api/schedules/:id` | 更新排期 | `{ startTime, endTime, type }` | `Schedule` |
| DELETE | `/api/schedules/:id` | 删除排期 | - | `{ success: boolean }` |

### 4.6 统计接口
| 方法 | 路径 | 描述 | 请求体 | 响应体 |
|------|------|------|--------|--------|
| GET | `/api/statistics/daily` | 日统计数据 | `date` | `DailyStats` |
| GET | `/api/statistics/windows` | 窗口统计 | `startDate, endDate` | `WindowStats[]` |
| GET | `/api/statistics/load-balance` | 负载均衡效果 | `startDate, endDate` | `LoadBalanceStats` |

## 5. 后端服务架构

```mermaid
graph LR
    A["Express HTTP Server"] --> B["路由层 (Routes)"]
    C["WebSocket Server"] --> D["实时推送层"]
    
    B --> E["并行叫号控制器"]
    B --> F["负载均衡控制器"]
    B --> G["窗口排期控制器"]
    B --> H["自动分配控制器"]
    B --> I["材料预审控制器"]
    
    E --> J["叫号服务"]
    F --> K["负载均衡服务"]
    G --> L["排期服务"]
    H --> M["分配服务"]
    I --> N["材料服务"]
    
    J & K & L & M & N --> O["数据库访问层 (DAO)"]
    O --> P["SQLite 数据库"]
    
    D --> E
    D --> F
```

## 6. 数据模型

### 6.1 实体关系图

```mermaid
erDiagram
    SERVICE ||--o{ TICKET : "属于"
    SERVICE }o--o{ WINDOW : "可办理"
    WINDOW ||--o{ TICKET : "办理"
    WINDOW ||--o{ SCHEDULE : "排期"
    TICKET ||--|| MATERIAL_CHECK : "预审"
    TICKET ||--o{ CALL_RECORD : "叫号记录"
    
    SERVICE {
        int id PK
        string name
        string description
        int average_duration
        int daily_limit
        boolean active
    }
    
    WINDOW {
        int id PK
        string name
        string number
        string type
        string status
        datetime created_at
    }
    
    TICKET {
        int id PK
        string ticket_no
        int service_id FK
        int window_id FK
        string citizen_name
        string id_card
        string status
        datetime created_at
        datetime called_at
        datetime completed_at
        int queue_position
    }
    
    SCHEDULE {
        int id PK
        int window_id FK
        date date
        time start_time
        time end_time
        string type
        boolean is_holiday
    }
    
    MATERIAL_CHECK {
        int id PK
        int ticket_id FK
        string materials
        boolean is_complete
        string remark
    }
    
    CALL_RECORD {
        int id PK
        int ticket_id FK
        int window_id FK
        int call_count
        datetime called_at
        string result
    }
```

### 6.2 数据库DDL

```sql
-- 业务类型表
CREATE TABLE services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    average_duration INTEGER DEFAULT 15,
    daily_limit INTEGER DEFAULT 50,
    active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 窗口表
CREATE TABLE windows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50) NOT NULL,
    number VARCHAR(20) NOT NULL UNIQUE,
    type VARCHAR(50) DEFAULT '综合',
    status VARCHAR(20) DEFAULT '空闲',
    current_ticket_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 窗口-业务关联表
CREATE TABLE window_services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    window_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    FOREIGN KEY (window_id) REFERENCES windows(id),
    FOREIGN KEY (service_id) REFERENCES services(id),
    UNIQUE(window_id, service_id)
);

-- 排队号表
CREATE TABLE tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_no VARCHAR(20) NOT NULL UNIQUE,
    service_id INTEGER NOT NULL,
    window_id INTEGER NOT NULL,
    citizen_name VARCHAR(50) NOT NULL,
    id_card VARCHAR(18),
    slot_id VARCHAR(50),
    status VARCHAR(20) DEFAULT '等待中',
    queue_position INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    called_at DATETIME,
    completed_at DATETIME,
    remark TEXT,
    FOREIGN KEY (service_id) REFERENCES services(id),
    FOREIGN KEY (window_id) REFERENCES windows(id)
);

-- 排期表
CREATE TABLE schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    window_id INTEGER NOT NULL,
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    type VARCHAR(20) DEFAULT '工作',
    is_holiday BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (window_id) REFERENCES windows(id)
);

-- 材料预审表
CREATE TABLE material_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    materials TEXT,
    is_complete BOOLEAN DEFAULT 0,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id)
);

-- 叫号记录表
CREATE TABLE call_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    window_id INTEGER NOT NULL,
    call_count INTEGER DEFAULT 1,
    called_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    result VARCHAR(20) DEFAULT '呼叫中',
    FOREIGN KEY (ticket_id) REFERENCES tickets(id),
    FOREIGN KEY (window_id) REFERENCES windows(id)
);

-- 用户表
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL,
    window_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (window_id) REFERENCES windows(id)
);

-- 创建索引
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_window ON tickets(window_id);
CREATE INDEX idx_tickets_created ON tickets(created_at);
CREATE INDEX idx_schedules_window_date ON schedules(window_id, date);
CREATE INDEX idx_call_records_ticket ON call_records(ticket_id);
```

### 6.3 初始化数据

```sql
-- 初始化业务类型
INSERT INTO services (name, description, average_duration, daily_limit) VALUES
('身份证办理', '身份证申领、补办、换证等业务', 15, 50),
('户口办理', '户口迁移、落户、变更等业务', 20, 40),
('社保办理', '社保登记、缴费、转移等业务', 12, 60),
('医保办理', '医保参保、报销、变更等业务', 12, 60),
('不动产登记', '房产登记、过户、抵押等业务', 25, 30),
('工商注册', '公司注册、变更、注销等业务', 20, 35),
('税务办理', '纳税申报、发票、登记等业务', 15, 45),
('综合业务', '其他综合类政务服务', 15, 50);

-- 初始化窗口
INSERT INTO windows (name, number, type, status) VALUES
('综合窗口1', 'A01', '综合', '空闲'),
('综合窗口2', 'A02', '综合', '空闲'),
('综合窗口3', 'A03', '综合', '空闲'),
('综合窗口4', 'A04', '综合', '空闲'),
('综合窗口5', 'A05', '综合', '空闲'),
('专项窗口1', 'B01', '不动产', '空闲'),
('专项窗口2', 'B02', '不动产', '空闲');

-- 初始化窗口业务关联
INSERT INTO window_services (window_id, service_id) VALUES
(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 7), (1, 8),
(2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 7), (2, 8),
(3, 1), (3, 2), (3, 3), (3, 4), (3, 6), (3, 7), (3, 8),
(4, 1), (4, 2), (4, 3), (4, 4), (4, 6), (4, 7), (4, 8),
(5, 1), (5, 2), (5, 3), (5, 4), (5, 6), (5, 7), (5, 8),
(6, 5),
(7, 5);

-- 初始化管理员账号 (密码: admin123)
INSERT INTO users (username, password, role) VALUES
('admin', 'admin123', '管理员'),
('worker1', '123456', '工作人员'),
('worker2', '123456', '工作人员');

-- 初始化排期（未来7天）
INSERT INTO schedules (window_id, date, start_time, end_time, type)
SELECT w.id, date('now', '+' || n.num || ' days'), '09:00:00', '12:00:00', '工作'
FROM windows w, (SELECT 0 as num UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6) n
WHERE w.id <= 5;

INSERT INTO schedules (window_id, date, start_time, end_time, type)
SELECT w.id, date('now', '+' || n.num || ' days'), '13:30:00', '17:00:00', '工作'
FROM windows w, (SELECT 0 as num UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6) n
WHERE w.id <= 5;
```

## 7. 核心算法设计

### 7.1 负载均衡算法
```typescript
interface WindowScore {
  windowId: number;
  score: number;
  waitCount: number;
  avgDuration: number;
  nextBreakTime: number;
}

function calculateLoadBalanceScore(window: Window, activeTickets: Ticket[]): WindowScore {
  const waitCount = activeTickets.filter(t => t.windowId === window.id && t.status === '等待中').length;
  const avgDuration = getWindowAverageDuration(window.id);
  const nextBreak = getNextBreakTime(window.id);
  
  const waitScore = Math.max(0, 100 - waitCount * 10);
  const efficiencyScore = Math.min(100, (15 / avgDuration) * 50);
  const breakPenalty = nextBreak < 30 ? (30 - nextBreak) * 2 : 0;
  
  const totalScore = waitScore + efficiencyScore - breakPenalty;
  
  return {
    windowId: window.id,
    score: totalScore,
    waitCount,
    avgDuration,
    nextBreakTime: nextBreak
  };
}

function selectBestWindow(availableWindows: Window[], serviceId: number): Window {
  const activeTickets = getActiveTickets();
  const scores = availableWindows
    .filter(w => canHandleService(w, serviceId))
    .map(w => calculateLoadBalanceScore(w, activeTickets));
  
  scores.sort((a, b) => b.score - a.score);
  return scores[0]?.windowId;
}
```

### 7.2 自动分配算法
```typescript
function autoAssignTicket(serviceId: number, slotId: string): AssignmentResult {
  const slot = getTimeSlot(slotId);
  const availableWindows = getAvailableWindows(serviceId, slot);
  
  if (availableWindows.length === 0) {
    return { success: false, reason: '该时段无可用窗口' };
  }
  
  const fragmentAvoidedWindows = avoidTimeFragmentation(availableWindows, slot);
  const bestWindowId = selectBestWindow(fragmentAvoidedWindows, serviceId);
  
  return {
    success: true,
    windowId: bestWindowId,
    estimatedWaitTime: calculateEstimatedWaitTime(bestWindowId)
  };
}

function avoidTimeFragmentation(windows: Window[], slot: TimeSlot): Window[] {
  const occupiedSlots = getOccupiedSlots(windows, slot);
  
  return windows.filter(w => {
    const gapMinutes = calculateGap(w, slot);
    return gapMinutes >= 0 && gapMinutes < 30;
  });
}
```

### 7.3 并行叫号队列管理
```typescript
class ParallelCallManager {
  private queues: Map<number, Ticket[]> = new Map();
  private currentCalls: Map<number, Ticket> = new Map();
  
  getNextTicket(windowId: number): Ticket | null {
    const queue = this.queues.get(windowId) || [];
    return queue[0] || null;
  }
  
  callNext(windowId: number): Ticket | null {
    const queue = this.queues.get(windowId) || [];
    if (queue.length === 0) return null;
    
    const ticket = queue.shift()!;
    ticket.status = '叫号中';
    ticket.calledAt = new Date();
    this.currentCalls.set(windowId, ticket);
    
    this.updateQueuePositions(windowId);
    this.broadcastCall(windowId, ticket);
    
    return ticket;
  }
  
  completeCurrent(windowId: number, remark?: string): boolean {
    const current = this.currentCalls.get(windowId);
    if (!current) return false;
    
    current.status = '已完成';
    current.completedAt = new Date();
    current.remark = remark;
    this.currentCalls.delete(windowId);
    
    return true;
  }
  
  transferTicket(ticketId: number, fromWindowId: number, toWindowId: number): boolean {
    const fromQueue = this.queues.get(fromWindowId) || [];
    const ticketIndex = fromQueue.findIndex(t => t.id === ticketId);
    if (ticketIndex === -1) return false;
    
    const [ticket] = fromQueue.splice(ticketIndex, 1);
    ticket.windowId = toWindowId;
    
    const toQueue = this.queues.get(toWindowId) || [];
    toQueue.push(ticket);
    this.queues.set(toWindowId, toQueue);
    
    this.updateQueuePositions(fromWindowId);
    this.updateQueuePositions(toWindowId);
    
    return true;
  }
  
  private updateQueuePositions(windowId: number): void {
    const queue = this.queues.get(windowId) || [];
    queue.forEach((t, i) => {
      t.queuePosition = i + 1;
    });
  }
  
  private broadcastCall(windowId: number, ticket: Ticket): void {
    wss.clients.forEach(client => {
      client.send(JSON.stringify({
        type: 'NEW_CALL',
        data: { windowId, ticket }
      }));
    });
  }
}
```
