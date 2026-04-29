document.addEventListener('DOMContentLoaded', () => {
    const transitionLayer = document.getElementById('page-transition');
    
    // 尋找「開始刷題」的按鈕 (透過 href 判斷)
    const startBtn = document.querySelector('a[href="levels.html"]');

    if (startBtn && transitionLayer) {
        startBtn.addEventListener('click', function(e) {
            e.preventDefault(); // 先暫停原本的瞬間跳轉動作
            const targetUrl = this.href;

            // 1. 顯示並啟動穿山甲跑步動畫
            transitionLayer.classList.add('transition-active');

            // 2. 等待 1.3 秒 (讓穿山甲跑到接近終點)，再進行網頁跳轉
            setTimeout(() => {
                window.location.href = targetUrl;
            }, 1300); 
        });
    }
});

// 解決 Safari 或瀏覽器返回上一頁時，畫面卡在遮罩的問題
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        const transitionLayer = document.getElementById('page-transition');
        if (transitionLayer) transitionLayer.classList.remove('transition-active');
    }
});