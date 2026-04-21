// 🌟 進入首頁時，若已登入直接跳轉至關卡頁
if (localStorage.getItem("user_id") || sessionStorage.getItem("userData")) {
    window.location.replace('levels.html');
}

document.addEventListener('DOMContentLoaded', () => {
    // 處理需要登入的按鈕攔截
    const authLinks = document.querySelectorAll('.auth-link');
    authLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            if (!localStorage.getItem('user_id') && !sessionStorage.getItem('userData')) {
                e.preventDefault(); 
                alert("您尚未登入，請先登入後再進行操作！");
                window.location.href = 'login.html'; 
            }
        });
    });
});

// 櫻花雨特效
function createPetal() {
  const petal = document.createElement('div');
  petal.className = 'petal';
  petal.style.left = Math.random() * 100 + 'vw';
  petal.style.animationDuration = (Math.random() * 8 + 10) + 's'; // 10~18秒
  petal.style.animationDelay = Math.random() * 5 + 's';
  petal.style.opacity = Math.random() * 0.4 + 0.5;
  document.querySelector('.sakura-rain').appendChild(petal);

  setTimeout(() => petal.remove(), 20000);
}

// 每隔一段時間產生一瓣
setInterval(createPetal, 400);

// 頁面載入時先灑一些
for (let i = 0; i < 25; i++) createPetal();
