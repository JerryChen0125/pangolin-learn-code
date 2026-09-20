// frontend/js/guard.js
// 全域前端路由守衛：在畫面渲染前攔截未登入的使用者
const currentPage = window.location.pathname.split("/").pop() || "index.html";
const allowedPages = ["index.html", "login.html", "register.html", "leaderboard.html", "resetpw.html"];

if (!allowedPages.includes(currentPage)) {
    // 暫時隱藏畫面，避免未登入時閃爍看到內部內容
    document.documentElement.style.display = 'none';

    // 直接呼叫後端 API，檢查 HttpOnly Cookie 是否有效
    fetch('/api/user/profile', { credentials: 'include' })
        .then(res => {
            if (!res.ok) {
                alert("您尚未登入或登入已過期，請先登入！");
                window.location.replace("login.html");
            } else {
                return res.json();
            }
        })
        .then(data => {
            if (data) {
                // 驗證成功，將資料存入短暫的 sessionStorage 供目前分頁使用
                sessionStorage.setItem('userData', JSON.stringify(data));
                // 解除隱藏，顯示畫面
                document.documentElement.style.display = '';
            }
        })
        .catch(err => {
            window.location.replace("login.html");
        });
}