ALTER DATABASE db SET timezone TO 'Asia/Taipei';--預設時區是台灣
---------------------------------------------------------
-- 第一部分：建立資料表結構
---------------------------------------------------------

-- 1. 建立使用者表 (Users)
CREATE TABLE IF NOT EXISTS users (
    user_id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL, -- 限制唯一
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, -- 統一命名風格並加入預設當前時間
    total_petals BIGINT DEFAULT 0,
    own_crystal BIGINT DEFAULT 0, -- 擁有的礦石
    fertilizer BIGINT DEFAULT 0,
    tree_growing BIGINT DEFAULT 0,
    email VARCHAR(255) UNIQUE, -- gmail 改名為通用 email 並限制唯一
    usertype VARCHAR(20) DEFAULT 'user' CHECK (usertype IN ('user', 'admin'))
);

--  建立使用者 Session 表 (User Sessions)
CREATE TABLE IF NOT EXISTS user_sessions (
    session_hash CHAR(64) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id
ON user_sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at
ON user_sessions(expires_at);

-- 2. 建立關卡表 (Level)
CREATE TABLE IF NOT EXISTS level (
    level_id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'medium', 'hard')),
    label TEXT,
    petals BIGINT DEFAULT 0,
    pass_crystal BIGINT DEFAULT 0,
    repeat_pass_fertilizer BIGINT DEFAULT 0,
    active BOOLEAN DEFAULT TRUE, -- 預設為開放
    level_language TEXT DEFAULT 'C',
    input_description TEXT,
    output_description TEXT
);

-- 3. 建立測資表 (Testcases)
CREATE TABLE IF NOT EXISTS testcases (
    cases_id BIGSERIAL PRIMARY KEY,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    input_data TEXT,
    output_data TEXT,
    is_hidden BOOLEAN DEFAULT FALSE -- 預設為不隱藏
);

-- 4. 建立通關紀錄表 (User level)
CREATE TABLE IF NOT EXISTS user_level (
    user_level_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')), -- [優化] 統一全小寫底線格式
    time_spent INTEGER, --  紀錄通關花費時間(秒)
    pass_count INTEGER DEFAULT 0, -- 紀錄該關卡總共成功通關的次數
    begin_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, level_id) --  [防呆] 確保一位玩家在同一關只有一筆主要進度紀錄
);

-- 5. 建立程式碼提交表 (programSubmit) 目前應該沒使用，放在Submission logs
CREATE TABLE IF NOT EXISTS program_submit (
    pro_sub_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    status VARCHAR(20) CHECK (status IN ('correct', 'error')),
    code TEXT,
    submit_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    error_message TEXT
);

-- 6. 建立和AI的對話紀錄表 (AI_chat)
CREATE TABLE IF NOT EXISTS ai_chat (
    ai_chat_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, --  新增：關聯關卡
    session_id VARCHAR(50) DEFAULT 'default', --  新增：會話串 ID，未來支援多個對話串
    is_visible BOOLEAN DEFAULT TRUE, --  新增：軟刪除標記，TRUE 為玩家可見，FALSE 為已隱藏
    pro_sub_id BIGINT REFERENCES program_submit(pro_sub_id) ON DELETE SET NULL,
    role VARCHAR(10) CHECK (role IN ('ai', 'user')),
    message TEXT,
    code_snapshot TEXT, -- 玩家提問時的完整程式碼
    ai_seen_code TEXT,  -- AI 實際收到的程式碼
    ai_seen_error TEXT, -- AI 實際收到的診斷訊息
    chat_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    token_use BIGINT DEFAULT 0,
    trigger_event VARCHAR(20) CHECK(trigger_event IN ('user_ask', 'on_submit', 'idle_timeout', 'periodic'))
);

-- 7. 建立商店表 (shop)
CREATE TABLE IF NOT EXISTS shop (
    goods_id BIGSERIAL PRIMARY KEY,
    good_name TEXT NOT NULL,
    goods_price BIGINT DEFAULT 0,
    goods_info TEXT
);

-- 8. 建立資產變動紀錄表 (Asset_transactions)
CREATE TABLE IF NOT EXISTS asset_transactions (
    trans_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    change_reason TEXT,
    petal_change BIGINT DEFAULT 0,
    fertilizer_change BIGINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 9. 建立教材表 (Textbook)
CREATE TABLE IF NOT EXISTS textbook (
    textbook_id BIGSERIAL PRIMARY KEY,
    concept_tag TEXT,
    textbook_title TEXT,
    textbook_content TEXT,
    textbook_url TEXT
);

-- 10. 建立選擇題庫表 (Quizzes)
CREATE TABLE IF NOT EXISTS quizzes (
    quiz_id BIGSERIAL PRIMARY KEY,
    textbook_id BIGINT REFERENCES textbook(textbook_id) ON DELETE CASCADE,
    question TEXT,
    options JSONB, 
    correct_answer TEXT 
);

-- 11. 建立提交日誌表 (Submission logs - 供穿山甲助教分析使用)
CREATE TABLE IF NOT EXISTS submission_logs (
    submission_id BIGSERIAL PRIMARY KEY, --  修正：從 log_id 改為 submission_id
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL, -- 'correct' 或 'error'
    result_type VARCHAR(32),     -- Judge 客觀判定：accepted / compile_error / runtime_error / wrong_answer / time_limit_exceeded...
    error_message TEXT,          --  修正：建議與 program_submit 統一命名
    code TEXT,                   -- 儲存學生送出的程式碼
    judge_data JSONB,            -- Judge 結構化資訊，例如失敗測資、輸入、預期輸出、實際輸出
    error_analysis JSONB,        -- AI 對該次錯誤產生的教學診斷
    analyzed_at TIMESTAMPTZ,     -- 該次 AI 診斷完成時間
    is_handled BOOLEAN DEFAULT FALSE, --  判斷該筆提交是否已被主動介入處理過，避免被刪除
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 12. 建立「診斷書檔案庫」
CREATE TABLE IF NOT EXISTS analysis_cache (
    user_id BIGINT NOT NULL,
    level_id BIGINT NOT NULL,
    analysis_data JSONB NOT NULL, -- 專門用來存 AI 產生的 JSON 格式
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, level_id) -- 確保每個人每關只有一份最新的快取
);

-- 13.劇情表
CREATE TABLE IF NOT EXISTS story (
    story_id BIGSERIAL PRIMARY KEY,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    dialogue_order INTEGER NOT NULL, -- 對話先後順序
    speaker VARCHAR(50) DEFAULT 'pangolin', -- 角色
    content TEXT NOT NULL, -- 單句對話內容
    UNIQUE(level_id, dialogue_order) -- 防呆：確保同一關的順序不會重複
);

-- 14.前測題目資料表
CREATE TABLE IF NOT EXISTS pretest_questions (
    question_id BIGSERIAL PRIMARY KEY,
    image_url TEXT,
    question_text TEXT NOT NULL,
    options JSONB NOT NULL,
    correct_answer_index INTEGER NOT NULL,
    explanation TEXT
);

-- 15.前測結果資料表 ( 獨立拆分，並關聯 users 表)
CREATE TABLE IF NOT EXISTS user_pretest (
    user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    answers JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 16.Token 消耗紀錄表
CREATE TABLE IF NOT EXISTS api_token_logs (
    log_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    feature_name VARCHAR(50) NOT NULL, -- 例如: 'ai_detect', 'reflexion', 'analysis'
    model_used VARCHAR(50),            -- 例如: 'gpt-5.4-mini'
    total_tokens INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
---------------------------------------------------------
-- 第二部分：新增資料 (指定欄位寫法)
---------------------------------------------------------

-- # users 表資料
INSERT INTO users (username, password, created_at, total_petals, own_crystal, fertilizer, tree_growing, email, usertype) VALUES
    ('admin', 'Admin106GAI', '2024-03-11 14:20:00', 0, 200, 200, 0, 'admin@gmail.com', 'admin'),
    -- 測試假帳號
    --('student1', 'student1', '2024-03-11 14:20:00', 60, 60, 20, 0, 'student1@gmail.com', 'user'),
    --('student2', 'student2', '2024-03-11 14:21:00', 80, 80, 30, 1, 'student2@gmail.com', 'user'),
    --('student3', 'student3', '2024-03-11 14:22:00', 90, 80, 30, 3, 'student3@gmail.com', 'user'),
    --('student4', 'student4', '2024-03-11 14:23:00', 50, 80, 30, 8, 'student4@gmail.com', 'user'),
    --('student5', 'student5', '2024-03-11 14:24:00', 30, 80, 30, 15, 'student5@gmail.com', 'user'),
    --('student6', 'student6', '2024-03-11 14:25:00', 40, 80, 30, 25, 'student6@gmail.com', 'user'),
    --('student7', 'student7', '2024-03-11 14:26:00', 10, 80, 30, 45, 'student7@gmail.com', 'user'),
    --('student8', 'student8', '2024-03-11 14:27:00', 110, 110, 15, 80, 'student8@gmail.com', 'user'),
    --('student9', 'student9', '2024-03-11 14:28:00', 120, 120, 35, 140, 'student9@gmail.com', 'user');

    ('111212087', '111212087', '2026-10-18 12:00:00', 0, 0, 0, 0, 's111212087@ncnu.edu.tw', 'user'),
    ('112213084', '112213084', '2026-10-18 12:00:00', 0, 0, 0, 0, 's112213084@ncnu.edu.tw', 'user'),
    ('112251042', '112251042', '2026-10-18 12:00:00', 0, 0, 0, 0, 's112251042@ncnu.edu.tw', 'user'),
    ('112402006', '112402006', '2026-10-18 12:00:00', 0, 0, 0, 0, 's112402006@ncnu.edu.tw', 'user'),
    ('112402038', '112402038', '2026-10-18 12:00:00', 0, 0, 0, 0, 's112402038@ncnu.edu.tw', 'user'),
    ('113101002', '113101002', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113101002@ncnu.edu.tw', 'user'),
    ('113108035', '113108035', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113108035@ncnu.edu.tw', 'user'),
    ('113108048', '113108048', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113108048@ncnu.edu.tw', 'user'),
    ('113213002', '113213002', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113213002@ncnu.edu.tw', 'user'),
    ('113213071', '113213071', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113213071@ncnu.edu.tw', 'user'),
    ('113402031', '113402031', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113402031@ncnu.edu.tw', 'user'),
    ('113453004', '113453004', '2026-10-18 12:00:00', 0, 0, 0, 0, 's113453004@ncnu.edu.tw', 'user'),
    ('114213001', '114213001', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213001@ncnu.edu.tw', 'user'),
    ('114213005', '114213005', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213005@ncnu.edu.tw', 'user'),
    ('114213014', '114213014', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213014@ncnu.edu.tw', 'user'),
    ('114213016', '114213016', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213016@ncnu.edu.tw', 'user'),
    ('114213020', '114213020', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213020@ncnu.edu.tw', 'user'),
    ('114213026', '114213026', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213026@ncnu.edu.tw', 'user'),
    ('114213028', '114213028', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213028@ncnu.edu.tw', 'user'),
    ('114213051', '114213051', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213051@ncnu.edu.tw', 'user'),
    ('114213053', '114213053', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213053@ncnu.edu.tw', 'user'),
    ('114213059', '114213059', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213059@ncnu.edu.tw', 'user'),
    ('114213061', '114213061', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213061@ncnu.edu.tw', 'user'),
    ('114213066', '114213066', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213066@ncnu.edu.tw', 'user'),
    ('114213067', '114213067', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213067@ncnu.edu.tw', 'user'),
    ('114213068', '114213068', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213068@ncnu.edu.tw', 'user'),
    ('114213074', '114213074', '2026-10-18 12:00:00', 0, 0, 0, 0, 's114213074@ncnu.edu.tw', 'user'),
    ('115105037', '115105037', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115105037@ncnu.edu.tw', 'user'),
    ('115213001', '115213001', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213001@ncnu.edu.tw', 'user'),
    ('115213002', '115213002', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213002@ncnu.edu.tw', 'user'),
    ('115213003', '115213003', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213003@ncnu.edu.tw', 'user'),
    ('115213004', '115213004', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213004@ncnu.edu.tw', 'user'),
    ('115213005', '115213005', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213005@ncnu.edu.tw', 'user'),
    ('115213006', '115213006', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213006@ncnu.edu.tw', 'user'),
    ('115213007', '115213007', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213007@ncnu.edu.tw', 'user'),
    ('115213008', '115213008', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213008@ncnu.edu.tw', 'user'),
    ('115213009', '115213009', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213009@ncnu.edu.tw', 'user'),
    ('115213011', '115213011', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213011@ncnu.edu.tw', 'user'),
    ('115213012', '115213012', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213012@ncnu.edu.tw', 'user'),
    ('115213013', '115213013', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213013@ncnu.edu.tw', 'user'),
    ('115213014', '115213014', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213014@ncnu.edu.tw', 'user'),
    ('115213015', '115213015', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213015@ncnu.edu.tw', 'user'),
    ('115213016', '115213016', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213016@ncnu.edu.tw', 'user'),
    ('115213017', '115213017', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213017@ncnu.edu.tw', 'user'),
    ('115213018', '115213018', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213018@ncnu.edu.tw', 'user'),
    ('115213019', '115213019', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213019@ncnu.edu.tw', 'user'),
    ('115213021', '115213021', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213021@ncnu.edu.tw', 'user'),
    ('115213022', '115213022', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213022@ncnu.edu.tw', 'user'),
    ('115213023', '115213023', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213023@ncnu.edu.tw', 'user'),
    ('115213024', '115213024', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213024@ncnu.edu.tw', 'user'),
    ('115213025', '115213025', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213025@ncnu.edu.tw', 'user'),
    ('115213026', '115213026', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213026@ncnu.edu.tw', 'user'),
    ('115213027', '115213027', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213027@ncnu.edu.tw', 'user'),
    ('115213028', '115213028', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213028@ncnu.edu.tw', 'user'),
    ('115213029', '115213029', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213029@ncnu.edu.tw', 'user'),
    ('115213030', '115213030', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213030@ncnu.edu.tw', 'user'),
    ('115213031', '115213031', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213031@ncnu.edu.tw', 'user'),
    ('115213032', '115213032', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213032@ncnu.edu.tw', 'user'),
    ('115213034', '115213034', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213034@ncnu.edu.tw', 'user'),
    ('115213035', '115213035', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213035@ncnu.edu.tw', 'user'),
    ('115213036', '115213036', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213036@ncnu.edu.tw', 'user'),
    ('115213037', '115213037', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213037@ncnu.edu.tw', 'user'),
    ('115213038', '115213038', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213038@ncnu.edu.tw', 'user'),
    ('115213039', '115213039', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213039@ncnu.edu.tw', 'user'),
    ('115213040', '115213040', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213040@ncnu.edu.tw', 'user'),
    ('115213041', '115213041', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213041@ncnu.edu.tw', 'user'),
    ('115213043', '115213043', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213043@ncnu.edu.tw', 'user'),
    ('115213044', '115213044', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213044@ncnu.edu.tw', 'user'),
    ('115213045', '115213045', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213045@ncnu.edu.tw', 'user'),
    ('115213047', '115213047', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213047@ncnu.edu.tw', 'user'),
    ('115213049', '115213049', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213049@ncnu.edu.tw', 'user'),
    ('115213050', '115213050', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213050@ncnu.edu.tw', 'user'),
    ('115213051', '115213051', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213051@ncnu.edu.tw', 'user'),
    ('115213052', '115213052', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213052@ncnu.edu.tw', 'user'),
    ('115213053', '115213053', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213053@ncnu.edu.tw', 'user'),
    ('115213054', '115213054', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213054@ncnu.edu.tw', 'user'),
    ('115213055', '115213055', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213055@ncnu.edu.tw', 'user'),
    ('115213056', '115213056', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213056@ncnu.edu.tw', 'user'),
    ('115213057', '115213057', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213057@ncnu.edu.tw', 'user'),
    ('115213058', '115213058', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213058@ncnu.edu.tw', 'user'),
    ('115213059', '115213059', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213059@ncnu.edu.tw', 'user'),
    ('115213060', '115213060', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213060@ncnu.edu.tw', 'user'),
    ('115213061', '115213061', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213061@ncnu.edu.tw', 'user'),
    ('115213062', '115213062', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213062@ncnu.edu.tw', 'user'),
    ('115213063', '115213063', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213063@ncnu.edu.tw', 'user'),
    ('115213064', '115213064', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213064@ncnu.edu.tw', 'user'),
    ('115213065', '115213065', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213065@ncnu.edu.tw', 'user'),
    ('115213066', '115213066', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213066@ncnu.edu.tw', 'user'),
    ('115213067', '115213067', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213067@ncnu.edu.tw', 'user'),
    ('115213068', '115213068', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213068@ncnu.edu.tw', 'user'),
    ('115213069', '115213069', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115213069@ncnu.edu.tw', 'user'),
    ('115324020', '115324020', '2026-10-18 12:00:00', 0, 0, 0, 0, 's115324020@ncnu.edu.tw', 'user');

-- # level 表資料
INSERT INTO level (title, description, difficulty, label, petals, pass_crystal, repeat_pass_fertilizer, active, level_language, input_description, output_description) VALUES 
-- ('輸入', E'穿山甲第一次踏進程式設計的世界，決定先從最經典的「打招呼」開始練習！\n\n請寫一個程式，讀入一個指定的字串，並在前面加上 hello,  後輸出。\n\n例如，當穿山甲輸入：\n\nworld\n\n程式就要輸出：\n\nhello, world\n\n快幫穿山甲完成牠的第一個程式，向這個全新的世界打聲招呼吧！', 'easy', 'Basic Concepts', 10, 5, 2, TRUE, 'C', '輸入總共一行，內含一組文字。', '輸出題目指定的文字。'),
-- ('找出和', '請寫一個程式，讀入兩個數字，並求出它們的和。', 'easy', 'input and output', 10, 5, 2, TRUE, 'C', '每組輸入共一行，內含有兩個整數 a, b，以空白隔開，a, b絕對值皆小於10的6次方。', '對於每組輸入，輸出該兩整數的和。'),
-- ('兩個之中最大值', '編寫一個程式，利用指標找出輸入的兩個數字中較大的那個。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請依序輸入兩個整數 x 和 y。', '輸出 x 和 y 的值，並判斷和印出哪一個數字較大。'),
-- ('分隔數字', '編寫一個 C 程式，接收一個七位或八位數字，將其分成單獨的數字，並將每個數字以兩個空格隔開印出。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請輸入一個七位或八位的整數。', '輸出單獨的數字，每個數字之間有兩個空格。'),
-- ('日期轉換', '編寫一個 C 程式，將指定的日期（天數）轉換為年、週和天 (注意：忽略閏年)。', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個表示總天數的整數。', '輸出等效的年、週和天數，例如：年: X、週: Y、天: Z。'),
-- ('計算兩整數之和', '編寫一個 C 程式，接收使用者輸入的兩個整數，並計算它們的總和', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數', '輸出這兩個整數的總和'),
-- ('計數正數並計算平均值', '編寫一個 C 程式，讀取 5 個數字，計算正數的個數，並印出所有正數的平均值', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入 5 個整數', '依序輸出： 1. 正數的個數。 2. 所有正數的平均值（保留兩位小數）'),
-- ('找出不可被 7 整除且餘數為 2 或 3 的整數', '編寫一個 C 程式，找出在兩個給定整數(包含)之間，不可被 7 整除且餘數為 2 或 3 的所有整數', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數（作為範圍的起點和終點）', '輸出在給定範圍內所有符合條件的整數（不可被 7 整除且餘數為 2 或 3）'),
-- ('填充陣列', '編寫一個 C 程式，讀取並印出一個長度為 7 的陣列中的元素。在印出之前，從第二個位置開始，將每個元素設定為前一個元素的三倍', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入陣列中第一個元素的值（整數）', '輸出陣列的每個元素及其值，其中第一個元素為輸入值，後續元素為前一個元素的三倍'),
-- ('最大頻率字元', '編寫一個 C 程式，找出一個字串中出現次數最多的字元', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出出現頻率最高的字元及其出現次數'),
-- ('計算母音與子音', '編寫一個 C 程式，計算一個字串中母音和子音的總數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出字串中母音的總數和子音的總數'),
-- ('排序字串陣列', '編寫一個 C 程式，以升序排序一個字串陣列', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個包含多個字串的陣列', '輸出排序後的字串陣列（升序）'),
-- ('字元頻率', '編寫一個 C 程式，找出字元的頻率', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出指定字元在字串中出現的頻率（次數）'),
-- ('平方計算 (函式變體)', '編寫一個 C 程式，使用函式計算任意數字的平方', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個數字', '輸出該數字的平方值（保留兩位小數）'),
-- ('奇偶數檢查 (函式變體)', '編寫一個 C 程式，使用函式檢查一個給定數字是奇數還是偶數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個整數', '輸出該數字是奇數還是偶數的判斷結果'),
-- ('十進制轉二進制 (函式變體)', '編寫一個 C 程式，使用函式將十進制數字轉換為二進制數字', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個十進制整數', '輸出該十進制數對應的二進制值'),
-- -- 更新的題目
-- ('你好，世界!', E'穿山甲撥開泥土，拍一拍身上的泥巴，準備和迎面而來的世界說好。世界的一切美好，穿山甲迫不期待和每個人說好。請寫一個 C 語言程式幫助穿山甲說出「你好，世界」，並且要能夠讀取字串，讓穿山甲能夠和對應的對象說出「你好，XX」的程式。', 'easy', 'input and output', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
-- ('數字收藏', '穿山甲在森林散步時，撿到了三顆刻著數字的神秘小石頭，每顆石頭上都刻著一個介於 1～9 的整數，分別為 A1、A2、A3。穿山甲發現，有些石頭上的數字可能一模一樣，牠想知道這三個數字中，出現最多次的數字總共出現了幾次。請先輸出一個正整數 P，代表相同數字出現的最多次數。接著穿山甲想把收藏整理得整整齊齊。請將 A1、A2、A3 中重複的數字去除，只保留一個，再將剩下的數字按照由大到小的順序依序輸出。快幫穿山甲整理好牠今天撿到的神秘數字石頭吧！', 'medium', 'input and output', 20, 10, 2, TRUE, 'C', '輸入數字', '輸出數字'),
-- ('計算其土壤體積','穿山甲要挖圓柱形的樹洞種櫻花樹，給定半徑、高(數值為浮點數)。請寫一個程式（記得 #include <math.h>），計算體積並印出「體積為：%.2f cm」。圓周率以3.14計算。計算後的體積取至小數點第二位。', 'easy', 'operation', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
-- ('奇偶數分辨', '穿山甲有許多花朵，他需要分辨該花瓣是奇數還是偶數的花朵。若是奇數，需要顯示「奇數」；若是偶數，需要顯示「偶數」、若為0則顯示「不分辨」。請判斷以下花朵的花瓣數。', 'easy', 'flow control', 20, 10, 2, TRUE, 'C', '輸入數字', '輸出數字'),
-- ('What day is today?', '穿山甲想學英文，請幫助穿山甲寫個程式，只要輸入數字，就能轉化為對應的星期英文單字。需要顯示「請輸入阿拉伯數字: 」的提示，讀取輸入的數字(1~7的整數)，1為Monday，以此類推。判斷需使用switch...case語法，並且如果輸入非數字、非1~7的值時顯示「錯誤」', 'easy', 'flow control', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
-- ('七言對聯大考驗', E'春節快到了，穿山甲想在森林入口掛上一副漂亮的七言對聯！\n\n中文依照發音可以分為平聲與仄聲，使用 0 代表平聲、1 代表仄聲。\n\n七言對聯有三個限制：\nA：二四不同二六同\nB：仄起平收\nC：上下相對\n\n請幫助穿山甲判斷每組對聯違反了哪些規則。', 'hard', 'loop', 20, 10, 2, TRUE, 'C', '輸入一個正整數  n(1<=n<=30) 代表對聯數量，接下來有 2n 行，每行有 7 個數字，數字不是 0 就是 1   ',  '對於每個對聯，輸出一行表示它違反了哪些規則，若三個規則都遵守則輸出 None'),
-- ('花瓣交易所', E'最近森林裡開了一間「花瓣交易所」，穿山甲聽說只要掌握買低賣高的技巧，就有機會賺到更多花瓣！於是牠拿出每天記錄的花瓣價格，準備用程式來執行自己的交易策略。\n\n已知共有 n 個時間點，花瓣的歷史價格依序為 a[1], a[2], ..., a[n]，穿山甲制定了以下交易規則：\n\n1. 穿山甲在同一時間最多只會持有一份花瓣商品，並且會在時間點 1 以價格 a[1] 買進第一份商品。\n\n2. 如果穿山甲目前持有商品，且當初的買進價格為 x，當牠遇到價格 y >= x + D 時，就會立刻賣出，並獲得 y - x 的利潤。\n\n3. 如果穿山甲目前沒有持有商品，且上一次賣出的價格為 x，當牠遇到價格 y <= x - D 時，就會再次買進商品，等待下一次賺取花瓣的機會。\n\n請依照上述規則，計算穿山甲完成所有交易後一共獲得多少利潤。\n\n如果到了最後一個時間點，穿山甲手上仍然持有尚未賣出的商品，則這筆交易不計算任何損益，直接忽略即可。\n\n快幫穿山甲看看，牠的花瓣交易策略最後能賺到多少花瓣吧！','hard','array',20, 10, 2,'TRUE','C', E'第一行輸入兩個正整數 n, D，接下來有 n 個正整數，代表每個時間點股票的價格。\n\n數字範圍\n\n- 1<=n<=100, 1<=D<=100\n- 1<=a[i]<=100','輸出一個正整數，代表總利潤。'),
-- ('修補森林圍籬',E'森林裡有一座農場，外圍共有 n 段圍籬，每一段圍籬都有自己的高度，依序為 h[1], h[2], ..., h[n]。\n\n某天森林突然刮起一陣強風，把其中幾段圍籬吹斷了！穿山甲剛好路過，決定幫農場主人把圍籬修好。不過麻煩的是，大家都忘記這些斷掉的圍籬原本有多高。\n\n為了節省修補材料，穿山甲決定按照以下方式決定壞掉圍籬的新高度：\n\n如果壞掉的圍籬左右兩側都有完整的圍籬，就取左邊與右邊高度中較小的那一個作為修補高度。\n\n題目保證不會有兩個壞掉的圍籬相鄰，因此穿山甲不用擔心連續好幾段都找不到參考高度。\n\n需要特別注意的是，壞掉的圍籬也有可能位於最左邊或最右邊的邊界；此時只有一側有相鄰圍籬，就以該側圍籬的高度作為修補高度。\n\n修補一段高度為 x 的圍籬需要花費 x 的成本。請幫穿山甲計算，把所有被風吹斷的圍籬修好，一共需要多少成本。','medium','array',20,10,2,TRUE,'C', E'輸入包含兩行\n\n第一行有一個正整數 n。\n第二行有 n 個以空格分隔的整數 h[1], h[2], ..., h[n]。\n\n數字範圍\n\n3<=n<=100\n0<=h[i]<=100','輸出一個正整數表示新增的圍籬長度總和'),
-- ('星星三角形',E'穿山甲最近在森林裡收集了好多閃亮亮的小星星，牠突發奇想，想把這些星星排成一座漂亮的三角形！\n\n這座三角形總共有 n 層，而且穿山甲對排列方式可是很講究的：\n\n第 1 層要放 1 個 *，\n第 2 層要放 2 個 *，\n第 3 層要放 3 個 *，\n依此類推，第 i 層就要放 i 個 *。\n\n請寫一個程式，幫助穿山甲依照指定的層數 n，成功排出這座閃閃發亮的星星三角形吧！','easy','loop',20,10,2,TRUE,'C','單筆輸入。輸入只有一個整數 n (1 <= n <= 100)','輸出整個三角形'),
-- ('向右對齊星星三角形',E'穿山甲成功排出了第一座星星三角形後，看著自己的作品越看越滿意。不過牠靈機一動：「如果把星星全部靠右邊排，會不會更漂亮呢？」\n\n這次穿山甲想排出一座總共有 n 層，而且向右對齊的星星三角形。\n\n排列的規則和之前一樣：\n\n第 1 層要放 1 個 *，\n第 2 層要放 2 個 *，\n第 3 層要放 3 個 *，\n依此類推，第 i 層就要放 i 個 *。\n\n不過這一次，每一層的星星都必須向右對齊，因此在星星前面需要補上適當數量的空白。\n\n請寫一個程式，根據指定的層數 n，幫助穿山甲排出這座整整齊齊、向右對齊的星星三角形吧！', 'easy', 'loop', 20, 10, 2, TRUE, 'C', '單筆輸入。輸入只有一個整數 n (1 <= n <= 100)', '輸出整個三角形'),
-- ('星星金字塔', E'有一天，穿山甲背著小背包出發旅行，來到了遙遠的沙漠。當牠第一次看到高聳又壯觀的金字塔時，忍不住抬起頭發出：「哇～～好大！」\n\n回到森林後，穿山甲還是對金字塔念念不忘，於是決定用自己最喜歡的 *，在電腦裡蓋一座屬於自己的星星金字塔！\n\n現在穿山甲想要建造一座共有 n 層的金字塔。\n\n第 i 層需要放置對應數量的 *，而且每一層都必須向中間對齊，讓整體看起來像一座左右對稱的金字塔。\n\n隨著層數增加，星星的數量也會跟著增加，金字塔會一層一層變得更寬。\n\n請寫一個程式，根據指定的層數 n，幫助穿山甲把這座整齊又壯觀的星星金字塔蓋出來吧！','easy','loop',20,10,2,TRUE,'C','單筆輸入。輸入只有一個整數 n (1 <= n <= 100)','輸出整個金字塔'),
-- ('遊戲勝率逆襲', E'穿山甲最近偷偷迷上了一款森林裡流行的小遊戲。剛開始玩的時候，牠的技術還不太穩定，有時候能順利獲勝，有時候卻會不小心輸掉。\n\n某天，穿山甲玩到一半，突然感覺好像有人正在盯著自己。牠趕緊把遊戲關掉，假裝認真寫程式。等確認沒人注意後，又偷偷把遊戲打開繼續玩。\n\n沒想到，就在剛剛那一小段寫程式的時間裡，穿山甲竟然突然開竅，遊戲技巧大幅進步！\n\n從現在開始，穿山甲相信自己之後玩的每一場遊戲都一定會獲勝。不過，過去輸掉的紀錄並不能刪除，所以牠目前的勝率還是會受到以前戰績的影響。\n\n穿山甲的遊戲紀錄會顯示如下：\n\n- 總遊戲場數：X\n- 獲勝場數：Y\n- 勝率：Z%\n\n其中 Z 為整數勝率，也就是將小數部分直接捨去。\n\n例如，當 X = 53、Y = 47 時：\n\n47 × 100 / 53 = 88.67...\n\n因此顯示的勝率 Z = 88。\n\n現在已知穿山甲目前總共玩了 X 場，其中贏了 Y 場。由於接下來每一場牠都一定會獲勝，請你幫忙計算：\n\n穿山甲至少還需要再玩多少場遊戲，才能讓畫面上顯示的整數勝率 Z 發生改變？','medium','loop',20,10,2,TRUE,'C',E'每行包含整數 X 和 Y。\n0<=X，Y<=10^9','第一行輸出 Zzzz 至少需要玩的輪數。如果 Z 的值始終不變，則輸出 -1'),
-- 基礎練習 ('標題','敘述','難度','標籤',10,5,2,TRUE,'C','輸入','輸出')
('打印資料','用 printf() 來輸出學校、科系、年級','easy','basic concept',10,5,2,TRUE,'C','輸出','輸出'),
('輸入與輸出','使用scanf()來將讀取輸入的數值，將該變數+3做運算，最後輸出運算結果','easy','basic concept',10,5,2,TRUE,'C','輸入','輸出'),
('兩數相加', E'使用 scanf() 讀取兩個整數，將兩個整數相加後輸出結果','easy','basic concept',10,5,2,TRUE,'C','輸入','輸出'),
('不同資料型態的大小', E'sizeof() 可以計算出任何型別資料佔記憶體位置數量，單位以位元組 (byte) 計算。\n使用此函數輸出 char 資料型態所佔用的位元組數。','easy','basic concept',10,5,2,TRUE,'C','輸入','輸出'),
('字元與整數關係','宣告一個整數 x，和一個字元 y 和 c。把輸入的測資字元賦予給 c，再將 c 賦予給 x，x+1 賦予給 y。輸出時第一行使用字元輸出 x，第二行使用整數輸出 x，第三行使用整數輸出 y，並觀察結果。','easy','basic concept',10,5,2,TRUE,'C','輸入','輸出'),
('八進位輸入練習', E'輸入一個八進位的整數，將其存在 k，再以十進位的方式輸出 k。','easy','basic concept',10,5,2,TRUE,'C','輸入','輸出'),
-- 運算
('數學運算優先順序', E'宣告整數 (int) 變數 s,a,b,c，a=5, b=4, c=3, s=3。\n之後將s=a*b%c。觀察s的結果。\n提醒：輸出時若要能看見 % ，需用特別留意寫法','easy','operation',10,5,2,TRUE,'C','輸入','輸出時若要能看見 % ，需用特別留意寫法'),
('資料型態轉換-相加篇', E'宣告兩個整數 (int) 變數 s 和 a，一個浮點數 (float) 變數 b，其中a=74，b=3.5，s=a+b。\n輸出s，並觀察結果。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('資料型態轉換-相除篇', E'宣告兩個整數 (int) 變數 a 和 b，一個浮點數 (float) 變數 s。\n其中 a=3，b=2，s=a/b。輸出格式使用%3.2f。\n之後，接著讓 s=(float)a/(float)b，輸出格式使用 %3.2f。觀察輸出結果有何差異。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('買新鞋','已知腳的尺寸是5.5，可是商店只有賣5或6號尺寸的鞋子，店員建議購買6號尺寸。先宣告一個整數(int) 變數size，一個浮點數(float) 變數 foot。將腳的尺寸賦予到 foot，size=(int)foot+1。輸出腳的尺寸和鞋子的尺寸。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('前置運算','宣告兩個整數(int) 變數 i 和 s，i=2，s=++i +8，試想 s 的輸出結果並輸出 s 的值 (本題請直接 print("數字") 輸出答案，不使用printf(s)','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('後置運算','宣告兩個整數(int) 變數 i 和 s，i=2，s=8+ i++，試想 s 的輸出結果並輸出 s 的值 (本題請直接 print("數字") 輸出答案，不使用printf(s)。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('單位轉換','輸入英哩和碼數，轉換成公里，並輸出。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('多久到月球?','穿山甲閱讀課外書籍讀到：「音速的單位稱為馬赫，速度大約是每小時1225公里」。從地球到月球大約是384400公里，假設火箭的速度是馬赫，幫穿山甲計算從地球發射火箭需要多少天、多少小時才能抵達月球。(省略分鐘)','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
('幾隻石虎?幾隻藍腹鷴?','穿山甲舉辦地方派對，但只有聽見小組說有35個頭，100隻腳，穿山甲想知道究竟有幾隻石虎幾隻藍腹鷴?石虎有1個頭、4隻腳，藍腹鷴有1個頭、2隻腳。變數x代表藍腹鷴，y代表石虎，用聯立方程式計算石虎跟藍腹鷴的數量，幫忙穿山甲算出晚宴出席人數。','easy','operation',10,5,2,TRUE,'C','輸入','輸出'),
-- 流程控制
('可以報名駕訓班嗎?','在穿山甲的國家，年滿18歲才有資格去報名駕訓班。如果年紀>=18，就可以成功報名駕訓班，年紀<18，就會被通知等18歲再來。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('戀愛占卜','穿山甲想玩花瓣戀愛占卜，測試心儀的對象是不是喜歡自己。每拔掉一片花瓣就說他愛我、拔下一片則說他不愛我，如此交替，直至拔掉最後一片花瓣，就是愛情預言。穿山甲有2朵花，已知花瓣數，穿山甲都先從他愛我數起，第一朵和第二朵花的占卜結果是什麼呢?','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('領養狗狗','穿山甲觀察到街上存在一些流浪狗，想幫他們找主人。然而依據法規，領養人必須具有相關條件才能合法領養。為了方便過濾，穿山甲制定一些簡易的問題。第一個問題是領養者幾歲，若有20歲才能領養。第二個問題是居住空間否有足夠且安全(輸入y或n判斷)，有充足且安全的空間才能進到通過資格。通過後才會決定要不要面談以及和狗狗初步互動。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('貸款分級','銀行通常會將房子按地區分成A、B、C、D，A級地區為精華地段可貸款76%~80%，B級地區為發展中的重劃區可貸款71%~75%，C級地區唯一般鄉鎮可貸款66%~70%，D級地區為流動性較差的區域可貸款60%~65%。其他%數則為不能貸款。穿山甲近期準備買房，根據他想貸款的%數推測他的看的房在哪一級。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('特殊運算式','有a,b,c三個整數(int)，輸入的整數存在a和b，ru, 接著用特殊運算式找出比較大的值存在c (c的值會是a和b比較之後比較大的那個值)，最後輸出c。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('''goto''試試看','穿山甲在書上讀到goto是個無條件地跳躍指令，常用於為了執行效率以及精簡錯誤處理等。然而現代的程式設計避免使用，因為其語法破壞結構性。好奇心驅使，在比較兩數(int)的程式時，穿山甲想試著如果第一個數大於第二個數就用goto終止程式。請利用建立start跟stop標籤來達成。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('數字炸彈','穿山甲準備尾牙活動，他心想的數字是37，其他人需要猜1~100間的數字，如果沒猜隊就要一直猜，究竟誰能拿到穿山甲的紅包?','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
('月底領薪水','穿山甲在每個月的最後一天領薪水。輸入月份，輸出最後一天，讓穿山甲看看吧。','easy','flow control',10,5,2,TRUE,'C','輸入','輸出'),
-- 迴圈
('星星三角形',E'穿山甲最近在森林裡收集了好多閃亮亮的小星星，牠突發奇想，想把這些星星排成一座漂亮的三角形！\n\n這座三角形總共有 n 層，而且穿山甲對排列方式可是很講究的：\n\n第 1 層要放 1 個 *，\n第 2 層要放 2 個 *，\n第 3 層要放 3 個 *，\n依此類推，第 i 層就要放 i 個 *。\n\n請寫一個程式，幫助穿山甲依照指定的層數 n，成功排出這座閃閃發亮的星星三角形吧！','easy','loop',20,10,2,TRUE,'C','單筆輸入。輸入只有一個整數 n (1 <= n <= 100)','輸出整個三角形'),
('向右對齊星星三角形',E'穿山甲成功排出了第一座星星三角形後，看著自己的作品越看越滿意。不過牠靈機一動：「如果把星星全部靠右邊排，會不會更漂亮呢？」\n\n這次穿山甲想排出一座總共有 n 層，而且向右對齊的星星三角形。\n\n排列的規則和之前一樣：\n\n第 1 層要放 1 個 *，\n第 2 層要放 2 個 *，\n第 3 層要放 3 個 *，\n依此類推，第 i 層就要放 i 個 *。\n\n不過這一次，每一層的星星都必須向右對齊，因此在星星前面需要補上適當數量的空白。\n\n請寫一個程式，根據指定的層數 n，幫助穿山甲排出這座整整齊齊、向右對齊的星星三角形吧！', 'easy', 'loop', 20, 10, 2, TRUE, 'C', '單筆輸入。輸入只有一個整數 n (1 <= n <= 100)', '輸出整個三角形'),
('星星金字塔', E'有一天，穿山甲背著小背包出發旅行，來到了遙遠的沙漠。當牠第一次看到高聳又壯觀的金字塔時，忍不住抬起頭發出：「哇～～好大！」\n\n回到森林後，穿山甲還是對金字塔念念不忘，於是決定用自己最喜歡的 *，在電腦裡蓋一座屬於自己的星星金字塔！\n\n現在穿山甲想要建造一座共有 n 層的金字塔。\n\n第 i 層需要放置對應數量的 *，而且每一層都必須向中間對齊，讓整體看起來像一座左右對稱的金字塔。\n\n隨著層數增加，星星的數量也會跟著增加，金字塔會一層一層變得更寬。\n\n請寫一個程式，根據指定的層數 n，幫助穿山甲把這座整齊又壯觀的星星金字塔蓋出來吧！','easy','loop',20,10,2,TRUE,'C','單筆輸入。輸入只有一個整數 n (1 <= n <= 100)','輸出整個金字塔');

-- 陣列

-- # 測資表資料
INSERT INTO testcases (level_id, input_data, output_data, is_hidden) VALUES 
-- (1, 'world', 'hello, world', FALSE),
-- (1, 'angel', 'hello, angel', FALSE),
-- (1, '123', 'hello, 123', TRUE),
-- (1, '**', 'hello, **', TRUE),
-- (1, 'abc', 'hello, abc', TRUE),
-- (2, '5 10', '15', FALSE),
-- (2, '-1 -1', '-2', FALSE),
-- (2, '5 10', '15', TRUE),
-- (2, '123 123', '246', TRUE),
-- (2, '11111 -11111', '0', TRUE),
-- (2, '-1234 -1234', '-2468', TRUE),
-- (3, E'2\r\n5', 'y 大於 x', FALSE),
-- (3, E'5\r\n-6', 'x 大於 y', TRUE),
-- (4, '2345678', '2 3 4 5 6 7 8', FALSE),
-- (4, '2345891', '2 3 4 5 8 9 1', TRUE),
-- (5, '1329', E'年: 3\r\n週: 33\r\n天: 3', FALSE),
-- (5, '373', E'年: 1\r\n週: 1\r\n天: 1', TRUE),
-- (6, E'25\r\n38', '63', FALSE),
-- (6, E'80\r\n20', '100', TRUE),
-- (7, E'5\r\n8\r\n10\r\n-5\r\n25', E'正數個數：4\r\n上述正數的平均值 ：12.00', FALSE),
-- (7, E'6\r\n2\r\n12\r\n-9\r\n-1', E'正數個數： 3\r\n上述正數的平均值 ：2.00', TRUE),
-- (8, '25 45', '30 31 37 38 44 45', FALSE),
-- (8, '1 16', '2 3 9 10 16', TRUE),
-- (9, '5', E'n[0] = 5 \r\nn[1] = 15 \r\nn[2] = 45 \r\nn[3] = 135 \r\nn[4] = 405', FALSE),
-- (9, '3', E'n[0] = 3 \r\nn[1] = 9 \r\nn[2] = 27 \r\nn[3] = 81 \r\nn[4] = 243', TRUE),
-- (10, 'Welcome to w3resource.com.', E'出現頻率最高的字元 "e" \r\n出現次數：4', FALSE),
-- (10, 'Welcome to NCNU.com.', E'出現頻率最高的字元 "o" \r\n出現次數：3', TRUE),
-- (11, 'Welcome to w3resource.com', E'字串中母音的總數是：9\r\n字串中子音的總數是：12', FALSE),
-- (11, 'Welcome to NCNU.com', E'字串中母音的總數是：6\r\n字串中子音的總數是：10\r\n', TRUE),
-- (12, 'w3resource', '排序後字串看起來像：3ceeeorsuw', FALSE),
-- (12, 'openresource', E'排序後字串看起來像：\r\nceeenooprrsu\r\n', TRUE),
-- (13, E'This is a test string\r\ni\r\n', '字元 "i" 的頻率是：3', FALSE),
-- (13, E'i am happy\r\na\r\n', '字元 "a" 的頻率是：2', TRUE),
-- (14, '20', '20 的平方是：400.00', FALSE),
-- (14, '30', '30 的平方是：900.00', TRUE),
-- (15, '5', '輸入的數字是奇數', FALSE),
-- (15, '4', '輸入的數字是偶數', TRUE),
-- (16, '65', '二進制值是：1000001', FALSE),
-- (16, '55', '二進制值是：110111', TRUE),
-- -- 新測資
-- (17, '世界', '你好，世界', FALSE),
-- (17, 'Pangolin', '你好，Pangolin', FALSE),
-- (17, '穿山甲', '你好，穿山甲', TRUE),
-- (17, 'Hello', '你好，Hello', TRUE),
-- (18, '6 6 6', '3 6', FALSE),
-- (18, '7 9 7', '2 9 7', FALSE),
-- (18, '4 1 8', '1 8 4 1', FALSE),
-- (19, '20.0 30.0', '體積為：37680.00 cm', FALSE),
-- (19, '30.5 40.7', '體積為：118884.09 cm', FALSE),
-- (19, '3.55 7.0', '體積為：277.01 cm', TRUE),
-- (19, '8.05 7.6', '體積為：1546.45 cm', TRUE),
-- (20, '5', '奇數', FALSE),
-- (20, '18', '偶數', FALSE),
-- (20, '0', '不分辨', FALSE),
-- (21, '5', 'Friday', FALSE),
-- (21, '9', '錯誤', FALSE),
-- (21, 'Q', '錯誤', TRUE),
-- (22, E'1\n1 1 0 0 0 1 1\n1 0 0 0 1 1 0', 'AC', FALSE),
-- (22, E'1\n0 1 1 0 1 1 1\n1 0 1 1 0 0 0', 'None', FALSE),
-- (22, E'2\n0 1 1 0 0 0 1\n1 0 1 1 0 1 1\n0 1 0 0 0 0 1\n0 0 0 0 0 1 1', E'AB\nABC', FALSE),
-- (23, E'3 10\n50 20 45','0',FALSE),
-- (23, E'6 20\n30 20 45 38 10 20','25',FALSE),
-- (24, E'3\n2 0 4','2',FALSE),
-- (24, E'9\n0 5 3 0 6 4 0 1 0','10',FALSE),
-- (25, '3', E'*\n**\n***', FALSE),
-- (25, '5', E'*\n**\n***\n****\n*****', FALSE),
-- (26, '3', E'  *\n  **\n  ***', FALSE),
-- (26, '5', E'    *\n   **\n  ***\n ****\n*****', FALSE),
-- (27, '3', E'  *  \n *** \n*****', FALSE),
-- (27, '5', E'    *    \n   ***   \n  *****  \n ******* \n*********', FALSE),
-- (28, '10 8','1', FALSE),
-- (28, '100 80','6', FALSE),
-- (28, '47 47','-1',FALSE),
-- (28, '99000 0','1000', TRUE),
-- 基礎練習
(1, '', E'穿山甲森林大學\n資訊管理系\n一年級', FALSE),
(2, '5', '8', FALSE),
(2, '10', '13', FALSE),
(3, E'5\n5', '10', FALSE),
(3, E'12\n50', '62', TRUE),
(3, E'-3\n-222', '-225', FALSE),
(4, '', '1',FALSE),
(5, 'A', E'A\n65\n66', FALSE),
(5, '0', E'0\n48\n49', FALSE),
(5, 'a', E'a\n97\n98', TRUE),
(6, '10', '8', TRUE),
(6, '17', '15', FALSE),
(6, '100', '64', FALSE),
-- 運算
(7, '', 's=a*b%c=2', FALSE),
(8, '', '77', FALSE),
(9, '', E'1.00\n1.50', FALSE),
(10, '', E'腳的尺寸:5.5\n鞋子尺寸:6', FALSE),
(11, '', '11', TRUE),
(12, '', '10', TRUE),
(13, E'487\n563', '784.098', FALSE),
(14, '', E'天數 13\n時數 1', FALSE),
(15, '35 100', '藍腹鷴有20隻，石虎有15隻', FALSE),
-- 流程控制
(16, '18', '可以報名駕訓班', FALSE),
(16, '17', '還沒18歲，不能報名', FALSE),
(17, '20', '他不愛我', FALSE),
(17, '11', '他愛我', FALSE),
(18, E'18\ny', '不符資格', FALSE),
(18, E'20\nn', '不符資格', FALSE),
(18, E'20\ny', '符合資格', FALSE),
(19, '91', '不能貸款', FALSE),
(19, '80', 'A', FALSE),
(19, '70', 'C', FALSE),
(19, '59', '不能貸款', FALSE),
(20, '5 8', '8', FALSE),
(20, '19 4', '19', FALSE),
(21, '98 63', '結束程式', FALSE),
(22, '50', '沒猜到', FALSE),
(22, '6', '沒猜到', FALSE),
(22, '37', '猜對了', FALSE),
(23, '2', '28', FALSE),
(23, '7', '31', FALSE),
(23, '11', '30', FALSE),
(23, '13', '輸入錯誤', FALSE),
-- 迴圈
(24, '3', E'*\n**\n***', FALSE),
(24, '5', E'*\n**\n***\n****\n*****', FALSE),
(25, '3', E'  *\n **\n***', FALSE),
(25, '5', E'    *\n   **\n  ***\n ****\n*****', FALSE),
(26, '3', E'  *  \n *** \n*****', FALSE),
(26, '5', E'    *    \n   ***   \n  *****  \n ******* \n*********', FALSE);
-- 陣列
-- # 商店表資料
INSERT INTO shop (good_name, goods_price, goods_info) VALUES 
('普通肥料', 10, '單價為10花瓣，可以增加培育值。');


-- 前測的10題
INSERT INTO pretest_questions (image_url, question_text, options, correct_answer_index, explanation) VALUES
('./assets/pretest/q1.png', 'a, b的值為何?', '["a=15.5, b=10.5", "a=16, b=11", "a=10, b=5", "a=10.5, b=5.5" , "程式錯誤"]', 1, '程式設定 a=5，接著將 a=5 代入 b=3+a2-a/2，得到 b=3+52-5/2。因為乘除法要先計算，所以 5*2=10，而 5/2=2（因為 int 是整數型態，小數部分會被捨去），因此 b=3+10-2=11。接著執行 a=a+b，將 a=5 和 b=11 代入，得到 a=5+11=16，所以最後答案為 a=16，b=11。'),
('./assets/pretest/q2.png', '已知執行結果為右圖。則左圖程式碼第7行，黃色部分應為?', '["j<i", "j>i", "j<=i", "j>=i"]', 0, '外層迴圈設定 i=0，每次執行後 i 加 1，直到 i=5 時停止。內層迴圈設定 j=0，每次執行後 j 加 2，並且只有在 j<i 時才會執行 printf("%d ",i+j)。當 i=0 時，因為 j=0 不小於 i，所以不輸出；當 i=1 時，輸出 1；當 i=2 時，輸出 2；當 i=3 時，輸出 3、5；當 i=4 時，輸出 4、6。因此最後輸出結果為 1 2 3 5 4 6，與題目右圖相同，所以正確答案是 j<i。'),
('./assets/pretest/q3.png', '下圖程式碼，輸出為何?', '["10 4", "45 10", "16 7", "25 9"]', 2, '程式設定 t=0，外層迴圈從 i=0 開始，每次 i 加 1，直到 i=10 時停止。當 i%2==0 時，代表 i 是偶數，會執行 continue 跳過後面的程式，因此只有奇數會進行 t+=i 的累加。當 i=1 時，t=1；i=3 時，t=4；i=5 時，t=9；i=7 時，t=16。此時判斷 t>2*i，也就是 16>14，條件成立，因此執行 break 結束迴圈。最後 printf 輸出 t 和 i 的值，所以答案為 16 7。'),
('./assets/pretest/q4.png', '根據下方程式碼，輸出為何?', '["5 1", "5 0", "-3 -1", "-5 -1","以上皆非或程式錯誤"]', 2, '程式設定陣列 a[5]={1}，代表 a[0]=1，其餘 a[1] 到 a[4] 都是 0，並設定 s=0。接著 p=a，讓指標 p 指向陣列的第一個元素。for 迴圈從 i=0 開始，每次 i 加 1，指標 p 也會移動到下一個元素。當 *p==0 時，就會將該元素改成 -1，接著執行 s+=*p 進行累加。因此第一次 s=1，之後四次各減 1，最後 s=1-1-1-1-1=-3，而 a[2] 也被改成 -1，所以輸出結果為 -3 -1。'),
('./assets/pretest/no.png', 'pow(2,3) 結果是?', '["5.0", "6.0", "8.0", "9.0"]', 2, '因為 pow(2,3) 代表 2 的 3 次方，也就是 2×2×2=8，而 pow() 函式的回傳型態為 double（浮點數），因此結果為 8.0。'),
('./assets/pretest/no.png', '在switch敘述內，各條件的指令是', '["for", "if", "continue", "case"]', 3, 'switch 敘述是用來進行多重條件判斷的，而 case 是用來指定各個條件的指令。程式會根據 switch 括號內的值，選擇符合的 case 來執行對應的程式碼，因此正確答案是 case。'),
('./assets/pretest/q7.png', '觀察左圖程式碼，在不修改程式之第9行、第12行程式碼的前提，最少需要修改幾行程式碼才能得到右圖的輸出?', '["0", "1", "2", "3"]', 1, '程式設定 k=4、m=1，外層迴圈從 i=1 開始執行到 i=5。第一個內層迴圈負責輸出空白，每次執行完後 k 減 1，因此空白數量依序為 4、3、2、1、0；第二個內層迴圈負責輸出星號，每次執行完後 m 加 1，因此星號數量依序為 1、2、3、4、5。但題目右圖的星號數量是 1、3、5、7、9，所以必須將第 17 行的 m=m+1 改成 m=m+2，才能得到右圖的金字塔形狀。因此只需要修改 1 行程式碼。'),
('./assets/pretest/q8.png', '如果A是一個可處存 n 比整數資料的列表，且資料處存在 A[0]~A[n-1]。經過下圖程式碼運算之後，以下和者"不一定"正確?', '["p是A列表資料中的最大值", "q是A列表資料中的最小值", "q<p", "A[0]<=p"]', 2, '程式設定 p=q=A[0]，代表 p 和 q 一開始都是陣列的第一個數值。接著透過 for 迴圈，從 i=1 開始依序比較陣列中的每個元素。當 A[i]>p 時，就將 p 更新成較大的數值，因此 p 最後會是陣列中的最大值；當 A[i]3，條件不成立。'),
('./assets/pretest/q9.png', '若 q 字串由小排到大之後,輸出為何?', '["1", "2", "3", "4","以上皆非或程式錯誤"]', 1, '程式設定字串 q="apaltpptpay"，並設定 what=1、cnt=1。接著透過 for 迴圈，從 i=1 開始依序比較字串中相鄰的兩個字元。當 q[i]==q[i-1] 時，代表兩個字元相同，就讓 cnt 加 1，如果 cnt 大於 what，就更新 what 的值；如果兩個字元不同，就將 cnt 重新設為 1。因為字串中只有兩個連續的 p，而且其他相鄰字元都不相同，所以 cnt 最大只會達到 2，what 最後也會更新為 2，因此程式輸出結果為 2。'),
('./assets/pretest/q10.png', '根據下方程式碼，輸出為何?', '["3", "8", "10", "12"]', 1, '程式設定陣列 a[4]={3,5,12,18}，並設定 ans=0。接著透過 for 迴圈，從 i=0 開始執行到 i=2，每次呼叫 g(a[i],a[i+1]) 函式。函式 g 是利用遞迴的方式計算兩個數字的最大公因數，當 y=0 時就回傳 x；當 x>=y 時，就將 x 減去 y 繼續計算，否則交換 x 和 y。當 i=0 時，計算 g(3,5)=1；當 i=1 時，計算 g(5,12)=1；當 i=2 時，計算 g(12,18)=6。最後將三次結果相加，得到 ans=1+1+6=8，因此程式輸出結果為 8。');