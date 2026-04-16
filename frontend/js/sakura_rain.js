// 櫻花雨特效
function createPetal() {
  const petal = document.createElement('div');
  petal.className = 'petal';
  petal.style.left = Math.random() * 100 + 'vw';
  petal.style.animationDuration = (Math.random() * 8 + 10) + 's'; // 10~18秒
  
  // 將這裡的延遲改為負數 (例如 -0 到 -15秒)，櫻花一打開就會直接散佈在畫面中並落下
  petal.style.animationDelay = '-' + (Math.random() * 15) + 's'; 
  
  petal.style.opacity = Math.random() * 0.4 + 0.5;
  document.querySelector('.sakura-rain').appendChild(petal);

  setTimeout(() => petal.remove(), 20000);
}

// 每隔一段時間產生一瓣
setInterval(createPetal, 400);

// 頁面載入時先灑一些
for (let i = 0; i < 25; i++) createPetal();