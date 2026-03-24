document.addEventListener('DOMContentLoaded', () => {
    // 強化抓取元素能力：自動尋找表單或註冊按鈕
    const registerForm = document.getElementById('register-form') || document.querySelector('form');
    const registerBtn = document.getElementById('register-btn') || document.querySelector('.register-btn') || document.querySelector('button');

    const executeRegister = async (e) => {
        if (e) e.preventDefault();
        
        // 強化尋找輸入框能力：自動比對 type 屬性，兼容多種 HTML 設計
        const usernameInput = document.getElementById('username') || document.querySelector('input[name="username"]') || document.querySelectorAll('input[type="text"]')[0];
        const emailInput = document.getElementById('email') || document.querySelector('input[type="email"]') || document.querySelectorAll('input[type="text"]')[1] || document.querySelector('input[name="email"]');
        
        const passwordInputs = document.querySelectorAll('input[type="password"]');
        const passwordInput = document.getElementById('password') || passwordInputs[0];
        const confirmPasswordInput = document.getElementById('confirm-password') || passwordInputs[1];

        if (!usernameInput || !emailInput || !passwordInput) {
            console.error("找不到輸入框，請確認 HTML 結構");
            return;
        }

        const username = usernameInput.value.trim();
        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();

        if (!username || !email || !password) {
            alert("請完整填寫名稱、信箱與密碼！");
            return;
        }

        if (confirmPasswordInput && password !== confirmPasswordInput.value.trim()) {
            alert('兩次輸入的密碼不一致！');
            return;
        }

        try {
            const response = await fetch('http://localhost:8000/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password })
            });
            
            const data = await response.json();

            if (response.ok && data.success) {
                alert('註冊成功！請登入。');
                window.location.href = data.redirect || 'login.html';
            } else {
                alert(data.detail || data.message || '註冊失敗！');
            }
        } catch (err) {
            console.error('Register error:', err);
            alert('伺服器連線發生錯誤！\n請確定您的後端伺服器 (main.py) 有在 8000 port 啟動。');
        }
    };

    if (registerForm) {
        registerForm.addEventListener('submit', executeRegister);
    } else if (registerBtn) {
        registerBtn.addEventListener('click', executeRegister);
    }
});