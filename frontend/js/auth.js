// js/auth.js 極簡版起手式
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (loginForm) {
    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      
      // 自動抓取信箱與密碼輸入框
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
          // 呼叫你的 backend/main.py 登入 API
          const response = await fetch('http://localhost:5000/api/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ email, password })
          });
          
          const data = await response.json();

          if (response.ok && data.success) {
              alert('登入成功！');
              if(data.user) {
                  sessionStorage.setItem('userData', JSON.stringify(data.user));
                  // 🌟 遵循架構：在後端確認成功後，才在 JS 寫入 localStorage 登入狀態
                  localStorage.setItem('user_id', data.user.user_id);
              }
              // 登入成功後跳轉至關卡選擇頁面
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
      
      // 自動抓取註冊資料輸入框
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
          // 呼叫你的 backend/main.py 註冊 API
          const response = await fetch('http://localhost:5000/api/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, email, password })
          });
          
          const data = await response.json();

          if (response.ok && data.success) {
              alert('註冊成功！請登入。');
              // 註冊成功後導向登入頁面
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


// 忘記密碼
const resetForm = document.getElementById('resetForm');

if (resetForm) {
  resetForm.addEventListener('submit', e => {
    e.preventDefault();
    
    const email = document.getElementById('email').value.trim();
    
    if (!email || !email.includes('@')) {
      showMessage('請輸入有效的信箱喔～', 'error');
      return;
    }

    // 目前階段：假的成功流程
    // 之後換成 fetch 打後端 API
    showMessage('重設密碼連結已寄到你的信箱！（假的，檢查控制台）', 'success');
    
    console.log('使用者請求重設密碼，信箱：', email);
    
    // 3 秒後跳回登入頁（可調整）
    setTimeout(() => {
      location.href = 'login.html';
    }, 3000);
  });
}

// 共用顯示訊息函式
function showMessage(text, type = 'info') {
  // 先移除舊訊息
  const oldMsg = document.querySelector('.form-message');
  if (oldMsg) oldMsg.remove();

  const messageEl = document.createElement('div');
  messageEl.className = `form-message ${type}`;
  messageEl.textContent = text;
  
  // 插入到按鈕上方
  const btn = resetForm ? resetForm.querySelector('.btn-primary') : null;
  if (btn) {
    btn.parentNode.insertBefore(messageEl, btn.nextSibling);
  } else {
    document.querySelector('.auth-card').appendChild(messageEl);
  }
}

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
      const response = await fetch('http://localhost:5000/api/forgot-password/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(`驗證碼已寄至 ${email}，請檢查信箱（有效期 ${data.expire_minutes || 10} 分鐘）`);
        // 跳轉到 resetpw.html 並帶 email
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
  // 顯示信箱
  const urlParams = new URLSearchParams(location.search);
  const email = urlParams.get('email') || '你的信箱';
  document.getElementById('showEmail').textContent = email;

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
      const response = await fetch('http://localhost:5000/api/forgot-password/reset', {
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
