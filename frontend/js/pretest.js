// frontend/js/pretest.js
// 產生粒子特效
const particleContainer = document.getElementById('particles-container');
for(let i=0; i<30; i++) {
    let p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.top = Math.random() * 100 + 'vh';
    p.style.animationDelay = (Math.random() * 5) + 's';
    p.style.animationDuration = (5 + Math.random() * 5) + 's';
    if(particleContainer) {
        particleContainer.appendChild(p);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    let questions = [];
    let currentIndex = 0;
    let answers = {}; 
    let reviewDetails = {}; // 儲存後端回傳的批改結果
    let isReviewMode = false; // 是否處於檢討模式的開關

    const loading = document.getElementById('loading');
    const quizContent = document.getElementById('quiz-content');
    const resultContent = document.getElementById('result-content');
    
    // Check status first
    try {
        const statusRes = await fetch('http://localhost:5000/api/pretest/status', { credentials: 'include' });
        if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData.has_completed) {
                alert("您已經完成過前測囉！為您導向地下關卡。");
                window.location.replace("level_under.html");
                return;
            }
        } else if (statusRes.status === 401) {
            window.location.replace("login.html");
            return;
        }
    } catch(e) {
        console.warn("狀態檢查失敗", e);
    }

    // Fetch questions
    try {
        const res = await fetch('http://localhost:5000/api/pretest/questions', { credentials: 'include' });
        if (res.ok) {
            const data = await res.json();
            questions = data.questions;
            loading.style.display = 'none';
            quizContent.style.display = 'block';
            renderQuestion();
        } else {
            loading.innerText = "題目載入失敗，請稍後再試。";
        }
    } catch(e) {
        loading.innerText = "無法連線至伺服器。";
    }

    function renderQuestion() {
        const q = questions[currentIndex];
        
        // 改變標題：作答模式 vs 檢討模式
        const modeTitle = isReviewMode ? "檢討模式" : "作答模式";
        document.getElementById('q-title').innerText = `${modeTitle}：第 ${currentIndex + 1} / ${questions.length} 題`;
        document.getElementById('progress-fill').style.width = `${((currentIndex) / questions.length) * 100}%`;
        
        // 🌟 圖片與排版處理 (處理 DB NULL 的情況)
        const leftPanel = document.getElementById('q-left-panel');
        const imgEl = document.getElementById('q-image');
        
        if (q.image && q.image.trim() !== "") {
            // 有圖片：顯示左側面板，並載入圖片
            imgEl.src = q.image;
            leftPanel.style.display = 'flex';
        } else {
            // 沒有圖片 (NULL)：直接隱藏左側面板，右側會自動撐滿 100% 寬度
            leftPanel.style.display = 'none';
        }
        
        document.getElementById('q-text').innerText = q.text;

        const optionsContainer = document.getElementById('options-container');
        optionsContainer.innerHTML = '';
        
        q.options.forEach((optText, index) => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.innerText = optText;
            
            if (isReviewMode) {
                // 檢討模式：上色與鎖死
                btn.classList.add('review-mode');
                const detail = reviewDetails[q.id.toString()];
                
                if (detail) {
                    if (index === detail.correct_answer) {
                        btn.classList.add('correct-ans');
                        btn.innerHTML += ' ✅ (正確解答)';
                    } else if (index === detail.user_answer && !detail.is_correct) {
                        btn.classList.add('wrong-ans');
                        btn.innerHTML += ' ❌ (你的選擇)';
                    } else if (index === detail.user_answer && detail.is_correct) {
                        btn.innerHTML += ' (你的選擇)';
                    }
                }
            } else {
                // 作答模式：正常點擊邏輯
                if (answers[q.id] === index) {
                    btn.classList.add('selected');
                }

                btn.onclick = () => {
                    document.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    answers[q.id] = index;
                };
            }
            optionsContainer.appendChild(btn);
        });

        // 🌟 詳解區塊顯示邏輯 (改從資料庫讀取 q.explanation)
        const explanationContainer = document.getElementById('explanation-container');
        if (isReviewMode) {
            explanationContainer.style.display = 'block';
            // 從資料庫讀取，如果還是空值就給預設文字
            const expText = q.explanation || "這題主要考驗對 C 語言基本語法的熟悉度喔！如果不清楚，可以進入關卡後到知識庫翻閱相關教材。";
            document.getElementById('q-explanation').innerText = expText;
        } else {
            explanationContainer.style.display = 'none';
        }

        // 按鈕狀態控制
        document.getElementById('btn-prev').disabled = (currentIndex === 0);
        
        if (currentIndex === questions.length - 1) {
            document.getElementById('btn-next').style.display = 'none';
            if (isReviewMode) {
                document.getElementById('btn-submit').style.display = 'none';
                document.getElementById('btn-finish-review').style.display = 'block';
            } else {
                document.getElementById('btn-submit').style.display = 'block';
                document.getElementById('btn-finish-review').style.display = 'none';
            }
        } else {
            document.getElementById('btn-next').style.display = 'block';
            document.getElementById('btn-submit').style.display = 'none';
            document.getElementById('btn-finish-review').style.display = 'none';
        }
    }

    document.getElementById('btn-next').onclick = () => {
        if (currentIndex < questions.length - 1) {
            currentIndex++;
            renderQuestion();
        }
    };

    document.getElementById('btn-prev').onclick = () => {
        if (currentIndex > 0) {
            currentIndex--;
            renderQuestion();
        }
    };

    document.getElementById('btn-submit').onclick = async () => {
        if (Object.keys(answers).length < questions.length) {
            alert("還有題目尚未作答喔！請確認 10 題都已選擇答案再提交。");
            return;
        }

        document.getElementById('btn-submit').disabled = true;
        document.getElementById('btn-submit').innerText = "傳送中...";

        try {
            const res = await fetch('http://localhost:5000/api/pretest/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ answers: answers })
            });
            
            if (res.ok) {
                const result = await res.json();
                quizContent.style.display = 'none';
                resultContent.style.display = 'block';
                document.getElementById('score-display').innerText = result.score;
                
                reviewDetails = result.details; 
            } else {
                alert("提交失敗，請重試！");
                document.getElementById('btn-submit').disabled = false;
                document.getElementById('btn-submit').innerText = "提交答案";
            }
        } catch(e) {
            alert("網路連線錯誤！");
            document.getElementById('btn-submit').disabled = false;
            document.getElementById('btn-submit').innerText = "提交答案";
        }
    };

    // 觸發檢討模式
    const btnReview = document.getElementById('btn-review');
    if (btnReview) {
        btnReview.onclick = () => {
            isReviewMode = true; 
            currentIndex = 0;    
            resultContent.style.display = 'none';
            quizContent.style.display = 'block';
            renderQuestion();
        };
    }

    // 結束檢討
    const btnFinish = document.getElementById('btn-finish-review');
    if(btnFinish) {
        btnFinish.onclick = () => {
            window.location.href = 'level_under.html';
        };
    }

    // 🌟 圖片放大 (Modal) 邏輯
    const imageContainer = document.getElementById('image-container');
    const imageModal = document.getElementById('image-modal');
    const zoomedImage = document.getElementById('zoomed-image');
    const closeModal = document.getElementById('close-modal');

    if (imageContainer && imageModal) {
        imageContainer.onclick = () => {
            const currentImg = document.getElementById('q-image');
            if (currentImg && currentImg.src) {
                zoomedImage.src = currentImg.src;
                imageModal.style.display = 'flex';
            }
        };

        closeModal.onclick = () => {
            imageModal.style.display = 'none';
        };

        // 點擊黑色背景也能關閉
        imageModal.onclick = (e) => {
            if (e.target === imageModal) {
                imageModal.style.display = 'none';
            }
        };
    }
});