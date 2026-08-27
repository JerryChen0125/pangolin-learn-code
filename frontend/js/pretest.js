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
    let reviewDetails = {}; 
    
    // 🌟 從網址判斷是否為檢討模式
    const urlParams = new URLSearchParams(window.location.search);
    let isReviewMode = (urlParams.get('mode') === 'review'); 

    const loading = document.getElementById('loading');
    const quizContent = document.getElementById('quiz-content');
    const resultContent = document.getElementById('result-content');
    
    // 🌟 狀態檢查
    try {
        const statusRes = await fetch('http://localhost:5000/api/pretest/status', { credentials: 'include' });
        if (statusRes.ok) {
            const statusData = await statusRes.json();
            
            if (statusData.has_completed) {
                if (isReviewMode) {
                    // 是從 profile 來檢討的：載入舊的歷史作答明細
                    reviewDetails = statusData.details;
                } else {
                    // 不是來檢討的 (試圖重複考試)：強制導向
                    alert("您已經完成過前測囉！為您導向地下關卡。");
                    window.location.replace("level_under.html");
                    return;
                }
            } else if (isReviewMode) {
                // 防呆：還沒考過卻想看檢討
                alert("您尚未完成前測，請先進行測驗！");
                window.location.replace("pretest.html");
                return;
            }
        } else if (statusRes.status === 401) {
            window.location.replace("login.html");
            return;
        }
    } catch(e) {
        console.warn("狀態檢查失敗", e);
    }

    // 取得題目
    try {
        const res = await fetch('http://localhost:5000/api/pretest/questions', { credentials: 'include' });
        if (res.ok) {
            const data = await res.json();
            questions = data.questions;
            loading.style.display = 'none';
            quizContent.style.display = 'block';
            
            // 如果是從 profile 進來的檢討模式，把結束按鈕改名並設定跳轉回 profile
            if (isReviewMode) {
                const btnFinish = document.getElementById('btn-finish-review');
                if (btnFinish) {
                    btnFinish.innerText = "結束檢討並返回個人檔案";
                    btnFinish.onclick = () => window.location.href = 'profile.html';
                }
            }
            
            renderQuestion();
        } else {
            loading.innerText = "題目載入失敗，請稍後再試。";
        }
    } catch(e) {
        loading.innerText = "無法連線至伺服器。";
    }

    function renderQuestion() {
        const q = questions[currentIndex];
        
        const modeTitle = isReviewMode ? "檢討模式" : "作答模式";
        document.getElementById('q-title').innerText = `${modeTitle}：第 ${currentIndex + 1} / ${questions.length} 題`;
        document.getElementById('progress-fill').style.width = `${((currentIndex) / questions.length) * 100}%`;
        
        const leftPanel = document.getElementById('q-left-panel');
        const imgEl = document.getElementById('q-image');
        
        if (q.image && q.image.trim() !== "") {
            imgEl.src = q.image;
            if (leftPanel) leftPanel.style.display = 'flex';
        } else {
            if (leftPanel) leftPanel.style.display = 'none';
        }
        
        document.getElementById('q-text').innerText = q.text;

        const optionsContainer = document.getElementById('options-container');
        optionsContainer.innerHTML = '';
        
        q.options.forEach((optText, index) => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.innerText = optText;
            
            if (isReviewMode) {
                btn.classList.add('review-mode');
                // 將題目 ID 轉為字串以對應後端傳來的 Key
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

        const explanationContainer = document.getElementById('explanation-container');
        if (isReviewMode) {
            if (explanationContainer) explanationContainer.style.display = 'block';
            const expText = q.explanation || "這題主要考驗對 C 語言基本語法的熟悉度喔！如果不清楚，可以進入關卡後到知識庫翻閱相關教材。";
            document.getElementById('q-explanation').innerText = expText;
        } else {
            if (explanationContainer) explanationContainer.style.display = 'none';
        }

        // 按鈕顯示控制
        const btnPrev = document.getElementById('btn-prev');
        const btnNext = document.getElementById('btn-next');
        const btnSubmit = document.getElementById('btn-submit');
        const btnFinish = document.getElementById('btn-finish-review');

        if (btnPrev) btnPrev.disabled = (currentIndex === 0);
        
        if (currentIndex === questions.length - 1) {
            if (btnNext) btnNext.style.display = 'none';
            if (isReviewMode) {
                if (btnSubmit) btnSubmit.style.display = 'none';
                if (btnFinish) btnFinish.style.display = 'block';
            } else {
                if (btnSubmit) btnSubmit.style.display = 'block';
                if (btnFinish) btnFinish.style.display = 'none';
            }
        } else {
            if (btnNext) btnNext.style.display = 'block';
            if (btnSubmit) btnSubmit.style.display = 'none';
            if (btnFinish) btnFinish.style.display = 'none';
        }
    }

    const btnNext = document.getElementById('btn-next');
    if (btnNext) {
        btnNext.onclick = () => {
            if (currentIndex < questions.length - 1) {
                currentIndex++;
                renderQuestion();
            }
        };
    }

    const btnPrev = document.getElementById('btn-prev');
    if (btnPrev) {
        btnPrev.onclick = () => {
            if (currentIndex > 0) {
                currentIndex--;
                renderQuestion();
            }
        };
    }

    const btnSubmit = document.getElementById('btn-submit');
    if (btnSubmit) {
        btnSubmit.onclick = async () => {
            if (Object.keys(answers).length < questions.length) {
                alert("還有題目尚未作答喔！請確認 10 題都已選擇答案再提交。");
                return;
            }

            btnSubmit.disabled = true;
            btnSubmit.innerText = "傳送中...";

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
                    btnSubmit.disabled = false;
                    btnSubmit.innerText = "提交答案";
                }
            } catch(e) {
                alert("網路連線錯誤！");
                btnSubmit.disabled = false;
                btnSubmit.innerText = "提交答案";
            }
        };
    }

    // 考完試當下點擊查看結果的邏輯
    const btnReview = document.getElementById('btn-review');
    if (btnReview) {
        btnReview.onclick = () => {
            isReviewMode = true; 
            currentIndex = 0;    
            resultContent.style.display = 'none';
            quizContent.style.display = 'block';
            
            const btnFinish = document.getElementById('btn-finish-review');
            if (btnFinish) {
                btnFinish.innerText = "結束檢討並進入關卡";
                btnFinish.onclick = () => window.location.href = 'level_under.html';
            }
            
            renderQuestion();
        };
    }

    // 圖片放大 (Modal) 邏輯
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

        imageModal.onclick = (e) => {
            if (e.target === imageModal) {
                imageModal.style.display = 'none';
            }
        };
    }
});