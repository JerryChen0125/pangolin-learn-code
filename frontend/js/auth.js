// js/auth.js 極簡版起手式
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (loginForm) {
    loginForm.addEventListener('submit', e => {
      e.preventDefault();
      // 之後換成 fetch 打後端
      alert('登入成功！（假的）');
      location.href = 'main/main.html';
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', e => {
      e.preventDefault();
      const pw = document.getElementById('password').value;
      const pw2 = document.getElementById('passwordConfirm').value;
      if (pw !== pw2) {
        alert('兩次密碼不一樣喔～');
        return;
      }
      alert('註冊成功！（假的）');
      location.href = 'login.html';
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
      const response = await fetch('http://127.0.0.1:8000/api/forgot-password/request', {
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
      const response = await fetch('http://127.0.0.1:8000/api/forgot-password/reset', {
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
