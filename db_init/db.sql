---------------------------------------------------------
-- 第一部分：建立資料表結構
---------------------------------------------------------
-- 建立使用者表 (Users)
CREATE TABLE IF NOT EXISTS users (
    user_id BIGSERIAL PRIMARY KEY, -- 使用者ID，自動遞增
    username VARCHAR(10), -- 帳號
    password VARCHAR(255), -- 密碼
    created TIMESTAMPTZ, -- 創建帳號時間
    total_petals BIGINT, -- 總累積花瓣數，用於排行
    own_petals BIGINT, -- 花瓣數，用於購物
    fertilizer BIGINT, -- 肥料數量
    tree_growing BIGINT, -- 櫻花樹進度
    gmail VARCHAR(50), -- Gmail帳號，用於驗證，視未來需求
    usertype VARCHAR(20) CHECK (usertype IN ('user', 'admin')) -- 使用者類型(權限)，視未來需求
);

-- 建立關卡表 (Level)
CREATE TABLE IF NOT EXISTS level (
    level_id BIGSERIAL PRIMARY KEY, -- 關卡ID，自動遞增
    title TEXT, -- 關卡名稱
    description TEXT, -- 關卡描述
    difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'medium', 'hard')), -- 關卡難度
    label TEXT, -- 關卡標籤，視未來需求
    petals BIGINT, -- 首次過關可獲得花瓣數
    secondpass_petals BIGINT, -- 第二次過關可獲得花瓣數
    threepass_petals BIGINT, -- 第三次過關可獲得花瓣數
    active BOOLEAN, -- 開放有無開放，視未來需求
    level_language TEXT, -- 關卡語言，視未來需求
    input_description TEXT, -- 輸入說明
    output_description TEXT -- 輸出說明
);

-- 建立測資表 (Testcases)
CREATE TABLE IF NOT EXISTS testcases (
    cases_id BIGSERIAL PRIMARY KEY, -- 測資ID，自動遞增
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK)
    input_data TEXT, -- 輸入範例
    output_data TEXT, -- 輸出範例
    is_hidden BOOLEAN -- 是否隱藏範例
);

-- 建立通關紀錄表 (User level)
CREATE TABLE IF NOT EXISTS user_level (
    user_level_id BIGSERIAL PRIMARY KEY, -- 通關紀錄ID，自動遞增
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK)
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK)
    status VARCHAR(20) CHECK (status IN ('Not started', 'in progress', 'Completed')), -- 關卡狀態 (作答中、未開始…)
    begin_at TIMESTAMPTZ, -- 開始時間
    completed_at TIMESTAMPTZ, -- 通關時間
    last_activity_at TIMESTAMPTZ -- 最後活動時間
);

-- 建立程式碼提交表 (programSubmit)
CREATE TABLE IF NOT EXISTS program_submit (
    pro_sub_id BIGSERIAL PRIMARY KEY, -- 程式碼提交ID，自動遞增
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK)
    level_id BIGINT REFERENCES level(level_id) ON DELETE CASCADE, -- 關卡ID (FK)
    status VARCHAR(20) CHECK (status IN ('correct', 'error')), -- 提交結果，有無通關，(計算正確率)
    code TEXT, -- 程式碼內容
    submit_at TIMESTAMPTZ, -- 提交時間
    error_message TEXT -- 錯誤訊息，給AI偵錯
);

-- 建立和AI的對話紀錄表 (AI_chat)
CREATE TABLE IF NOT EXISTS ai_chat (
    ai_chat_id BIGSERIAL PRIMARY KEY, -- 對話ID，自動遞增
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK)
    pro_sub_id BIGINT REFERENCES program_submit(pro_sub_id) ON DELETE SET NULL, -- 程式碼提交ID，可為空 (FK)
    role VARCHAR(10) CHECK (role IN ('ai', 'user')), -- 發言人(ai/user)
    message TEXT, -- 對話內容
    chat_at TIMESTAMPTZ, -- 對話時間
    token_use BIGINT, -- 消耗的token數，視未來需求
    trigger_event VARCHAR(20) CHECK(trigger_event IN ('user_ask', 'on_submit', 'idle_timeout', 'periodic')) -- 觸發事件類型,(提問/提交/閒置/固定時間)
);

-- 建立商店表 (shop)
CREATE TABLE IF NOT EXISTS shop (
    goods_id BIGSERIAL PRIMARY KEY, -- 商品ID，自動遞增
    good_name TEXT, -- 商品名稱
    goods_price BIGINT, -- 商品價格
    goods_info TEXT -- 商品資訊，Ex:肥料
);

-- 建立資產變動紀錄表 (Asset_transactions)
CREATE TABLE IF NOT EXISTS asset_transactions (
    trans_id BIGSERIAL PRIMARY KEY, -- 交易紀錄ID，自動遞增
    user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE, -- 使用者ID (FK)
    change_reason TEXT, -- 變動原因
    petal_change BIGINT, -- 花瓣變動量
    fertilizer_change BIGINT, -- 肥料變動量
    created_at TIMESTAMPTZ -- 變動時間
);

-- 建立教材表 (Textbook)
CREATE TABLE IF NOT EXISTS textbook (
    textbook_id BIGSERIAL PRIMARY KEY, -- 教材ID，自動遞增
    concept_tag TEXT, -- 概念標籤
    textbook_title TEXT, -- 教材標題
    textbook_content TEXT, -- 教材內容
    textbook_url TEXT -- 教材連結(如有)
);

-- 建立選擇題庫表 (Quizzes)
CREATE TABLE IF NOT EXISTS quizzes (
    quiz_id BIGSERIAL PRIMARY KEY, -- 選擇題ID，自動遞增
    textbook_id BIGINT REFERENCES textbook(textbook_id) ON DELETE CASCADE, -- 教材ID (FK)
    question TEXT, -- 問題
    options JSONB, -- 選項，舉例JSONB：["選項", "選項", "選項", "選項"]
    correct_answer TEXT -- 正解
);


---------------------------------------------------------
-- 第二部分：新增資料 
---------------------------------------------------------

-- #users表資料
-- (欄位順序: user_id(自動遞增), username, password, created, total_petals, own_petals, fertilizer, tree_growing, gmail, usertype)
INSERT INTO users VALUES 
(DEFAULT, 'student1', 'student1', '2026-03-11 14:20:00', 60, 60, 20, 10, 'jay940101@gmail.com', 'user'),
(DEFAULT, 'student2', 'student2', '2026-03-11 14:21:00', 80, 80, 30, 10, 'jay940101@gmail.com', 'user'),
(DEFAULT, 'student3', 'student3', '2026-03-11 14:22:00', 110, 110, 15, 10, 'jay940101@gmail.com', 'user');


-- #level表資料(label欄位有待研究，學長姊的label設計了65關?)
-- (欄位順序: level_id(自動遞增), title, description, difficulty, label, petals,secondpass_petals,treepass_petals, active, level_language, input_description, output_description)
INSERT INTO level VALUES 
(DEFAULT, '輸入', '學習所有程式語言的第一個練習題：請寫一個程式，可以讀入指定的字串，並且輸出指定的字串。例如：輸入字串 "world"，則請輸出 "hello, world"。', 'easy', 'Basic Concepts', 10, 5, 2, TRUE, 'C', '輸入總共一行，內含一組文字。', '輸出題目指定的文字。'),
(DEFAULT, '找出和', '請寫一個程式，讀入兩個數字，並求出它們的和。', 'easy', 'input and output', 10, 5, 2, TRUE, 'C', '每組輸入共一行，內含有兩個整數 a, b，以空白隔開，a, b絕對值皆小於10的6次方。', '對於每組輸入，輸出該兩整數的和。'),
(DEFAULT, '兩個之中最大值', '編寫一個程式，利用指標找出輸入的兩個數字中較大的那個。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請依序輸入兩個整數 x 和 y。', '輸出 x 和 y 的值，並判斷和印出哪一個數字較大。'),
(DEFAULT, '分隔數字', '編寫一個 C 程式，接收一個七位或八位數字，將其分成單獨的數字，並將每個數字以兩個空格隔開印出。', 'easy', 'pointer and function', 10, 5, 2, TRUE, 'C', '請輸入一個七位或八位的整數。', '輸出單獨的數字，每個數字之間有兩個空格。'),
(DEFAULT, '日期轉換', '編寫一個 C 程式，將指定的日期（天數）轉換為年、週和天 (注意：忽略閏年)。', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個表示總天數的整數。', '輸出等效的年、週和天數，例如：年: X、週: Y、天: Z。'),
(DEFAULT, '計算兩整數之和', '編寫一個 C 程式，接收使用者輸入的兩個整數，並計算它們的總和', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數', '輸出這兩個整數的總和'),
(DEFAULT, '計數正數並計算平均值', '編寫一個 C 程式，讀取 5 個數字，計算正數的個數，並印出所有正數的平均值', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入 5 個整數', '依序輸出： 1. 正數的個數。 2. 所有正數的平均值（保留兩位小數）'),
(DEFAULT, '找出不可被 7 整除且餘數為 2 或 3 的整數', '編寫一個 C 程式，找出在兩個給定整數(包含)之間，不可被 7 整除且餘數為 2 或 3 的所有整數', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入兩個整數（作為範圍的起點和終點）', '輸出在給定範圍內所有符合條件的整數（不可被 7 整除且餘數為 2 或 3）'),
(DEFAULT, '填充陣列', '編寫一個 C 程式，讀取並印出一個長度為 7 的陣列中的元素。在印出之前，從第二個位置開始，將每個元素設定為前一個元素的三倍', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入陣列中第一個元素的值（整數）', '輸出陣列的每個元素及其值，其中第一個元素為輸入值，後續元素為前一個元素的三倍'),
(DEFAULT, '最大頻率字元', '編寫一個 C 程式，找出一個字串中出現次數最多的字元', 'easy', 'pointer', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出出現頻率最高的字元及其出現次數'),
(DEFAULT, '計算母音與子音', '編寫一個 C 程式，計算一個字串中母音和子音的總數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出字串中母音的總數和子音的總數'),
(DEFAULT, '排序字串陣列', '編寫一個 C 程式，以升序排序一個字串陣列', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個包含多個字串的陣列', '輸出排序後的字串陣列（升序）'),
(DEFAULT, '字元頻率', '編寫一個 C 程式，找出字元的頻率', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個字串', '輸出指定字元在字串中出現的頻率（次數）'),
(DEFAULT, '平方計算 (函式變體)', '編寫一個 C 程式，使用函式計算任意數字的平方', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個數字', '輸出該數字的平方值（保留兩位小數）'),
(DEFAULT, '奇偶數檢查 (函式變體)', '編寫一個 C 程式，使用函式檢查一個給定數字是奇數還是偶數', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個整數', '輸出該數字是奇數還是偶數的判斷結果'),
(DEFAULT, '十進制轉二進制 (函式變體)', '編寫一個 C 程式，使用函式將十進制數字轉換為二進制數字', 'easy', 'Basic Concepts', 20, 10, 2, TRUE, 'C', '請輸入一個十進制整數', '輸出該十進制數對應的二進制值');


-- #測資表資料
-- (欄位順序: cases_id(自動遞增), level_id, input_data, output_data, is_hidden)

INSERT INTO testcases VALUES 
-- 關卡 1：輸入
(DEFAULT, 1, 'world', 'hello, world', FALSE),
(DEFAULT, 1, 'angel', 'hello, angel', FALSE),
(DEFAULT, 1, '123', 'hello, 123', TRUE),
(DEFAULT, 1, '************', 'hello, ************', TRUE),
(DEFAULT, 1, 'abc', 'hello, abc', TRUE),
-- 關卡 2：找出和
(DEFAULT, 2, '5 10', '15', FALSE),
(DEFAULT, 2, '-1 -1', '-2', FALSE),
(DEFAULT, 2, '5 10', '15', TRUE),
(DEFAULT, 2, '123 123', '246', TRUE),
(DEFAULT, 2, '11111 -11111', '0', TRUE),
(DEFAULT, 2, '-1234 -1234', '-2468', TRUE),
-- 關卡 3：兩個之中最大值
(DEFAULT, 3, E'2\r\n5', 'y 大於 x', FALSE),
(DEFAULT, 3, E'5\r\n-6', 'x 大於 y', TRUE),
-- 關卡 4：分隔數字
(DEFAULT, 4, '2345678', '2 3 4 5 6 7 8', FALSE),
(DEFAULT, 4, '2345891', '2 3 4 5 8 9 1', TRUE),
-- 關卡 5：日期轉換
(DEFAULT, 5, '1329', E'年: 3\r\n週: 33\r\n天: 3', FALSE),
(DEFAULT, 5, '373', E'年: 1\r\n週: 1\r\n天: 1', TRUE),
-- 關卡 6：計算兩整數之和
(DEFAULT, 6, E'25\r\n38', '63', FALSE),
(DEFAULT, 6, E'80\r\n20', '100', TRUE),
-- 關卡 7：計數正數並計算平均值
(DEFAULT, 7, E'5\r\n8\r\n10\r\n-5\r\n25', E'正數個數：4\r\n上述正數的平均值 ：12.00', FALSE),
(DEFAULT, 7, E'6\r\n2\r\n12\r\n-9\r\n-1', E'正數個數： 3\r\n上述正數的平均值 ：2.00', TRUE),
-- 關卡 8：找出不可被 7 整除且餘數為 2 或 3 的整數
(DEFAULT, 8, '25 45', '30 31 37 38 44 45', FALSE),
(DEFAULT, 8, '1 16', '2 3 9 10 16', TRUE),
-- 關卡 9：填充陣列
(DEFAULT, 9, '5', E'n[0] = 5 \r\nn[1] = 15 \r\nn[2] = 45 \r\nn[3] = 135 \r\nn[4] = 405', FALSE),
(DEFAULT, 9, '3', E'n[0] = 3 \r\nn[1] = 9 \r\nn[2] = 27 \r\nn[3] = 81 \r\nn[4] = 243', TRUE),
-- 關卡 10：最大頻率字元
(DEFAULT, 10, 'Welcome to w3resource.com.', E'出現頻率最高的字元 "e" \r\n出現次數：4', FALSE),
(DEFAULT, 10, 'Welcome to NCNU.com.', E'出現頻率最高的字元 "o" \r\n出現次數：3', TRUE),
-- 關卡 11：計算母音與子音
(DEFAULT, 11, 'Welcome to w3resource.com', E'字串中母音的總數是：9\r\n字串中子音的總數是：12', FALSE),
(DEFAULT, 11, 'Welcome to NCNU.com', E'字串中母音的總數是：6\r\n字串中子音的總數是：10\r\n', TRUE),
-- 關卡 12：排序字串陣列
(DEFAULT, 12, 'w3resource', '排序後字串看起來像：3ceeeorsuw', FALSE),
(DEFAULT, 12, 'openresource', E'排序後字串看起來像：\r\nceeenooprrsu\r\n', TRUE),
-- 關卡 13：字元頻率
(DEFAULT, 13, E'This is a test string\r\ni\r\n', '字元 "i" 的頻率是：3', FALSE),
(DEFAULT, 13, E'i am happy\r\na\r\n', '字元 "a" 的頻率是：2', TRUE),
-- 關卡 14：平方計算 (函式變體)
(DEFAULT, 14, '20', '20 的平方是：400.00', FALSE),
(DEFAULT, 14, '30', '30 的平方是：900.00', TRUE),
-- 關卡 15：奇偶數檢查 (函式變體)
(DEFAULT, 15, '5', '輸入的數字是奇數', FALSE),
(DEFAULT, 15, '4', '輸入的數字是偶數', TRUE),
-- 關卡 16：十進制轉二進制 (函式變體)
(DEFAULT, 16, '65', '二進制值是：1000001', FALSE),
(DEFAULT, 16, '55', '二進制值是：110111', TRUE);



-- #商店表資料
-- (欄位順序: goods_id(自動遞增), good_name, goods_price, goods_info)
INSERT INTO shop VALUES 
(DEFAULT, '普通肥料', 10, '單價為10花瓣，可以增加培育值。');