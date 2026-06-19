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
