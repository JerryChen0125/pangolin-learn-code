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
// 前後堆疊式自動輪播
// =========================================
document.addEventListener('DOMContentLoaded', () => {
  const slides = document.querySelectorAll('.carousel-slide');

  if (slides.length === 0) return;

  let currentIndex = 0;

  // 第一張預設顯示
  slides[currentIndex].classList.add('active');

  setInterval(() => {
    const currentSlide = slides[currentIndex];

    const nextIndex =
      (currentIndex + 1) % slides.length;

    const nextSlide = slides[nextIndex];

    // 前面的圖片離開
    currentSlide.classList.remove('active');
    currentSlide.classList.add('leaving');

    // 後面的圖片浮到前面
    nextSlide.classList.add('active');

    setTimeout(() => {
      currentSlide.classList.remove('leaving');
    }, 450);

    currentIndex = nextIndex;

  }, 3500);
});