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
    begin_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, level_id) --  [防呆] 確保一位玩家在同一關只有一筆主要進度紀錄
);

-- 5. 建立程式碼提交表 (programSubmit)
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
    pro_sub_id BIGINT REFERENCES program_submit(pro_sub_id) ON DELETE SET NULL,
    role VARCHAR(10) CHECK (role IN ('ai', 'user')),
    message TEXT,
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
    submission_id BIGSERIAL PRIMARY KEY, -- 🌟 修正：從 log_id 改為 submission_id
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL, -- 'success' 或 'error'
    error_message TEXT,          -- 🌟 修正：建議與 program_submit 統一命名
    code TEXT,                   -- 儲存學生送出的程式碼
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

---------------------------------------------------------
-- 第二部分：新增資料 (指定欄位寫法)
---------------------------------------------------------

-- # users 表資料
INSERT INTO users (username, password, created_at, total_petals, own_crystal, fertilizer, tree_growing, email, usertype) VALUES
    ('student1', 'student1', '2024-03-11 14:20:00', 60, 60, 20, 0, 'student1@gmail.com', 'user'),
    ('student2', 'student2', '2024-03-11 14:21:00', 80, 80, 30, 1, 'student2@gmail.com', 'user'),
    ('student3', 'student3', '2024-03-11 14:22:00', 90, 80, 30, 3, 'student3@gmail.com', 'user'),
    ('student4', 'student4', '2024-03-11 14:23:00', 50, 80, 30, 8, 'student4@gmail.com', 'user'),
    ('student5', 'student5', '2024-03-11 14:24:00', 30, 80, 30, 15, 'student5@gmail.com', 'user'),
    ('student6', 'student6', '2024-03-11 14:25:00', 40, 80, 30, 25, 'student6@gmail.com', 'user'),
    ('student7', 'student7', '2024-03-11 14:26:00', 10, 80, 30, 45, 'student7@gmail.com', 'user'),
    ('student8', 'student8', '2024-03-11 14:27:00', 110, 110, 15, 80, 'student8@gmail.com', 'user'),
    ('student9', 'student9', '2024-03-11 14:28:00', 120, 120, 35, 140, 'student9@gmail.com', 'user');

-- # level 表資料
INSERT INTO level (title, description, difficulty, label, petals, pass_crystal, repeat_pass_fertilizer, active, level_language, input_description, output_description) VALUES 
('輸入', '學習所有程式語言的第一個練習題：請寫一個程式，可以讀入指定的字串，並且輸出指定的字串。例如：輸入字串 "world"，則請輸出 "hello, world"。', 'easy', 'Basic Concepts', 10, 5, 2, TRUE, 'C', '輸入總共一行，內含一組文字。', '輸出題目指定的文字。'),
('找出和', '請寫一個程式，讀入兩個數字，並求出它們的和。', 'easy', 'input and output', 10, 5, 2, TRUE, 'C', '每組輸入共一行，內含有兩個整數 a, b，以空白隔開，a, b絕對值皆小於10的6次方。', '對於每組輸入，輸出該兩整數的和。'),
('兩個之中最大值', '編寫一個程式，利用指標找出輸入的兩個數字中較大的那個。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請依序輸入兩個整數 x 和 y。', '輸出 x 和 y 的值，並判斷和印出哪一個數字較大。'),
('分隔數字', '編寫一個 C 程式，接收一個七位或八位數字，將其分成單獨的數字，並將每個數字以兩個空格隔開印出。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請輸入一個七位或八位的整數。', '輸出單獨的數字，每個數字之間有兩個空格。'),
('日期轉換', '編寫一個 C 程式，將指定的日期（天數）轉換為年、週和天 (注意：忽略閏年)。', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個表示總天數的整數。', '輸出等效的年、週和天數，例如：年: X、週: Y、天: Z。'),
('計算兩整數之和', '編寫一個 C 程式，接收使用者輸入的兩個整數，並計算它們的總和', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數', '輸出這兩個整數的總和'),
('計數正數並計算平均值', '編寫一個 C 程式，讀取 5 個數字，計算正數的個數，並印出所有正數的平均值', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入 5 個整數', '依序輸出： 1. 正數的個數。 2. 所有正數的平均值（保留兩位小數）'),
('找出不可被 7 整除且餘數為 2 或 3 的整數', '編寫一個 C 程式，找出在兩個給定整數(包含)之間，不可被 7 整除且餘數為 2 或 3 的所有整數', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數（作為範圍的起點和終點）', '輸出在給定範圍內所有符合條件的整數（不可被 7 整除且餘數為 2 或 3）'),
('填充陣列', '編寫一個 C 程式，讀取並印出一個長度為 7 的陣列中的元素。在印出之前，從第二個位置開始，將每個元素設定為前一個元素的三倍', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入陣列中第一個元素的值（整數）', '輸出陣列的每個元素及其值，其中第一個元素為輸入值，後續元素為前一個元素的三倍'),
('最大頻率字元', '編寫一個 C 程式，找出一個字串中出現次數最多的字元', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出出現頻率最高的字元及其出現次數'),
('計算母音與子音', '編寫一個 C 程式，計算一個字串中母音和子音的總數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出字串中母音的總數和子音的總數'),
('排序字串陣列', '編寫一個 C 程式，以升序排序一個字串陣列', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個包含多個字串的陣列', '輸出排序後的字串陣列（升序）'),
('字元頻率', '編寫一個 C 程式，找出字元的頻率', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出指定字元在字串中出現的頻率（次數）'),
('平方計算 (函式變體)', '編寫一個 C 程式，使用函式計算任意數字的平方', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個數字', '輸出該數字的平方值（保留兩位小數）'),
('奇偶數檢查 (函式變體)', '編寫一個 C 程式，使用函式檢查一個給定數字是奇數還是偶數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個整數', '輸出該數字是奇數還是偶數的判斷結果'),
('十進制轉二進制 (函式變體)', '編寫一個 C 程式，使用函式將十進制數字轉換為二進制數字', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個十進制整數', '輸出該十進制數對應的二進制值'),
-- 更新的題目
('你好，世界!', '穿山甲撥開泥土，拍一拍身上的泥巴，準備和迎面而來的世界說好。世界的一切美好，穿山甲迫不期待和每個人說好。請寫一個 C 語言程式幫助穿山甲說出「你好，世界」，並且要能夠讀取字串，讓穿山甲能夠和對應的對象說出「你好，XX」的程式。', 'easy', 'input and output', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
('數字收藏', '穿山甲在森林散步時，撿到了三顆刻著數字的神秘小石頭，每顆石頭上都刻著一個介於 1～9 的整數，分別為 A1、A2、A3。穿山甲發現，有些石頭上的數字可能一模一樣，牠想知道這三個數字中，出現最多次的數字總共出現了幾次。請先輸出一個正整數 P，代表相同數字出現的最多次數。接著穿山甲想把收藏整理得整整齊齊。請將 A1、A2、A3 中重複的數字去除，只保留一個，再將剩下的數字按照由大到小的順序依序輸出。快幫穿山甲整理好牠今天撿到的神秘數字石頭吧！', 'medium', 'input and output', 20, 10, 2, TRUE, 'C', '輸入數字', '輸出數字'),
('計算其土壤體積','穿山甲要挖圓柱形的樹洞種櫻花樹，給定半徑、高(數值為浮點數)。請寫一個程式（記得 #include <math.h>），計算體積並印出「體積為：%.2f cm」。圓周率以3.14計算。計算後的體積取至小數點第二位。', 'easy', 'operation', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
('奇偶數分辨', '穿山甲有許多花朵，他需要分辨該花瓣是奇數還是偶數的花朵。若是奇數，需要顯示「奇數」；若是偶數，需要顯示「偶數」、若為0則顯示「不分辨」。請判斷以下花朵的花瓣數。', 'easy', 'flow control', 20, 10, 2, TRUE, 'C', '輸入數字', '輸出數字'),
('What day is today?', '穿山甲想學英文，請幫助穿山甲寫個程式，只要輸入數字，就能轉化為對應的星期英文單字。需要顯示「請輸入阿拉伯數字: 」的提示，讀取輸入的數字(1~7的整數)，1為Monday，以此類推。判斷需使用switch...case語法，並且如果輸入非數字、非1~7的值時顯示「錯誤」', 'easy', 'flow control', 20, 10, 2, TRUE, 'C', '輸入字串', '輸出字串'),
('七言對聯大考驗', E'春節快到了，穿山甲想在森林入口掛上一副漂亮的七言對聯！\n\n中文依照發音可以分為平聲與仄聲，使用 0 代表平聲、1 代表仄聲。\n\n七言對聯有三個限制：\nA：二四不同二六同\nB：仄起平收\nC：上下相對\n\n請幫助穿山甲判斷每組對聯違反了哪些規則。', 'hard', 'loop', 20, 10, 2, TRUE, 'C', '輸入一個正整數  n(1<=n<=30) 代表對聯數量，接下來有 2n 行，每行有 7 個數字，數字不是 0 就是 1   ',  '對於每個對聯，輸出一行表示它違反了哪些規則，若三個規則都遵守則輸出 None'),
('穿山甲的花瓣交易所', E'最近森林裡開了一間「花瓣交易所」，穿山甲聽說只要掌握買低賣高的技巧，就有機會賺到更多花瓣！於是牠拿出每天記錄的花瓣價格，準備用程式來執行自己的交易策略。\n\n已知共有 n 個時間點，花瓣的歷史價格依序為 a[1], a[2], ..., a[n]，穿山甲制定了以下交易規則：\n\n1. 穿山甲在同一時間最多只會持有一份花瓣商品，並且會在時間點 1 以價格 a[1] 買進第一份商品。\n\n2. 如果穿山甲目前持有商品，且當初的買進價格為 x，當牠遇到價格 y >= x + D 時，就會立刻賣出，並獲得 y - x 的利潤。\n\n3. 如果穿山甲目前沒有持有商品，且上一次賣出的價格為 x，當牠遇到價格 y <= x - D 時，就會再次買進商品，等待下一次賺取花瓣的機會。\n\n請依照上述規則，計算穿山甲完成所有交易後一共獲得多少利潤。\n\n如果到了最後一個時間點，穿山甲手上仍然持有尚未賣出的商品，則這筆交易不計算任何損益，直接忽略即可。\n\n快幫穿山甲看看，牠的花瓣交易策略最後能賺到多少花瓣吧！','hard','array',20, 10, 2,'TRUE','C', E'第一行輸入兩個正整數 n, D，接下來有 n 個正整數，代表每個時間點股票的價格。\n\n數字範圍\n\n- 1<=n<=100, 1<=D<=100\n- 1<=a[i]<=100','輸出一個正整數，代表總利潤。'),

-- # 測資表資料
INSERT INTO testcases (level_id, input_data, output_data, is_hidden) VALUES 
(1, 'world', 'hello, world', FALSE),
(1, 'angel', 'hello, angel', FALSE),
(1, '123', 'hello, 123', TRUE),
(1, '**', 'hello, **', TRUE),
(1, 'abc', 'hello, abc', TRUE),
(2, '5 10', '15', FALSE),
(2, '-1 -1', '-2', FALSE),
(2, '5 10', '15', TRUE),
(2, '123 123', '246', TRUE),
(2, '11111 -11111', '0', TRUE),
(2, '-1234 -1234', '-2468', TRUE),
(3, E'2\r\n5', 'y 大於 x', FALSE),
(3, E'5\r\n-6', 'x 大於 y', TRUE),
(4, '2345678', '2 3 4 5 6 7 8', FALSE),
(4, '2345891', '2 3 4 5 8 9 1', TRUE),
(5, '1329', E'年: 3\r\n週: 33\r\n天: 3', FALSE),
(5, '373', E'年: 1\r\n週: 1\r\n天: 1', TRUE),
(6, E'25\r\n38', '63', FALSE),
(6, E'80\r\n20', '100', TRUE),
(7, E'5\r\n8\r\n10\r\n-5\r\n25', E'正數個數：4\r\n上述正數的平均值 ：12.00', FALSE),
(7, E'6\r\n2\r\n12\r\n-9\r\n-1', E'正數個數： 3\r\n上述正數的平均值 ：2.00', TRUE),
(8, '25 45', '30 31 37 38 44 45', FALSE),
(8, '1 16', '2 3 9 10 16', TRUE),
(9, '5', E'n[0] = 5 \r\nn[1] = 15 \r\nn[2] = 45 \r\nn[3] = 135 \r\nn[4] = 405', FALSE),
(9, '3', E'n[0] = 3 \r\nn[1] = 9 \r\nn[2] = 27 \r\nn[3] = 81 \r\nn[4] = 243', TRUE),
(10, 'Welcome to w3resource.com.', E'出現頻率最高的字元 "e" \r\n出現次數：4', FALSE),
(10, 'Welcome to NCNU.com.', E'出現頻率最高的字元 "o" \r\n出現次數：3', TRUE),
(11, 'Welcome to w3resource.com', E'字串中母音的總數是：9\r\n字串中子音的總數是：12', FALSE),
(11, 'Welcome to NCNU.com', E'字串中母音的總數是：6\r\n字串中子音的總數是：10\r\n', TRUE),
(12, 'w3resource', '排序後字串看起來像：3ceeeorsuw', FALSE),
(12, 'openresource', E'排序後字串看起來像：\r\nceeenooprrsu\r\n', TRUE),
(13, E'This is a test string\r\ni\r\n', '字元 "i" 的頻率是：3', FALSE),
(13, E'i am happy\r\na\r\n', '字元 "a" 的頻率是：2', TRUE),
(14, '20', '20 的平方是：400.00', FALSE),
(14, '30', '30 的平方是：900.00', TRUE),
(15, '5', '輸入的數字是奇數', FALSE),
(15, '4', '輸入的數字是偶數', TRUE),
(16, '65', '二進制值是：1000001', FALSE),
(16, '55', '二進制值是：110111', TRUE),
-- 新測資
(17, '世界', '你好，世界', FALSE),
(17, 'Pangolin', '你好，Pangolin', FALSE),
(17, '穿山甲', '你好，穿山甲', TRUE),
(17, 'Hello', '你好，Hello', TRUE),
(18, '6 6 6', '3 6', FALSE),
(18, '7 9 7', '2 9 7', FALSE),
(18, '4 1 8', '1 8 4 1', FALSE),
(19, '20.0 30.0', '體積為：37680.00 cm', FALSE),
(19, '30.5 40.7', '體積為：118884.09 cm', FALSE),
(19, '3.55 7.0', '體積為：277.01 cm', TRUE),
(19, '8.05 7.6', '體積為：1546.45 cm', TRUE),
(20, '5', '奇數', FALSE),
(20, '18', '偶數', FALSE),
(20, '0', '不分辨', FALSE),
(21, '5', 'Friday', FALSE),
(21, '9', '錯誤', FALSE),
(21, 'Q', '錯誤', TRUE),
(22, E'1\n1 1 0 0 0 1 1\n1 0 0 0 1 1 0', 'AC', FALSE),
(22, E'1\n0 1 1 0 1 1 1\n1 0 1 1 0 0 0', 'None', FALSE),
(22, E'2\n0 1 1 0 0 0 1\n1 0 1 1 0 1 1\n0 1 0 0 0 0 1\n0 0 0 0 0 1 1', E'AB\nABC', FALSE),
(23, E'3 10\n50 20 45','0',FALSE),
(23, E'6 20\n30 20 45 38 10 20','25',FALSE),



-- # 商店表資料
INSERT INTO shop (good_name, goods_price, goods_info) VALUES 
('普通肥料', 10, '單價為10花瓣，可以增加培育值。');