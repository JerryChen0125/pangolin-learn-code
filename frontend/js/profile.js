document.addEventListener("DOMContentLoaded", () => {
    
    // =========================================
    // 呼叫 API 取得資料庫個人資訊
    // =========================================
    async function fetchUserProfile() {
        try {
            
            const response = await fetch('/api/user/profile', {
                method: 'GET',
                // 🔑 關鍵修正：必須包含此行，瀏覽器才會發送 Cookie
                credentials: 'include' 
            });
            if (!response.ok) throw new Error('API 連線失敗');
            
            const data = await response.json();
            
            //  這裡加上 'zh-TW' 參數，確保輸出的格式是整齊的 YYYY/MM/DD
            const joinDate = data.created ? new Date(data.created).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '未知';
            
            // 更新畫面上的元素，並對數字加上千位數逗號 (toLocaleString)
            document.getElementById('profile-username').innerText = data.username || '無名英雄';
            
            //  將這裡原本的 ${data.created} 替換成 ${joinDate}
            document.getElementById('profile-created').innerText = `帳號創建時間：${joinDate}`;
            
            document.getElementById('profile-petals').innerText = (data.total_petals || 0).toLocaleString();
            document.getElementById('profile-fertilizer').innerText = (data.fertilizer || 0).toLocaleString();
            
        } catch (error) {
            console.error('無法連接 API 取得個人資訊', error);
            // 如果斷線或發生錯誤，顯示預設值
            document.getElementById('profile-username').innerText = '讀取失敗';
            document.getElementById('profile-created').innerText = '帳號創建時間：未知';
            document.getElementById('profile-petals').innerText = '0';
            document.getElementById('profile-fertilizer').innerText = '0';
        }
    }

    // 網頁載入時立刻呼叫
    fetchUserProfile();

});