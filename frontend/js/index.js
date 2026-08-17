document.addEventListener('DOMContentLoaded', () => {
    const transitionLayer = document.getElementById('page-transition');
    const startBtn = document.querySelector('a[href="levels.html"]');

    // 🌟 初始化不開心狗狗動畫 (精準指向 character 資料夾)
    let dogAnimation;
    const dogContainer = document.getElementById('dog-container');
    
    if (dogContainer) {
        dogAnimation = lottie.loadAnimation({
            container: dogContainer,
            renderer: 'svg',
            loop: true,
            autoplay: false,
            path: 'assets/character/Untitled file.json' // 🌟 確認路徑正確
        });
    }

    if (startBtn && transitionLayer) {
        startBtn.addEventListener('click', function(e) {
            e.preventDefault(); 
            const targetUrl = this.href;

            // 1. 顯示轉場動畫遮罩
            transitionLayer.classList.add('transition-active');

            // 2. 讓狗狗開始播放並往前跑
            if (dogAnimation) {
                dogAnimation.play();
                dogContainer.classList.add('run-dog');
            }

            // 3. 🌟 等待 1.5 秒 (1500毫秒) 讓穿山甲跑完，再進行網頁跳轉
            setTimeout(() => {
                window.location.href = targetUrl;
            }, 3000); 
        });
    }
});

// 解決 Safari 或瀏覽器返回上一頁時，畫面卡在遮罩的問題
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        const transitionLayer = document.getElementById('page-transition');
        if (transitionLayer) transitionLayer.classList.remove('transition-active');
        
        const dogContainer = document.getElementById('dog-container');
        if (dogContainer) {
            dogContainer.classList.remove('run-dog'); // 復原狗狗的位置
            if(typeof dogAnimation !== 'undefined') dogAnimation.stop();
        }
    }
});