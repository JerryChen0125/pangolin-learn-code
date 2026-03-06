[cite_start]-- 建立使用者表 (Users) [cite: 1]
CREATE TABLE IF NOT EXISTS users (
    [cite_start]user_id BIGSERIAL PRIMARY KEY, -- 使用者ID，自動遞增 [cite: 2]
    [cite_start]username VARCHAR(10), -- 帳號 [cite: 2]
    [cite_start]password VARCHAR(255), -- 密碼 [cite: 2]
    [cite_start]created TIMESTAMPTZ, -- 創建帳號時間 [cite: 2]
    [cite_start]total_petals BIGINT, -- 總累積花瓣數，用於排行 [cite: 2]
    [cite_start]own_petals BIGINT, -- 花瓣數，用於購物 [cite: 2]
    [cite_start]fertilizer BIGINT, -- 肥料數量 [cite: 2]
    [cite_start]tree_growing BIGINT, -- 櫻花樹進度 [cite: 2]
    [cite_start]gmail VARCHAR(50), -- Gmail帳號，用於驗證，視未來需求 [cite: 2]
    [cite_start]usertype VARCHAR(20) CHECK (usertype IN ('user', 'admin')) -- 使用者類型(權限)，視未來需求 [cite: 2]
);

[cite_start]-- 建立關卡表 (Level) [cite: 3]
CREATE TABLE IF NOT EXISTS level (
    [cite_start]level_id BIGSERIAL PRIMARY KEY, -- 關卡ID，自動遞增 [cite: 4]
    [cite_start]title TEXT, -- 關卡名稱 [cite: 4]
    [cite_start]description TEXT, -- 關卡描述 [cite: 4]
    [cite_start]difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'medium', 'hard')), -- 關卡難度 [cite: 4]
    [cite_start]label TEXT, -- 關卡標籤，視未來需求 [cite: 4]
    [cite_start]petals BIGINT, -- 過關可獲得花瓣數 [cite: 4]
    [cite_start]active BOOLEAN, -- 開放有無開放，視未來需求 [cite: 4]
    [cite_start]level_language TEXT, -- 關卡語言，視未來需求 [cite: 4]
    [cite_start]input_description TEXT, -- 輸入說明 [cite: 4]
    [cite_start]output_description TEXT -- 輸出說明 [cite: 4]
);

[cite_start]-- 建立測資表 (Testcases) [cite: 5]
CREATE TABLE IF NOT EXISTS testcases (
    [cite_start]cases_id BIGSERIAL PRIMARY KEY, -- 測資ID，自動遞增 [cite: 6]
    [cite_start]level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK) [cite: 6]
    [cite_start]input_data TEXT, -- 輸入範例 [cite: 6]
    [cite_start]output_data TEXT, -- 輸出範例 [cite: 6]
    [cite_start]is_hidden BOOLEAN -- 是否隱藏範例 [cite: 6]
);

[cite_start]-- 建立通關紀錄表 (User level) [cite: 7]
CREATE TABLE IF NOT EXISTS user_level (
    [cite_start]user_level_id BIGSERIAL PRIMARY KEY, -- 通關紀錄ID，自動遞增 [cite: 8]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK) [cite: 8]
    [cite_start]level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK) [cite: 8]
    [cite_start]status VARCHAR(20) CHECK (status IN ('Not started', 'in progress', 'Completed')), -- 關卡狀態 (作答中、未開始…) [cite: 8]
    [cite_start]begin_at TIMESTAMPTZ, -- 開始時間 [cite: 8]
    [cite_start]completed_at TIMESTAMPTZ, -- 通關時間 [cite: 8]
    [cite_start]last_activity_at TIMESTAMPTZ -- 最後活動時間 [cite: 8]
);

[cite_start]-- 建立程式碼提交表 (programSubmit) [cite: 9]
CREATE TABLE IF NOT EXISTS program_submit (
    [cite_start]pro_sub_id BIGSERIAL PRIMARY KEY, -- 程式碼提交ID，自動遞增 [cite: 10]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK) [cite: 10]
    [cite_start]level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK) [cite: 10]
    [cite_start]status VARCHAR(20) CHECK (status IN ('correct', 'error')), -- 提交結果，有無通關，(計算正確率) [cite: 10]
    [cite_start]code TEXT, -- 程式碼內容 [cite: 10]
    [cite_start]submit_at TIMESTAMPTZ, -- 提交時間 [cite: 10]
    [cite_start]error_message TEXT -- 錯誤訊息，給AI偵錯 [cite: 10]
);

[cite_start]-- 建立和AI的對話紀錄表 (AI_chat) [cite: 11]
CREATE TABLE IF NOT EXISTS ai_chat (
    [cite_start]ai_chat_id BIGSERIAL PRIMARY KEY, -- 對話ID，自動遞增 [cite: 12]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK) [cite: 12]
    [cite_start]pro_sub_id BIGINT REFERENCES program_submit(pro_sub_id) ON DELETE SET NULL, -- 程式碼提交ID，可為空 (FK) [cite: 12]
    [cite_start]role VARCHAR(10) CHECK (role IN ('ai', 'user')), -- 發言人(ai/user) [cite: 12]
    [cite_start]message TEXT, -- 對話內容 [cite: 12]
    [cite_start]chat_at TIMESTAMPTZ, -- 對話時間 [cite: 12]
    [cite_start]token_use BIGINT, -- 消耗的token數，視未來需求 [cite: 12]
    [cite_start]trigger_event VARCHAR(20) CHECK(trigger_event IN ('user_ask', 'on_submit', 'idle_timeout', 'periodic')) -- 觸發事件類型,(提問/提交/閒置/固定時間) [cite: 12]
);

[cite_start]-- 建立商店表 (shop) [cite: 13]
CREATE TABLE IF NOT EXISTS shop (
    [cite_start]goods_id BIGSERIAL PRIMARY KEY, -- 商品ID，自動遞增 [cite: 14]
    [cite_start]good_name TEXT, -- 商品名稱 [cite: 14]
    [cite_start]goods_price BIGINT, -- 商品價格 [cite: 14]
    [cite_start]goods_info TEXT -- 商品資訊，Ex:肥料 [cite: 14]
);

[cite_start]-- 建立資產變動紀錄表 (Asset_transactions) [cite: 15]
CREATE TABLE IF NOT EXISTS asset_transactions (
    [cite_start]trans_id BIGSERIAL PRIMARY KEY, -- 交易紀錄ID，自動遞增 [cite: 16]
    [cite_start]user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK) [cite: 16]
    [cite_start]change_reason TEXT, -- 變動原因 [cite: 16]
    [cite_start]petal_change BIGINT, -- 花瓣變動量 [cite: 16]
    [cite_start]fertilizer_change BIGINT, -- 肥料變動量 [cite: 16]
    [cite_start]created_at TIMESTAMPTZ -- 變動時間 [cite: 16]
);

[cite_start]-- 建立教材表 (Textbook) [cite: 17]
CREATE TABLE IF NOT EXISTS textbook (
    [cite_start]textbook_id BIGSERIAL PRIMARY KEY, -- 教材ID，自動遞增 [cite: 18]
    [cite_start]concept_tag TEXT, -- 概念標籤 [cite: 18]
    [cite_start]textbook_title TEXT, -- 教材標題 [cite: 18]
    [cite_start]textbook_content TEXT, -- 教材內容 [cite: 18]
    [cite_start]textbook_url TEXT -- 教材連結(如有) [cite: 18]
);

[cite_start]-- 建立選擇題庫表 (Quizzes) [cite: 19]
CREATE TABLE IF NOT EXISTS quizzes (
    [cite_start]quiz_id BIGSERIAL PRIMARY KEY, -- 選擇題ID，自動遞增 [cite: 20]
    [cite_start]textbook_id BIGINT REFERENCES textbook(textbook_id) ON DELETE CASCADE, -- 教材ID (FK) [cite: 20]
    [cite_start]question TEXT, -- 問題 [cite: 20]
    [cite_start]options JSONB, -- 選項，舉例JSONB：["選項", "選項", "選項", "選項"] [cite: 20, 21, 22]
    [cite_start]correct_answer TEXT -- 正解 [cite: 20]
);