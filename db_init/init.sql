[cite_start]-- 1. Users 使用者表 [cite: 1]
CREATE TABLE users (
    [cite_start]user_id BIGSERIAL PRIMARY KEY, -- 自動遞增 [cite: 2]
    [cite_start]username VARCHAR(10) NOT NULL, -- 帳號 [cite: 2]
    [cite_start]password VARCHAR(255) NOT NULL, -- 密碼 [cite: 2]
    [cite_start]created TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, -- 創建帳號時間 [cite: 2]
    [cite_start]easy_token BIGINT DEFAULT 0, -- 簡單難度花瓣數 [cite: 2]
    [cite_start]easy_tree_level INT DEFAULT 1, -- 非必要(? [cite: 2]
    [cite_start]medium_token BIGINT DEFAULT 0, -- 中等難度花瓣數 [cite: 2]
    medium_tree_level INT DEFAULT 1, 
    [cite_start]hard_token BIGINT DEFAULT 0, -- 困難難度花瓣數 [cite: 2]
    hard_tree_level INT DEFAULT 1,
    [cite_start]gmail VARCHAR(50), -- Gmail帳號 [cite: 2]
    [cite_start]usertype VARCHAR(20) DEFAULT 'student' -- 使用者類型(權限) [cite: 2]
);

[cite_start]-- 2. Level 關卡表 [cite: 3]
CREATE TABLE levels (
    [cite_start]level_id BIGSERIAL PRIMARY KEY, -- 自動遞增 [cite: 4]
    [cite_start]title TEXT NOT NULL, -- 關卡名稱 [cite: 4]
    [cite_start]description TEXT, -- 關卡描述 [cite: 4]
    [cite_start]difficulty VARCHAR(10) CHECK (difficulty IN ('easy', 'medium', 'hard')), -- 關卡難度 [cite: 4]
    [cite_start]label TEXT, -- 關卡標籤 [cite: 4]
    [cite_start]token BIGINT DEFAULT 0, -- 過關可獲得獎勵數 [cite: 4]
    [cite_start]active BOOLEAN DEFAULT TRUE, -- 開放有無開放 [cite: 4]
    [cite_start]level_language TEXT DEFAULT 'C', -- 關卡語言 [cite: 4]
    [cite_start]input_example TEXT, -- 輸入示範 [cite: 4]
    [cite_start]output_example TEXT -- 輸出示範 [cite: 4]
);

[cite_start]-- 3. User level 通關紀錄表 [cite: 5]
CREATE TABLE user_level_records (
    [cite_start]user_level_id BIGSERIAL PRIMARY KEY, -- 自動遞增 [cite: 6]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID [cite: 6]
    [cite_start]level_id BIGINT REFERENCES levels(level_id) ON DELETE CASCADE, -- 關卡ID [cite: 6]
    [cite_start]status VARCHAR(20) CHECK (status IN ('playing', 'completed', 'not_started')), -- 關卡狀態 [cite: 6]
    [cite_start]begin_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, -- 開始時間 [cite: 6]
    [cite_start]completed_at TIMESTAMPTZ -- 通關時間 [cite: 6]
);

[cite_start]-- 4. programSubmit 程式碼提交表 [cite: 7]
CREATE TABLE program_submit (
    [cite_start]submit_id BIGSERIAL PRIMARY KEY, -- 自動遞增 [cite: 8]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID [cite: 8]
    [cite_start]level_id BIGINT REFERENCES levels(level_id) ON DELETE CASCADE, -- 關卡ID [cite: 8]
    [cite_start]status VARCHAR(20), -- 提交結果(error…),有無通關 [cite: 8]
    [cite_start]code TEXT NOT NULL, -- 程式碼內容 [cite: 8]
    [cite_start]submit_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP -- 提交時間 [cite: 8]
);

[cite_start]-- 5. AI_chat 和AI的對話紀錄表 [cite: 9]
CREATE TABLE ai_chat (
    [cite_start]aichat_id BIGSERIAL PRIMARY KEY, -- 自動遞增 [cite: 10]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID [cite: 10]
    [cite_start]level_id BIGINT REFERENCES levels(level_id) ON DELETE CASCADE, -- 關卡ID [cite: 10]
    [cite_start]role VARCHAR(10) CHECK (role IN ('ai', 'user')), -- 發言人(ai/user) [cite: 10]
    [cite_start]message TEXT NOT NULL, -- 對話內容 [cite: 10]
    [cite_start]chat_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, -- 對話時間 [cite: 10]
    [cite_start]token_use BIGINT DEFAULT 0 -- 消耗的token數 [cite: 10]
);