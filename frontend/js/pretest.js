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
    let answers = {}; // { q_id: selected_index }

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
        console.error("狀態檢查失敗", e);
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
        document.getElementById('q-title').innerText = `題目 ${currentIndex + 1} / ${questions.length}`;
        document.getElementById('progress-fill').style.width = `${((currentIndex) / questions.length) * 100}%`;
        
        // 圖片處理
        const imgEl = document.getElementById('q-image');
        const altEl = document.getElementById('q-image-alt');
        if (q.image) {
            imgEl.src = q.image;
            imgEl.style.display = 'block';
            altEl.style.display = 'none';
        } else {
            imgEl.style.display = 'none';
            altEl.style.display = 'block';
        }
        
        document.getElementById('q-text').innerText = q.text;

        const optionsContainer = document.getElementById('options-container');
        optionsContainer.innerHTML = '';
        
        q.options.forEach((optText, index) => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.innerText = optText;
            
            // 恢復之前選擇的答案
            if (answers[q.id] === index) {
                btn.classList.add('selected');
            }

            btn.onclick = () => {
                // 清除其他選項的選取狀態
                document.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                answers[q.id] = index;
            };
            optionsContainer.appendChild(btn);
        });

        // 按鈕狀態控制
        document.getElementById('btn-prev').disabled = (currentIndex === 0);
        
        if (currentIndex === questions.length - 1) {
            document.getElementById('btn-next').style.display = 'none';
            document.getElementById('btn-submit').style.display = 'block';
        } else {
            document.getElementById('btn-next').style.display = 'block';
            document.getElementById('btn-submit').style.display = 'none';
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
        // 🌟 檢查是否全答：如果作答數小於總題數，強制阻擋提交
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
});