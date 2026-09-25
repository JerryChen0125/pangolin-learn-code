// 自動輪播邏輯
document.addEventListener('DOMContentLoaded', () => {
  const track = document.getElementById('carouselTrack');
  const slides = document.querySelectorAll('.carousel-slide');
  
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
        track.style.transition = 'none'; // 關閉轉場動畫，讓切換瞬間完成不被察覺
        currentIndex = 0; // 索引重置
        track.style.transform = `translateX(0)`; // 瞬間回到起點
      }, 500); // 500 毫秒對應 transition 動畫的時間
    }
  }, 3500);
});