// sunbeam-effect.js

(function initSunbeamEffect() {
    // 1. 動態建立並注入 CSS 樣式
    const style = document.createElement('style');
    style.innerHTML = `
    /* 光線的外部容器，負責整體定位 */
    .sunbeam-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none; /* 確保光線不阻擋滑鼠事件 */
        z-index: 10; /* 將光線置於圖片之上 */
        overflow: hidden; /* 確保光線不超出視窗 */
    }

    /* 單條光線的基本設定 */
    .sunbeam {
        position: absolute;
        top: -40%; /* 向上移一點，確保羽化邊緣不會被截斷 */
        height: 180%; /* 延長一點，確保覆蓋全屏 */
        
        /* 設定 CSS 變數來記錄各自的基礎角度，讓動畫可以依據這個角度自然擺動 */
        --base-rot: -30deg; 

        /* 【關鍵修正】：將顏色換成顯著的黃色調，並使用橫向漸層消除生硬邊界 */
        background: linear-gradient(
            to right,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 220, 100, 0.4) 50%, /* 中心最亮 (黃色) */
            rgba(255, 255, 255, 0) 100%
        );
        
        /* 利用 CSS 遮罩讓光束由上往下自然變暗消失，取代原本垂直背景漸層 */
        -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 80%);
        mask-image: linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 80%);

        transform-origin: top left; /* 設定旋轉中心點 */
        filter: blur(8px); /* 模糊邊緣，製造柔和羽化效果 */
    }

    /* 將各自的角度寫入變數 --base-rot 中，設定 12 束顯著動態光束 (稍微調寬寬度) */
    .sunbeam:nth-child(1) { --base-rot: -30deg; left: 5%; width: 20%; animation: intenseDriftAndShimmer 3s infinite alternate ease-in-out; }
    .sunbeam:nth-child(2) { --base-rot: -29deg; left: 15%; width: 25%; opacity: 0.8; animation: intenseDriftAndShimmer 4s infinite alternate ease-in-out -1s; }
    .sunbeam:nth-child(3) { --base-rot: -31deg; left: 28%; width: 18%; opacity: 0.6; animation: intenseDriftAndShimmer 5s infinite alternate ease-in-out -2s; }
    .sunbeam:nth-child(4) { --base-rot: -28deg; left: 40%; width: 22%; opacity: 0.5; animation: intenseDriftAndShimmer 4s infinite alternate ease-in-out; }
    .sunbeam:nth-child(5) { --base-rot: -32deg; left: 52%; width: 28%; opacity: 0.7; animation: intenseDriftAndShimmer 6s infinite alternate ease-in-out -3s; }
    .sunbeam:nth-child(6) { --base-rot: -29deg; left: 65%; width: 15%; opacity: 0.4; animation: intenseDriftAndShimmer 5s infinite alternate ease-in-out -1s; }
    .sunbeam:nth-child(7) { --base-rot: -31deg; left: 78%; width: 24%; opacity: 0.6; animation: intenseDriftAndShimmer 6s infinite alternate ease-in-out -2s; }
    .sunbeam:nth-child(8) { --base-rot: -30deg; left: 88%; width: 18%; opacity: 0.5; animation: intenseDriftAndShimmer 7s infinite alternate ease-in-out; }
    .sunbeam:nth-child(9) { --base-rot: -28deg; left: 12%; width: 16%; opacity: 0.3; animation: intenseDriftAndShimmer 4s infinite alternate ease-in-out -4s; }
    .sunbeam:nth-child(10) { --base-rot: -32deg; left: 95%; width: 22%; opacity: 0.6; animation: intenseDriftAndShimmer 5s infinite alternate ease-in-out; }
    .sunbeam:nth-child(11) { --base-rot: -30deg; left: 35%; width: 10%; opacity: 0.2; animation: intenseDriftAndShimmer 3s infinite alternate linear; }
    .sunbeam:nth-child(12) { --base-rot: -30deg; left: 85%; width: 10%; opacity: 0.2; animation: intenseDriftAndShimmer 3s infinite alternate linear -1s; }

    /* 【關鍵修正】：建立更顯著、更快速的複合動畫定義 */
    @keyframes intenseDriftAndShimmer {
        0% {
            opacity: 0.1; 
            /* 依據基礎角度偏移，並大幅飄動 50px (增加移動感) */
            transform: rotate(calc(var(--base-rot) - 2deg)) translate(-50px, -30px) scaleX(0.8);
        }
        50% {
            opacity: 0.8;
            /* 移動到中間點 */
            transform: rotate(calc(var(--base-rot) + 1.5deg)) translate(80px, 50px) scaleX(1.2);
        }
        100% {
            opacity: 0.4;
            /* 飄向另一個方向，並增加 skew 創造緩慢搖曳的不規則風吹感 */
            transform: rotate(calc(var(--base-rot) - 1deg)) translate(-10px, 30px) skewX(2deg);
        }
    }
    `;
    document.head.appendChild(style);

    // 2. 建立 DOM 元素
    const overlay = document.createElement('div');
    overlay.className = 'sunbeam-overlay';

    // 產生 12 束光線
    for (let i = 0; i < 12; i++) {
        const beam = document.createElement('div');
        beam.className = 'sunbeam';
        overlay.appendChild(beam);
    }

    // 3. 將特效注入到 body 中
    document.body.appendChild(overlay);
})();