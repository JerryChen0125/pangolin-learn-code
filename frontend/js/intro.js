document.addEventListener('DOMContentLoaded', () => {
    // 將您確認過的腳本寫成陣列
    const storyScript = [
        {
            text: "嗨！終於有人來了！我是守護這片土地的穿山甲。這裡曾經是一座美麗的櫻花森林，但因為太久沒有人來這裡注入邏輯』與『思考』的能量，櫻花樹都漸漸枯萎了...",
            image: "./assets/pangolin.png" 
        },
        {
            text: "為了讓我的家園恢復生機，我需要你的幫忙！只要你願意在這裡學習寫程式，你的每一行正確的程式碼，都會化為珍貴的『櫻花花瓣』。你可以拿著花瓣去【櫻花商店】購買特別的肥料，把它們灑在樹苗上，櫻花樹就會越長越大喔！",
            image: "./assets/pangolin.png"
        },
        {
            text: "看到那些發光的石頭了嗎？那是【開始刷題】裡的挑戰關卡！每一顆石頭裡都藏著一個 C 語言的謎題。成功解開後就能獲得花瓣喔！想要種出最巨大的櫻花樹，就勇敢去挑戰它們吧！",
            image: "./assets/pangolin.png"
        },
        {
            text: "如果你是第一次寫程式，或是遇到很難的石頭解不開，千萬別害怕！我會一直陪在你身邊！如果你在電腦前卡住發呆太久，或者程式一直跑出紅色的錯誤，我會主動跳出來問你：『需要幫忙嗎？』。你隨時都可以打字問我問題！",
            image: "./assets/pangolin.png"
        },
        {
            text: "當我出來幫忙時，我會先教你卡住的觀念，然後立刻給你一題簡單的『選擇題』考考你。等你答對了，我們再一起回到原本的關卡把程式碼修好！這樣你不僅能拿到花瓣，還能真正學會這個魔法喔！",
            image: "./assets/pangolin.png"
        },
        {
            text: "最後，你可以去【櫻花積分排行榜】看看！那裡記錄了所有程式魔法師們種出的櫻花樹有多壯觀。樹養得越大，你的排名就越高！準備好跟我一起用 C 語言讓這片森林再次綻放了嗎？",
            image: "./assets/pangolin.png"
        }
    ];

    let currentStep = 0;

    // 取得 DOM 元素
    const dialogContent = document.getElementById('dialog-content');
    const characterImg = document.getElementById('character-img');
    const nextBtn = document.getElementById('next-btn');
    const btnStartGame = document.getElementById('btn-start-game');
    const btnGoHome = document.getElementById('btn-go-home');

    const storyScene = document.getElementById('story-scene');

    const progressNodes = document.querySelectorAll('.progress-node');
    const progressLines = document.querySelectorAll('.progress-line');

    function updateScene() {

    // 清除上一個場景 class
    storyScene.classList.remove(
        'scene-0',
        'scene-1',
        'scene-2',
        'scene-3',
        'scene-4',
        'scene-5'
    );

    // 加入目前場景
    storyScene.classList.add(`scene-${currentStep}`);
    }

    // 渲染畫面的函數
    function renderDialog() {

        const currentLine = storyScript[currentStep];

        dialogContent.innerHTML = currentLine.text;

        characterImg.src = currentLine.image;

        // 更新背景故事場景
        updateScene();

        // 判斷是否為最後一步
        if (currentStep === storyScript.length - 1) {
            nextBtn.classList.add('hidden'); // 隱藏下一步
            btnStartGame.classList.remove('hidden'); // 顯示選擇 A
            btnGoHome.classList.remove('hidden'); // 顯示選擇 B
        }

        // 更新故事進度
        progressNodes.forEach((node, index) => {

        node.classList.remove('active', 'completed');

        if (index === currentStep) {
        node.classList.add('active');
        }

        if (index < currentStep) {
        node.classList.add('completed');
        }

    });


        progressLines.forEach((line, index) => {

        line.classList.toggle(
        'completed',
        index < currentStep
        );

    });
    }

    // 綁定「下一步」點擊事件
    nextBtn.addEventListener('click', () => {
        if (currentStep < storyScript.length - 1) {
            currentStep++;
            renderDialog();
        }
    });

    // 綁定最終選擇按鈕事件
    btnStartGame.addEventListener('click', () => {
        // 如果您的選關卡頁面也是獨立的 HTML 檔，記得改成對應的檔名，例如 'levels.html'
        // 目前先假設您之後會建立 levels.html
        window.location.href = 'levels.html'; 
    });

    btnGoHome.addEventListener('click', () => {
        // 明確指定切換回首頁的 index.html
        window.location.href = 'index.html'; 
    });

    // 頁面載入時先渲染第一句話
    renderDialog();
});