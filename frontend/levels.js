document.addEventListener("DOMContentLoaded", () => {
    const hole = document.getElementById('hole-1');
    const pangolin = document.getElementById('pangolin');
    
    if (!hole || !pangolin) {
        console.error("找不到地洞或穿山甲元素！");
        return;
    }

    let isJumping = false; 
    let walkTimer; // 改用 setTimeout 讓時間更彈性
    const screenWidth = window.innerWidth;
    
    // 【走路速度設定】數字越大走越快，100 代表每秒走 100 像素
    const SPEED = 100; 

    // --- 隨機漫步系統 (等速版) ---
    function randomWalk() {
        if (isJumping) return;

        // 決定目標座標
        const targetX = Math.random() * (screenWidth * 0.7) + (screenWidth * 0.1);
        const currentStyleLeft = window.getComputedStyle(pangolin).left;
        const currentX = parseFloat(currentStyleLeft) || 0;

        // 【核心計算】距離 = 絕對值(目標座標 - 現在座標)
        const distance = Math.abs(targetX - currentX);
        // 【核心計算】時間 = 距離 / 速度
        const walkTime = distance / SPEED; 

        // 判斷方向翻轉身體
        if (targetX > currentX) {
            pangolin.style.transform = 'scaleX(-1)';
        } else {
            pangolin.style.transform = 'scaleX(1)'; 
        }

        // 動態賦予這趟旅程專屬的動畫時間！
        pangolin.style.transition = `left ${walkTime}s linear, transform 0.3s ease-in-out`;
        pangolin.style.left = targetX + 'px';

        // 等待牠走完這段時間 (walkTime * 1000毫秒)，加上 1500毫秒的喘息時間，再觸發下一步
        walkTimer = setTimeout(randomWalk, (walkTime * 1000) + 1500);
    }

    // 網頁載入後半秒開始第一步
    walkTimer = setTimeout(randomWalk, 500); 


    // --- 點擊地洞互動 (等速版) ---
    hole.addEventListener('click', () => {
        if (isJumping) return;
        isJumping = true; 

        // 取消隨機漫步的排程
        clearTimeout(walkTimer);

        const holeRect = hole.getBoundingClientRect();
        const targetX = holeRect.left + 50; 
        const currentStyleLeft = window.getComputedStyle(pangolin).left;
        const currentX = parseFloat(currentStyleLeft) || 0;

        // 一樣算出走向地洞需要的時間
        const distance = Math.abs(targetX - currentX);
        const walkTime = distance / SPEED;

        // 面向地洞
        if (targetX > currentX) {
            pangolin.style.transform = 'scaleX(-1)'; 
        } else {
            pangolin.style.transform = 'scaleX(1)';  
        }
        
        // 走過去
        pangolin.style.transition = `left ${walkTime}s linear, transform 0.3s ease-in-out`;
        pangolin.style.left = targetX + 'px';

        // 精準等待牠走到洞口的時間 (walkTime * 1000)
        setTimeout(() => {
            // 拔除 transition，避免跟跳躍動畫打架
            pangolin.style.transition = 'none';
            pangolin.classList.add('jumping');
            pangolin.style.transform = 'scaleX(1)';
            
            // 觸發跳躍動畫
            pangolin.classList.add('jump-into-hole');

            // 等待動畫結束跳轉
            setTimeout(() => {
                window.location.href = 'level_under.html';
            }, 850); 

        }, walkTime * 1000); 
    });
});