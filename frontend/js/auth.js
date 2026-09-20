// js/auth.js 
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (loginForm) {
    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      
      const emailInput = document.getElementById('email') || document.querySelector('input[type="email"]') || document.querySelector('input[type="text"]');
      const passwordInput = document.getElementById('password') || document.querySelector('input[type="password"]');

      if (!emailInput || !passwordInput) {
          alert("找不到輸入框，請確認 HTML 結構");
          return;
      }

      const email = emailInput.value.trim();
      const password = passwordInput.value.trim();

      if (!email || !password) {
          alert("請輸入信箱與密碼！");
          return;
      }

      try {
          const response = await fetch('/api/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ email, password })
          });
          
          const data = await response.json();

          if (response.ok && data.success) {
              // 【資安修補】移除 localStorage 的 user_id 寫入，改依賴後端 HttpOnly Cookie
              if(data.user) {
                  sessionStorage.setItem('userData', JSON.stringify(data.user)); // 僅用於前端 UI 顯示，不作權限判斷
              }
              alert('登入成功！');
              location.href = data.redirect || 'levels.html';
          } else {
              alert(data.detail || data.message || '信箱或密碼錯誤！');
          }
      } catch (err) {
          console.error('Login error:', err);
          alert('伺服器連線發生錯誤！\n請確定後端伺服器 (main.py) 有在 5000 port 啟動。');
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async e => {
      e.preventDefault();
      
      const usernameInput = document.getElementById('username') || document.querySelector('input[name="username"]') || document.querySelectorAll('input[type="text"]')[0];
      const emailInput = document.getElementById('email') || document.querySelector('input[type="email"]') || document.querySelectorAll('input[type="text"]')[1] || document.querySelector('input[name="email"]');
      const passwordInput = document.getElementById('password') || document.querySelectorAll('input[type="password"]')[0];
      const confirmPasswordInput = document.getElementById('passwordConfirm') || document.getElementById('confirm-password') || document.querySelectorAll('input[type="password"]')[1];

      if (!usernameInput || !emailInput || !passwordInput) {
          alert("找不到輸入框，請確認 HTML 結構");
          return;
      }

      const username = usernameInput.value.trim();
      const email = emailInput.value.trim();
      const password = passwordInput.value.trim();
      const confirmPassword = confirmPasswordInput ? confirmPasswordInput.value.trim() : '';

      if (!username || !email || !password) {
          alert("請完整填寫名稱、信箱與密碼！");
          return;
      }

      if (confirmPassword && password !== confirmPassword) {
          alert('兩次輸入的密碼不一樣喔～');
          return;
      }

      try {
          const response = await fetch('/api/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, email, password })
          });
          
          const data = await response.json();

          if (response.ok && data.success) {
              alert('註冊成功！請登入。');
              location.href = data.redirect || 'login.html';
          } else {
              alert(data.detail || data.message || '註冊失敗！');
          }
      } catch (err) {
          console.error('Register error:', err);
          alert('伺服器連線發生錯誤！\n請確定後端伺服器 (main.py) 有在 5000 port 啟動。');
      }
    });
  }
});

// 【清理】已移除原本互相干擾的「假的成功流程 (resetForm)」

// 寄驗證碼
const requestCodeForm = document.getElementById('requestCodeForm');
if (requestCodeForm) {
  requestCodeForm.addEventListener('submit', async e => {
    e.preventDefault();
    
    const email = document.getElementById('email').value.trim();
    
    if (!email || !email.includes('@')) {
      alert('請輸入有效的信箱');
      return;
    }

    try {
      const response = await fetch('/api/forgot-password/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(`驗證碼已寄至 ${email}，請檢查信箱（有效期 ${data.expire_minutes || 10} 分鐘）`);
        const params = new URLSearchParams({ email });
        location.href = `resetpw.html?${params.toString()}`;
      } else {
        alert(data.detail || '寄送失敗，請稍後再試');
      }
    } catch (err) {
      console.error('請求失敗:', err);
      alert('無法連線到伺服器，請確認後端是否運行');
    }
  });
}

// 重設密碼
const resetPasswordForm = document.getElementById('resetPasswordForm');
if (resetPasswordForm) {
  const urlParams = new URLSearchParams(location.search);
  const email = urlParams.get('email') || '你的信箱';
  
  const showEmailEl = document.getElementById('showEmail');
  if(showEmailEl) showEmailEl.textContent = email;

  resetPasswordForm.addEventListener('submit', async e => {
    e.preventDefault();

    const code = document.getElementById('code').value.trim();
    const newPw = document.getElementById('newPassword').value;
    const confirmPw = document.getElementById('confirmPassword').value;

    if (code.length !== 6 || !/^\d{6}$/.test(code)) {
      alert('驗證碼必須是 6 位數字');
      return;
    }
    if (newPw !== confirmPw) {
      alert('兩次密碼不一樣');
      return;
    }
    if (newPw.length < 6) {
      alert('密碼至少 6 個字元');
      return;
    }

    try {
      const response = await fetch('/api/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          code: code,
          new_password: newPw
        })
      });

      const data = await response.json();

      if (response.ok) {
        alert('密碼重設成功！請用新密碼登入');
        location.href = 'login.html';
      } else {
        alert(data.detail || '重設失敗，請檢查驗證碼');
      }
    } catch (err) {
      console.error(err);
      alert('連線失敗，請確認後端是否運行');
    }
  });
}