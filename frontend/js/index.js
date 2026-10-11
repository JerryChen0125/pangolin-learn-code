// =========================================
// 首頁登入狀態
// =========================================
window.addEventListener('pageshow', async () => {
  const authNavLink = document.getElementById('auth-nav-link');
  const heroAuthLink = document.getElementById('hero-auth-link');
  const heroAuthTop = document.getElementById('hero-auth-top');
  const heroAuthFront = document.getElementById('hero-auth-front');

  try {
    const response = await fetch('/api/user/profile', {
      credentials: 'include'
    });

    if (response.ok) {
      // 已登入
      if (authNavLink) {
        authNavLink.textContent = '返回溫室';
        authNavLink.href = 'levels.html';
      }

      if (heroAuthLink) {
        heroAuthLink.href = 'levels.html';
      }

      if (heroAuthTop) {
        heroAuthTop.textContent = '返回溫室';
      }

      if (heroAuthFront) {
        heroAuthFront.textContent = '繼續學習';
      }

      return;
    }
  } catch (error) {
    console.log('登入狀態檢查失敗:', error);
  }

  // 未登入
  if (authNavLink) {
    authNavLink.textContent = '登入/註冊';
    authNavLink.href = 'login.html';
  }

  if (heroAuthLink) {
    heroAuthLink.href = 'login.html';
  }

  if (heroAuthTop) {
    heroAuthTop.textContent = '馬上登入';
  }

  if (heroAuthFront) {
    heroAuthFront.textContent = '開始體驗';
  }
});


// =========================================
// 自動輪播邏輯
// =========================================
document.addEventListener('DOMContentLoaded', () => {
  const track = document.getElementById('carouselTrack');
  const slides = document.querySelectorAll('.carousel-slide');

  if (!track || slides.length === 0) return;

  // 複製第一張投影片，並附加到軌道最後面，作為無縫循環的橋樑
  const firstClone = slides[0].cloneNode(true);
  track.appendChild(firstClone);

  // 重新取得包含複製品在內的所有投影片
  const allSlides = document.querySelectorAll('.carousel-slide');
  let currentIndex = 0;

  setInterval(() => {
    currentIndex++;

    // 確保轉場動畫是開啟的（對應原本 css 中的 0.6s）
    track.style.transition = 'transform 0.6s ease';
    track.style.transform = `translateX(-${currentIndex * 100}%)`;

    // 如果當前播到了最後一張（也就是我們複製出來的第一張）
    if (currentIndex === allSlides.length - 1) {
      // 等待 0.6 秒動畫完整結束後，瞬間將位置偷天換日回到真正的第一張
      setTimeout(() => {
        track.style.transition = 'none';
        currentIndex = 0;
        track.style.transform = 'translateX(0)';
      }, 500);
    }
  }, 3500);
});