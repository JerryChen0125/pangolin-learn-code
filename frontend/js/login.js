document.addEventListener('DOMContentLoaded', () => {
    // 強化抓取元素能力：自動尋找表單或登入按鈕，無需依賴特定的 id
    const loginForm = document.getElementById('login-form') || document.querySelector('form');
    const loginBtn = document.getElementById('login-btn') || document.querySelector('.login-btn') || document.querySelector('button');

    const executeLogin = async (e) => {
        if (e) e.preventDefault();
        
        // 強化抓取輸入框能力：自動比對 type 屬性，完全不需改動 HTML
        const emailInput = document.getElementById('email') || document.querySelector('input[type="email"]') || document.querySelector('input[type="text"]');
        const passwordInput = document.getElementById('password') || document.querySelector('input[type="password"]');

        if (!emailInput || !passwordInput) {
            console.error("找不到輸入框，請確認 HTML 結構");
            return;
        }

        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();

        if (!email || !password) {
            alert("請輸入信箱與密碼！");
            return;
        }

        try {
            const response = await fetch('http://localhost:8000/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            
            const data = await response.json();

            if (response.ok && data.success) {
                alert('登入成功！');
                if(data.user) {
                    sessionStorage.setItem('userData', JSON.stringify(data.user));
                }
                window.location.href = data.redirect || 'levels.html';
            } else {
                alert(data.detail || data.message || '信箱或密碼錯誤！');
            }
        } catch (err) {
            console.error('Login error:', err);
            alert('伺服器連線發生錯誤！\n請確定您的後端伺服器 (main.py) 有在 8000 port 啟動。');
        }
    };

    if (loginForm) {
        loginForm.addEventListener('submit', executeLogin);
    } else if (loginBtn) {
        loginBtn.addEventListener('click', executeLogin);
    }
});